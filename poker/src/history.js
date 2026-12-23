/* Lector de historiales de Winamax. Solo admite manos TERMINADAS (con *** SUMMARY ***). */
(function (root) {
'use strict';
const E = typeof module !== 'undefined' ? require('./engine.js') : root.Engine;

function parseHistory(text) {
  const chunks = text.replace(/\r/g, '').split(/(?=^Winamax Poker - )/m).filter(c => c.startsWith('Winamax Poker'));
  const hands = [], skipped = [];
  for (const c of chunks) {
    try { hands.push(parseHand(c)); } catch (e) { skipped.push(e.message); }
  }
  return { hands, skipped };
}
function parseHand(text) {
  if (!/^\*\*\* SUMMARY \*\*\*/m.test(text)) throw new Error('mano sin terminar');
  const lines = text.split('\n');
  const head = lines[0];
  if (!/Holdem no limit/i.test(head)) throw new Error('no es Holdem No Limit');
  const money = /€/.test((head.match(/Holdem no limit \(([^)]*)\)/i) || [])[1] || '');
  const unit = money ? 100 : 1;
  const num = s => Math.round(parseFloat(s.replace('€', '')) * unit);
  const blinds = head.match(/Holdem no limit \(([^)]*)\)/i)[1].split('/').map(num);
  const [sb, bb] = blinds.slice(-2), ante = blinds.length === 3 ? blinds[0] : 0;
  const table = lines.find(l => l.startsWith('Table:')) || '';
  const buttonSeat = +(table.match(/Seat #(\d+) is the button/) || [])[1];
  const hand = { id: (head.match(/HandId: #([\d-]+)/) || [])[1] || '', date: (head.match(/(\d{4}\/\d\d\/\d\d \d\d:\d\d)/) || [])[1] || '',
    money, sb, bb, ante, players: [], posts: [], events: [], hero: -1, heroCards: [], won: {} };
  let section = 'SEATS';
  const who = line => {
    let best = -1;
    hand.players.forEach((p, i) => { if (line.startsWith(p.name + ' ') && (best < 0 || p.name.length > hand.players[best].name.length)) best = i; });
    return best;
  };
  const cardsIn = s => (s.match(/[2-9TJQKA][shdc]/g) || []).map(E.card);
  for (const line of lines.slice(1)) {
    const sec = line.match(/^\*\*\* ([^*]+?) \*\*\*(.*)$/);
    if (sec) {
      section = sec[1];
      if (/^(FLOP|TURN|RIVER)$/.test(section)) {
        const c = cardsIn(sec[2]);
        hand.events.push({ cards: section === 'FLOP' ? c.slice(0, 3) : c.slice(-1) });
      }
      continue;
    }
    if (section === 'SEATS') {
      const m = line.match(/^Seat (\d+): (.+) \(([\d.]+€?)(?:, [^)]*)?\)\s*$/);
      if (m) hand.players.push({ seat: +m[1], name: m[2], stack: num(m[3]) });
      continue;
    }
    if (section === 'SUMMARY') continue;
    let m = line.match(/^Dealt to (.+) \[(.+)\]/);
    if (m) { hand.hero = hand.players.findIndex(p => p.name === m[1]); hand.heroCards = cardsIn(m[2]); continue; }
    const i = who(line);
    if (i < 0) continue;
    const rest = line.slice(hand.players[i].name.length + 1);
    if ((m = rest.match(/^posts (ante|small blind|big blind)?.*?([\d.]+€?)(?: and is all-in)?(?: out of position)?\s*$/)))
      hand.posts.push({ seat: i, type: m[1] === 'ante' ? 'ante' : 'blind', big: m[1] === 'big blind', small: m[1] === 'small blind', amount: num(m[2]) });
    else if (/^folds/.test(rest)) hand.events.push({ seat: i, type: 'fold' });
    else if (/^checks/.test(rest)) hand.events.push({ seat: i, type: 'check' });
    else if ((m = rest.match(/^calls ([\d.]+€?)/))) hand.events.push({ seat: i, type: 'call', amount: num(m[1]) });
    else if ((m = rest.match(/^bets ([\d.]+€?)/))) hand.events.push({ seat: i, type: 'raise', to: num(m[1]) });
    else if ((m = rest.match(/^raises [\d.]+€? to ([\d.]+€?)/))) hand.events.push({ seat: i, type: 'raise', to: num(m[1]) });
    else if ((m = rest.match(/^collected ([\d.]+€?)/))) hand.won[i] = (hand.won[i] || 0) + num(m[1]);
    else if ((m = rest.match(/^shows \[(.+?)\]/))) hand.players[i].shown = cardsIn(m[1]);
  }
  if (hand.hero < 0 || hand.heroCards.length !== 2) throw new Error('sin cartas propias');
  hand.button = hand.players.findIndex(p => p.seat === buttonSeat);
  if (hand.button < 0) hand.button = 0;
  return hand;
}

/* Reproduce la mano paso a paso. onStep(estado, evento, siguiente) */
function replay(hand, onStep) {
  const h = E.newHand({ players: hand.players.map(p => ({ name: p.name, stack: p.stack })), button: hand.button,
    sb: hand.sb, bb: hand.bb, ante: hand.ante, posts: hand.posts, deck: [] });
  const big = hand.posts.find(x => x.big), small = hand.posts.find(x => x.small);
  if (big) h.bbSeat = big.seat;
  if (small) h.sbSeat = small.seat;
  h.players[hand.hero].cards = hand.heroCards.slice();
  h.toAct = h.bbSeat;
  for (const ev of hand.events) {
    if (h.done) break;
    if (ev.cards) { if (onStep) onStep(h, ev); E.openStreet(h, ev.cards, true); continue; }
    h.toAct = ev.seat;
    if (onStep) onStep(h, ev);
    E.act(h, ev.type, ev.to, true);
  }
  return h;
}
const heroNet = hand => {
  const h = hand.players.map(() => 0);
  const bet = hand.players.map(() => 0);
  let cur = 0;
  for (const x of hand.posts) { h[x.seat] += x.amount; if (x.type !== 'ante') { bet[x.seat] += x.amount; cur = Math.max(cur, bet[x.seat]); } }
  for (const ev of hand.events) {
    if (ev.cards) { bet.fill(0); cur = 0; }
    else if (ev.type === 'call') { h[ev.seat] += ev.amount; bet[ev.seat] += ev.amount; }
    else if (ev.type === 'raise') { h[ev.seat] += ev.to - bet[ev.seat]; bet[ev.seat] = ev.to; cur = ev.to; }
  }
  return (hand.won[hand.hero] || 0) - h[hand.hero];
};
const API = { parseHistory, parseHand, replay, heroNet };
if (typeof module !== 'undefined') module.exports = API; else root.Hist = API;
})(this);
