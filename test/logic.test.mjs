import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, GROUPS, toPos, toValue } from '../src/facts.js';
import { Game, scoreRound, cleanNet, cleanName, SIZES } from '../src/logic.js';

const net = (x, y, size, at) => ({ x, y, size, at });
const T = { x: 500, y: 500 };

test('všechna fakta leží uvnitř mapy a nejsou dvakrát', () => {
  for (const t of THEMES) {
    assert.equal(new Set(t.items.map((i) => i[0])).size, t.items.length, t.id);
    for (const [name, x, y] of t.items) {
      for (const [axis, v] of [[t.x, x], [t.y, y]]) {
        const p = toPos(axis, v);
        assert.ok(p >= 10 && p <= 990, `${t.id}: ${name} ${v} → ${p}`);
        assert.ok(Math.abs(toValue(axis, p) - v) < 1e-6 * Math.max(1, Math.abs(v)));
        assert.ok(axis.fmt(v).length < 16);
      }
    }
  }
});

test('každé téma je právě v jedné skupině', () => {
  assert.deepEqual(GROUPS.flatMap((g) => g[1]).sort(), THEMES.map((t) => t.id).sort());
});

test('menší síť dává víc a první úlovek má bonus', () => {
  const g = scoreRound([
    { id: 'a', real: net(900, 900, 'S', 1) },
    { id: 'b', real: net(500, 550, 'S', 3) },
    { id: 'c', real: net(700, 500, 'L', 2) },
  ], T);
  assert.equal(g.a.total, 0);
  assert.equal(g.b.total, 100);
  assert.equal(g.c.total, 30 + 20);
});

test('falešná bóje boduje jen za toho, kdo na ni skočil později a minul', () => {
  const g = scoreRound([
    { id: 'a', fake: net(100, 100, 'S', 5), real: net(500, 500, 'S', 9) },
    { id: 'b', real: net(150, 100, 'S', 6) },
    { id: 'c', real: net(120, 100, 'S', 4) },
  ], T);
  assert.equal(g.a.lured, 40);
  assert.equal(g.a.victims, 1);
  assert.equal(g.a.total, 160);
});

test('kdo chytí v cizí stopě, přidá body tomu prvnímu', () => {
  const g = scoreRound([{ id: 'a', real: net(500, 500, 'S', 1) }, { id: 'b', real: net(510, 500, 'S', 2) }], T, 2);
  assert.equal(g.a.total, (100 + 20 + 20) * 2);
  assert.equal(g.b.total, 200);
});

test('soupeř nepozná falešnou bóji ani odpověď', () => {
  const game = new Game();
  const a = game.add({ name: 'A', token: 'a', host: true });
  const b = game.add({ name: 'B', token: 'b' });
  game.start();
  assert.ok(game.place(a.id, net(10, 10, 'S'), true));
  assert.ok(game.place(a.id, net(600, 600, 'M'), false));
  const v = game.view(b.id);
  assert.deepEqual(v.buoys, [{ id: a.id, x: 10, y: 10, size: 'S' }]);
  assert.equal(v.answer, undefined);
  assert.ok(!JSON.stringify(v).includes('600'));
  assert.ok(!JSON.stringify(v.players).includes('fake'));
});

test('nesmyslné tahy a jména se odmítnou', () => {
  for (const bad of [null, {}, { x: NaN, y: 1, size: 'S' }, { x: 1, y: 1, size: 'toString' }, { x: '1', y: 1, size: 'S' }]) assert.equal(cleanNet(bad), null);
  assert.deepEqual(cleanNet({ x: -5, y: 5000, size: 'L', at: 1 }), { x: 0, y: 1000, size: 'L' });
  assert.equal(cleanName('  '), 'Rybář');
  assert.equal(cleanName('x'.repeat(50)).length, 14);
});

test('celá hra s boty doběhne, otázky se neopakují a návrat drží body', () => {
  let t = 0;
  const game = new Game({ now: () => t });
  const me = game.add({ name: 'Já', token: 't', host: true });
  for (let i = 0; i < 10; i++) game.addBot();
  assert.equal(game.players.length, 8);
  game.configure({ rounds: 12, time: 30 });
  game.start();
  const seen = new Set();
  let reveals = 0;
  while (game.phase !== 'end' && t < 1e7) {
    if (game.phase === 'hunt') seen.add(game.question.theme + game.question.name);
    if (game.phase === 'hunt' && !me.real) game.place(me.id, net(game.answer.x, game.answer.y, 'S'), false);
    t += 250;
    const before = game.phase;
    game.tick();
    if (before === 'hunt' && game.phase === 'reveal') reveals++;
  }
  assert.equal(reveals, 12);
  assert.equal(seen.size, 12);
  assert.equal(me.hits, 12);
  assert.ok(me.score >= 13 * (SIZES.S.points + 20));
  assert.equal(game.add({ name: 'Já', token: 't' }), me);
});
