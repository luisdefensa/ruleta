const test = require('node:test'), assert = require('node:assert');
const E = require('../src/engine.js'), H = require('../src/history.js');
const C = s => s.split(' ').map(E.card);
const mk = (stacks, extra = {}) => E.newHand({ players: stacks.map((s, i) => ({ name: 'P' + i, stack: s })), button: 0, sb: 1, bb: 2, ...extra });

test('orden de jugadas', () => {
  const v = s => E.evaluate(C(s));
  const list = ['As Kd 9h 7c 3s 2d 4h', 'As Ad 9h 7c 3s 2d 4h', 'As Ad 9h 9c 3s 2d 4h', 'As Ad Ah 9c 3s 2d 4h',
    'As 2d 3h 4c 5s 9d Jh', 'As Js 8s 4s 2s 9d 3h', 'As Ad Ah 9c 9s 2d 4h', 'As Ad Ah Ac 3s 2d 4h', '5s 6s 7s 8s 9s 2d 4h'];
  list.reduce((prev, s) => { assert.ok(v(s) > prev, s); return v(s); }, -1);
  assert.equal(E.category(v('As 2d 3h 4c 5s 9d Jh')), 4);
});
test('equity: AA contra una mano al azar ronda el 85%', () => {
  const eq = E.equity(C('As Ad'), [], [{ range: 100 }], 20000);
  assert.ok(Math.abs(eq - 0.852) < 0.012, eq);
});
test('percentiles', () => {
  assert.ok(E.percentile(C('As Ad')) < 1);
  assert.ok(E.percentile(C('7s 2d')) > 90);
});
test('ICM conserva la bolsa y favorece a la pila corta', () => {
  const r = E.icm([5000, 3000, 2000], [50, 30, 20]);
  assert.ok(Math.abs(r.reduce((a, b) => a + b) - 100) < 1e-9);
  assert.ok(r[2] > 20 && r[0] < 50);
});
test('heads-up: el botón pone la ciega pequeña y habla primero', () => {
  const h = mk([200, 200]);
  assert.equal(h.sbSeat, 0); assert.equal(h.toAct, 0);
  E.act(h, 'call'); assert.equal(h.toAct, 1);
  E.act(h, 'check'); assert.equal(h.street, 1); assert.equal(h.toAct, 1);
});
test('un all-in corto no reabre la subida', () => {
  const h = mk([200, 200, 200, 15]);
  E.act(h, 'raise', 10);           // P3
  assert.equal(h.toAct, 0);
  const g = mk([200, 200, 13, 200]); // BB con 13
  E.act(g, 'raise', 10); E.act(g, 'fold'); E.act(g, 'fold');
  E.act(g, 'raise', 13);
  assert.equal(g.toAct, 3); assert.equal(E.legal(g).canRaise, false);
});
test('botes secundarios y reparto', () => {
  const deck = () => { const want = C('As Ad Ks Kd Qs Qd 2c 7h 9d 3s 4h'); return want.reverse(); };
  // reparto por orden de asiento: P0 As Qs... se fijan las cartas a mano
  const h = mk([50, 100, 300], { deck: deck() });
  h.players[0].cards = C('As Ad'); h.players[1].cards = C('Ks Kd'); h.players[2].cards = C('Qs Qd');
  h.deck = C('2c 7h 9d 3s 4h').reverse();
  E.act(h, 'raise', 50); E.act(h, 'raise', 300); E.act(h, 'call');
  assert.ok(h.done);
  assert.deepEqual(h.players.map(p => p.stack), [150, 100, 200]);
});
test('partidas al azar: nunca se crean ni se pierden fichas', () => {
  const styles = Object.keys(E.STYLES);
  for (let n = 0; n < 250; n++) {
    const k = 2 + n % 8;
    const h = mk(Array.from({ length: k }, () => 3 + (Math.random() * 300 | 0)), { button: n % k, ante: n % 3 ? 0 : 1 });
    const total = h.players.reduce((s, p) => s + p.stack + p.total, 0) - (h.done ? E.potTotal(h) : 0);
    let guard = 0;
    while (!h.done) {
      const l = E.legal(h), r = Math.random();
      if (r < 0.2 && l.canRaise) E.act(h, 'raise', l.minTo + Math.random() * (l.maxTo - l.minTo));
      else if (r < 0.3) E.act(h, l.canCheck ? 'check' : 'fold');
      else if (r < 0.5) { const [a, to] = E.botAction(h); E.act(h, a, to); }
      else E.act(h, l.canCheck ? 'check' : 'call');
      assert.ok(++guard < 200);
    }
    assert.equal(h.players.reduce((s, p) => s + p.stack, 0), total);
  }
});
test('niveles de ciegas', () => {
  assert.deepEqual(E.parseLevels('10/20, 100/200/25'), [{ sb: 10, bb: 20, ante: 0 }, { sb: 100, bb: 200, ante: 25 }]);
  assert.equal(E.parseLevels('10/20, hola'), null);
  const base = { sb: 10, bb: 20, ante: 0 };
  assert.equal(E.levelAt(base, [], 2).bb, 40);
  assert.equal(E.levelAt(base, E.parseLevels('10/20, 15/30'), 9).bb, 30);
});
test('niveles con distinta duración', () => {
  const l = E.parseLevels('10/20@10, 12/25/3@2.5, 15/30/4');
  assert.deepEqual(l[1], { sb: 12, bb: 25, ante: 3, min: 2.5 });
  assert.deepEqual([0, 9.9, 10, 12.4, 12.5, 15].map(t => E.levelIndex(t, l, 2.5)), [0, 0, 1, 1, 2, 3]);
});
test('niveles que doblan cada cuatro', () => {
  const l = E.doubling(E.parseLevels('100/200/25, 125/250/30, 150/300/35, 175/350/40@7'), 12);
  assert.deepEqual([l[4].bb, l[7].bb, l[8].bb, l[11].ante], [400, 700, 800, 160]);
});
test('chuletas de preflop', () => {
  for (const players of [3, 6]) for (const spot of Object.keys(E.SPOTS[players])) {
    const c = E.chart(players, spot, 10, false);
    assert.equal(Object.keys(c).length, 169);
    assert.notEqual(c.AA, 'fold', spot);
  }
  const btn = E.chart(3, 'btn', 25, false);
  assert.equal(btn.AA, 'raise'); assert.equal(btn['72o'], 'fold'); assert.equal(btn['22'], 'raise');
  assert.ok(Object.values(E.chart(3, 'bbBtn', 15, false)).includes('call'));
  assert.equal(E.chart(3, 'btn', 10, false).AA, 'allin');
});
test('AK va all-in ante una resubida con pila corta', () => {
  for (const cards of ['As Kd', 'As Ks']) {
    const h = mk([500, 500, 500], { sb: 10, bb: 20 });
    E.act(h, 'fold'); h.players[1].cards = C(cards);
    E.act(h, 'raise', 60); E.act(h, 'raise', 180);
    const a = E.advise(h, { iters: 100 });
    assert.equal(a.action, 'raise'); assert.equal(a.to, 500);
  }
});
test('porcentajes de jugada', () => {
  const h = mk([500, 500], { sb: 10, bb: 20 });
  h.players[0].cards = C('Ah 9h'); h.board = C('2h 7h Kc');
  const o = E.outcomes(h, 0, 20000);
  assert.ok(Math.abs(o.me[5] - 0.35) < 0.02, o.me[5]);        // color desde el flop: ~35%
  assert.ok(Math.abs(o.me.reduce((a, b) => a + b) - 1) < 1e-9);
  assert.ok(o.opp[1] > 0.2 && o.rivals === 1);
});
test('entrenador de outs', () => {
  assert.equal(E.outsFor(C('9h 8s'), C('7d 6c 2h')).length, 8);
  assert.equal(E.outsFor(C('Ah 9h'), C('2h 7h Kc')).length, 9);
  assert.equal(E.outsFor(C('9h 8h'), C('7h 6h 2c')).length, 15);
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const d = E.outsDrill(rnd);
    seen.add(d.outs.length);
    assert.equal(d.rule, d.outs.length * (d.board.length === 3 ? 4 : 2));
    assert.ok(d.exact > 0.07 && d.exact < 0.56);
  }
  assert.equal(seen.size, E.OUT_COUNTS.length);
});
test('consejos con sentido', () => {
  const h = mk([200, 200, 200, 200, 200, 200]);
  h.players[h.toAct].cards = C('As Ad');
  assert.equal(E.advise(h).action, 'raise');
  h.players[h.toAct].cards = C('7s 2d');
  assert.equal(E.advise(h).action, 'fold');
});

const SAMPLE = require('./sample.js');
test('historial de Winamax', () => {
  const { hands, skipped } = H.parseHistory(SAMPLE + '\n\n' + SAMPLE.split('*** SUMMARY')[0]);
  assert.equal(hands.length, 1); assert.deepEqual(skipped, ['mano sin terminar']);
  const x = hands[0];
  assert.equal(x.players[x.hero].name, 'Heroe');
  assert.equal(H.heroNet(x), 57 - 38);
  const spots = [];
  H.replay(x, (h, ev) => { if (ev.seat === x.hero) spots.push([E.legal(h).toCall, E.potTotal(h), h.street]); });
  assert.deepEqual(spots, [[4, 9, 0], [0, 37, 1]]);
});
