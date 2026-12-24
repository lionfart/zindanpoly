// Progress between matches: stars, daily quests and the wardrobe. Kept in this browser only.
// Everything here is cosmetic; no rule of the game reads it.
const KEY = 'zindanpoly.profile';

export const HERO_LOOKS = {
  classic: { name: 'Klasik', price: 0 }, night: { name: 'Gece', price: 150 }, frost: { name: 'Kırağı', price: 180 }, ember: { name: 'Kor', price: 220 },
  emerald: { name: 'Zümrüt', price: 220 }, shadow: { name: 'Gölge', price: 300 }, gold: { name: 'Altın', price: 500 }
};
export const DICE_LOOKS = {
  ivory: { name: 'Fildişi', price: 0 }, ember: { name: 'Kor', price: 120 }, frost: { name: 'Buz', price: 120 }, jade: { name: 'Yeşim', price: 160 },
  bone: { name: 'Kemik', price: 200 }, void: { name: 'Boşluk', price: 260 }, royal: { name: 'Hükümdar', price: 400 }
};
// id: [event, goal, stars, text]. Three different events are drawn each day.
export const QUESTS = {
  slay: ['slay', 3, 45, '3 canavar yen'], buy: ['buy', 4, 40, '4 mülk al'], upgrade: ['upgrade', 3, 40, '3 mülk geliştir'], doubles: ['doubles', 2, 40, '2 kez çift zar at'],
  lap: ['lap', 2, 40, '2 kez meydandan geç'], toll: ['toll', 250, 45, '250G haraç topla'], help: ['help', 2, 45, '2 savaşa destek ol'], sabotage: ['sabotage', 1, 40, '1 kez köstek ol'],
  finish: ['finish', 2, 50, '2 maç bitir'], champion: ['champion', 1, 70, '1 maç kazan']
};

export const dayOf = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// The same three quests for everyone on a given day
export function questsFor(day) {
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const ids = Object.keys(QUESTS), out = [];
  while (out.length < 3) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    out.push(ids.splice(h % ids.length, 1)[0]);
  }
  return out;
}

export function freshProfile(day = dayOf()) {
  return { v: 1, stars: 0, hero: ['classic'], dice: ['ivory'], look: { hero: 'classic', dice: 'ivory' }, day, quests: questsFor(day).map((id) => ({ id, have: 0, done: false })), played: 0, won: 0 };
}

// Repairs anything missing or unknown and turns the page to a new day
export function normalise(raw, day = dayOf()) {
  const p = freshProfile(day);
  if (!raw || typeof raw !== 'object') return p;
  const whole = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  p.stars = whole(raw.stars);
  p.played = whole(raw.played);
  p.won = whole(raw.won);
  for (const [slot, all] of [['hero', HERO_LOOKS], ['dice', DICE_LOOKS]]) {
    if (Array.isArray(raw[slot])) p[slot] = [...new Set([p[slot][0], ...raw[slot].filter((id) => Object.hasOwn(all, id))])];
    if (p[slot].includes(raw.look?.[slot])) p.look[slot] = raw.look[slot];
  }
  if (raw.day === day && Array.isArray(raw.quests)) {
    for (const q of p.quests) {
      const old = raw.quests.find((o) => o?.id === q.id);
      if (old) { q.have = Math.min(QUESTS[q.id][1], whole(old.have)); q.done = Boolean(old.done); }
    }
  }
  return p;
}

// Adds progress; returns the quests completed by it (their stars are already paid)
export function track(p, event, amount = 1) {
  const finished = [];
  for (const q of p.quests) {
    const [kind, goal, stars] = QUESTS[q.id];
    if (kind !== event || q.done || amount <= 0) continue;
    q.have = Math.min(goal, q.have + amount);
    if (q.have >= goal) { q.done = true; p.stars += stars; finished.push(q.id); }
  }
  return finished;
}

// Stars for a finished match: place, monsters slain, scaled by how long a match was chosen
export function matchReward(rank, slain, winLevel = 8) {
  const base = [45, 30, 22, 16][Math.max(0, Math.min(3, rank))] + 3 * Math.min(10, Math.max(0, slain));
  return Math.round(base * Math.max(0.5, Math.min(1.5, winLevel / 8)));
}

export function choose(p, slot, id) {
  const all = slot === 'hero' ? HERO_LOOKS : slot === 'dice' ? DICE_LOOKS : null;
  if (!all || !Object.hasOwn(all, id)) return { error: 'Böyle bir görünüm yok.' };
  if (!p[slot].includes(id)) {
    const missing = all[id].price - p.stars;
    if (missing > 0) return { error: `${missing} yıldız eksik.` };
    p.stars -= all[id].price;
    p[slot].push(id);
    p.look[slot] = id;
    return { ok: true, bought: true };
  }
  p.look[slot] = id;
  return { ok: true };
}

// What the player did between two states, as [event, amount]
export function readEvents(prev, next, id) {
  if (!prev || !next || prev.roomId !== next.roomId) return [];
  const a = prev.players.find((p) => p.id === id), b = next.players.find((p) => p.id === id), out = [];
  if (!a || !b || b.isBot) return out;
  const more = (event, key) => { const d = (b.stats?.[key] || 0) - (a.stats?.[key] || 0); if (d > 0) out.push([event, d]); };
  more('slay', 'monstersSlain');
  more('toll', 'tollsCollected');
  more('help', 'helpedCount');
  more('sabotage', 'sabotagedCount');
  let bought = 0, improved = 0;
  for (const [i, now] of Object.entries(next.boardState || {})) {
    const was = prev.boardState?.[i];
    if (!was || now.ownerId !== id) continue;
    if (was.ownerId !== id) bought++;
    else if (now.level > was.level) improved += now.level - was.level;
  }
  if (bought) out.push(['buy', bought]);
  if (improved) out.push(['upgrade', improved]);
  if (prev.phase === 'PRE_ROLL' && prev.currentPlayerId === id && next.phase !== 'PRE_ROLL' && next.lastDice && prev.round === next.round) {
    const [x, y] = next.lastDice;
    if (x === y) out.push(['doubles', 1]);
  }
  const lap = next.lastWorldScaleEvent;
  if (lap && lap.id !== prev.lastWorldScaleEvent?.id && lap.playerName === b.name) out.push(['lap', 1]);
  if (prev.status === 'playing' && next.status === 'finished') {
    out.push(['finish', 1]);
    if (next.winner?.id === id) out.push(['champion', 1]);
  }
  return out;
}

export function load() {
  try { return normalise(JSON.parse(localStorage.getItem(KEY))); } catch { return freshProfile(); }
}
export function save(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private browser: progress lasts for this visit */ }
}
