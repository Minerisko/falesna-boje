// Pravidla hry. Běží jen u hostitele, bez vazby na síť a obrazovku.
import { THEMES, themeById, toPos } from './facts.js';

export const SIZES = {
  S: { r: 80, points: 100, name: 'Malá' },
  M: { r: 150, points: 60, name: 'Střední' },
  L: { r: 240, points: 30, name: 'Velká' },
};
export const FIRST_BONUS = 20; // první, kdo zakotvil a chytil
export const FOLLOW_BONUS = 20; // za každého, kdo chytil v tvé stopě
export const LURE_BONUS = 40; // za každého, koho falešná bóje svedla vedle
export const FOLLOW_RADIUS = 200; // jak blízko bóji musí být, kdo na ni skočil
export const MAX_PLAYERS = 8;
export const REVEAL_MS = 14000;
export const ROUND_CHOICES = [5, 8, 12];
export const TIME_CHOICES = [30, 45, 60];
const GRACE_MS = 700; // rezerva na síť, klient posílá síť na poslední chvíli

const BOT_NAMES = ['Kapr Karel', 'Sumec Saša', 'Štika Šárka', 'Úhoř Ugo', 'Candát Cyril', 'Raková', 'Mihule Míla'];

export const fakesFor = (rounds) => Math.max(2, Math.round(rounds / 3));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function cleanName(raw) {
  // eslint-disable-next-line no-control-regex
  const n = String(raw ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
  return [...n].slice(0, 14).join('') || 'Rybář';
}

export function cleanNet(n) {
  if (!n || !Object.hasOwn(SIZES, n.size) || !Number.isFinite(n.x) || !Number.isFinite(n.y)) return null;
  const c = (v) => Math.min(1000, Math.max(0, v));
  return { x: c(n.x), y: c(n.y), size: n.size };
}

// Vyhodnotí jedno kolo. entries: [{id, real, fake}], sítě mají i čas `at`.
export function scoreRound(entries, target, mult = 1) {
  const gains = Object.fromEntries(entries.map((e) => [e.id, { net: 0, first: 0, followed: 0, lured: 0, hit: false, victims: 0, total: 0 }]));
  const hit = (n) => !!n && dist(n, target) <= SIZES[n.size].r;
  const catchers = entries.filter((e) => hit(e.real)).sort((a, b) => a.real.at - b.real.at);
  for (const e of catchers) {
    gains[e.id].hit = true;
    gains[e.id].net = SIZES[e.real.size].points;
  }
  if (catchers.length && entries.length > 1) gains[catchers[0].id].first = FIRST_BONUS;
  for (const a of entries) {
    const shown = a.fake ?? a.real; // ostatní vidí vždy jen první bóji
    if (!shown) continue;
    for (const b of entries) {
      if (a === b || !b.real || b.real.at <= shown.at || dist(b.real, shown) > FOLLOW_RADIUS) continue;
      if (a.fake && !gains[b.id].hit) {
        gains[a.id].lured += LURE_BONUS;
        gains[a.id].victims += 1;
      }
      if (!a.fake && gains[a.id].hit && gains[b.id].hit) gains[a.id].followed += FOLLOW_BONUS;
    }
  }
  for (const g of Object.values(gains)) {
    for (const k of ['net', 'first', 'followed', 'lured']) g[k] *= mult;
    g.total = g.net + g.first + g.followed + g.lured;
  }
  return gains;
}

export class Game {
  constructor({ rng = Math.random, now = Date.now } = {}) {
    this.rng = rng;
    this.now = now;
    this.players = [];
    this.phase = 'lobby';
    this.settings = { rounds: 8, time: 45, themes: THEMES.map((t) => t.id) };
    this.used = new Set();
    this.round = 0;
    this.nextId = 1;
  }

  // ---- hráči ----
  add({ name, token, bot = false, host = false }) {
    const back = token && this.players.find((p) => p.token === token);
    if (back) {
      back.online = true;
      return back;
    }
    if (this.players.length >= MAX_PLAYERS) return null;
    let color = 0;
    while (this.players.some((p) => p.color === color)) color++;
    let clean = cleanName(name);
    for (let i = 2; this.players.some((p) => p.name === clean); i++) clean = `${[...cleanName(name)].slice(0, 11).join('')} ${i}`;
    const p = {
      id: `p${this.nextId++}`, token, name: clean, color, bot, host, online: true,
      score: 0, fakes: fakesFor(this.settings.rounds), hits: 0, victims: 0, real: null, fake: null, skill: 60 + this.rng() * 170,
    };
    this.players.push(p);
    if (this.phase === 'hunt' && bot) this.planBot(p);
    return p;
  }

  addBot() {
    const free = BOT_NAMES.filter((n) => !this.players.some((p) => p.name === n));
    return this.add({ name: free[Math.floor(this.rng() * free.length)] ?? 'Bot', bot: true });
  }

  remove(id) {
    this.players = this.players.filter((p) => p.id !== id || p.host);
  }

  setOnline(id, online) {
    const p = this.players.find((q) => q.id === id);
    if (p) p.online = online;
  }

  configure({ rounds, time, themes } = {}) {
    if (this.phase !== 'lobby') return;
    if (ROUND_CHOICES.includes(rounds)) this.settings.rounds = rounds;
    if (TIME_CHOICES.includes(time)) this.settings.time = time;
    if (Array.isArray(themes)) {
      const ok = THEMES.map((t) => t.id).filter((id) => themes.includes(id));
      if (ok.length) this.settings.themes = ok;
    }
  }

  // ---- průběh ----
  start() {
    if (this.phase !== 'lobby' && this.phase !== 'end') return;
    this.round = 0;
    this.lastTheme = null;
    this.bag = [];
    for (const p of this.players) Object.assign(p, { score: 0, hits: 0, victims: 0, fakes: fakesFor(this.settings.rounds) });
    this.nextRound();
  }

  toLobby() {
    this.phase = 'lobby';
    this.players = this.players.filter((p) => p.online);
  }

  pick() {
    if (!this.bag.length) {
      this.bag = [...this.settings.themes];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      if (this.bag.length > 1 && this.bag.at(-1) === this.lastTheme) this.bag.reverse();
    }
    const theme = themeById[this.bag.pop()];
    this.lastTheme = theme.id;
    let free = theme.items.filter((i) => !this.used.has(`${theme.id}/${i[0]}`));
    if (!free.length) {
      for (const i of theme.items) this.used.delete(`${theme.id}/${i[0]}`);
      free = theme.items;
    }
    const item = free[Math.floor(this.rng() * free.length)];
    this.used.add(`${theme.id}/${item[0]}`);
    return { theme, item };
  }

  nextRound() {
    if (this.round >= this.settings.rounds) {
      this.phase = 'end';
      return;
    }
    this.round++;
    this.phase = 'hunt';
    const { theme, item } = this.pick();
    this.question = { theme: theme.id, name: item[0], seed: Math.floor(this.rng() * 1e9) };
    this.answer = { vx: item[1], vy: item[2], x: toPos(theme.x, item[1]), y: toPos(theme.y, item[2]) };
    this.deadline = this.now() + this.settings.time * 1000;
    for (const p of this.players) {
      p.real = p.fake = null;
      if (p.bot) this.planBot(p);
    }
  }

  get final() {
    return this.round === this.settings.rounds;
  }

  place(id, raw, isFake) {
    const p = this.players.find((q) => q.id === id);
    const net = cleanNet(raw);
    if (!p || !net || this.phase !== 'hunt' || p.real) return false;
    if (this.now() > this.deadline + GRACE_MS) return false;
    net.at = this.now() + this.seq();
    if (isFake) {
      if (p.fake || p.fakes < 1) return false;
      p.fake = net;
      p.fakes--;
    } else {
      p.real = net;
    }
    return true;
  }

  // Dvě sítě ve stejné milisekundě musí mít pořadí.
  seq() {
    this.tickNo = ((this.tickNo ?? 0) + 1) % 1000;
    return this.tickNo / 1000;
  }

  // Volá se pravidelně. Vrací true, když se něco změnilo.
  tick() {
    const t = this.now();
    if (this.phase === 'hunt') {
      let changed = false;
      for (const p of this.players) if (p.bot && this.playBot(p, t)) changed = true;
      const active = this.players.filter((p) => p.online);
      if (t > this.deadline + GRACE_MS || (active.length && active.every((p) => p.real))) {
        this.reveal();
        return true;
      }
      return changed;
    }
    if (this.phase === 'reveal' && t > this.deadline) {
      this.nextRound();
      return true;
    }
    return false;
  }

  reveal() {
    this.phase = 'reveal';
    this.deadline = this.now() + REVEAL_MS;
    this.gains = scoreRound(this.players, this.answer, this.final ? 2 : 1);
    for (const p of this.players) {
      const g = this.gains[p.id];
      p.score += g.total;
      p.hits += g.hit ? 1 : 0;
      p.victims += g.victims;
    }
  }

  skip() {
    if (this.phase === 'reveal') this.nextRound();
  }

  // ---- boti ----
  gauss() {
    return Math.sqrt(-2 * Math.log(1 - this.rng())) * Math.cos(2 * Math.PI * this.rng());
  }

  planBot(p) {
    const T = this.settings.time * 1000;
    const start = this.deadline - T;
    const bluff = p.fakes > 0 && this.rng() < 0.3;
    const at = start + T * (0.2 + this.rng() * 0.45);
    p.plan = { fakeAt: bluff ? at : null, realAt: bluff ? at + T * (0.08 + this.rng() * 0.2) : at, sd: p.skill * (0.5 + this.rng()) };
  }

  playBot(p, t) {
    if (!p.plan || p.real) return false;
    if (p.plan.fakeAt && t >= p.plan.fakeAt) {
      p.plan.fakeAt = null;
      const spot = () => ({ x: 120 + this.rng() * 760, y: 120 + this.rng() * 760 });
      let s = spot();
      for (let i = 0; i < 20 && dist(s, this.answer) < 350; i++) s = spot();
      return this.place(p.id, { ...s, size: this.rng() < 0.5 ? 'S' : 'M' }, true);
    }
    if (t < p.plan.realAt) return false;
    const { sd } = p.plan;
    let x = this.answer.x + this.gauss() * sd;
    let y = this.answer.y + this.gauss() * sd;
    // Nejistý bot se rád sveze s cizí bójí, i s falešnou.
    const seen = this.players.filter((q) => q !== p).map((q) => q.fake ?? q.real).filter(Boolean);
    if (seen.length && sd > 140 && this.rng() < 0.5) {
      const b = seen[Math.floor(this.rng() * seen.length)];
      x = b.x + this.gauss() * 50;
      y = b.y + this.gauss() * 50;
    }
    return this.place(p.id, { x, y, size: sd < 75 ? 'S' : sd < 150 ? 'M' : 'L' }, false);
  }

  // ---- co smí vidět konkrétní hráč ----
  view(id) {
    const me = this.players.find((p) => p.id === id);
    const v = {
      phase: this.phase,
      me: id,
      settings: this.settings,
      round: this.round,
      players: this.players.map(({ id: pid, name, color, bot, host, online, score, hits, victims }) => ({ id: pid, name, color, bot, host, online, score, hits, victims })),
    };
    if (this.phase === 'hunt' || this.phase === 'reveal') {
      v.question = this.question;
      v.final = this.final;
      v.left = Math.max(0, this.deadline - this.now());
      v.fakes = me?.fakes ?? 0;
      v.real = me?.real ?? null;
      v.fake = me?.fake ?? null;
    }
    if (this.phase === 'hunt') {
      // Bez příznaku, jestli je bóje falešná.
      v.buoys = this.players.filter((p) => p.id !== id).flatMap((p) => {
        const n = p.fake ?? p.real;
        return n ? [{ id: p.id, x: n.x, y: n.y, size: n.size }] : [];
      });
    }
    if (this.phase === 'reveal') {
      v.answer = this.answer;
      v.gains = this.gains;
      v.nets = this.players.map((p) => ({ id: p.id, real: p.real, fake: p.fake }));
    }
    return v;
  }
}
