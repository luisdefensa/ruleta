/* Motor: cartas, evaluación, reglas de No Limit Hold'em, ICM y consejos. */
(function (root) {
'use strict';
const RANKS = '23456789TJQKA', SUITS = 'shdc';
const card = s => RANKS.indexOf(s[0].toUpperCase()) * 4 + SUITS.indexOf(s[1].toLowerCase());
const rankOf = c => (c >> 2) + 2;
const suitOf = c => c & 3;

/* Valor de la mejor jugada con 5-7 cartas. Mayor es mejor. */
function evaluate(cards) {
  const cnt = new Array(15).fill(0), sm = [0, 0, 0, 0], sc = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) { const r = rankOf(c), s = suitOf(c); cnt[r]++; sm[s] |= 1 << r; sc[s]++; mask |= 1 << r; }
  const straight = m => {
    if (m & (1 << 14)) m |= 2;
    for (let h = 14; h >= 5; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    return 0;
  };
  const pack = (cat, a) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 15 + (a[i] || 0); return v; };
  const fs = sc.findIndex(n => n >= 5);
  if (fs >= 0) { const h = straight(sm[fs]); if (h) return pack(8, [h]); }
  const q = [], t = [], p = [], k = [];
  for (let r = 14; r >= 2; r--) {
    if (cnt[r] === 4) q.push(r); else if (cnt[r] === 3) t.push(r);
    else if (cnt[r] === 2) p.push(r); else if (cnt[r] === 1) k.push(r);
  }
  const best = (ex, n) => { const o = []; for (let r = 14; r >= 2 && o.length < n; r--) if (cnt[r] && !ex.includes(r)) o.push(r); return o; };
  if (q.length) return pack(7, [q[0], ...best([q[0]], 1)]);
  if (t.length && (t.length > 1 || p.length)) return pack(6, [t[0], Math.max(t[1] || 0, p[0] || 0)]);
  if (fs >= 0) { const a = []; for (let r = 14; r >= 2 && a.length < 5; r--) if (sm[fs] & (1 << r)) a.push(r); return pack(5, a); }
  const st = straight(mask);
  if (st) return pack(4, [st]);
  if (t.length) return pack(3, [t[0], ...best([t[0]], 2)]);
  if (p.length > 1) return pack(2, [p[0], p[1], ...best([p[0], p[1]], 1)]);
  if (p.length) return pack(1, [p[0], ...best([p[0]], 3)]);
  return pack(0, k.slice(0, 5));
}
const CATS = ['carta alta', 'pareja', 'dobles parejas', 'trío', 'escalera', 'color', 'full', 'póker', 'escalera de color'];
const category = v => Math.floor(v / Math.pow(15, 5));

/* Ranking de las 169 manos iniciales (fórmula de Chen con desempates). */
function chen(hi, lo, suited) {
  const base = r => r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2;
  if (hi === lo) return Math.max(5, base(hi) * 2) + hi / 100;
  let s = base(hi) + (suited ? 2 : 0);
  const gap = hi - lo - 1;
  s -= [0, 1, 2, 4][gap] ?? 5;
  if (gap <= 1 && hi < 12) s += 1;
  return s + hi / 100 + lo / 1000;
}
const PCT = (() => {
  const l = [];
  for (let h = 14; h >= 2; h--) for (let lo = h; lo >= 2; lo--) {
    if (h === lo) l.push({ k: RANKS[h - 2] + RANKS[h - 2], s: chen(h, h, false), n: 6 });
    else for (const su of [true, false]) l.push({ k: RANKS[h - 2] + RANKS[lo - 2] + (su ? 's' : 'o'), s: chen(h, lo, su), n: su ? 4 : 12 });
  }
  l.sort((a, b) => b.s - a.s);
  const m = {}; let acc = 0;
  for (const x of l) { m[x.k] = (acc + x.n / 2) / 1326 * 100; acc += x.n; }
  return m;
})();
function handKey(a, b) {
  let h = rankOf(a), l = rankOf(b);
  if (l > h) [h, l] = [l, h];
  return RANKS[h - 2] + RANKS[l - 2] + (h === l ? '' : suitOf(a) === suitOf(b) ? 's' : 'o');
}
const percentile = cards => PCT[handKey(cards[0], cards[1])];

function draws(hole, board) {
  if (board.length < 3 || board.length > 4) return { flush: false, straight: 0 };
  const all = hole.concat(board), made = category(evaluate(all));
  let flush = false;
  for (let s = 0; s < 4; s++)
    if (all.filter(c => suitOf(c) === s).length === 4 && hole.some(c => suitOf(c) === s)) flush = true;
  let straight = 0;
  if (made < 4) {
    const has = r => all.some(c => rankOf(c) === r);
    for (let r = 2; r <= 14; r++) if (!has(r) && category(evaluate(all.concat((r - 2) * 4 + 0))) >= 4 &&
      category(evaluate(board.concat((r - 2) * 4 + 1))) < 4) straight++;
  }
  return { flush: flush && made < 5, straight };
}

/* Equity por Monte Carlo. opps: [{range: % superior de manos, aggressive: bool}] */
function equity(hole, board, opps, iters = 1500, rnd = Math.random) {
  const used = new Set(hole.concat(board)), deck = [];
  for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  let score = 0;
  const d = deck.slice();
  for (let it = 0; it < iters; it++) {
    let n = d.length;
    const take = () => { const i = (rnd() * n) | 0, c = d[i]; d[i] = d[--n]; d[n] = c; return c; };
    const vill = opps.map(o => {
      let a, b;
      for (let tries = 0; ; tries++) {
        a = take(); b = take();
        let ok = PCT[handKey(a, b)] <= o.range;
        if (ok && o.aggressive && board.length >= 3 && rnd() < 0.7) {
          const dr = draws([a, b], board);
          ok = category(evaluate([a, b].concat(board))) > category(evaluate(board)) || dr.flush || dr.straight >= 2;
        }
        if (ok || tries >= 25) break;
        n += 2;
      }
      return [a, b];
    });
    const full = board.slice();
    while (full.length < 5) full.push(take());
    const mine = evaluate(hole.concat(full));
    let lose = false, ties = 0;
    for (const v of vill) {
      const s = evaluate(v.concat(full));
      if (s > mine) { lose = true; break; }
      if (s === mine) ties++;
    }
    if (!lose) score += 1 / (ties + 1);
  }
  return score / iters;
}

/* ICM (Malmuth-Harville): valor en premios de cada pila. */
function icm(stacks, payouts) {
  const res = stacks.map(() => 0);
  (function place(left, k, p) {
    if (k >= payouts.length) return;
    const tot = left.reduce((s, i) => s + stacks[i], 0);
    if (!tot) return;
    for (const i of left) {
      if (!stacks[i]) continue;
      const q = p * stacks[i] / tot;
      res[i] += q * payouts[k];
      place(left.filter(j => j !== i), k + 1, q);
    }
  })(stacks.map((_, i) => i), 0, 1);
  return res;
}

/* ---------- Reglas ---------- */
const alive = h => h.players.map((p, i) => i).filter(i => !h.players[i].out);
function nextFrom(h, i, pred) {
  const n = h.players.length;
  for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (pred(h.players[j], j)) return j; }
  return -1;
}
function shuffledDeck(rnd = Math.random) {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
function put(p, amt, live) {
  amt = Math.min(amt, p.stack);
  p.stack -= amt; p.total += amt;
  if (live) p.bet += amt;
  if (!p.stack) p.allIn = true;
  return amt;
}
/* cfg: {players:[{name,stack,style,out}], button, sb, bb, ante, deck?, posts?} */
function newHand(cfg) {
  const h = {
    players: cfg.players.map(p => ({ name: p.name, style: p.style, stack: p.stack, out: !!p.out || p.stack <= 0,
      folded: !!p.out || p.stack <= 0, allIn: false, bet: 0, total: 0, acted: false, cards: [],
      pre: { raises: 0, called: false }, aggr: false })),
    button: cfg.button, sb: cfg.sb, bb: cfg.bb, ante: cfg.ante || 0, street: 0, board: [],
    deck: cfg.deck || shuffledDeck(), currentBet: 0, lastRaise: cfg.bb, raises: 0, limpers: 0,
    toAct: -1, done: false, log: [], winners: []
  };
  const live = alive(h);
  const on = (_, j) => !h.players[j].out;
  h.sbSeat = live.length === 2 ? h.button : nextFrom(h, h.button, on);
  h.bbSeat = nextFrom(h, h.sbSeat, on);
  if (cfg.posts) {
    for (const x of cfg.posts) put(h.players[x.seat], x.amount, x.type !== 'ante');
  } else {
    if (h.ante) for (const i of live) put(h.players[i], h.ante, false);
    put(h.players[h.sbSeat], h.sb, true);
    put(h.players[h.bbSeat], h.bb, true);
    for (let k = 0; k < 2; k++) for (const i of live) h.players[i].cards.push(h.deck.pop());
  }
  h.currentBet = Math.max(h.bb, ...h.players.map(p => p.bet));
  h.toAct = h.bbSeat;
  advance(h, cfg.posts ? true : false);
  return h;
}
function needs(h, p) {
  if (p.folded || p.allIn) return false;
  if (p.bet < h.currentBet) return true;
  return !p.acted && h.players.filter(q => !q.folded && !q.allIn).length > 1;
}
function advance(h, manual) {
  if (h.players.filter(p => !p.folded).length === 1) return finish(h);
  const j = nextFrom(h, h.toAct, p => needs(h, p));
  if (j >= 0) { h.toAct = j; return; }
  if (manual) { h.toAct = -1; h.streetOver = true; return; }
  if (h.street === 3) return finish(h);
  const n = h.street === 0 ? 3 : 1;
  const cards = [];
  for (let k = 0; k < n; k++) cards.push(h.deck.pop());
  openStreet(h, cards, false);
}
function openStreet(h, cards, manual) {
  h.street++; h.board.push(...cards); h.streetOver = false;
  for (const p of h.players) { p.bet = 0; p.acted = false; p.aggr = false; }
  h.currentBet = 0; h.lastRaise = h.bb; h.raises = 0;
  h.log.push({ street: h.street, cards });
  h.toAct = h.button;
  advance(h, manual);
}
function legal(h) {
  const p = h.players[h.toAct], toCall = Math.min(h.currentBet - p.bet, p.stack);
  const maxTo = p.bet + p.stack;
  const canRaise = !p.acted && maxTo > h.currentBet &&
    h.players.some((q, i) => i !== h.toAct && !q.folded && !q.allIn);
  return { toCall, canCheck: toCall <= 0, canRaise, maxTo,
    minTo: Math.min(maxTo, h.currentBet ? h.currentBet + h.lastRaise : h.bb) };
}
function act(h, type, to, manual) {
  const i = h.toAct, p = h.players[i], l = legal(h);
  let amount = 0;
  if (type === 'fold') p.folded = true;
  else if (type === 'check') { if (!l.canCheck) throw new Error('No se puede pasar'); }
  else if (type === 'call') {
    amount = put(p, l.toCall, true);
    if (h.street === 0) { p.pre.called = true; if (h.raises === 0) h.limpers++; }
  } else if (type === 'raise') {
    if (!manual && !l.canRaise) throw new Error('No se puede subir');
    to = manual ? to : Math.max(l.minTo, Math.min(l.maxTo, Math.round(to)));
    const inc = to - h.currentBet;
    amount = put(p, to - p.bet, true);
    if (inc >= h.lastRaise) {
      h.lastRaise = inc;
      for (const q of h.players) if (q !== p) q.acted = false;
    }
    h.currentBet = Math.max(h.currentBet, p.bet);
    h.raises++; p.aggr = true;
    if (h.street === 0) p.pre.raises = h.raises;
  } else throw new Error('Acción desconocida');
  p.acted = true;
  h.log.push({ street: h.street, seat: i, type, amount, to: p.bet, allIn: p.allIn });
  advance(h, manual);
  return h;
}
const potTotal = h => h.players.reduce((s, p) => s + p.total, 0);
function sidePots(players) {
  const levels = [...new Set(players.filter(p => !p.folded).map(p => p.total))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  for (const lv of levels) {
    const amount = players.reduce((s, p) => s + Math.max(0, Math.min(p.total, lv) - prev), 0);
    const eligible = players.map((p, i) => i).filter(i => !players[i].folded && players[i].total >= lv);
    if (amount) pots.push({ amount, eligible });
    prev = lv;
  }
  const extra = players.reduce((s, p) => s + Math.max(0, p.total - prev), 0);
  if (extra && pots.length) pots[pots.length - 1].amount += extra;
  return pots;
}
function finish(h) {
  const contenders = h.players.filter(p => !p.folded).length;
  if (contenders > 1) while (h.board.length < 5) h.board.push(h.deck.pop());
  const value = h.players.map(p => p.folded || contenders === 1 ? 0 : evaluate(p.cards.concat(h.board)));
  const won = h.players.map(() => 0);
  for (const pot of sidePots(h.players)) {
    const best = Math.max(...pot.eligible.map(i => value[i]));
    const w = pot.eligible.filter(i => value[i] === best);
    const n = h.players.length;
    w.sort((a, b) => (a - h.button - 1 + n) % n - (b - h.button - 1 + n) % n);
    const share = Math.floor(pot.amount / w.length);
    w.forEach((i, k) => won[i] += share + (k < pot.amount - share * w.length ? 1 : 0));
  }
  won.forEach((a, i) => { if (a) { h.players[i].stack += a; h.winners.push({ seat: i, amount: a,
    hand: contenders > 1 ? CATS[category(value[i])] : '' }); } });
  h.done = true; h.showdown = contenders > 1; h.toAct = -1;
}

/* ---------- Niveles de ciegas ---------- */
/* "10/20@10, 15/30/4@2.5" -> [{sb,bb,ante,min?}] (min = minutos de ese nivel). Devuelve null si algo no se entiende. */
function parseLevels(text) {
  const items = String(text || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
  const out = items.map(x => {
    const m = x.match(/^(\d+)\s*\/\s*(\d+)(?:\s*\/\s*(\d+))?(?:\s*@\s*(\d+(?:\.\d+)?))?$/);
    return m && +m[1] > 0 && +m[2] >= +m[1] ? { sb: +m[1], bb: +m[2], ante: +(m[3] || 0), ...(+m[4] > 0 && { min: +m[4] }) } : null;
  });
  return out.includes(null) ? null : out;
}
/* Nivel que toca tras "elapsed" minutos; cada nivel puede durar distinto. */
function levelIndex(elapsed, list, defMin) {
  let n = 0;
  for (;;) {
    const d = (list && list[n] && list[n].min) || defMin;
    if (!(d > 0) || elapsed < d || n >= 500) return n;
    elapsed -= d; n++;
  }
}
/* Alarga una estructura: cada nivel nuevo dobla al de 4 niveles antes. */
function doubling(levels, total) {
  const out = levels.slice();
  while (out.length < total) {
    const p = out[out.length - 4];
    out.push({ sb: p.sb * 2, bb: p.bb * 2, ante: p.ante * 2, min: out[out.length - 1].min });
  }
  return out;
}
const formatLevels = list => list.map(l => l.sb + '/' + l.bb + (l.ante ? '/' + l.ante : '') + (l.min ? '@' + l.min : '')).join(', ');
const LADDER = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 40, 50, 60, 80, 100, 120, 160, 200, 250, 300, 400, 500];
/* Ciegas del nivel n (0 = inicial). Sin lista propia se usa una progresión genérica. */
function levelAt(base, list, n) {
  if (list && list.length) return list[Math.min(n, list.length - 1)];
  const k = LADDER[Math.min(n, LADDER.length - 1)];
  return { sb: Math.round(base.sb * k), bb: Math.round(base.bb * k), ante: Math.round(base.ante * k) };
}

/* ---------- Posición ---------- */
function position(h, seat) {
  const live = alive(h);
  if (seat === h.button) return 'BTN';
  if (seat === h.bbSeat) return 'BB';
  if (seat === h.sbSeat) return 'SB';
  const order = [];
  let j = h.bbSeat;
  while ((j = nextFrom(h, j, p => !p.out)) !== h.button) order.push(j);
  const names = ['CO', 'HJ', 'LJ', 'UTG+2', 'UTG+1', 'UTG'];
  const fromEnd = order.length - 1 - order.indexOf(seat);
  if (order.indexOf(seat) === 0 && live.length > 4) return 'UTG';
  return names[fromEnd] || 'UTG';
}
function behind(h, seat) {
  let n = 0, j = seat;
  if (seat === h.bbSeat) return 0;
  do { j = (j + 1) % h.players.length; if (!h.players[j].out && !h.players[j].folded) n++; } while (j !== h.bbSeat);
  return n;
}
function openPct(back, headsUp) {
  if (headsUp && back === 1) return 70;
  return [45, 45, 42, 28, 20, 16, 13, 11, 10][Math.min(back, 8)];
}

/* ---------- Consejo ---------- */
function oppRange(p) {
  if (p.pre.raises >= 2) return 6;
  if (p.pre.raises === 1) return 20;
  return p.pre.called ? 40 : 100;
}
const pc = x => Math.round(x * 100) + '%';
/* opts: {payouts, iters, fmt} */
function advise(h, opts = {}) {
  const i = h.toAct, p = h.players[i], l = legal(h), pot = potTotal(h), bb = h.bb;
  const fmt = opts.fmt || (x => String(x));
  const opps = h.players.filter((q, j) => j !== i && !q.folded);
  const ranges = opps.map(q => ({ range: oppRange(q), aggressive: q.aggr }));
  const eq = equity(p.cards, h.board, ranges, opts.iters || 1500, opts.rnd);
  const need = l.toCall ? l.toCall / (pot + l.toCall) : 0;
  const effOpp = Math.max(...opps.map(q => q.stack + q.bet));
  const eff = Math.min(p.stack + p.bet, effOpp) / bb;
  const pos = position(h, i), pctl = percentile(p.cards), back = behind(h, i);
  const headsUp = alive(h).length === 2;
  const why = [];
  const out = (action, to) => ({ action, to, equity: eq, need, pot, toCall: l.toCall, pos, eff, pctl, why });
  const raiseTo = x => {
    if (!l.canRaise) return out(l.canCheck ? 'check' : 'call');
    let to = Math.max(l.minTo, Math.min(l.maxTo, Math.round(x)));
    if (to >= l.maxTo * 0.6) to = l.maxTo;
    return out('raise', to);
  };
  const passive = () => out(l.canCheck ? 'check' : 'fold');

  /* Decisión grande: pagar compromete buena parte de la pila */
  const big = l.toCall > 0 && l.toCall >= 0.4 * p.stack;
  if (big) {
    let req = need, txt = `Para pagar necesitas ganar al menos el ${pc(need)} de las veces.`;
    const vill = opps.slice().sort((a, b) => b.total - a.total)[0];
    if (opts.payouts && opts.payouts.length > 1) {
      const seats = h.players.map((q, j) => j).filter(j => !h.players[j].out);
      const me = seats.indexOf(i), vi = seats.indexOf(h.players.indexOf(vill));
      const base = seats.map(j => h.players[j].stack);
      const val = (mine, his) => { const s = base.slice(); s[me] += mine; s[vi] += his; return icm(s, opts.payouts)[me]; };
      const fold = val(0, pot), win = val(pot, 0), lose = val(-l.toCall, pot + l.toCall);
      if (win > lose) req = Math.min(1, Math.max(0, (fold - lose) / (win - lose)));
      txt = `Con los premios en juego (ICM) necesitas el ${pc(req)}; solo por fichas serían ${pc(need)}.`;
    }
    why.push(txt, `Tu probabilidad estimada de ganar es del ${pc(eq)}.`);
    const o = out(eq > req + 0.02 ? 'call' : 'fold');
    why.push(o.action === 'call' ? 'Compensa: paga.' : 'No compensa el riesgo: tira.');
    o.need = req;
    return o;
  }

  if (h.street === 0) {
    why.push(`Posición ${pos}. Tu mano está en el ${Math.max(1, Math.round(pctl))}% mejor de todas. Pila efectiva: ${Math.round(eff)} ciegas.`);
    if (h.raises === 0) {
      let open = openPct(back, headsUp);
      if (pos === 'BB' && l.canCheck) open = 18;
      if (eff <= 12) {
        const push = Math.min(75, open * (1 + (12 - eff) / 8));
        why.push(`Con pila corta se juega all-in o fuera. Desde aquí empuja el ${Math.round(push)}% mejor.`);
        return pctl <= push ? raiseTo(l.maxTo) : passive();
      }
      const range = h.limpers ? open * 0.7 : open;
      if (pctl <= range) {
        why.push(h.limpers ? 'Hay gente que solo ha igualado: sube para aislarla.' : `Nadie ha subido: desde aquí se abre el ${Math.round(open)}% mejor.`);
        return raiseTo(bb * (2.3 + h.limpers + (h.limpers ? 0.7 : 0)));
      }
      if (l.canCheck) { why.push('Ves el flop gratis.'); return out('check'); }
      why.push(`Demasiado floja para esta posición (se abre hasta el ${Math.round(open)}%).`);
      return out('fold');
    }
    const value = h.raises >= 2 ? 2.2 : (back <= 2 ? 6 : 4);
    const call = h.raises >= 2 ? 5 : (pos === 'BB' ? 28 : 14);
    if (pctl <= value) {
      why.push('Mano premium frente a una subida: vuelve a subir por valor.');
      return raiseTo(eff <= 25 ? l.maxTo : h.currentBet * 3);
    }
    if (pctl <= call && eq >= need * 0.9) {
      why.push(`Sirve para pagar: ganas un ${pc(eq)} y necesitas un ${pc(need)}.`);
      return out(l.canCheck ? 'check' : 'call');
    }
    why.push('Ante una subida esta mano pierde dinero a la larga.');
    return passive();
  }

  const dr = draws(p.cards, h.board), strongDraw = dr.flush || dr.straight >= 2;
  const n = opps.length;
  why.push(`Ligas ${CATS[category(evaluate(p.cards.concat(h.board)))]}. Ganas un ${pc(eq)} contra ${n} rival${n > 1 ? 'es' : ''}.`);
  if (strongDraw) why.push(dr.flush ? 'Tienes proyecto de color.' : 'Tienes proyecto de escalera abierta o doble.');
  if (!l.toCall) {
    const thr = [0.6, 0.48, 0.4][n - 1] || 0.34;
    if (eq >= thr) { why.push('Vas por delante: apuesta unos 2/3 del bote para que paguen manos peores.'); return raiseTo(p.bet + pot * 0.66); }
    if (strongDraw && n <= 2 && h.street < 3) { why.push('Semifarol: puedes ganar ahora o completar después. Apuesta medio bote.'); return raiseTo(p.bet + pot * 0.5); }
    why.push('No hay valor suficiente para apostar: pasa y controla el bote.');
    return out('check');
  }
  why.push(`Para pagar ${fmt(l.toCall)} necesitas el ${pc(need)}.`);
  if (eq >= (n > 1 ? 0.65 : 0.78) && l.canRaise) { why.push('Mano muy fuerte: sube por valor.'); return raiseTo(h.currentBet * 3); }
  if (eq >= need + 0.04) { why.push('Los números dan para pagar.'); return out('call'); }
  if (strongDraw && h.street < 3 && eq >= need - 0.05 && eff > 30) { why.push('Pagas por el proyecto: si ligas puedes cobrar bastante más.'); return out('call'); }
  why.push('No ganas lo suficiente para lo que cuesta: tira.');
  return out('fold');
}

/* ---------- Rivales virtuales ---------- */
const STYLES = {
  solido: { name: 'Sólido', play: 22, raise: 16, aggr: 0.6, sticky: 0 },
  agresivo: { name: 'Agresivo', play: 38, raise: 28, aggr: 0.85, sticky: 0.02 },
  pagador: { name: 'Paga todo', play: 55, raise: 6, aggr: 0.2, sticky: 0.14 },
  roca: { name: 'Roca', play: 12, raise: 8, aggr: 0.4, sticky: -0.08 }
};
function botAction(h, rnd = Math.random) {
  const p = h.players[h.toAct], l = legal(h), s = STYLES[p.style] || STYLES.solido;
  const pot = potTotal(h), need = l.toCall ? l.toCall / (pot + l.toCall) : 0;
  const passive = l.canCheck ? ['check'] : ['fold'];
  const raise = to => l.canRaise ? ['raise', Math.min(l.maxTo, Math.max(l.minTo, Math.round(to)))] : [l.canCheck ? 'check' : 'call'];
  if (h.street === 0) {
    const x = percentile(p.cards), short = p.stack / h.bb <= 12;
    if (h.raises === 0) {
      if (x <= s.raise) return raise(short ? l.maxTo : h.bb * (2.5 + h.limpers));
      if (x <= s.play && !short) return [l.canCheck ? 'check' : 'call'];
      return passive;
    }
    if (x <= s.raise / 5) return raise(short ? l.maxTo : h.currentBet * 3);
    const limit = l.toCall >= p.stack * 0.4 ? s.play / 4 : s.play / 1.8 / h.raises;
    return x <= limit ? [l.canCheck ? 'check' : 'call'] : passive;
  }
  const opps = h.players.filter(q => q !== p && !q.folded);
  const eq = equity(p.cards, h.board, opps.map(q => ({ range: oppRange(q), aggressive: q.aggr })), 250, rnd);
  const strong = 0.72 - 0.08 * Math.min(3, opps.length - 1);
  if (!l.toCall) return eq > strong - 0.1 ? (rnd() < s.aggr ? raise(p.bet + pot * 0.6) : ['check'])
    : (rnd() < s.aggr * 0.15 ? raise(p.bet + pot * 0.5) : ['check']);
  if (eq > strong + 0.08 && rnd() < s.aggr) return raise(h.currentBet * 3);
  return eq + s.sticky >= need ? ['call'] : ['fold'];
}

const API = { RANKS, SUITS, card, rankOf, suitOf, evaluate, category, CATS, PCT, handKey, percentile, draws,
  equity, icm, parseLevels, levelAt, levelIndex, doubling, formatLevels, newHand, openStreet, legal, act, potTotal, sidePots, position, openPct, advise, STYLES, botAction };
if (typeof module !== 'undefined') module.exports = API; else root.Engine = API;
})(this);
