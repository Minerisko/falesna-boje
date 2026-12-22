// Kreslení námořní mapy. Logické souřadnice 0–1000, osa Y roste nahoru.
import { toPos, toValue } from './facts.js';
import { SIZES } from './logic.js';

export const COLORS = ['#c4262e', '#17694a', '#6a35a8', '#b85a00', '#1f5fbf', '#8a1550', '#4d4a3a', '#00707a'];
export const color = (i) => COLORS[i] ?? COLORS[0];
// Vlasová mezera za ď a ť: háček v písmu Barlow by jinak překryl mezeru.
export const esc = (s) => String(s).replace(/([ďť]) /g, '$1\u200a\u200a ').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const initials = (name) => {
  const w = String(name).trim().split(/\s+/);
  return (w.length > 1 ? [...w[0]][0] + [...w[1]][0] : [...w[0]].slice(0, 2).join('')).toUpperCase();
};

function random(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Vrstevnice hloubek jsou jen ozdoba, s odpovědí nesouvisí.
function contours(seed) {
  const rnd = random(seed);
  let out = '';
  for (let k = 0; k < 4; k++) {
    const cx = rnd() * 1000, cy = rnd() * 1000, base = 130 + rnd() * 170;
    const wob = Array.from({ length: 3 }, () => [rnd() * 0.22, rnd() * 6.28]);
    for (let ring = 0; ring < 3; ring++) {
      const pts = [];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = base * (1 - ring * 0.27) * (1 + wob.reduce((s, [m, ph], n) => s + m * Math.sin(a * (n + 2) + ph), 0));
        pts.push(`${(cx + Math.cos(a) * r).toFixed(0)},${(cy + Math.sin(a) * r).toFixed(0)}`);
      }
      out += `<polygon points="${pts.join(' ')}" fill="#b5d8e5" fill-opacity=".38" stroke="#6fa9bf" stroke-opacity=".5" vector-effect="non-scaling-stroke"/>`;
    }
  }
  return out;
}

function compass() {
  let s = '';
  for (let i = 0; i < 72; i++) s += `<path d="M0-${i % 6 ? 178 : 166}V-190" transform="rotate(${i * 5})"/>`;
  for (let i = 0; i < 4; i++) s += `<path d="M0-160 16-16H-16Z" transform="rotate(${i * 90})"/>`;
  return `<g transform="translate(790 210)" fill="none" stroke="#a81c62" stroke-opacity=".28" stroke-width="2"><circle r="190"/><circle r="120"/>${s}</g>`;
}

export function rangeText(axis, p, r) {
  const lo = axis.fmt(toValue(axis, Math.max(0, p - r)));
  const hi = axis.fmt(toValue(axis, Math.min(1000, p + r)));
  return lo === hi ? lo : `${lo} až ${hi}`;
}

export class Chart {
  constructor(svg, theme, seed) {
    this.svg = svg;
    this.theme = theme;
    svg.setAttribute('viewBox', '0 0 1000 1000');
    svg.innerHTML = `<g>${contours(seed)}${compass()}</g><g class="grid"></g><g class="ticks"></g><g class="marks"></g><g class="aimer"></g>`;
    [, this.grid, this.ticks, this.marks, this.aimer] = svg.children;
    this.items = '';
    this.seen = new Set();
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(svg);
    this.layout();
  }

  destroy() { this.ro.disconnect(); }

  // u = kolik jednotek mapy je jeden pixel, aby text a bóje měly všude stejnou velikost
  layout() {
    const w = this.svg.clientWidth || 500;
    this.u = 1000 / w;
    const { x, y } = this.theme;
    const fs = 15 * this.u, sw = 4 * this.u;
    let g = '', t = '';
    // Na úzké mapě popisky osy X proředíme.
    const widest = Math.max(...x.ticks.map((v) => x.fmt(v).length)) * 7.5 + 12;
    const step = Math.ceil((x.ticks.length * widest) / w);
    x.ticks.forEach((v, i) => {
      const p = toPos(x, v);
      g += `<line x1="${p}" x2="${p}" y1="0" y2="1000"/>`;
      if (i % step === 0) t += `<text class="tick" x="${p}" y="${1000 - 7 * this.u}" text-anchor="${p < 30 ? 'start' : p > 970 ? 'end' : 'middle'}" font-size="${fs}" stroke-width="${sw}">${x.fmt(v)}</text>`;
    });
    y.ticks.forEach((v) => {
      const p = 1000 - toPos(y, v);
      g += `<line x1="0" x2="1000" y1="${p}" y2="${p}"/>`;
      t += `<text class="tick" x="${6 * this.u}" y="${p - 4 * this.u}" font-size="${fs}" stroke-width="${sw}">${y.fmt(v)}</text>`;
    });
    this.grid.innerHTML = g;
    this.ticks.innerHTML = t;
    this.redraw?.();
  }

  point(ev) {
    const b = this.svg.getBoundingClientRect();
    const c = (v) => Math.min(1000, Math.max(0, v));
    return { x: c(((ev.clientX - b.left) / b.width) * 1000), y: c(1000 - ((ev.clientY - b.top) / b.height) * 1000) };
  }

  buoy({ x, y, size, col, label, style = 'plain', tag = '', key = '' }) {
    const u = this.u, r = SIZES[size].r, Y = 1000 - y;
    const fresh = key && !this.seen.has(key);
    if (key) this.seen.add(key);
    const look = {
      plain: `fill="${col}" fill-opacity=".1" stroke="${col}" stroke-width="2"`,
      mine: `fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="3.5"`,
      hit: `fill="${col}" fill-opacity=".22" stroke="${col}" stroke-width="3.5"`,
      miss: `fill="none" stroke="${col}" stroke-opacity=".55" stroke-width="1.5"`,
      fake: `fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="3 6"`,
    }[style];
    const hollow = style === 'fake';
    const txt = tag ? `<text class="val" x="${x}" y="${Y + (Y > 940 ? -18 : 27) * u}" text-anchor="${x < 60 ? 'start' : x > 940 ? 'end' : 'middle'}" font-size="${14 * u}" stroke-width="${4 * u}" style="fill:${col}">${esc(tag)}</text>` : '';
    return `<g class="${fresh ? 'drop' : ''}"><circle class="net" cx="${x}" cy="${Y}" r="${r}" ${look}/>
      <circle cx="${x}" cy="${Y}" r="${13 * u}" fill="${hollow ? '#fbf5e1' : col}" stroke="${hollow ? col : '#fbf5e1'}" stroke-width="${2 * u}"/>
      <text x="${x}" y="${Y + 5 * u}" text-anchor="middle" font-size="${14 * u}" font-weight="700" fill="${hollow ? col : '#fff'}">${esc(label)}</text>${txt}</g>`;
  }

  aim(d, col) {
    if (!d) { this.aimer.innerHTML = ''; return; }
    const u = this.u, Y = 1000 - d.y, r = SIZES[d.size].r;
    this.aimer.innerHTML = `<g stroke="${col}" fill="none"><path d="M${d.x} 0V1000M0 ${Y}H1000" stroke-opacity=".45" stroke-width="${u}" stroke-dasharray="${5 * u} ${5 * u}"/>
      <circle cx="${d.x}" cy="${Y}" r="${r}" fill="${col}" fill-opacity=".14" stroke-width="${3 * u}" stroke-dasharray="${10 * u} ${5 * u}"/>
      <circle cx="${d.x}" cy="${Y}" r="${4 * u}" fill="${col}"/></g>`;
  }

  target(a, animate) {
    const u = this.u, Y = 1000 - a.y, { x, y } = this.theme;
    const vx = x.fmt(a.vx), vy = y.fmt(a.vy);
    const flip = a.x > 700, up = Y < 90;
    return `<path d="M${a.x} 1000V${Y}H0" fill="none" stroke="#1c2b3a" stroke-width="${2 * u}" stroke-dasharray="${7 * u} ${4 * u}"/>
      <g class="${animate ? 'rise' : ''}"><g transform="translate(${a.x} ${Y}) scale(${u})">
      <path d="M-20 0C-10-13 8-13 16-2L27-11V11L16 2C8 13-10 13-20 0Z" fill="#1c2b3a" stroke="#fbf5e1" stroke-width="2.5" stroke-linejoin="round"/><circle cx="-10" cy="-2" r="2.2" fill="#fbf5e1"/></g></g>
      <text class="val" x="${a.x + (flip ? -1 : 1) * 14 * u}" y="${Y + (up ? 34 : -20) * u}" text-anchor="${flip ? 'end' : 'start'}" font-size="${20 * u}" stroke-width="${6 * u}">${esc(vx)}, ${esc(vy)}</text>`;
  }
}
