// Spojení prohlížečů napřímo (WebRTC). Hostitel počítá hru, ostatní posílají tahy.
import { Peer } from 'peerjs';

// Zvedni číslo, když se změní témata nebo zprávy, ať se nepotkají různé verze hry.
const PREFIX = 'falesna-boje-2-';
const ALPHABET = 'ABCDEFGHJKLMNPRSTUVXYZ';
const PING_MS = 2500;
const DEAD_MS = 10000;

// Vlastní signální server: ?peer=host:port (hodí se na testování i na vlastní provoz).
function options() {
  const custom = new URLSearchParams(location.search).get('peer');
  if (!custom) return {};
  const [host, port] = custom.split(':');
  return { host, port: Number(port) || 443, path: '/', secure: !port || port === '443' };
}

export const normalizeCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const randomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => ALPHABET[n % ALPHABET.length]).join('');

// handlers: onMessage(conn, msg), onLeave(conn)
export function host(handlers) {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const open = () => {
      const code = randomCode();
      const peer = new Peer(PREFIX + code, options());
      const conns = new Set();
      let live = false;
      peer.on('open', () => {
        if (live) return;
        live = true;
        const timer = setInterval(() => {
          for (const c of conns) {
            if (Date.now() - c.seen > DEAD_MS) drop(c);
            else if (c.open) c.send({ t: 'ping' });
          }
        }, PING_MS);
        resolve({
          code,
          send: (c, m) => c.open && c.send(m),
          drop: (c) => drop(c),
          close: () => { clearInterval(timer); peer.destroy(); },
        });
      });
      const drop = (c) => {
        if (!conns.delete(c)) return;
        handlers.onLeave(c);
        // Krátká prodleva, ať ještě odejde poslední zpráva.
        setTimeout(() => c.close(), 300);
      };
      peer.on('connection', (c) => {
        c.seen = Date.now();
        conns.add(c);
        c.on('data', (m) => {
          c.seen = Date.now();
          if (m && typeof m === 'object' && m.t !== 'pong') handlers.onMessage(c, m);
        });
        c.on('close', () => drop(c));
        c.on('error', () => drop(c));
      });
      // Výpadek signálního serveru neruší běžící hru, jen by se nikdo nový nepřipojil.
      peer.on('disconnected', () => {
        if (live) setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 2000);
      });
      peer.on('error', (e) => {
        if (live) return;
        peer.destroy();
        if (e.type === 'unavailable-id' && ++tries < 5) open();
        else reject(e);
      });
    };
    open();
  });
}

// handlers: onMessage(msg), onStatus('online' | 'retry' | 'lost' | 'missing' | 'failed')
export function join(code, hello, handlers) {
  let peer;
  let conn;
  let closed = false;
  let everOnline = false;
  let attempts = 0;
  let seen = 0;
  let watchdog;

  const retry = (reason) => {
    if (closed) return;
    clearTimeout(watchdog);
    peer?.destroy();
    peer = conn = null;
    if (!everOnline && (reason === 'missing' || attempts >= 2)) return finish(reason === 'missing' ? 'missing' : 'failed');
    if (attempts >= 8) return finish('lost');
    attempts++;
    if (everOnline) handlers.onStatus('retry');
    setTimeout(connect, 1500);
  };
  const finish = (status) => {
    closed = true;
    clearInterval(alive);
    peer?.destroy();
    if (status) handlers.onStatus(status);
  };
  const connect = () => {
    if (closed) return;
    const p = new Peer(options());
    peer = p;
    const mine = (fn) => (...a) => { if (peer === p) fn(...a); };
    watchdog = setTimeout(mine(() => retry('timeout')), 15000);
    p.on('open', mine(() => {
      if (conn) return;
      conn = p.connect(PREFIX + code, { reliable: true });
      conn.on('open', mine(() => {
        clearTimeout(watchdog);
        seen = Date.now();
        attempts = 0;
        everOnline = true;
        handlers.onStatus('online');
        conn.send({ t: 'join', ...hello });
      }));
      conn.on('data', mine((m) => {
        seen = Date.now();
        if (m?.t === 'ping') conn.send({ t: 'pong' });
        else if (m?.t === 'bye') finish(null), handlers.onMessage(m);
        else handlers.onMessage(m);
      }));
      conn.on('close', mine(() => retry('closed')));
    }));
    p.on('error', mine((e) => {
      // Po navázání spojení už signální server k ničemu nepotřebujeme.
      if (conn?.open) return;
      retry(e.type === 'peer-unavailable' ? 'missing' : 'error');
    }));
  };
  const alive = setInterval(() => {
    if (conn?.open && Date.now() - seen > DEAD_MS) retry('silent');
  }, 2000);
  connect();
  return { send: (m) => conn?.open && conn.send(m), close: () => finish(null) };
}
