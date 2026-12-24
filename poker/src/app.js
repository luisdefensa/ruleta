(function () {
'use strict';
const E = window.Engine, H = window.Hist, $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SYM = ['♠', '♥', '♦', '♣'], STREETS = ['Preflop', 'Flop', 'Turn', 'River'];
const ACT = { fold: 'TIRA', check: 'PASA', call: 'IGUALA', raise: 'SUBE' };
const PRESETS = {
  cash: { count: 6, sb: 0.05, bb: 0.10, ante: 0, stack: 10, levelUp: 0, levelMin: 0, payouts: '', levels: '' },
  expresso: { count: 3, sb: 10, bb: 20, ante: 0, stack: 500, levelUp: 0, levelMin: 1.5, payouts: '100', levels: '' },
  nitro: { count: 3, sb: 10, bb: 20, ante: 0, stack: 300, levelUp: 0, levelMin: 1, payouts: '100', levels: '' },
  trident: { count: 3, sb: 10, bb: 20, ante: 0, stack: 500, levelUp: 0, levelMin: 2.5, payouts: '100', levels: '10/20@30, 12/25/3@2.5, 15/30/4@2.5, 17/35/4@2.5' },
  spaceko: { count: 6, sb: 100, bb: 200, ante: 25, stack: 20000, levelUp: 0, levelMin: 7, payouts: '50,30,20', levels: '100/200/25@35, 125/250/30@7, 150/300/35@7, 175/350/40@7, 200/400/50@7, 250/500/60@7, 300/600/70@7, 350/700/80@7' },
  pro: { count: 6, sb: 100, bb: 200, ante: 25, stack: 20000, levelUp: 0, levelMin: 6, payouts: '50,30,20', levels: '100/200/25@30, 125/250/30@6, 150/300/35@6, 175/350/40@6, 200/400/50@6, 250/500/60@6, 300/600/70@6, 350/700/80@6, 400/800/100@6, 500/1000/120@6, 600/1200/140@6, 700/1400/160@6, 800/1600/200@6, 1000/2000/250@6' },
  turbo: { count: 6, sb: 25, bb: 50, ante: 0, stack: 10000, levelUp: 0, levelMin: 5, payouts: '50,30,20', levels: '' },
  deep: { count: 6, sb: 50, bb: 100, ante: 0, stack: 20000, levelUp: 0, levelMin: 7, payouts: '50,30,20', levels: '' },
  mtt: { count: 9, sb: 100, bb: 200, ante: 25, stack: 10000, levelUp: 10, levelMin: 0, payouts: '50,30,20', levels: '' },
  sng: { count: 6, sb: 10, bb: 20, ante: 0, stack: 1500, levelUp: 0, levelMin: 3, payouts: '65,35', levels: '' }
};
const longer = text => E.formatLevels(E.doubling(E.parseLevels(text), 28));
/* Trident: el nivel 5 dobla las ciegas del 1; su ante (5) es una suposición, porque el 1 no tiene. */
PRESETS.trident.levels = longer(PRESETS.trident.levels + ', 20/40/5@2.5');
PRESETS.spaceko.levels = longer(PRESETS.spaceko.levels);
PRESETS.pro.levels = longer(PRESETS.pro.levels);
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
let cfg = load('mesaCfg') || { mode: 'cash', tname: '', ...PRESETS.cash, people: [] };
cfg = { ...(PRESETS[cfg.mode] || PRESETS.cash), ...cfg };
let saved = load('mesaEstructuras') || {};
let score = load('mesaScore') || { ok: 0, total: 0 };
let game = null, hand = null, advice = null, timer = null, feedback = '';

/* ---------- Dinero ---------- */
const unitOf = money => money ? 100 : 1;
const fmtFor = money => v => money ? (v / 100).toFixed(2) + ' €' : v.toLocaleString('es-ES');

/* ---------- Configuración ---------- */
const FIELDS = ['mode', 'tname', 'count', 'sb', 'bb', 'ante', 'stack', 'levelUp', 'levelMin', 'payouts', 'levels'];
for (let n = 2; n <= 9; n++) $('count').append(new Option(n, n));
function person(i) {
  const styles = Object.keys(E.STYLES);
  if (!cfg.people[i]) cfg.people[i] = { name: i ? 'Jugador ' + i : 'Tú', style: styles[(i - 1 + 4) % 4], stack: '' };
  return cfg.people[i];
}
function renderSetup() {
  FIELDS.forEach(f => $(f).value = cfg[f]);
  document.querySelectorAll('.tourney').forEach(e => e.classList.toggle('hidden', cfg.mode === 'cash'));
  const box = $('players'); box.textContent = '';
  for (let i = 0; i < cfg.count; i++) {
    const p = person(i);
    const name = el('input'); name.value = p.name; name.oninput = () => p.name = name.value;
    const style = el('select');
    if (i) { for (const [k, s] of Object.entries(E.STYLES)) style.append(new Option(s.name, k)); style.value = p.style; }
    else { style.append(new Option('Héroe', '')); style.disabled = true; }
    style.onchange = () => p.style = style.value;
    const stack = el('input'); stack.type = 'number'; stack.placeholder = cfg.stack; stack.value = p.stack;
    stack.oninput = () => p.stack = stack.value;
    box.append(el('span', 'muted', i ? 'J' + i : 'Abajo'), name, style, stack);
  }
}
FIELDS.forEach(f => $(f).onchange = () => {
  cfg[f] = ['mode', 'tname', 'payouts', 'levels'].includes(f) ? $(f).value : Number($(f).value);
  if (f === 'mode') { Object.assign(cfg, PRESETS[cfg.mode]); cfg.people.forEach(p => p.stack = ''); }
  renderSetup();
});

/* ---------- Estructuras propias ---------- */
function renderSaved() {
  const sel = $('saved'); sel.textContent = '';
  sel.append(new Option(Object.keys(saved).length ? 'Elegir…' : 'Aún no has guardado ninguna', ''));
  Object.keys(saved).forEach(n => sel.append(new Option(n, n)));
}
$('save').onclick = () => {
  const name = (cfg.tname || '').trim();
  if (!name) return alert('Escribe primero el nombre del torneo.');
  if (E.parseLevels(cfg.levels) === null) return alert('Revisa los niveles: formato 10/20, 15/30, 100/200/25');
  const { people, ...data } = cfg;
  saved[name] = data; store('mesaEstructuras', saved); renderSaved(); $('saved').value = name;
};
$('saved').onchange = () => {
  const data = saved[$('saved').value];
  if (!data) return;
  cfg = { ...cfg, ...data }; cfg.people.forEach(p => p.stack = ''); renderSetup();
};

/* ---------- Partida simulada ---------- */
function start() {
  const money = cfg.mode === 'cash', u = unitOf(money);
  const levels = money ? [] : E.parseLevels(cfg.levels);
  if (levels === null) return alert('Revisa los niveles: formato 10/20, 15/30, 100/200/25');
  if (levels.length) { cfg.sb = levels[0].sb; cfg.bb = levels[0].bb; cfg.ante = levels[0].ante; }
  if (!(cfg.sb > 0) || !(cfg.bb >= cfg.sb) || !(cfg.stack > 0)) return alert('Revisa las ciegas y la pila inicial.');
  const players = [];
  for (let i = 0; i < cfg.count; i++) {
    const p = person(i);
    players.push({ name: p.name || (i ? 'Jugador ' + i : 'Tú'), style: p.style, stack: Math.round((Number(p.stack) || cfg.stack) * u) });
  }
  game = { money, players, button: (Math.random() * cfg.count) | 0, n: 0, sb: Math.round(cfg.sb * u), bb: Math.round(cfg.bb * u),
    ante: Math.round(cfg.ante * u), buyin: Math.round(cfg.stack * u),
    payouts: money ? null : cfg.payouts.split(',').map(Number).filter(x => x > 0),
    levels, level: 0, t0: Date.now() };
  game.base = { sb: game.sb, bb: game.bb, ante: game.ante };
  store('mesaCfg', cfg);
  show('play');
  deal();
}
const HIST_KEY = 'mesaHistorial';
let history_ = load(HIST_KEY) || [];
/* Guarda la mano terminada con el mismo formato que un historial de Winamax */
function saveHand() {
  if (hand.saved) return;
  hand.saved = true;
  const events = [];
  let dealt = 0;
  for (const x of hand.log) {
    if (x.cards) { events.push({ cards: x.cards }); dealt += x.cards.length; }
    else events.push({ seat: x.seat, type: x.type, amount: x.amount, to: x.to });
  }
  /* Si hubo all-in, las cartas que faltaban también se guardan */
  while (dealt < hand.board.length) { const k = dealt ? 1 : 3; events.push({ cards: hand.board.slice(dealt, dealt + k) }); dealt += k; }
  const won = {};
  hand.winners.forEach(w => won[w.seat] = (won[w.seat] || 0) + w.amount);
  history_.push({ ...hand.meta, events, won, heroCards: hand.players[0].cards,
    players: hand.meta.players.map((p, i) => ({ ...p, shown: hand.showdown && !hand.players[i].folded ? hand.players[i].cards : null })),
    advice: hand.advice });
  history_ = history_.slice(-300);
  store(HIST_KEY, history_);
  renderSource();
}
function deal(keep = '') {
  clearTimeout(timer);
  if (game.n) {
    do game.button = (game.button + 1) % game.players.length; while (game.players[game.button].stack <= 0);
    if (!game.money) {
      game.level = cfg.levelMin > 0 ? E.levelIndex((Date.now() - game.t0) / 60000, game.levels, cfg.levelMin)
        : cfg.levelUp > 0 ? Math.floor(game.n / cfg.levelUp) : 0;
      const { sb, bb, ante } = E.levelAt(game.base, game.levels, game.level);
      Object.assign(game, { sb, bb, ante });
    }
  }
  if (game.money) for (const p of game.players) if (p.stack < game.bb) p.stack = game.buyin;
  game.n++;
  const before = game.players.map(p => ({ name: p.name, stack: p.stack }));
  hand = E.newHand({ players: game.players, button: game.button, sb: game.sb, bb: game.bb, ante: game.ante });
  const posts = [];
  before.forEach((p, i) => {
    if (p.stack <= 0) return;
    const ante = Math.min(game.ante, p.stack);
    if (ante) posts.push({ seat: i, type: 'ante', amount: ante });
    const small = i === hand.sbSeat, big = i === hand.bbSeat;
    if (small || big) posts.push({ seat: i, type: 'blind', small, big, amount: Math.min(big ? game.bb : game.sb, p.stack - ante) });
  });
  hand.meta = { button: game.button, sb: game.sb, bb: game.bb, ante: game.ante, money: game.money, hero: 0, posts,
    players: before, mode: $('mode').selectedOptions[0].text };
  hand.advice = [];
  feedback = keep && 'Mano anterior: ' + keep.replace(/^Mano anterior: /, ''); advice = null;
  step();
}
function step() {
  clearTimeout(timer);
  if (hand.done) {
    hand.players.forEach((p, i) => game.players[i].stack = p.stack);
    saveHand();
    // Se ve el resultado unos segundos y se reparte sola
    if (!gameOver()) timer = setTimeout(() => deal(feedback), 3000);
  } else if (hand.toAct === 0) {
    advice = E.advise(hand, { payouts: game.payouts, fmt: fmtFor(game.money) });
  } else {
    timer = setTimeout(() => { const [a, to] = E.botAction(hand); E.act(hand, a, to); step(); }, 650);
  }
  render();
}
function heroAct(type, to) {
  if (!advice) return;
  const { action, to: aTo, toCall, equity, need, pos, why } = advice;
  hand.advice.push({ action, to: aTo, toCall, equity, need, pos, why });
  if ($('student').checked) {
    const good = matches(type, advice.action);
    score.total++; if (good) score.ok++; store('mesaScore', score);
    feedback = (good ? '✔ Bien. ' : '✘ Yo habría hecho otra cosa. ') + 'Jugada recomendada: ' + label(advice, fmtFor(game.money)) + '. ' + advice.why.join(' ');
  }
  advice = null;
  E.act(hand, type, to);
  if (type === 'fold') return nextAfterFold();
  step();
}
const gameOver = () => !game.money && (hand.players[0].stack <= 0 || hand.players.filter(p => p.stack > 0).length < 2);
/* Al tirar, los rivales acaban la mano al instante y se reparte otra. */
function nextAfterFold() {
  while (!hand.done) { const [a, to] = E.botAction(hand); E.act(hand, a, to); }
  hand.players.forEach((p, i) => game.players[i].stack = p.stack);
  saveHand();
  if (gameOver()) return render();
  deal(feedback);
}
const matches = (did, should) => did === should || (did === 'check' && should === 'fold');
const label = (a, fmt) => ACT[a.action] + (a.action === 'raise' ? ' a ' + fmt(a.to) : a.action === 'call' ? ' ' + fmt(a.toCall) : '');

function cardEl(c) {
  if (c == null) return el('span', 'card back');
  const s = E.suitOf(c);
  return el('span', 'card ' + SYM.map((_, i) => 'shdc'[i])[s], E.RANKS[E.rankOf(c) - 2].replace('T', '10') + SYM[s]);
}
/* Última acción de cada jugador en la calle actual (los que tiraron o van all-in se mantienen) */
function lastActions(h) {
  const out = {};
  h.log.forEach(x => {
    if (x.cards) { for (const k in out) if (out[k].type !== 'fold' && !out[k].allIn) delete out[k]; }
    else out[x.seat] = x;
  });
  return out;
}
function actionTag(x, fmt, wasBet) {
  const text = x.allIn ? 'All-in ' + fmt(x.to) : x.type === 'fold' ? 'Tira' : x.type === 'check' ? 'Pasa'
    : x.type === 'call' ? 'Iguala ' + fmt(x.amount) : (wasBet ? 'Apuesta ' : 'Sube a ') + fmt(x.to);
  return el('div', 'tag ' + (x.allIn ? 'allin' : x.type), text);
}
function drawTable(box, h, hero, fmt, reveal) {
  box.textContent = '';
  box.append(el('div', 'felt'));
  const mid = el('div', 'center'), board = el('div');
  h.board.forEach(c => board.append(cardEl(c)));
  mid.append(el('div', 'muted', STREETS[h.street]), board, el('div', 'bet', 'Bote ' + fmt(E.potTotal(h))));
  if (h.done && h.winners.length) mid.append(el('div', '', h.winners.map(w => h.players[w.seat].name + ' gana ' + fmt(w.amount) + (w.hand ? ' (' + w.hand + ')' : '')).join(' · ')));
  box.append(mid);
  const n = h.players.length, last = lastActions(h);
  /* Primera apuesta de cada calle tras el flop: es «apuesta», no «subida» */
  const opening = new Set();
  let opened = -1;
  h.log.forEach(x => { if (!x.cards && x.type === 'raise' && x.street > 0 && opened !== x.street) { opened = x.street; opening.add(x); } });
  h.players.forEach((p, i) => {
    const k = (i - hero + n) % n;
    // En mesas llenas se deja más hueco junto a tu asiento
    const deg = k && n >= 7 ? 146 + (k - 1) * 248 / (n - 2) : 90 + k * 360 / n, a = deg * Math.PI / 180;
    const s = el('div', 'seat' + (k === 0 ? ' hero' : '') + (h.toAct === i && !h.done ? ' turn' : '') + (p.folded ? ' fold' : ''));
    s.style.left = `calc(50% + ${Math.cos(a) * 50}% - ${Math.cos(a) * (k ? 44 : 54)}px)`;
    s.style.top = `${50 + Math.sin(a) * 42}%`;
    const name = el('b', '', p.name);
    if (i === h.button) s.append(el('span', 'dealer', 'D'));
    const cards = el('div');
    if (!p.out && !p.folded) {
      const vis = k === 0 || (reveal && reveal(i));
      for (let c = 0; c < 2; c++) cards.append(cardEl(vis ? (p.cards[c] ?? (p.shown || [])[c]) : null));
    }
    s.append(name, cards, el('div', '', p.out ? 'eliminado' : fmt(p.stack)));
    if (last[i]) s.append(actionTag(last[i], fmt, opening.has(last[i])));
    else if (p.bet) s.append(el('div', 'tag blind', (i === h.bbSeat ? 'CG ' : i === h.sbSeat ? 'CP ' : '') + fmt(p.bet)));
    box.append(s);
  });
}
function adviceBox(box, a, fmt, extra) {
  box.textContent = '';
  box.append(el('div', 'big', label(a, fmt)));
  box.append(el('div', 'muted', `Ganas ${Math.round(a.equity * 100)}%` + (a.toCall ? ` · necesitas ${Math.round(a.need * 100)}%` : '') + ` · posición ${a.pos}`));
  a.why.forEach(w => box.append(el('div', '', w)));
  if (extra) box.append(extra);
}
function render() {
  const fmt = fmtFor(game.money);
  $('info').textContent = `${$('mode').selectedOptions[0].text}${cfg.tname ? ' · ' + cfg.tname : ''} · mano ${game.n}${game.money ? '' : ' · nivel ' + (game.level + 1)} · ciegas ${fmt(game.sb)}/${fmt(game.bb)}${game.ante ? ' · ante ' + fmt(game.ante) : ''}`;
  drawTable($('table'), hand, 0, fmt, i => hand.done && hand.showdown && !hand.players[i].folded);
  const adv = $('advice'), student = $('student').checked;
  adv.classList.toggle('hidden', !(advice && !student) && !feedback);
  if (advice && !student) adviceBox(adv, advice, fmt);
  else { adv.textContent = feedback; }
  const c = $('controls'); c.textContent = '';
  if (hand.done) {
    if (gameOver()) {
      const b = el('button', 'primary', hand.players[0].stack > 0 ? '¡Has ganado! Nueva partida' : 'Eliminado. Nueva partida');
      b.style.width = '100%'; b.onclick = start; c.append(b);
    } else c.append(el('div', 'muted', 'Repartiendo la siguiente mano…'));
  } else if (hand.toAct === 0) {
    const l = E.legal(hand), pot = E.potTotal(hand), p = hand.players[0];
    let input;
    if (l.canRaise) {
      const sizes = el('div', 'sizes'), u = unitOf(game.money);
      input = el('input'); input.type = 'number'; input.step = 'any';
      const set = v => input.value = Math.max(l.minTo, Math.min(l.maxTo, Math.round(v))) / u;
      set(l.minTo);
      const base = hand.currentBet, after = pot + l.toCall;
      for (const [t, v] of [['Mín', l.minTo], ['½ bote', base + after / 2], ['⅔ bote', base + after * 2 / 3], ['Bote', base + after], ['All-in', l.maxTo]]) {
        const b = el('button', '', t); b.onclick = () => set(v); sizes.append(b);
      }
      sizes.append(input); c.append(sizes);
    }
    const row = el('div', 'actions');
    const btn = (t, cls, fn, off) => { const b = el('button', cls, t); b.onclick = fn; b.disabled = !!off; row.append(b); };
    btn('Tirar', 'fold', () => heroAct('fold'), l.canCheck);
    btn(l.canCheck ? 'Pasar' : 'Igualar ' + fmt(l.toCall), '', () => heroAct(l.canCheck ? 'check' : 'call'));
    btn(hand.currentBet ? 'Subir' : 'Apostar', 'primary', () => heroAct('raise', Math.round(Number(input.value) * unitOf(game.money))), !l.canRaise);
    c.append(row);
    if (p.stack <= 0) c.textContent = '';
  }
  $('score').textContent = score.total ? `Modo alumno: ${score.ok} de ${score.total} aciertos (${Math.round(score.ok / score.total * 100)}%)` : '';
  const log = $('log'); log.textContent = '';
  [...hand.log].reverse().forEach(x => {
    log.append(el('div', '', x.cards ? '— ' + STREETS[x.street] + ' —' : `${hand.players[x.seat].name}: ${({ fold: 'tira', check: 'pasa', call: 'iguala ' + fmt(x.amount), raise: 'sube a ' + fmt(x.to) })[x.type]}`));
  });
}

/* ---------- Repaso de historial ---------- */
let hands = [], cur = 0, frames = [], frame = 0;
function framesOf(x) {
  const fmt = fmtFor(x.money), out = [];
  let decision = 0;
  const snap = h => ({ ...h, board: h.board.slice(), log: h.log.slice(), winners: h.winners.slice(), players: h.players.map((p, i) => ({ ...p, shown: x.players[i].shown })) });
  const end = H.replay(x, (h, ev) => {
    const f = { state: snap(h), ev };
    /* En tus manos de entrenamiento se muestra el consejo que viste en su momento */
    if (ev.seat === x.hero) f.advice = (x.advice && x.advice[decision++]) || E.advise(h, { iters: 1500, fmt });
    f.text = ev.cards ? 'Se abren cartas.' : `${x.players[ev.seat].name}: ${({ fold: 'tira', check: 'pasa', call: 'iguala ' + fmt(ev.amount || 0), raise: 'sube a ' + fmt(ev.to || 0) })[ev.type]}`;
    out.push(f);
  });
  const net = H.heroNet(x);
  end.winners = Object.entries(x.won).map(([i, a]) => ({ seat: +i, amount: a, hand: '' }));
  end.done = true; end.players.forEach((p, i) => p.shown = x.players[i].shown);
  out.push({ state: end, text: `Fin de la mano: ${net >= 0 ? 'ganas ' : 'pierdes '}${fmt(Math.abs(net))}.` });
  return out;
}
function openHand(i) {
  cur = Math.max(0, Math.min(hands.length - 1, i)); $('handSel').value = cur;
  frames = framesOf(hands[cur]); frame = 0; renderFrame();
}
function renderFrame() {
  const x = hands[cur], f = frames[frame], fmt = fmtFor(x.money);
  drawTable($('rtable'), f.state, x.hero, fmt, i => !!x.players[i].shown && frame === frames.length - 1);
  $('prevStep').disabled = !frame; $('nextStep').disabled = frame === frames.length - 1;
  const box = $('radvice');
  if (f.advice) {
    const same = matches(f.ev.type, f.advice.action);
    adviceBox(box, f.advice, fmt, el('div', same ? 'ok' : 'ko', (same ? '✔ ' : '✘ ') + 'Lo que hiciste → ' + f.text));
  } else box.textContent = f.text;
}
function heroStats(list) {
  let vpip = 0, pfr = 0, three = 0, threeOpp = 0;
  const byPos = {}, nets = {};
  for (const x of list) {
    let raises = 0, v = false, r = false, seen = false;
    for (const ev of x.events) {
      if (ev.cards) break;
      if (ev.seat === x.hero) {
        if (raises === 1 && !seen) { threeOpp++; if (ev.type === 'raise') three++; }
        seen = true;
        if (ev.type === 'call') v = true;
        if (ev.type === 'raise') v = r = true;
      }
      if (ev.type === 'raise') raises++;
    }
    vpip += v; pfr += r;
    const h = E.newHand({ players: x.players, button: x.button, sb: x.sb, bb: x.bb, posts: x.posts, deck: [] });
    const big = x.posts.find(p => p.big), small = x.posts.find(p => p.small);
    if (big) h.bbSeat = big.seat; if (small) h.sbSeat = small.seat;
    const pos = E.position(h, x.hero), bb = H.heroNet(x) / x.bb;
    byPos[pos] = (byPos[pos] || 0) + bb; nets[pos] = (nets[pos] || 0) + 1;
  }
  const box = $('stats'); box.textContent = ''; box.classList.remove('hidden');
  const n = list.length, pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  const total = Object.values(byPos).reduce((a, b) => a + b, 0);
  box.append(el('b', '', `Tus números en ${n} mano${n > 1 ? 's' : ''}`));
  box.append(el('div', '', `Entras voluntariamente (VPIP): ${pct(vpip, n)} · Subes preflop (PFR): ${pct(pfr, n)} · Resubes (3-bet): ${pct(three, threeOpp)}`));
  box.append(el('div', total >= 0 ? 'ok' : 'ko', `Resultado: ${total.toFixed(1)} ciegas grandes`));
  box.append(el('div', 'muted', 'Por posición: ' + Object.keys(byPos).map(p => `${p} ${byPos[p].toFixed(1)} (${nets[p]})`).join(' · ')));
  if (n < 200) box.append(el('div', 'muted', 'Con pocas manos estos porcentajes aún no dicen mucho.'));
  else {
    const v = vpip / n * 100, p = pfr / n * 100;
    if (v > 35) box.append(el('div', 'ko', 'Entras en demasiadas manos: recorta las flojas fuera de posición.'));
    if (v < 14) box.append(el('div', 'ko', 'Juegas muy cerrado: abre más desde el botón y el CO.'));
    if (v - p > 10) box.append(el('div', 'ko', 'Igualas demasiado: cuando entres primero, sube.'));
  }
}
function openList(list, bad = []) {
  hands = list;
  $('replayNav').classList.toggle('hidden', !hands.length);
  if (!hands.length) { $('stats').classList.remove('hidden'); $('stats').textContent = 'No hay manos que mostrar.' + (bad.length ? ' Motivo: ' + bad[0] : ''); return; }
  heroStats(hands);
  if (bad.length) $('stats').append(el('div', 'muted', `${bad.length} manos no se han podido leer.`));
  const sel = $('handSel'); sel.textContent = '';
  hands.forEach((x, i) => { const net = H.heroNet(x); sel.append(new Option(`${i + 1}. ${x.heroCards.map(c => E.RANKS[E.rankOf(c) - 2] + SYM[E.suitOf(c)]).join('')}  ${net >= 0 ? '+' : '−'}${fmtFor(x.money)(Math.abs(net))}${x.mode ? ' · ' + x.mode : ''}`, i)); });
  openHand(0);
}
/* Manos jugadas en la mesa, la más reciente primero */
const failed = x => {
  let k = 0;
  return x.events.some(ev => ev.seat === x.hero && x.advice[k] && !matches(ev.type, x.advice[k++].action));
};
function renderSource() {
  $('mine').textContent = `Mis manos de entrenamiento (${history_.length})`;
}
function openMine() {
  const list = history_.slice().reverse();
  openList($('onlyBad').checked ? list.filter(failed) : list);
}
$('mine').onclick = openMine;
$('onlyBad').onchange = openMine;
$('wipe').onclick = () => {
  if (!confirm('¿Borrar todas tus manos de entrenamiento?')) return;
  history_ = []; store(HIST_KEY, history_); renderSource(); openList([]);
};
$('files').onchange = async () => {
  const texts = await Promise.all([...$('files').files].map(f => f.text()));
  const res = H.parseHistory(texts.join('\n\n'));
  const ok = [], bad = res.skipped.slice();
  for (const x of res.hands) { try { H.replay(x); ok.push(x); } catch (e) { bad.push(e.message); } }
  openList(ok, bad);
};
$('handSel').onchange = () => openHand(+$('handSel').value);
$('prevHand').onclick = () => openHand(cur - 1);
$('nextHand').onclick = () => openHand(cur + 1);
$('prevStep').onclick = () => { frame = Math.max(0, frame - 1); renderFrame(); };
$('nextStep').onclick = () => { frame = Math.min(frames.length - 1, frame + 1); renderFrame(); };

/* ---------- Tablas ---------- */
function renderRanges() {
  const back = +$('back').value, bb = +$('rbb').value || 50;
  const short = bb <= 12;
  const pct = short ? E.pushPct(back, bb, false, false) : E.openPct(back, false);
  $('rtitle').textContent = `${short ? 'All-in' : 'Sube'} con el ${Math.round(pct)}% mejor; el resto, fuera`;
  const g = $('grid'); g.textContent = '';
  for (let r = 14; r >= 2; r--) for (let c = 14; c >= 2; c--) {
    const hi = E.RANKS[Math.max(r, c) - 2], lo = E.RANKS[Math.min(r, c) - 2];
    const k = hi + lo + (r === c ? '' : r > c ? 's' : 'o');
    g.append(el('div', E.PCT[k] <= pct ? 'in' : '', k));
  }
}
$('back').onchange = $('rbb').oninput = renderRanges;

function show(tab) {
  window.scrollTo(0, 0);
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === tab));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
$('start').onclick = start;
$('student').onchange = () => { feedback = ''; if (hand) render(); };
renderSetup(); renderSaved(); renderSource(); renderRanges();
})();
