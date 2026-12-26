// First-match hints: one short line above the controls, each shown until its moment has passed once.
// Never blocks a button and never stops a clock.
const KEY = 'zindanpoly.coach';
let seen = null, live = null;

function load() {
  if (seen) return seen;
  try { seen = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { seen = new Set(); }
  return seen;
}
function mark(id) {
  load().add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch { /* private browser */ }
}

const TILE = {
  unowned_dungeon: ['dungeon', 'Savaşı kazanırsan tapuyu yarı fiyatına alırsın.'],
  unowned_asset: ['asset', 'Bu kare savaşta güç verir, gelen rakipten kira toplar.'],
  rival_dungeon: ['rival', 'Haraç öde ya da canavarı yenip ücretsiz geç.'],
  own_property: ['own', 'Geliştirdikçe hem haraç hem canavarın gücü artar.']
};

// The hint that fits what the player is looking at, as [id, text], or null
export function hintFor(state, meId) {
  const me = state?.players.find((p) => p.id === meId), c = state?.activeCombat;
  if (!me || me.isBot || state.status !== 'playing') return null;
  if (state.pendingTrade?.sellerId === meId && !c) return ['trade', 'Rakibin bu tapuyu istiyor. Satmak zorunda değilsin.'];
  if (state.phase === 'AUCTION') return state.auction?.stage === 'BID' ? ['auction', 'Teklifler gizli. En yüksek veren tapuyu alır ve teklifini öder.'] : null;
  if (c && c.stage === 'BATTLE') {
    const unit = c.units?.find((u) => u.uid === meId && u.alive);
    if (!unit) return null;
    if (c.intent?.counter && c.intent.targetUid === meId) {
      return ['counter', state.settings?.timedStrike ? 'Ağır darbe sana geliyor. İbre altındayken Savun, canavar sersemlesin.' : 'Ağır darbe sana geliyor. Savun, canavar sersemlesin.'];
    }
    return c.goldAt ? ['timed', 'İbre altın bölgedeyken dokun: hamlen %25 güçlenir.'] : null;
  }
  if (c && state.phase === 'COMBAT_NEGOTIATION') {
    if (c.feast && c.fighterId === meId) return ['gear', 'Altınını şimdi harca: bu savaşı kazanırsan maç senin.'];
    if (c.feast && !c.passedPlayerIds.includes(meId)) return ['feast', 'Altınınla ejderhayı besle, şampiyonluğu engelle.'];
    if (c.fighterId === meId) return c.helpOffers?.length ? ['support', 'Destekçi yanında savaşır, zaferde altından pay alır.'] : null;
    return c.passedPlayerIds.includes(meId) ? null : ['side', 'Destek pay kazandırır. Köstek savaşçıyı durdurabilir ama düşersen kaybedersin.'];
  }
  if (state.currentPlayerId !== meId) return null;
  if (state.phase === 'PRE_ROLL') return me.shackled && !me.inJail ? ['shackle', 'Pranga laneti: bu atış tek zar. Can iksiri laneti siler.'] : ['roll', 'Zarları at. Çift gelirse altın kazanırsın.'];
  if (state.phase === 'TILE_CHOICE') return TILE[state.pendingChoice?.type] || null;
  if (state.phase === 'POST_ACTION' && !me.upgradedThisTurn &&
      Object.values(state.boardState).some((s) => s.ownerId === meId && s.level < 5 && me.gold >= (s.metrics?.upgradeCost ?? Infinity))) {
    return ['upgrade', 'Mülkler sekmesinden her tur bir mülkünü geliştirebilirsin.'];
  }
  return null;
}

export function showHint(el, state, meId, busy = false) {
  const hint = busy ? null : hintFor(state, meId);
  if (live && live !== hint?.[0] && !busy) { mark(live); live = null; }
  const show = hint && !load().has(hint[0]);
  el.hidden = !show;
  if (!show) return;
  live = hint[0];
  if (el.dataset.hint !== hint[0]) {
    el.dataset.hint = hint[0];
    el.querySelector('span').textContent = hint[1];
  }
}
export function dismissHint(el) {
  if (live) mark(live);
  live = null;
  el.hidden = true;
}
