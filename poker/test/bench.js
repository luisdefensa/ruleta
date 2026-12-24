// Banco de pruebas: el consejo juega miles de manos contra los rivales virtuales.
// Uso: node test/bench.js [manos] [jugadores] [ciegas de pila] [semilla]
const path = require('path');
const E = require(process.env.ENGINE ? path.resolve(process.env.ENGINE) : '../src/engine.js');
const [hands = 4000, seats = 6, depth = 100, seed = 1] = process.argv.slice(2).map(Number);
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const styles = ['solido', 'agresivo', 'pagador', 'roca', 'solido', 'pagador', 'agresivo', 'roca'];
let sum = 0, sq = 0;
for (let n = 0; n < hands; n++) {
  const deal = rng(seed * 1000003 + n), play = rng(seed * 7777 + n);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = (deal() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const stack = depth * 2;
  const h = E.newHand({ players: Array.from({ length: seats }, (_, i) => ({ name: 'P' + i, stack, style: i ? styles[i - 1] : '' })), button: n % seats, sb: 1, bb: 2, deck });
  while (!h.done) {
    if (h.toAct === 0) { const a = E.advise(h, { iters: 250, rnd: play }); E.act(h, a.action, a.to); }
    else { const [a, to] = E.botAction(h, play); E.act(h, a, to); }
  }
  const x = (h.players[0].stack - stack) / 2;
  sum += x; sq += x * x;
}
const mean = sum / hands, err = Math.sqrt((sq / hands - mean * mean) / hands);
console.log(`${seats} jugadores, ${depth} ciegas, ${hands} manos: ${(mean * 100).toFixed(1)} ± ${(err * 196).toFixed(1)} ciegas cada 100 manos`);
