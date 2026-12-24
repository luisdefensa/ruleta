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
function notify(text) {
  const n = $('notice');
  n.textContent = text; n.classList.remove('hidden');
  clearTimeout(n.timer); n.timer = setTimeout(() => n.classList.add('hidden'), 4000);
}
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
let cfg = load('mesaCfg') || { mode: 'cash', tname: '', ...PRESETS.cash, people: [] };
cfg = { ...(PRESETS[cfg.mode] || PRESETS.cash), ...cfg };
let saved = load('mesaEstructuras') || {};
let score = load('mesaScore') || { ok: 0, total: 0 };
let game = null, hand = null, advice = null, timer = null, feedback = null, hold = false, shown = null;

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
  if (!name) return notify('Escribe primero el nombre del torneo.');
  if (E.parseLevels(cfg.levels) === null) return notify('Revisa los niveles: formato 10/20, 15/30, 100/200/25');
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
  if (levels === null) return notify('Revisa los niveles: formato 10/20, 15/30, 100/200/25');
  if (levels.length) { cfg.sb = levels[0].sb; cfg.bb = levels[0].bb; cfg.ante = levels[0].ante; }
  if (!(cfg.sb > 0) || !(cfg.bb >= cfg.sb) || !(cfg.stack > 0)) return notify('Revisa las ciegas y la pila inicial.');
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
function deal(keep = null) {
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
  feedback = keep && { ...keep, previous: true }; advice = null; hold = false; shown = null;
  step();
}
function step() {
  clearTimeout(timer);
  if (hand.done) {
    hand.players.forEach((p, i) => game.players[i].stack = p.stack);
    saveHand();
    // Se ve el resultado unos segundos y se reparte sola
    if (!gameOver() && !hold) timer = setTimeout(() => deal(feedback), 3000);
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
  const extra = { pot: advice.pot, eff: advice.eff, street: hand.street };
  hand.advice.push({ action, to: aTo, toCall, equity, need, pos, why, ...extra });
  if ($('student').checked) {
    const good = matches(type, advice.action);
    score.total++; if (good) score.ok++; store('mesaScore', score);
    const fmt = fmtFor(game.money), did = ({ fold: 'tirar', check: 'pasar', call: 'igualar', raise: 'subir' })[type];
    feedback = { a: { ...advice, street: hand.street }, ok: good, verdict: good ? '✔ Bien' : '✘ Yo habría hecho otra cosa',
      context: handContext(hand, 0, fmt, advice, did, hand.meta.mode) };
  }
  advice = null; hold = false;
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
  if (gameOver() || hold) return render();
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
/* Jugada que llevas, como la muestra la placa: «Pareja: 7» */
function handName(cards, board) {
  const v = E.evaluate(cards.concat(board)), cat = E.category(v);
  const top = Math.floor(v / Math.pow(15, 4)) % 15;
  const r = E.RANKS[top - 2].replace('T', '10');
  const name = E.CATS[cat][0].toUpperCase() + E.CATS[cat].slice(1);
  return name + ': ' + r;
}
/* Posición en la mesa (% de ancho y alto). Con 2 o 3 jugadores, como en la mesa de tres. */
function seatSpot(k, n, narrow) {
  if (n === 3) return [[30, 87], [14, 34], [86, 34]][k];
  if (n === 2) return [[30, 87], [50, 14]][k];
  if (!k) return [50, 89];
  const deg = n >= 7 ? 146 + (k - 1) * 248 / (n - 2) : 90 + k * 360 / n, a = deg * Math.PI / 180;
  return [50 + Math.cos(a) * (narrow ? 39 : 42), 50 + Math.sin(a) * 39];
}
function drawTable(box, h, hero, fmt, reveal, info = {}) {
  box.textContent = '';
  box.append(el('div', 'felt'));
  const mid = el('div', 'center'), board = el('div');
  h.board.forEach(c => board.append(cardEl(c)));
  const pot = el('div', 'pot', 'Bote total');
  pot.append(el('b', '', fmt(E.potTotal(h))));
  mid.append(el('div', 'gtitle', info.title || ''), pot, board);
  if (h.done && h.winners.length) mid.append(el('div', 'pot', h.winners.map(w => h.players[w.seat].name + ' gana ' + fmt(w.amount) + (w.hand ? ' (' + w.hand + ')' : '')).join(' · ')));
  box.append(mid);
  const clock = el('div', 'clock');
  if (info.level) {
    const top = el('div', '', 'Niv. ' + info.level);
    if (info.left != null) top.append(el('span', 'left', info.left));
    clock.append(top);
  }
  clock.append(el('div', '', info.blinds || ''));
  box.append(clock);
  const n = h.players.length, last = lastActions(h), narrow = box.clientWidth < 500;
  const opening = new Set();
  let opened = -1;
  h.log.forEach(x => { if (!x.cards && x.type === 'raise' && x.street > 0 && opened !== x.street) { opened = x.street; opening.add(x); } });
  const at = (cls, x, y, text) => { const e = el('div', cls, text); e.style.left = x + '%'; e.style.top = y + '%'; box.append(e); return e; };
  h.players.forEach((p, i) => {
    const k = (i - hero + n) % n, [x, y] = seatSpot(k, n, narrow);
    const won = h.done ? h.winners.filter(w => w.seat === i).reduce((s, w) => s + w.amount, 0) : 0;
    const s = at('seat' + (k === 0 ? ' hero' : '') + (h.toAct === i && !h.done ? ' turn' : '') + (p.folded ? ' fold' : '') + (won ? ' win' : ''), x, y);
    const cards = el('div', 'cards');
    if (!p.out && (!p.folded || k === 0)) {
      const vis = k === 0 || (reveal && reveal(i));
      for (let c = 0; c < 2; c++) cards.append(cardEl(vis ? (p.cards[c] ?? (p.shown || [])[c]) : null));
    }
    const plate = el('div', 'plate');
    plate.append(el('div', 'pname', p.name), el('div', 'pstack', p.out ? '—' : won ? '+' + fmt(won) : fmt(p.stack)));
    if (k === 0 && !p.out && p.cards.length === 2) plate.append(el('div', 'phand', handName(p.cards, h.board)));
    s.append(cards, plate);
    if (last[i]) s.append(actionTag(last[i], fmt, opening.has(last[i])));
    /* Fichas apostadas y repartidor, entre el jugador y el centro */
    const toward = f => [x + (50 - x) * f, y + (48 - y) * f];
    /* En mesas de 2-3 hay sitio para las fichas delante; en las llenas van bajo la placa */
    if (n <= 3) {
      /* Laterales como en la mesa de tres: repartidor al lado de la placa, fichas debajo */
      const side = x < 50 ? 1 : -1;
      const chips = !k || x === 50 ? toward(0.4) : [x + side * 6, y + 13];
      const disc = !k ? [x + 20, y - 7] : x === 50 ? [x - 17, y + 6] : [x + side * 17, y + 1];
      if (p.bet && !h.done && !(last[i] && k)) at('chips', chips[0] + (k ? 0 : 8), chips[1], fmt(p.bet));
      if (i === h.button) at('dealer', disc[0], disc[1], 'D');
    } else {
      if (p.bet && !h.done && !last[i]) s.append(el('div', 'tag blind', (i === h.bbSeat ? 'CG ' : i === h.sbSeat ? 'CP ' : '') + fmt(p.bet)));
      if (i === h.button) s.append(el('span', 'dealer corner', 'D'));
    }
  });
}
/* ---------- Explicación: resumen, detalle y dudas ---------- */
let sample = null;
if (window.claude && window.claude.use) window.claude.use('sample').then(s => { sample = s; }, () => {});
const cardText = c => E.RANKS[E.rankOf(c) - 2].replace('T', '10') + SYM[E.suitOf(c)];

/* Lo que conviene aprender de esta situación */
function lessons(a) {
  const out = [];
  if (a.toCall) out.push(`Precio del bote: pagas para ganar lo que hay, así que necesitas ganar al menos el ${Math.round(a.need * 100)}% de las veces. Tú ganas el ${Math.round(a.equity * 100)}%.`);
  if (a.street === 0) {
    out.push('Posición: cuantos menos jugadores hablen detrás de ti, con más manos puedes entrar.');
    if (a.eff <= 12) out.push('Con 12 ciegas o menos, piensa en all-in o fuera: subir un poco y retirarte sale caro.');
  } else {
    out.push('Después del flop pregúntate: ¿me pagan manos peores si apuesto? ¿se retiran manos mejores? Si no pasa ninguna, pasa.');
    out.push('Regla rápida: cada carta que te sirve vale un 4% con dos cartas por salir y un 2% con una.');
  }
  return out;
}
/* Resumen de la mano para que la IA pueda responder */
function handContext(h, hero, fmt, a, did, title) {
  const acts = h.log.map(x => x.cards ? '[' + STREETS[x.street] + ']' : h.players[x.seat].name + ' ' + ({ fold: 'tira', check: 'pasa', call: 'iguala ' + fmt(x.amount), raise: 'sube a ' + fmt(x.to) })[x.type]).join('; ');
  return [`Modalidad: ${title}. Ciegas ${fmt(h.sb)}/${fmt(h.bb)}${h.ante ? ', ante ' + fmt(h.ante) : ''}. ${h.players.filter(p => !p.out).length} jugadores.`,
    `Mis cartas: ${h.players[hero].cards.map(cardText).join(' ')}. Mesa: ${h.board.map(cardText).join(' ') || 'sin cartas aún'}. Mi posición: ${a.pos}.`,
    `Bote ${fmt(a.pot)}. Para igualar: ${fmt(a.toCall)}. Pila efectiva: ${Math.round(a.eff)} ciegas.`,
    `Acciones: ${acts || 'ninguna todavía'}.`,
    `La app recomienda: ${label(a, fmt)}. Motivos: ${a.why.join(' ')} Ganas estimado ${Math.round(a.equity * 100)}%.`,
    did ? 'Yo hice: ' + did + '.' : ''].join('\n');
}
const COACH = 'Eres un profesor de póker (Texas Hold\'em sin límite). Ayudas a aprender sobre manos de un simulador o ya terminadas. ' +
  'Responde en español de España, cercano y claro, sin jerga sin explicar, en menos de 150 palabras y con un ejemplo si ayuda. ' +
  'La recomendación de la app sale de reglas sencillas: si la ves equivocada o discutible, dilo claramente. ' +
  'No inventes datos. Si la duda es sobre una mano real que se está jugando ahora mismo, no aconsejes y explica que solo repasas manos terminadas.';

function askBox(context) {
  const wrap = el('div'), input = el('textarea'), send = el('button', 'primary', sample ? 'Preguntar' : 'Copiar para preguntar a Claude');
  const out = el('div', 'answers'), turns = [];
  input.rows = 2; input.placeholder = 'Escribe tu duda sobre esta mano…';
  send.onclick = async () => {
    const q = input.value.trim();
    if (!q) return input.focus();
    const first = `${COACH}\n\nLa mano:\n${context}\n\nMi duda: `;
    if (!sample) {
      try { await navigator.clipboard.writeText(first + q); send.textContent = 'Copiado: pégalo en Claude'; }
      catch (e) { out.textContent = first + q; }
      return;
    }
    send.disabled = true;
    const ask = el('div', 'muted', 'Tú: ' + q), ans = el('div', 'answer', 'Pensando…');
    out.append(ask, ans); input.value = '';
    const messages = turns.concat({ role: 'user', content: turns.length ? q : first + q });
    try {
      const res = await sample(messages, { cache: false, onText: ({ text }) => { ans.textContent = text; } });
      ans.textContent = res.text;
      turns.push(messages[messages.length - 1], { role: 'assistant', content: res.text });
    } catch (e) {
      ans.textContent = e.code === 'rate_limited' ? 'Has hecho muchas preguntas seguidas. Espera un poco.' : 'La IA no está disponible ahora mismo.';
    }
    send.disabled = false;
  };
  wrap.append(input, send, out);
  return wrap;
}
/* Panel de porcentajes: cómo puede acabar tu mano y la de los rivales */
const ODDS_ROWS = [['Pareja', [1]], ['Dobles parejas', [2]], ['Trío', [3]], ['Escalera', [4]], ['Color', [5]], ['Full o mejor', [6, 7, 8]]];
const share = x => x === 0 ? '—' : x < 0.01 ? '<1%' : x > 0.99 && x < 1 ? '>99%' : Math.round(x * 100) + '%';
const oddsCache = new WeakMap();
function oddsBox(box, h, seat) {
  const me = h.players[seat];
  const show = !!me && !me.folded && !h.done && me.cards.length === 2;
  box.classList.toggle('hidden', !show);
  if (!show) return;
  const key = h.board.length + '-' + h.players.filter(p => !p.folded).length;
  let cached = oddsCache.get(h);
  if (!cached || cached.key !== key) { cached = { key, o: E.outcomes(h, seat) }; oddsCache.set(h, cached); }
  const o = cached.o;
  box.textContent = '';
  const row = (name, mine, theirs, cls) => {
    const r = el('div', 'odds' + (cls || ''));
    r.append(el('span', '', name), el('b', '', mine), el('span', '', theirs));
    box.append(r);
  };
  row('Al llegar al river', 'Tú', o.rivals > 1 ? 'Algún rival' : 'El rival', ' head');
  const now = h.board.length ? E.category(E.evaluate(me.cards.concat(h.board))) : -1;
  for (const [name, cats] of ODDS_ROWS) {
    const sum = list => cats.reduce((s, c) => s + list[c], 0);
    row(name, share(sum(o.me)), share(sum(o.opp)), cats.includes(now) ? ' now' : '');
  }
  box.append(el('div', 'muted', `Ganas la mano: ${share(o.equity)}. Contra ${o.rivals} rival${o.rivals > 1 ? 'es' : ''}; sus cartas no se conocen, se calculan por lo que han hecho.`));
}

/* o: {head, verdict, ok, context, onOpen} */
function adviceBox(box, a, fmt, o = {}) {
  box.textContent = '';
  if (o.verdict) box.append(el('div', o.ok ? 'ok' : 'ko', o.verdict));
  box.append(el('div', 'big', label(a, fmt)));
  box.append(el('div', 'short', a.why[a.why.length - 1]));
  const more = el('div', 'hidden'), toggle = el('button', 'link', 'Ver detalle ▾'), doubt = el('button', 'link', 'Tengo una duda');
  more.append(el('div', 'muted', `Ganas ${Math.round(a.equity * 100)}%` + (a.toCall ? ` · necesitas ${Math.round(a.need * 100)}%` : '') + ` · posición ${a.pos}`));
  a.why.slice(0, -1).forEach(w => more.append(el('div', '', w)));
  more.append(el('b', '', 'Para mejorar'));
  lessons(a).forEach(t => more.append(el('div', 'lesson', '• ' + t)));
  const chat = el('div', 'hidden');
  chat.append(askBox(o.context || ''));
  const opened = () => {
    const open = !more.classList.contains('hidden') || !chat.classList.contains('hidden');
    box.classList.toggle('open', open);
    if (o.onOpen) o.onOpen(open);
  };
  toggle.onclick = () => { toggle.textContent = more.classList.toggle('hidden') ? 'Ver detalle ▾' : 'Ocultar detalle ▴'; opened(); };
  doubt.onclick = () => { chat.classList.toggle('hidden'); opened(); };
  const bar = el('div', 'row'); bar.append(toggle, doubt);
  box.append(bar, more, chat);
}

/* Cuenta atrás hasta el siguiente nivel */
function timeLeft() {
  if (game.money || !(cfg.levelMin > 0)) return null;
  const elapsed = (Date.now() - game.t0) / 60000;
  const current = E.levelIndex(elapsed, game.levels, cfg.levelMin);
  let end = 0;
  for (let k = 0; k <= current; k++) end += (game.levels[k] && game.levels[k].min) || cfg.levelMin;
  const sec = Math.max(0, Math.ceil((end - elapsed) * 60));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
setInterval(() => {
  const span = document.querySelector('#table .clock .left');
  if (span && game) span.textContent = timeLeft();
}, 1000);
/* Si estás leyendo el detalle o preguntando, la mano espera */
function onOpen(open) {
  if (open) { hold = true; if (hand.done) { clearTimeout(timer); render(); } }
}
function render() {
  const fmt = fmtFor(game.money);
  $('info').textContent = `${$('mode').selectedOptions[0].text}${cfg.tname ? ' · ' + cfg.tname : ''} · mano ${game.n}${game.money ? '' : ' · nivel ' + (game.level + 1)} · ciegas ${fmt(game.sb)}/${fmt(game.bb)}${game.ante ? ' · ante ' + fmt(game.ante) : ''}`;
  drawTable($('table'), hand, 0, fmt, i => hand.done && hand.showdown && !hand.players[i].folded,
    { title: $('mode').selectedOptions[0].text, level: game.money ? 0 : game.level + 1, left: timeLeft(), blinds: fmt(game.sb) + '-' + fmt(game.bb) + (game.ante ? ' · ante ' + fmt(game.ante) : '') });
  const adv = $('advice'), student = $('student').checked;
  const live = advice && !student, data = live ? advice : feedback;
  adv.classList.toggle('hidden', !data);
  if (data !== shown) {
    shown = data; adv.classList.remove('open');
    if (live) adviceBox(adv, { ...advice, street: hand.street }, fmt, { context: handContext(hand, 0, fmt, advice, '', hand.meta.mode), onOpen });
    else if (feedback) adviceBox(adv, feedback.a, fmt, { verdict: (feedback.previous ? 'Mano anterior · ' : '') + feedback.verdict, ok: feedback.ok, context: feedback.context, onOpen });
  }
  const c = $('controls'); c.textContent = '';
  if (hand.done) {
    if (gameOver()) {
      const b = el('button', 'primary', hand.players[0].stack > 0 ? '¡Has ganado! Nueva partida' : 'Eliminado. Nueva partida');
      b.style.width = '100%'; b.onclick = start; c.append(b);
    } else if (hold) {
      const b = el('button', 'primary', 'Siguiente mano');
      b.style.width = '100%'; b.onclick = () => deal(); c.append(b);
    } else c.append(el('div', 'muted', 'Repartiendo la siguiente mano…'));
  } else if (hand.toAct === 0) {
    const l = E.legal(hand), pot = E.potTotal(hand), p = hand.players[0];
    let input;
    if (l.canRaise) {
      const sizes = el('div', 'sizes'), u = unitOf(game.money);
      input = el('input'); input.type = 'number'; input.step = 'any';
      const set = v => input.value = Math.max(l.minTo, Math.min(l.maxTo, Math.round(v))) / u;
      set(advice && advice.action === 'raise' && !$('student').checked ? advice.to : l.minTo);
      const base = hand.currentBet, after = pot + l.toCall;
      for (const [t, v] of [['Mín', l.minTo], ['½ bote', base + after / 2], ['⅔ bote', base + after * 2 / 3], ['Bote', base + after], ['All-in', l.maxTo]]) {
        const b = el('button', '', t); b.onclick = () => set(v); sizes.append(b);
      }
      sizes.append(input); c.append(sizes);
    }
    const row = el('div', 'actions');
    const btn = (t, cls, fn, off) => { const b = el('button', cls, t); b.onclick = fn; b.disabled = !!off; row.append(b); };
    btn('No ir', 'fold', () => heroAct('fold'), l.canCheck);
    btn(l.canCheck ? 'Pasar' : fmt(l.toCall) + '\nIgualar', 'mid', () => heroAct(l.canCheck ? 'check' : 'call'));
    btn('Subir', 'up', () => heroAct('raise', Math.round(Number(input.value) * unitOf(game.money))), !l.canRaise);
    c.append(row);
    if (l.canRaise) {
      const up = row.lastChild, verb = hand.currentBet ? 'Subir a' : 'Apostar';
      const relabel = () => {
        const v = Math.round(Number(input.value) * unitOf(game.money));
        up.textContent = v >= l.maxTo ? 'All-in\n' + verb + ' ' + fmt(l.maxTo) : verb + '\n' + fmt(Math.max(l.minTo, v));
      };
      input.oninput = relabel;
      c.querySelectorAll('.sizes button').forEach(b => b.addEventListener('click', relabel));
      relabel();
    }
    if (p.stack <= 0) c.textContent = '';
  }
  oddsBox($('odds'), hand, 0);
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
  const snap = h => ({ ...h, board: h.board.slice(), log: h.log.slice(), winners: h.winners.slice(), players: h.players.map((p, i) => ({ ...p, pre: { ...p.pre }, shown: x.players[i].shown })) });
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
  drawTable($('rtable'), f.state, x.hero, fmt, i => !!x.players[i].shown && frame === frames.length - 1,
    { title: x.mode || 'Historial', blinds: fmt(x.sb) + '-' + fmt(x.bb) + (x.ante ? ' · ante ' + fmt(x.ante) : '') });
  $('prevStep').disabled = !frame; $('nextStep').disabled = frame === frames.length - 1;
  const box = $('radvice');
  oddsBox($('rodds'), f.state, x.hero);
  if (f.advice) {
    const same = matches(f.ev.type, f.advice.action);
    box.classList.remove('open');
    adviceBox(box, { pot: E.potTotal(f.state), eff: f.state.players[x.hero].stack / x.bb, street: f.state.street, ...f.advice }, fmt,
      { verdict: (same ? '✔ ' : '✘ ') + 'Lo que hiciste → ' + f.text, ok: same,
        context: handContext(f.state, x.hero, fmt, { pot: E.potTotal(f.state), eff: f.state.players[x.hero].stack / x.bb, ...f.advice }, f.text, x.mode || 'historial de Winamax') });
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
  const b = $('wipe');
  if (b.textContent !== '¿Seguro? Pulsa otra vez') {
    b.textContent = '¿Seguro? Pulsa otra vez';
    return setTimeout(() => b.textContent = 'Borrar', 3000);
  }
  b.textContent = 'Borrar';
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
const SPOT_NAMES = { btn: 'Botón, nadie ha entrado', utg: 'UTG (primero), nadie ha entrado', hj: 'HJ, nadie ha entrado', co: 'CO, nadie ha entrado', sb: 'Ciega pequeña, todos se han tirado',
  bbBtn: 'Ciega grande contra subida del botón', bbSb: 'Ciega grande contra subida de la ciega pequeña', bbUtg: 'Ciega grande contra subida del UTG', btnCo: 'Botón contra subida del CO', bbPush: 'Ciega grande contra all-in del botón' };
const ACTIONS = { raise: ['Sube', 'a-raise'], allin: ['All-in', 'a-allin'], call: ['Iguala', 'a-call'], check: ['Pasa', 'a-check'], fold: ['Tira', 'a-fold'] };
/* Resume casillas como en los libros: «77+», «A2s+», «KTo-K8o» */
function compact(keys) {
  const has = new Set(keys), R = E.RANKS, out = [];
  const runs = (list, top) => {
    let start = -1;
    for (let i = 0; i <= list.length; i++) {
      if (i < list.length && has.has(list[i])) { if (start < 0) start = i; continue; }
      if (start < 0) continue;
      const a = list[start], b = list[i - 1];
      out.push(a === b ? a : start === 0 && top ? b + '+' : a + '-' + b);
      start = -1;
    }
  };
  runs(Array.from({ length: 13 }, (_, i) => R[12 - i] + R[12 - i]), true);
  for (const t of ['s', 'o']) for (let h = 12; h > 0; h--) runs(Array.from({ length: h }, (_, i) => R[h] + R[h - 1 - i] + t), true);
  return out.join(', ');
}
const charts = {};
function renderChart() {
  const table = $('cTable').value, three = table === 'expresso' || table === 'trident', players = three ? 3 : 6;
  const spot = $('cSpot').value, depth = +$('cDepth').value;
  const ante = table !== 'expresso';
  const id = [players, spot, depth, ante].join();
  const data = charts[id] || (charts[id] = E.chart(players, spot, depth, ante));
  const g = $('chart'); g.textContent = '';
  for (let r = 14; r >= 2; r--) for (let c = 14; c >= 2; c--) {
    const k = E.RANKS[Math.max(r, c) - 2] + E.RANKS[Math.min(r, c) - 2] + (r === c ? '' : r > c ? 's' : 'o');
    g.append(el('div', ACTIONS[data[k]][1], k));
  }
  const legend = $('legend'), lists = $('lists'); legend.textContent = ''; lists.textContent = '';
  for (const [act, [name, cls]] of Object.entries(ACTIONS)) {
    const keys = Object.keys(data).filter(k => data[k] === act);
    if (!keys.length) continue;
    const share = keys.reduce((s, k) => s + (k.length === 2 ? 6 : k[2] === 's' ? 4 : 12), 0) / 1326;
    const chip = el('span', cls, `${name} ${Math.round(share * 100)}%`);
    chip.style.background = { raise: 'var(--accent)', allin: '#d4302b', call: '#1f9d57', check: '#1d6fb8', fold: 'var(--panel2)' }[act];
    chip.style.color = act === 'raise' ? '#111' : '#fff';
    legend.append(chip);
    const row = el('div', 'list');
    row.append(el('b', '', name + ': '), act === 'fold' ? 'todas las demás.' : compact(keys));
    lists.append(row);
  }
}
function fillChartOptions() {
  const three = ['expresso', 'trident'].includes($('cTable').value);
  const spot = $('cSpot'); spot.textContent = '';
  Object.keys(E.SPOTS[three ? 3 : 6]).forEach(k => spot.append(new Option(SPOT_NAMES[k], k)));
  const depth = $('cDepth'); depth.textContent = '';
  (three ? [[25, '25 ciegas (inicio)'], [15, '15 ciegas'], [10, '10 ciegas'], [6, '6 ciegas']] : [[100, '100 ciegas (inicio)'], [40, '40 ciegas'], [20, '20 ciegas'], [10, '10 ciegas']])
    .forEach(([v, t]) => depth.append(new Option(t, v)));
}
$('cTable').onchange = () => { fillChartOptions(); renderChart(); };
$('cSpot').onchange = $('cDepth').onchange = renderChart;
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

/* ---------- Diccionario para principiantes: [palabra, qué es, ejemplo] ---------- */
const WORDS = {
  'Lo que puedes hacer': [
    ['Fold · Tirar · No ir', 'Abandonas la mano. No pones nada más.', 'Te reparten 72 y alguien sube: te tiras.'],
    ['Check · Pasar', 'No apuestas y sigues en la mano. Solo se puede si nadie ha apostado.', 'Sale el flop, nadie apuesta y tú pasas.'],
    ['Call · Igualar · Pagar', 'Pones lo mismo que ha apostado el otro para seguir.', 'Te apuestan 100: pones 100.'],
    ['Bet · Apostar', 'El primero que pone fichas después del flop.', 'En el flop nadie ha puesto nada y tú apuestas 60.'],
    ['Raise · Subir', 'Pones más de lo que han puesto. Los demás tienen que igualar o tirarse.', 'La ciega grande es 20 y subes a 60.'],
    ['All-in', 'Metes todas tus fichas.', 'Te quedan 200 y los pones todos.'],
    ['Limp · Limpear', 'Entrar antes del flop solo igualando la ciega grande, sin subir. Quien lo hace es un «limper». Casi siempre es mejor subir o tirarse.', 'Ciegas 10/20 y pones 20 sin subir: has limpeado.'],
    ['3-bet · Resubir', 'Volver a subir a alguien que ya ha subido. La siguiente subida es el 4-bet.', 'Uno sube a 60 y tú a 180: eso es un 3-bet.'],
    ['C-bet · Apuesta de continuación', 'Subiste antes del flop y sigues apostando en el flop.', 'Subes, te igualan, sale el flop y apuestas otra vez.'],
    ['Farol · Semifarol', 'Farol: apuestas sin tener nada para que el otro se tire. Semifarol: aún no tienes nada, pero puedes ligarlo.', 'Apuestas con cuatro cartas del mismo palo: semifarol.']
  ],
  'La mesa y las posiciones': [
    ['Botón (D · BTN)', 'Quien lleva la ficha de repartidor. Después del flop habla el último: es la mejor posición. Rota en cada mano.', 'En el botón puedes jugar más manos.'],
    ['Ciega pequeña (SB · CP)', 'El jugador a la izquierda del botón. Pone media apuesta obligatoria antes de ver cartas.', 'Con ciegas 10/20, pone 10.'],
    ['Ciega grande (BB · CG)', 'El siguiente. Pone la apuesta obligatoria entera.', 'Con ciegas 10/20, pone 20.'],
    ['UTG', 'El primero en hablar antes del flop. La posición más difícil.', 'Aquí juega solo manos fuertes.'],
    ['HJ y CO', 'Los dos asientos antes del botón. El CO está justo antes.', 'Desde el CO ya puedes abrir más manos.'],
    ['Posición', 'El orden en que hablas. Hablar después es ventaja: ya sabes lo que han hecho.', ''],
    ['Heads-up', 'Jugar uno contra uno.', ''],
    ['Ante', 'Una apuesta pequeña obligatoria que ponen todos en cada mano.', '']
  ],
  'Las fases de la mano': [
    ['Preflop', 'Antes de salir ninguna carta común. Solo tienes tus dos cartas.', ''],
    ['Flop', 'Las tres primeras cartas comunes.', ''],
    ['Turn', 'La cuarta carta.', ''],
    ['River', 'La quinta y última carta.', ''],
    ['Showdown', 'Se enseñan las cartas y gana la mejor jugada.', '']
  ],
  'Fichas y números': [
    ['Stack · Pila', 'Las fichas que tienes.', ''],
    ['Ciegas como medida (BB)', 'La pila se cuenta en ciegas grandes.', '500 fichas con ciega de 20 son 25 ciegas.'],
    ['Bote · Pot', 'Todas las fichas apostadas en la mano.', ''],
    ['Pot odds · Precio del bote', 'Cuánto pagas comparado con lo que puedes ganar.', 'Bote de 100 y pagas 50: necesitas ganar 1 de cada 3 veces.'],
    ['Equity', 'Tu probabilidad de ganar la mano.', 'AA contra una mano cualquiera gana un 85%.'],
    ['Outs', 'Las cartas que te faltan por salir y te arreglan la mano.', 'Con cuatro corazones quedan 9 corazones que te sirven.'],
    ['Proyecto', 'Te falta una carta para color o escalera.', ''],
    ['ICM', 'Cuánto valen tus fichas en premios. En torneos, arriesgarlo todo cuesta más de lo que parece.', ''],
    ['KO · Recompensa', 'Torneos donde cobras por eliminar a un jugador.', '']
  ],
  'Las manos y las tablas': [
    ['s · suited', 'Las dos cartas del mismo palo.', 'AKs: as y rey de corazones.'],
    ['o · offsuit', 'Las dos cartas de distinto palo.', 'AKo: as de picas y rey de tréboles.'],
    ['El signo +', 'Esa mano y las mejores de su grupo.', '77+ es de 77 hasta AA. A9s+ es A9s, ATs, AJs, AQs y AKs.'],
    ['T', 'El diez.', 'T9s es diez y nueve del mismo palo.'],
    ['Pareja de mano', 'Tus dos cartas son iguales.', '22 es la más baja y AA la más alta.'],
    ['Kicker', 'La carta que desempata.', 'Los dos tenéis pareja de ases: gana quien tenga la otra carta más alta.']
  ],
  'Lo que oirás en cursos y vídeos': [
    ['HUD', 'Paneles con estadísticas de los rivales sobre la mesa.', ''],
    ['VPIP', 'En cuántas manos entra alguien poniendo dinero por decisión propia.', 'VPIP 60: entra en muchísimas.'],
    ['PFR', 'En cuántas manos sube antes del flop.', ''],
    ['Rango', 'El conjunto de manos que alguien puede tener según lo que ha hecho.', ''],
    ['Tilt', 'Jugar enfadado o nervioso y decidir mal.', ''],
    ['Bankroll', 'El dinero que separas solo para jugar.', '']
  ]
};
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function renderWords() {
  const q = plain($('search').value.trim()), box = $('glossary');
  box.textContent = '';
  for (const [group, list] of Object.entries(WORDS)) {
    const hits = list.filter(w => !q || plain(w.join(' ')).includes(q));
    if (!hits.length) continue;
    const panel = el('div', 'panel');
    panel.append(el('h3', '', group));
    hits.forEach(([word, what, example]) => {
      const t = el('div', 'term');
      t.append(el('b', '', word), el('div', '', what));
      if (example) t.append(el('div', 'ex', 'Ejemplo: ' + example));
      panel.append(t);
    });
    box.append(panel);
  }
  if (!box.children.length) box.append(el('div', 'panel muted', 'No encuentro esa palabra. Pregúntala en «Tengo una duda».'));
}
$('search').oninput = renderWords;
renderWords();

/* ---------- Entrenador de outs ---------- */
let drill = null, drillScore = load('mesaOuts') || { ok: 0, total: 0, streak: 0 };
const rankText = c => E.RANKS[E.rankOf(c) - 2].replace('T', '10');
function explainOuts(d) {
  const all = d.hole.concat(d.board);
  const flush = d.outs.filter(c => [5, 8].includes(E.category(E.evaluate(all.concat(c)))));
  const straight = d.outs.filter(c => !flush.includes(c));
  const parts = [];
  if (flush.length) parts.push(`Color: quedan ${flush.length} ${SYM[E.suitOf(flush[0])]}.`);
  if (straight.length) parts.push(`Escalera: ${straight.length} carta${straight.length > 1 ? 's' : ''} más (${[...new Set(straight.map(rankText))].join(' y ')}${flush.length ? ', sin repetir las del color' : ''}).`);
  const flop = d.board.length === 3;
  parts.push(`Total: ${d.outs.length} outs. ${flop ? 'En el flop, por 4' : 'En el turn, por 2'}: ${d.outs.length} × ${flop ? 4 : 2} = ${d.rule}%. El cálculo exacto es ${Math.round(d.exact * 100)}%.`);
  return parts;
}
function newDrill() { drill = { ...E.outsDrill(), outsPick: null, pctPick: null }; renderDrill(); }
function renderDrill() {
  const d = drill, box = $('drillBody'), flop = d.board.length === 3;
  box.textContent = '';
  const cards = (title, list) => { const r = el('div', 'drillrow'); r.append(el('div', 'muted', title)); list.forEach(c => r.append(cardEl(c))); box.append(r); };
  cards('Tus cartas', d.hole);
  cards(flop ? 'Flop (faltan turn y river)' : 'Turn (falta el river)', d.board);
  const picks = (question, options, key, right, suffix) => {
    box.append(el('div', 'drillrow', question));
    const row = el('div', 'picks');
    options.forEach(v => {
      const done = d[key] != null;
      const b = el('button', done && v === right ? 'good' : done && v === d[key] ? 'bad' : '', v + suffix);
      b.disabled = done;
      b.onclick = () => {
        d[key] = v;
        if (key === 'pctPick') {
          const ok = d.outsPick === d.outs.length && v === d.rule;
          drillScore = { ok: drillScore.ok + (ok ? 1 : 0), total: drillScore.total + 1, streak: ok ? drillScore.streak + 1 : 0 };
          store('mesaOuts', drillScore);
        }
        renderDrill();
      };
      row.append(b);
    });
    box.append(row);
  };
  picks('1. ¿Cuántos outs tienes para escalera o color?', E.OUT_COUNTS, 'outsPick', d.outs.length, '');
  if (d.outsPick != null) picks(flop ? '2. ¿Qué porcentaje tienes de ligar entre turn y river?' : '2. ¿Qué porcentaje tienes de ligar en el river?', E.OUT_COUNTS.map(n => n * (flop ? 4 : 2)), 'pctPick', d.rule, '%');
  if (d.pctPick != null) {
    const ok = d.outsPick === d.outs.length && d.pctPick === d.rule;
    box.append(el('div', 'drillrow ' + (ok ? 'ok' : 'bad'), ok ? '✓ Bien.' : '✗ Casi. Mira cómo sale:'));
    explainOuts(d).forEach(t => box.append(el('div', '', t)));
    const next = el('button', 'primary drillrow', 'Siguiente mano');
    next.onclick = newDrill;
    box.append(next);
  }
  box.append(el('div', 'muted drillrow', `Aciertos: ${drillScore.ok} de ${drillScore.total} · Racha: ${drillScore.streak}`));
}
$('drill').addEventListener('toggle', () => { if ($('drill').open && !drill) newDrill(); });

function show(tab) {
  window.scrollTo(0, 0);
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === tab));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'play' && hand) render();
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.tab));
$('start').onclick = start;
$('student').onchange = () => { feedback = ''; if (hand) render(); };
renderSetup(); renderSaved(); renderSource(); renderRanges(); fillChartOptions(); renderChart();
})();
