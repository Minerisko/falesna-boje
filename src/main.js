import { THEMES, GROUPS, themeById } from './facts.js';
import { Game, SIZES, ROUND_CHOICES, TIME_CHOICES, MAX_PLAYERS, REVEAL_MS, LURE_BONUS, FOLLOW_BONUS, FIRST_BONUS, cleanName } from './logic.js';
import { host as openHost, join as openJoin, normalizeCode } from './net.js';
import { Chart, color, esc, initials, rangeText } from './chart.js';

const app = document.getElementById('app');
const $ = (s, el = document) => el.querySelector(s);
const store = (area) => ({
  get: (k) => { try { return area().getItem(k); } catch { return null; } },
  set: (k, v) => { try { area().setItem(k, v); } catch { /* soukromý režim */ } },
});
const local = store(() => localStorage);
const session = store(() => sessionStorage);

let room = null; // { act(msg), leave(), code, host, solo }
let view = null;
let chart = null;
let screen = '';
let draft = null; // rozmyšlená síť, kterou ještě nikdo nevidí
let endsAt = 0;
let autoSent = false;

// ---- drobnosti ----
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

let audio;
let muted = local.get('fb-mute') === '1';
function beep(...notes) {
  if (muted) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    notes.forEach(([f, at, len]) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + len);
    });
  } catch { /* bez zvuku */ }
}
const SOUND = {
  buoy: () => beep([330, 0, 0.12]),
  lock: () => beep([220, 0, 0.12], [330, 0.09, 0.18]),
  hit: () => beep([523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.3]),
  miss: () => beep([262, 0, 0.18], [208, 0.16, 0.3]),
  low: () => beep([880, 0, 0.06]),
};

const points = (n) => `${n} ${n === 1 ? 'bod' : n > 1 && n < 5 ? 'body' : 'bodů'}`;
const inviteUrl = (code) => `${location.origin === 'null' ? location.href.split('#')[0] : location.origin + location.pathname + location.search}#${code}`;
const dot = (p) => `<span class="dot" style="background:${color(p.color)}" aria-hidden="true">${esc(initials(p.name))}</span>`;

// ---- místnost ----
function identity() {
  let token = session.get('fb-token');
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('');
    session.set('fb-token', token);
  }
  return { name: cleanName(local.get('fb-name')), token };
}

async function createRoom(solo) {
  const game = new Game();
  const who = identity();
  const me = game.add({ ...who, host: true });
  const links = new Map(); // spojení → id hráče
  let net = null;
  const broadcast = () => {
    if (net) for (const [c, id] of links) net.send(c, { t: 'state', v: game.view(id) });
    receive(game.view(me.id));
  };
  const drop = (id) => {
    for (const [c, pid] of links) {
      if (pid !== id) continue;
      net.send(c, { t: 'bye', why: 'kick' });
      links.delete(c);
      net.drop(c);
    }
    game.remove(id);
  };
  const hostActs = {
    start: () => { if (game.players.filter((p) => p.online).length > 1) game.start(); },
    set: (m) => game.configure(m),
    bot: () => game.phase === 'lobby' && game.addBot(),
    drop: (m) => drop(m.id),
    skip: () => game.skip(),
    lobby: () => game.toLobby(),
  };
  const act = (m) => {
    if (m.t === 'place') game.place(me.id, m.net, m.fake === true);
    else hostActs[m.t]?.(m);
    broadcast();
  };
  if (solo) {
    for (let i = 0; i < 3; i++) game.addBot();
  } else {
    showWait('Zakládám lobby…');
    try {
      net = await openHost({
        onMessage(c, m) {
          if (m.t === 'join') {
            if (links.has(c)) return;
            const p = game.add({ name: m.name, token: typeof m.token === 'string' ? m.token.slice(0, 80) : undefined });
            if (!p) {
              net.send(c, { t: 'bye', why: 'full' });
              net.drop(c);
              return;
            }
            // Návrat po výpadku: staré spojení téhož hráče už neplatí.
            for (const [old, id] of links) if (id === p.id) { links.delete(old); net.drop(old); }
            links.set(c, p.id);
            broadcast();
          } else if (m.t === 'place' && links.has(c)) {
            game.place(links.get(c), m.net, m.fake === true);
            broadcast();
          }
        },
        onLeave(c) {
          const id = links.get(c);
          if (!id) return;
          links.delete(c);
          if (game.phase === 'lobby') game.remove(id);
          else game.setOnline(id, false);
          broadcast();
        },
      });
    } catch {
      showHome('Lobby se nepovedlo založit. Zkontroluj připojení k internetu a zkus to znovu.');
      return;
    }
  }
  const timer = setInterval(() => game.tick() && broadcast(), 200);
  room = {
    host: true, solo, code: net?.code, act,
    leave() {
      clearInterval(timer);
      if (net) {
        for (const c of links.keys()) net.send(c, { t: 'bye', why: 'end' });
        setTimeout(() => net.close(), 400);
      }
    },
  };
  if (net) history.replaceState(null, '', `#${net.code}`);
  broadcast();
}

function joinRoom(code) {
  showWait(`Připojuji se do lobby ${code}…`);
  const link = openJoin(code, identity(), {
    onMessage(m) {
      if (m?.t === 'state') receive(m.v);
      if (m?.t === 'bye') {
        leaveRoom({ kick: 'Hostitel tě odebral z lobby.', full: `Lobby je plné, vejde se ${MAX_PLAYERS} hráčů.`, end: 'Hostitel hru ukončil.' }[m.why] ?? 'Hra skončila.');
      }
    },
    onStatus(s) {
      if (s === 'retry') toast('Spojení vypadlo, připojuji znovu…');
      if (s === 'missing') leaveRoom(`Lobby ${code} neexistuje, nebo už skončilo.`);
      if (s === 'failed') leaveRoom('Spojení se nepovedlo. Některé školní a firemní sítě ho blokují, zkus jinou síť nebo mobilní data.');
      if (s === 'lost') leaveRoom('Spojení s hostitelem se ztratilo.');
    },
  });
  room = { host: false, code, act: (m) => link.send(m), leave: () => link.close() };
}

function leaveRoom(message) {
  room?.leave();
  room = view = null;
  history.replaceState(null, '', location.pathname + location.search);
  showHome(message);
}

addEventListener('beforeunload', (e) => {
  if (room?.host && !room.solo && view?.players.length > 1) e.preventDefault();
});
addEventListener('pagehide', () => room?.leave());

function receive(v) {
  const before = view;
  view = v;
  endsAt = performance.now() + (v.left ?? 0);
  if (v.phase === 'lobby') showLobby();
  else if (v.phase === 'end') showEnd(before);
  else showPlay(before);
}

// ---- obrazovky ----
function go(name) {
  const changed = screen !== name;
  screen = name;
  if (changed) {
    chart?.destroy();
    chart = null;
    scrollTo(0, 0);
  }
  return changed;
}

function showWait(text) {
  go('wait');
  app.innerHTML = `<div class="wait"><h2>${esc(text)}</h2><button class="link">Zrušit</button></div>`;
  $('button', app).onclick = () => {
    if (room) leaveRoom();
    else location.reload();
  };
}

function showHome(message = '') {
  go('home');
  const invited = normalizeCode(location.hash.slice(1));
  app.innerHTML = `<div class="home">
    <div>
      <h1>Falešná bóje</h1>
      <p class="lead">Vědomostní lov s blafováním pro 2 až ${MAX_PLAYERS} kámošů. Každá otázka má dvě souřadnice a každá bóje může být falešná.</p>
      <form novalidate>
        ${message ? `<p role="alert"><b>${esc(message)}</b></p>` : ''}
        <div><label for="name">Tvoje jméno</label><input type="text" id="name" maxlength="14" autocomplete="nickname" placeholder="Třeba Pepa" value="${esc(local.get('fb-name') ?? '')}"></div>
        <div><label for="code">Kód od kámoše</label><div class="row"><input type="text" id="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="4 písmena" value="${esc(invited)}"><button class="btn ${invited ? 'main' : ''}" type="submit">Připojit se</button></div></div>
        <button class="btn ${invited ? '' : 'main'}" type="button" id="create">Založit nové lobby</button>
        <button class="link" type="button" id="solo">Zkusit si to nanečisto proti botům</button>
      </form>
    </div>
    <div class="sea" aria-hidden="true"><div class="axis"><span>↑ výška</span><span>Eiffelova věž</span></div><div class="frame"><svg></svg></div><div class="axis"><span></span><span>rok dokončení →</span></div></div>
    <section class="rules">
      <div><h3>Tref dvě věci naráz</h3><p>Dostaneš třeba Eiffelovu věž. Vodorovně je rok dokončení, svisle výška. Hoď síť tam, kde se obojí potká. Malá síť dává ${SIZES.S.points} bodů, velká jen ${SIZES.L.points}.</p></div>
      <div><h3>Kdo zakotví, toho je vidět</h3><p>Tvoje bóje se hned ukáže všem. První úlovek má bonus ${FIRST_BONUS} bodů a za každého, kdo chytí ve tvé stopě, máš dalších ${FOLLOW_BONUS}.</p></div>
      <div><h3>Nebo všechny oblafni</h3><p>Falešná bóje vypadá jako pravá. Svou skutečnou síť pak hodíš potají. Za každého, kdo na falešnou skočí a mine, dostaneš ${LURE_BONUS} bodů.</p></div>
    </section></div>`;
  const theme = themeById.stavby;
  chart = new Chart($('svg', app), theme, 7);
  const demo = chart;
  demo.redraw = () => {
    demo.marks.innerHTML = demo.buoy({ x: 690, y: 330, size: 'S', col: color(0), label: 'PE', style: 'fake', tag: 'falešná' })
      + demo.buoy({ x: 760, y: 250, size: 'M', col: color(1), label: 'JA', style: 'miss' })
      + demo.buoy({ x: 250, y: 660, size: 'S', col: color(0), label: 'PE', style: 'hit' })
      + demo.target({ x: 223, y: 699, vx: 1889, vy: 330 });
  };
  demo.redraw();

  const saveName = () => {
    const n = $('#name').value.trim();
    if (!n) {
      toast('Nejdřív napiš svoje jméno.');
      $('#name').focus();
      return false;
    }
    local.set('fb-name', cleanName(n));
    return true;
  };
  $('#code').oninput = (e) => { e.target.value = normalizeCode(e.target.value); };
  $('form', app).onsubmit = (e) => {
    e.preventDefault();
    if (!saveName()) return;
    const code = normalizeCode($('#code').value);
    if (code.length !== 4) {
      toast('Kód má 4 písmena.');
      $('#code').focus();
      return;
    }
    history.replaceState(null, '', `#${code}`);
    joinRoom(code);
  };
  $('#create').onclick = () => saveName() && createRoom(false);
  $('#solo').onclick = () => saveName() && createRoom(true);
}

function topBar(title) {
  return `<header class="top"><strong>${title}</strong><div><button class="btn small" data-mute aria-pressed="${muted}">${muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}</button><button class="btn small" data-leave>Odejít</button></div></header>`;
}
app.addEventListener('click', (e) => {
  if (e.target.closest('[data-leave]')) {
    const b = e.target.closest('[data-leave]');
    // U hostitele odchod ukončí hru všem, proto dvojí klepnutí.
    if (room?.host && !room.solo && !b.dataset.sure) {
      b.dataset.sure = '1';
      b.textContent = 'Ukončit všem?';
      setTimeout(() => { delete b.dataset.sure; b.textContent = 'Odejít'; }, 3000);
      return;
    }
    leaveRoom();
  }
  const m = e.target.closest('[data-mute]');
  if (m) {
    muted = !muted;
    local.set('fb-mute', muted ? '1' : '0');
    m.textContent = muted ? 'Zapnout zvuk' : 'Vypnout zvuk';
    m.setAttribute('aria-pressed', muted);
  }
});

function showLobby() {
  go('lobby');
  const { host } = room;
  const s = view.settings;
  const chip = (kind, val, text, on) => `<button class="chip" data-${kind}="${val}" aria-pressed="${on}" ${host ? '' : 'disabled'}>${text}</button>`;
  const all = s.themes.length === THEMES.length;
  const enough = view.players.length > 1;
  const focus = document.activeElement?.dataset ? JSON.stringify(document.activeElement.dataset) : null;
  app.innerHTML = `${topBar('Falešná bóje')}<div class="lobby">
    <section>
      ${room.solo ? '<h2>Trénink proti botům</h2><p class="soft">Boti blafují a občas na blaf i skočí.</p>'
        : `<h2>Kód lobby</h2><div class="code">${esc(room.code)}</div><div class="row"><button class="btn" id="share">Poslat odkaz kámošům</button></div>`}
      <ul class="crew">${view.players.map((p) => `<li>${dot(p)}<span class="nm">${esc(p.name)}</span><span class="st">${p.id === view.me ? 'ty' : p.host ? 'hostitel' : p.bot ? 'bot' : ''}</span>${host && !p.host ? `<button class="btn small" data-drop="${esc(p.id)}" aria-label="Odebrat hráče ${esc(p.name)}">Odebrat</button>` : ''}</li>`).join('')}</ul>
      ${host && view.players.length < MAX_PLAYERS ? '<button class="btn small" id="bot">Přidat bota</button>' : ''}
    </section>
    <section>
      <fieldset><legend>Počet lovů</legend><div class="chips">${ROUND_CHOICES.map((n) => chip('rounds', n, n, s.rounds === n)).join('')}</div></fieldset>
      <fieldset><legend>Čas na jeden lov</legend><div class="chips">${TIME_CHOICES.map((n) => chip('time', n, `${n} s`, s.time === n)).join('')}</div></fieldset>
      <div class="go">${host ? `<button class="btn main" id="start" ${enough ? '' : 'disabled'}>Vyplout</button>${enough ? '' : '<p class="note">Počkej na kámoše, nebo přidej bota.</p>'}${room.solo ? '' : '<p class="note">Hra běží v tomhle okně. Nech ho otevřené, dokud nedohrajete.</p>'}`
        : '<p class="note">Čeká se, až hostitel vypluje.</p>'}</div>
      <fieldset class="themes"><legend>Témata</legend>${chip('all', 1, `Všechna (${THEMES.length})`, all)}
        ${GROUPS.map(([name, ids], i) => `<div class="group"><button class="link" data-group="${i}" ${host ? '' : 'disabled'} title="Vybrat celou skupinu">${name}</button><div class="chips">${ids.map((id) => chip('theme', id, themeById[id].name, !all && s.themes.includes(id))).join('')}</div></div>`).join('')}
      </fieldset>
    </section></div>`;
  if (focus && focus !== '{}') [...app.querySelectorAll('button')].find((b) => JSON.stringify(b.dataset) === focus)?.focus();
  if ($('#share')) {
    $('#share').onclick = async () => {
      const url = inviteUrl(room.code);
      try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Falešná bóje', text: `Pojď lovit, kód lobby je ${room.code}.`, url });
        else {
          await navigator.clipboard.writeText(url);
          toast('Odkaz je zkopírovaný.');
        }
      } catch (e) {
        if (e.name !== 'AbortError') toast(`Pošli kámošům kód ${room.code}.`);
      }
    };
  }
  if (!host) return;
  if ($('#bot')) $('#bot').onclick = () => room.act({ t: 'bot' });
  $('#start').onclick = () => room.act({ t: 'start' });
  app.querySelectorAll('[data-drop]').forEach((b) => { b.onclick = () => room.act({ t: 'drop', id: b.dataset.drop }); });
  app.querySelectorAll('[data-rounds]').forEach((b) => { b.onclick = () => room.act({ t: 'set', rounds: +b.dataset.rounds }); });
  app.querySelectorAll('[data-time]').forEach((b) => { b.onclick = () => room.act({ t: 'set', time: +b.dataset.time }); });
  $('[data-all]').onclick = () => room.act({ t: 'set', themes: THEMES.map((t) => t.id) });
  app.querySelectorAll('[data-group]').forEach((b) => {
    b.onclick = () => {
      const ids = GROUPS[b.dataset.group][1];
      if (all) return room.act({ t: 'set', themes: ids });
      const rest = s.themes.filter((id) => !ids.includes(id));
      const full = ids.every((id) => s.themes.includes(id));
      if (full && !rest.length) return toast('Aspoň jedno téma musí zůstat.');
      room.act({ t: 'set', themes: full ? rest : [...rest, ...ids] });
    };
  });
  app.querySelectorAll('[data-theme]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.theme;
      // Z výběru „všechna“ začne první klepnutí nový výběr.
      if (all) return room.act({ t: 'set', themes: [id] });
      const on = s.themes.includes(id);
      if (on && s.themes.length === 1) return toast('Aspoň jedno téma musí zůstat.');
      room.act({ t: 'set', themes: on ? s.themes.filter((x) => x !== id) : [...s.themes, id] });
    };
  });
}

const byId = (id) => view.players.find((p) => p.id === id);
const myColor = () => color(byId(view.me)?.color);

function showPlay(before) {
  const theme = themeById[view.question.theme];
  if (go(`play-${view.round}-${view.question.seed}`)) {
    draft = null;
    autoSent = false;
    app.innerHTML = `${topBar(`Lov ${view.round} z ${view.settings.rounds}`)}<div class="play">
      <section class="q"><p class="kick">${theme.name}${view.final ? ', poslední lov za dvojnásobek' : ''}</p><h2>${esc(view.question.name)}</h2><p>${theme.ask}</p><div class="timer"><i></i></div></section>
      <section class="sea"><div class="axis"><span>↑ ${theme.y.label}</span></div><div class="frame"><svg tabindex="0" role="application" aria-label="Mapa. Šipkami posuneš síť."></svg></div><div class="axis"><span></span><span>${theme.x.label} →</span></div></section>
      <section class="panel"></section><section class="score"></section></div>`;
    chart = new Chart($('.frame svg'), theme, view.question.seed);
    chart.redraw = drawMarks;
    bindChart();
  }
  if (before?.phase === 'hunt' && view.phase === 'hunt' && before.round === view.round && view.buoys.length > before.buoys.length) SOUND.buoy();
  if (view.phase === 'reveal' && before?.phase === 'hunt') (view.gains[view.me]?.total ? SOUND.hit : SOUND.miss)();
  chart.svg.classList.toggle('aim', canAim());
  drawMarks();
  drawPanel();
  drawScore();
}

const canAim = () => view?.phase === 'hunt' && !view.real;

function bindChart() {
  const { svg } = chart;
  let down = false;
  const move = (e) => {
    if (!canAim()) return;
    draft = { size: draft?.size ?? 'M', ...chart.point(e) };
    drawDraft();
  };
  svg.onpointerdown = (e) => {
    down = true;
    try { svg.setPointerCapture(e.pointerId); } catch { /* ukazatel už zmizel */ }
    move(e);
  };
  svg.onpointermove = (e) => down && move(e);
  svg.onpointerup = svg.onpointercancel = () => { down = false; };
  svg.onkeydown = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d || !canAim()) return;
    e.preventDefault();
    const step = e.shiftKey ? 50 : 10;
    const c = (v) => Math.min(1000, Math.max(0, v));
    draft = draft ? { ...draft, x: c(draft.x + d[0] * step), y: c(draft.y + d[1] * step) } : { x: 500, y: 500, size: 'M' };
    drawDraft();
  };
}

function drawDraft() {
  chart.aim(canAim() ? draft : null, myColor());
  const read = $('.read');
  if (!read) return;
  const t = chart.theme;
  if (draft) {
    const { r } = SIZES[draft.size];
    read.innerHTML = `${t.x.label}: <b>${rangeText(t.x, draft.x, r)}</b><br>${t.y.label}: <b>${rangeText(t.y, draft.y, r)}</b>`;
  } else {
    read.textContent = 'Klepni do mapy, kam chceš hodit síť.';
  }
  app.querySelectorAll('.sizes button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.size === (draft?.size ?? 'M')));
  app.querySelectorAll('.acts .btn').forEach((b) => { b.disabled = !draft || b.dataset.off === '1'; });
}

function drawMarks() {
  if (!view || !chart || !view.question) return;
  let s = '';
  const me = byId(view.me);
  if (view.phase === 'hunt') {
    for (const b of view.buoys) {
      const p = byId(b.id);
      if (p) s += chart.buoy({ ...b, col: color(p.color), label: initials(p.name), key: b.id });
    }
    if (view.fake) s += chart.buoy({ ...view.fake, col: myColor(), label: initials(me.name), style: 'fake', tag: 'falešná', key: 'myfake' });
    if (view.real) s += chart.buoy({ ...view.real, col: myColor(), label: initials(me.name), style: 'mine', key: 'myreal' });
  } else {
    const nets = view.nets.map((n) => ({ ...n, p: byId(n.id), hit: view.gains[n.id]?.hit })).filter((n) => n.p).sort((a, b) => a.hit - b.hit);
    for (const n of nets) if (n.fake) s += chart.buoy({ ...n.fake, col: color(n.p.color), label: initials(n.p.name), style: 'fake', tag: 'falešná' });
    for (const n of nets) if (n.real) s += chart.buoy({ ...n.real, col: color(n.p.color), label: initials(n.p.name), style: n.hit ? 'hit' : 'miss' });
    s += chart.target(view.answer, chart.risen !== true);
    chart.risen = true;
  }
  chart.marks.innerHTML = s;
  drawDraft();
}

function drawPanel() {
  const el = $('.panel');
  if (view.phase === 'reveal') {
    const t = chart.theme;
    const g = view.gains[view.me];
    const nxt = view.final ? 'Výsledky' : 'Další lov';
    const text = !g ? 'Přidáváš se od příštího lovu.' : g.total ? `Máš ${points(g.total)}.` : view.real ? 'Tentokrát vedle.' : 'Síť zůstala na palubě.';
    el.innerHTML = `<p class="answer">${text}</p><p class="read">${t.x.label}: <b>${esc(t.x.fmt(view.answer.vx))}</b><br>${t.y.label}: <b>${esc(t.y.fmt(view.answer.vy))}</b></p>${room.host ? `<button class="btn main" id="next">${nxt}</button>` : ''}`;
    if ($('#next')) $('#next').onclick = () => room.act({ t: 'skip' });
    return;
  }
  if (view.real) {
    el.innerHTML = `<p class="answer">Zakotveno</p><p>${view.fake ? 'Ostatní vidí jen tvou falešnou bóji.' : 'Ostatní vidí, kde kotvíš.'} Čeká se na zbytek posádky.</p>`;
    return;
  }
  const canFake = !view.fake && view.fakes > 0;
  el.innerHTML = `<p class="read" aria-live="off"></p>
    <div class="sizes" role="group" aria-label="Velikost sítě">${Object.entries(SIZES).map(([k, z]) => `<button data-size="${k}"><b>${z.name}</b>${z.points * (view.final ? 2 : 1)} bodů</button>`).join('')}</div>
    <div class="acts"><button class="btn main" id="real">${view.fake ? 'Zakotvit potají' : 'Zakotvit síť'}</button>
    <button class="btn fake" id="fake" data-off="${canFake ? 0 : 1}">${view.fake ? 'Falešná už plave' : `Falešná bóje (máš ${view.fakes})`}</button></div>
    ${view.fake ? '<p class="note">Ostatní vidí jen falešnou bóji. Vyber místo pro pravou síť.</p>' : ''}`;
  el.querySelectorAll('[data-size]').forEach((b) => {
    b.onclick = () => {
      draft = { x: 500, y: 500, ...draft, size: b.dataset.size };
      drawDraft();
    };
  });
  $('#real').onclick = () => send(false);
  $('#fake').onclick = () => send(true);
  drawDraft();
}

function send(fake) {
  if (!draft || !canAim()) return;
  room.act({ t: 'place', net: { x: draft.x, y: draft.y, size: draft.size }, fake });
  SOUND.lock();
  if (fake) {
    draft = null;
    drawDraft();
  }
}

function drawScore() {
  const reveal = view.phase === 'reveal';
  const out = new Set(reveal ? [] : view.buoys.map((b) => b.id));
  if (!reveal && (view.real || view.fake)) out.add(view.me);
  const rows = [...view.players].sort((a, b) => b.score - a.score).map((p) => {
    const g = reveal ? view.gains[p.id] : null;
    const why = g ? [
      g.net && `úlovek ${g.net}`, g.first && `první ${g.first}`, g.followed && `následovníci ${g.followed}`, g.lured && `oblafnutí ${g.lured}`,
    ].filter(Boolean).join(', ') : '';
    const st = !p.online ? 'odpojen' : reveal ? '' : out.has(p.id) ? 'bóje venku' : 'přemýšlí';
    return `<li class="${p.online ? '' : 'off'}">${dot(p)}<span class="nm">${esc(p.name)}${why ? `<span class="why">${why}</span>` : ''}</span>${st ? `<span class="st">${st}</span>` : ''}${g?.total ? `<span class="gain">+${g.total}</span>` : ''}<span class="pt">${p.score}</span></li>`;
  });
  $('.score').innerHTML = `<ul class="crew">${rows.join('')}</ul>`;
}

function showEnd(before) {
  go('end');
  const rank = [...view.players].sort((a, b) => b.score - a.score);
  const top = rank.filter((p) => p.score === rank[0].score);
  const best = (k) => {
    const max = Math.max(...rank.map((p) => p[k]));
    return max > 0 ? rank.filter((p) => p[k] === max) : [];
  };
  const names = (l) => l.map((p) => esc(p.name)).join(' a ');
  const shot = best('hits'), liar = best('victims');
  const plural = (n, a, b, c) => `${n} ${n === 1 ? a : n < 5 ? b : c}`;
  app.innerHTML = `${topBar('Konec plavby')}<div class="end">
    <h1>${top.length > 1 ? `Remíza: ${names(top)}` : top[0].id === view.me ? 'Vyhráváš!' : `Vyhrává ${names(top)}`}</h1>
    ${shot.length ? `<p>Nejlepší odhad: <b>${names(shot)}</b>, ${plural(shot[0].hits, 'úlovek', 'úlovky', 'úlovků')} z ${view.settings.rounds} lovů.</p>` : ''}
    ${liar.length ? `<p>Největší podvodník: <b>${names(liar)}</b>, ${plural(liar[0].victims, 'oblafnutý soupeř', 'oblafnutí soupeři', 'oblafnutých soupeřů')}.</p>` : ''}
    <ul class="crew">${rank.map((p) => `<li>${dot(p)}<span class="nm">${esc(p.name)}</span><span class="pt">${p.score}</span></li>`).join('')}</ul>
    <div class="row">${room.host ? '<button class="btn main" id="again">Hrát znovu</button><button class="btn" id="lobby">Zpět do lobby</button>' : '<p class="note">Odvetu spustí hostitel.</p>'}</div></div>`;
  if (before?.phase !== 'end' && top.some((p) => p.id === view.me)) SOUND.hit();
  if (!room.host) return;
  $('#again').onclick = () => room.act({ t: 'start' });
  $('#lobby').onclick = () => room.act({ t: 'lobby' });
}

// ---- hodiny ----
let lastBeep = 0;
setInterval(() => {
  const bar = $('.timer');
  if (!view || !bar || (view.phase !== 'hunt' && view.phase !== 'reveal')) return;
  const left = Math.max(0, endsAt - performance.now());
  const total = view.phase === 'reveal' ? REVEAL_MS : view.settings.time * 1000;
  bar.firstChild.style.transform = `scaleX(${Math.min(1, left / total)})`;
  const low = view.phase === 'hunt' && left < 8000;
  bar.classList.toggle('low', low);
  const sec = Math.ceil(left / 1000);
  if (low && canAim() && sec > 0 && sec <= 5 && sec !== lastBeep) SOUND.low();
  lastBeep = sec;
  // Rozmyšlená síť se na poslední chvíli zakotví sama.
  if (view.phase === 'hunt' && left === 0 && !autoSent) {
    autoSent = true;
    send(false);
  }
}, 100);

showHome();
