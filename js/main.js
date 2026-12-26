import { ZONE_OF, DICE_LOOKS as DICE_COLORS } from './world3d/build.js';
import * as Profile from './profile.js';
import {paintSeal} from './boardArt.js';
import {cardFacts, cardLock, combatCardFacts, gainedLoot, needsSkillSwap, turnSkillFacts} from './cardFacts.js';
import {relicSky, relicURL} from './relicArt.js';
import {freshCues, showCasts, paintRelicCast, clearCasts} from './relicMotion.js';
// ZindanPoly - Main Client Controller
import { CAMERAS, ZindanVisualEngine } from './worldRenderer.js';
import { monsterSprite, signature } from './monsterMotion.js';
import { chibiPortraitURL } from './chibi.js';
import { showHint, dismissHint } from './coach.js';
import { cardFor, createRuleBook, lessonSeen } from './ruleCards.js';
import { createLink } from './net/link.js';
import { normaliseCode } from './net/roomUtils.js';
import { HERO_CLASSES, BOARD_TILES } from './game/boardData.js';
import { CARDS_POOL } from './game/cardsData.js';
import { ROOM_SETTINGS } from './game/settings.js';

// No server: the room runs in this page or in the browser of the player who opened it (see net/link.js).
const socket = window.zpLink = createLink();
let visualEngine = null;

// A copy, so nothing the interface does can reach the rules of a room running in the same page
const CONFIG = structuredClone({ heroClasses: HERO_CLASSES, boardTiles: BOARD_TILES, cardsPool: CARDS_POOL, roomSettings: ROOM_SETTINGS });

let STATE = null;
let MY_PLAYER_ID = null;
let SELECTED_CLASS = 'warrior';
let SELECTED_TILE_INDEX = -1;
let SELECTED_TILE_POS = { x: 240, y: 120 };
let HOVERED_HERO_ID = null;
let OVERRIDE_ACTOR_ID = null; // Used in Hotseat mode to let any human player play Destek/Köstek cards
let LAST_COMBAT_ID = null;
let LAST_HOTSEAT_COMBAT_ID = null;
let NOTES_PRIMED = false; // false until the first state after load/rejoin has been absorbed silently
const SEEN_NOTE_IDS = new Set();
let STATE_RECEIVED_AT = 0; // local Date.now() when the latest game_state arrived
const SESSION_KEY = 'zindanpoly.session';
const AUTO_GEAR_KEY = 'zindanpoly.quickGear';
function quickGearEnabled() {
  try { return localStorage.getItem(AUTO_GEAR_KEY)!=='false'; }
  catch { return true; }
}

// ==================== HELPERS ====================

function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

// Players this browser controls (one normally; several in same-screen hotseat)
function getMyIds() {
  if (STATE && Array.isArray(STATE.myPlayerIds) && STATE.myPlayerIds.length > 0) return STATE.myPlayerIds;
  return MY_PLAYER_ID ? [MY_PLAYER_ID] : [];
}

function isMine(playerId) {
  return getMyIds().includes(playerId);
}

function myPlayers() {
  if (!STATE) return [];
  return STATE.players.filter((p) => isMine(p.id));
}

function isHost() {
  if (!STATE || STATE.hostId === undefined || STATE.hostId === null) return true;
  return isMine(STATE.hostId);
}

function handSize(p) {
  return p ? (p.handCount ?? (p.hand ? p.hand.length : 0)) : 0;
}

function saveSession(res) {
  if (!res || !res.roomId || !res.playerId) return;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomId: res.roomId, playerId: res.playerId, token: res.token }));
  } catch (e) {}
}

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (e) {}
}

// A guest's place outlives the tab: the same code leads back to the same hero, even in a running match.
const SEATS_KEY = 'zindanpoly.seats';
function keptSeats() {
  try { return JSON.parse(localStorage.getItem(SEATS_KEY)) || []; } catch { return []; }
}
function keepSeat({ roomId, playerId, token }, keep = true) {
  const list = keptSeats().filter((s) => s.roomId !== roomId);
  if (keep) list.unshift({ roomId, playerId, token, at: Date.now() });
  try { localStorage.setItem(SEATS_KEY, JSON.stringify(list.slice(0, 5))); } catch { /* private browser */ }
}
const forgetSeat = (roomId) => keepSeat({ roomId }, false);

// A match left behind by a closed tab: our own, or a seat in the room of a friend.
const SEAT_FRESH_MS = 3 * 3600 * 1000;
let RESUME = null; // { roomId, own }
async function offerResume() {
  const row = document.getElementById('resume-row');
  RESUME = null;
  row.hidden = true;
  if (STATE || loadSession()) return;
  const own = await socket.unfinished(), seat = keptSeats().find((s) => Date.now() - s.at < SEAT_FRESH_MS);
  if (STATE || loadSession() || !(own || seat)) return;
  const mine = own && !(seat?.at > own.at);
  RESUME = { roomId: (mine ? own : seat).roomId, own: Boolean(mine) };
  row.querySelector('b').textContent = mine ? 'Maça devam et' : 'Odana geri dön';
  row.querySelector('small').textContent = mine ? `Tur ${own.round} · Sv. ${own.level}` : seat.roomId;
  row.hidden = false;
}
function setupResume() {
  document.getElementById('btn-resume').onclick = () => {
    if (!RESUME) return;
    window.retroAudio.playBuy();
    if (!RESUME.own) {
      document.getElementById('join-code-input').value = RESUME.roomId;
      document.getElementById('room-browser').showModal();
      return document.getElementById('btn-join-code').click();
    }
    socket.emit('resume_match', {}, (res) => {
      if (!res?.ok) { showToast(res?.error || 'Kayıtlı oyun açılamadı.'); return offerResume(); }
      MY_PLAYER_ID = res.playerId;
      saveSession(res);
    });
  };
  document.getElementById('btn-resume-drop').onclick = () => {
    if (RESUME?.own) socket.discard(RESUME.roomId);
    else if (RESUME) forgetSeat(RESUME.roomId);
    window.retroAudio.playStep();
    offerResume();
  };
  offerResume();
}

// While a bot minds my hero any touch anywhere takes it back.
const autopilotBar = document.getElementById('autopilot-bar');
let hereAt = 0;
function imHere() {
  if (autopilotBar.hidden || Date.now() - hereAt < 800) return;
  hereAt = Date.now();
  socket.emit('im_here', {}, errToast);
}
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, imHere, true);

function showToast(message, kind) {
  let box = document.getElementById('toast-stack');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast-stack';
    box.className = 'toast-stack';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = kind === 'info' ? 'toast-item toast-info' : 'toast-item';
  el.textContent = String(message);
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 300);
  }, 4000);
}

// Show private card notes (server-provided, only for players this browser controls) once each
function processPrivateNotes(state, lootReveal) {
  const mineIds = Array.isArray(state.myPlayerIds) ? state.myPlayerIds : [];
  const multi = mineIds.length > 1;
  const quiet = state.status === 'lobby' || !NOTES_PRIMED || lootReveal;
  for (const p of state.players || []) {
    if (!mineIds.includes(p.id)) continue;
    for (const n of p.privateNotes || []) {
      if (!n || n.id === undefined || SEEN_NOTE_IDS.has(n.id)) continue;
      SEEN_NOTE_IDS.add(n.id);
      if (quiet) continue;
      const text = multi ? `${p.name}: ${n.message}` : String(n.message);
      showToast(text, 'info');
    }
  }
  NOTES_PRIMED = true;
}

// Callback helper: toast any { error } result
function errToast(res) {
  if (res && res.error) showToast(res.error);
}

function returnToLobby() {
  closeCardInspect();
  clearCasts(juiceLayer);
  setTrayTab('');
  clearAutoEnd();
  window.showHeroHoverPopup(null);
  STATE = null;
  lobbyScreen.classList.remove('waiting');
  closeDeedDialog();
  document.body.classList.remove('in-combat','match-finished');
  window.retroAudio.setScene('lobby');
  if (visualEngine) visualEngine.state = null;
  OVERRIDE_ACTOR_ID = null;
  MY_PLAYER_ID = null;
  LAST_COMBAT_ID = null;
  LAST_HOTSEAT_COMBAT_ID = null;
  NOTES_PRIMED = false;
  SEEN_NOTE_IDS.clear();
  lobbyScreen.style.display = 'block';
  gameScreen.style.display = 'none';
  document.body.classList.remove('in-game');
  waitingRoomBox.style.display = 'none';
  roomCodeBadge.style.display = 'none';
  const vm = document.getElementById('victory-modal');
  if (vm) vm.style.display = 'none';
  autopilotBar.hidden = true;
  offerResume();
}

// DOM Elements
const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const roomCodeBadge = document.getElementById('room-code-badge');
const classSelectorGrid = document.getElementById('class-selector-grid');
const playerNameInput = document.getElementById('player-name-input');
const waitingRoomBox = document.getElementById('waiting-room-box');
const waitingRoomTitle = document.getElementById('waiting-room-title');
const waitingSeatsGrid = document.getElementById('waiting-seats-grid');
const stageCanvas = document.getElementById('live-stage-canvas');
const boardCanvas = document.getElementById('board-25d-canvas');
const centerActionDock = document.getElementById('center-action-dock');
const stageTurnName = document.getElementById('stage-turn-name');
const stageJackpotBadge = document.getElementById('stage-jackpot-badge');
const playersHudList = document.getElementById('players-hud-list');
const heroHoverPopup = document.getElementById('hero-hover-popup');
const tileMapPopup = document.getElementById('tile-map-popup');
const ownedAssetsList = document.getElementById('owned-assets-list');
const ownedCountBadge = document.getElementById('owned-count-badge');
const tileInspectorContent = document.getElementById('tile-inspector-content');
const handCardsContainer = document.getElementById('hand-cards-container');
const cardTray = document.getElementById('card-tray');
const adventureLogList = document.getElementById('adventure-log-list');
const liveToastStrip = document.getElementById('live-toast-strip');
const roundIndicator = document.getElementById('round-indicator');
const actorSwitcherBox = document.getElementById('actor-switcher-box');
const activeActorSelect = document.getElementById('active-actor-select');

const CLASS_SKILL_INFO = {
  warrior: { name: 'Savaş Narası', icon: '📣', short: 'Nara', cost: '-15❤️', costText: '-15 Can', desc: 'Savaşta +4 Güç (veya turda +45G & o turluk +3 Güç)' },
  mage: { name: 'Arkana Kehaneti', icon: '🔮', short: 'Kehanet', cost: '40💰', costText: '40 Altın', desc: 'Savaş zarını 6 yapar & +2 Güç (veya turda +1 Kart çeker)' },
  rogue: { name: 'Yankesici Gölge', icon: '🫳', short: 'Çal', cost: '', costText: 'Ücretsiz', desc: 'En zengin rakipten 45G çalar (Savaşta +2 Güç ekler)' },
  paladin: { name: 'Güneş Kutsaması', icon: '☀️', short: 'Kutsa', cost: '30💰', costText: '30 Altın', desc: '+40 Can yeniler, laneti siler (Savaşta +3 Güç ekler)' },
  necromancer: { name: 'Ölüyü Kaldır', icon: '💀', short: 'Kaldır', cost: '-15❤️', costText: '-15 Can', desc: 'Savaşta yanına bir İskelet Asker kaldırır (turda: mezardan +1 Kart)' },
  ranger: { name: 'Tuzak Kur', icon: '🪤', short: 'Tuzak', cost: '25💰', costText: '25 Altın', desc: 'Savaşta canavar -3 Güç, sen +1 Güç (turda: av, +85G +15 Can)' },
  druid: { name: 'Yaban Çağrısı', icon: '🐺', short: 'Çağır', cost: '30💰', costText: '30 Altın', desc: 'Savaşa bir Yaban Kurdu çağırır ve +20 Can (turda: +40 Can, laneti siler)' },
  bard: { name: 'İlham Şarkısı', icon: '🎵', short: 'Şarkı', cost: '35💰', costText: '35 Altın', desc: 'Savaşta takıma +3 Güç ve +12 Can (turda: konser, herkesten 25G bahşiş)' }
};

// ==================== ROOM SETTINGS ====================
const RULES_KEY = 'zindanpoly.rules';
let TABLE_RULES = {}; // the host's choices, remembered for the next room
try { TABLE_RULES = JSON.parse(localStorage.getItem(RULES_KEY)) || {}; } catch { TABLE_RULES = {}; }

function renderRules(box, values, editable) {
  box.innerHTML = Object.entries(CONFIG.roomSettings || {}).map(([id, r]) => {
    const on = values[id] !== false;
    return `<button class="rule" role="switch" aria-checked="${on}" data-rule="${id}" ${editable ? '' : 'disabled'}>
      <span class="rule-ico">${r.icon}</span><span><strong>${r.name}</strong><small>${r.desc}</small></span><i></i></button>`;
  }).join('');
}
function toggleRule(e) {
  const b = e.target.closest('[data-rule]');
  if (!b || b.disabled) return;
  const waiting = STATE?.status === 'lobby', current = waiting ? STATE.settings : TABLE_RULES;
  TABLE_RULES = { ...current, [b.dataset.rule]: current[b.dataset.rule] === false };
  try { localStorage.setItem(RULES_KEY, JSON.stringify(TABLE_RULES)); } catch { /* private browser */ }
  window.retroAudio.playStep();
  if (waiting) socket.emit('room_settings', { settings: TABLE_RULES }, errToast);
  else renderRules(document.getElementById('lobby-rules'), TABLE_RULES, true);
}
function setupTableRules() {
  const dialog = document.getElementById('table-rules');
  document.getElementById('btn-table-rules').onclick = () => {
    renderRules(document.getElementById('lobby-rules'), TABLE_RULES, true);
    dialog.showModal();
  };
  document.getElementById('close-table-rules').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => (e.target === dialog ? dialog.close() : toggleRule(e)));
  document.getElementById('waiting-rules').addEventListener('click', toggleRule);
}

// ==================== RULE CARDS ====================
const ruleBook = createRuleBook(document.getElementById('rules-modal'), { onTurn: () => window.retroAudio.playStep() });
function openRules(at, then) {
  const me = STATE?.players.find((p) => p.id === getEffectiveActorId());
  const look = PROFILE.look.hero === 'classic' ? '' : '~' + PROFILE.look.hero;
  ruleBook.open({
    at, then, settings: STATE?.settings || TABLE_RULES, goal: STATE?.winLevel || getSelectedWinLevel(),
    hero: me?.sprite || CONFIG.heroClasses[SELECTED_CLASS].sprite + look
  });
}

// ==================== HINTS AND REACTIONS ====================
const coachBox = document.getElementById('coach');
coachBox.querySelector('button').onclick = () => dismissHint(coachBox);

const EMOTES = { laugh: '😂', angry: '😡', wow: '😮', thanks: '🙏', cry: '😭', devil: '😈' };
const emoteBox = document.getElementById('emotes'), emoteList = document.getElementById('emote-list');
emoteList.innerHTML = Object.entries(EMOTES).map(([id, e]) => `<button data-emote="${id}">${e}</button>`).join('');
document.getElementById('btn-emote').onclick = () => { emoteList.hidden = !emoteList.hidden; };
emoteList.onclick = (e) => {
  const emote = e.target.closest('[data-emote]')?.dataset.emote;
  if (!emote) return;
  emoteList.hidden = true;
  socket.emit('emote', { emote, actorId: getEffectiveActorId() }, errToast);
};
socket.on('emote', ({ playerId, emote }) => {
  const idx = STATE?.players.findIndex((p) => p.id === playerId) ?? -1;
  if (idx < 0 || !EMOTES[emote]) return;
  const p = STATE.players[idx], pill = playersHudList.children[idx]?.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'emote-pop';
  el.style.setProperty('--hero', p.color);
  el.innerHTML = `${EMOTES[emote]}<small>${escapeHtml(p.name)}</small>`;
  // under the sender's portrait; in a fight the portraits are hidden, so along the top edge instead
  el.style.left = `${pill?.width ? pill.left + pill.width / 2 : innerWidth * (idx + 0.5) / STATE.players.length}px`;
  el.style.top = `${pill?.width ? pill.bottom + 6 : innerHeight * 0.2}px`;
  document.body.appendChild(el);
  window.retroAudio.playStep();
  setTimeout(() => el.remove(), 2300);
});

// ==================== PROGRESS BETWEEN MATCHES ====================
const PROFILE = Profile.load();
let WARDROBE_TAB = 'quests';
let LAST_REWARD = null; // { stars, quests } shown on the victory screen

function dieIcon(look) {
  const c = DICE_COLORS[look], dot = (x, y, f) => `<ellipse cx="${x}" cy="${y}" rx="3.1" ry="${f}" fill="${c.pip}"/>`;
  return `<svg viewBox="0 0 64 64" class="die-look" aria-hidden="true"><path d="M32 4 58 18 32 32 6 18z" fill="${c.body}"/><path d="M6 18 32 32V60L6 46z" fill="${c.body}" style="filter:brightness(.8)"/><path d="M58 18 32 32V60L58 46z" fill="${c.body}" style="filter:brightness(.62)"/>
    <path d="M32 4 58 18V46L32 60 6 46V18zM6 18 32 32 58 18M32 32V60" fill="none" stroke="${c.edge}" stroke-width="2.4" stroke-linejoin="round"/>
    <ellipse cx="32" cy="18" rx="5" ry="2.9" fill="${c.one}"/>${dot(13, 29, 3.6)}${dot(19, 39, 3.6)}${dot(25, 49, 3.6)}${dot(40, 35, 3.6)}${dot(51, 29, 3.6)}${dot(40, 49, 3.6)}${dot(51, 43, 3.6)}</svg>`;
}

function renderProfile() {
  const p = PROFILE, done = p.quests.filter((q) => q.done).length;
  for (const id of ['star-count', 'wardrobe-stars']) document.getElementById(id).textContent = p.stars;
  document.getElementById('quest-count').textContent = `${done}/3`;
  document.querySelectorAll('.wardrobe-tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === WARDROBE_TAB)));
  document.getElementById('wardrobe-title').textContent = WARDROBE_TAB === 'quests' ? 'Bugünün görevleri' : 'Dolap';
  const body = document.getElementById('wardrobe-body');
  if (WARDROBE_TAB === 'quests') {
    body.className = 'quest-list';
    body.innerHTML = p.quests.map((q) => {
      const [, goal, stars, text] = Profile.QUESTS[q.id];
      return `<div class="quest${q.done ? ' done' : ''}"><strong>${text}</strong><span>${q.done ? '✓' : `+${stars} ★`}</span><i style="--p:${(100 * q.have) / goal}%"></i><small>${Math.min(q.have, goal)} / ${goal}</small></div>`;
    }).join('') + '<p class="quest-note">Görevler her gün yenilenir. Yıldızla kostüm ve zar görünümü alırsın, güçleri aynıdır.</p>';
    return;
  }
  const slot = WARDROBE_TAB, all = slot === 'hero' ? Profile.HERO_LOOKS : Profile.DICE_LOOKS;
  body.className = 'look-grid';
  body.innerHTML = Object.entries(all).map(([id, { name, price }]) => {
    const owned = p[slot].includes(id), worn = p.look[slot] === id, short = !owned && p.stars < price;
    const art = slot === 'hero' ? `<img src="${spriteSrc('hero_' + SELECTED_CLASS + (id === 'classic' ? '' : '~' + id), 128)}" class="pixel-art" alt="">` : dieIcon(id);
    return `<button class="look${worn ? ' worn' : ''}${short ? ' short' : ''}" data-look="${id}" aria-pressed="${worn}">${art}<strong>${name}</strong><small>${worn ? 'Seçili' : owned ? 'Kullan' : `${price} ★`}</small></button>`;
  }).join('');
}

function openWardrobe(tab) {
  WARDROBE_TAB = tab;
  renderProfile();
  document.getElementById('wardrobe').showModal();
}

function setupWardrobe() {
  const box = document.getElementById('wardrobe');
  document.getElementById('btn-quests').onclick = () => openWardrobe('quests');
  document.getElementById('btn-wardrobe').onclick = () => openWardrobe('hero');
  document.getElementById('close-wardrobe').onclick = () => box.close();
  box.addEventListener('click', (e) => {
    if (e.target === box) return box.close();
    const tab = e.target.closest('[data-tab]'), look = e.target.closest('[data-look]');
    if (tab) { WARDROBE_TAB = tab.dataset.tab; window.retroAudio.playStep(); renderProfile(); }
    if (!look) return;
    const res = Profile.choose(PROFILE, WARDROBE_TAB, look.dataset.look);
    if (res.error) return showToast(res.error);
    Profile.save(PROFILE);
    if (res.bought) window.retroAudio.playBuy();
    else window.retroAudio.playStep();
    renderProfile();
    renderClassSelector();
  });
  renderProfile();
}

// Quests follow the first human hero of this browser
function trackProgress(prev, next) {
  const me = next.players.find((p) => !p.isBot && isMine(p.id));
  if (!me) return;
  const finished = [];
  for (const [event, amount] of Profile.readEvents(prev, next, me.id)) finished.push(...Profile.track(PROFILE, event, amount));
  if (prev?.status === 'playing' && next.status === 'finished') {
    const order = [...next.players].sort((a, b) => Number(b.id === next.winner?.id) - Number(a.id === next.winner?.id) || b.level - a.level || b.gold - a.gold);
    const stars = Profile.matchReward(order.findIndex((p) => p.id === me.id), me.stats?.monstersSlain || 0, next.winLevel);
    PROFILE.stars += stars;
    PROFILE.played += 1;
    if (next.winner?.id === me.id) PROFILE.won += 1;
    LAST_REWARD = { stars, quests: finished };
  } else for (const id of finished) {
    const [, , stars, text] = Profile.QUESTS[id];
    showToast(`Görev tamam: ${text} · +${stars} ★`, 'info');
  }
  Profile.save(PROFILE);
}

// Initialize Config
function initApp() {
  if (stageCanvas && boardCanvas) {
    visualEngine = window.zpVisualEngine = new ZindanVisualEngine({
      stageCanvas,
      boardCanvas,
      worldCanvas: document.getElementById('world-3d-canvas'),
      onSelectTile: (idx, cssX, cssY) => window.selectTile(idx, cssX, cssY),
      onSelectHero: (id,x,y) => {
        const previous=HOVERED_HERO_ID;
        if (SELECTED_TILE_INDEX >= 0) window.selectTile(-1);
        window.showHeroHoverPopup(previous===id ? null : id,x,y);
      },
      canRollDice: () => {
        if (!STATE || STATE.phase !== 'PRE_ROLL') return false;
        const curr = STATE.players[STATE.turnIndex];
        return Boolean(curr && curr.id === getEffectiveActorId() && !curr.isBot);
      },
      onDiceSettled: () => {
        if (LAST_DOCK_KEY==='travel') renderActionDock();
      },
      onArrive: () => {
        if (!STATE || STATE.activeCombat || STATE.status!=='playing') return;
        renderActionDock();
        syncAutoEnd();
        showHint(coachBox, STATE, getEffectiveActorId());
      },
      onRollDiceClick: () => {
        if (!STATE || STATE.phase !== 'PRE_ROLL') return;
        const curr = STATE.players[STATE.turnIndex];
        const actorId = getEffectiveActorId();
        if (curr && curr.id === actorId && !curr.isBot) {
          window.triggerRollDice();
        }
      }
    });
    // Read layout only when the controls change size, never in the frame loop.
    const top = document.querySelector('.hud-top');
    const bottom = document.querySelector('.hud-bottom');
    const layer = document.querySelector('.hud-layer');
    const obstacles = document.querySelectorAll('.floating-log-wrap, .hud-top > *');
    const arenaLayout = new ResizeObserver(() => {
      const board = boardCanvas.getBoundingClientRect();
      if (!board.height) return;
      visualEngine.pawnObstacles = [...obstacles].map(el => el.getBoundingClientRect())
        .filter(r => r.width && r.height)
        .map(r => ({
          left: (r.left - board.left) / board.width, right: (r.right - board.left) / board.width,
          top: (r.top - board.top) / board.height, bottom: (r.bottom - board.top) / board.height
        }));
      // the strip is hidden in a fight, but the notch above it stays
      const notch = parseFloat(getComputedStyle(layer).getPropertyValue('--notch')) || 0;
      const under = Math.max(top.getBoundingClientRect().bottom - board.top, notch) + 6;
      visualEngine.arenaSpace = {
        top: under / board.height,
        bottom: (bottom.getBoundingClientRect().top - board.top - 12) / board.height
      };
      emoteBox.style.setProperty('--under-hud', `${top.getBoundingClientRect().bottom - board.top}px`);
    });
    for (const el of [boardCanvas, top, bottom, ...obstacles]) if (el) arenaLayout.observe(el);
  }

  for (const icon of document.querySelectorAll('[data-seal]')) {
    const g=icon.getContext('2d');
    g.translate(icon.width/2,icon.height/2);
    g.scale(2,2);
    paintSeal(g,icon.dataset.seal);
  }
  renderClassSelector();
  setupWardrobe();
  setupTableRules();
  setupEventListeners();
  setupResume();
}

function renderClassSelector() {
  const preview = document.getElementById('class-preview');
  const choose = (cls) => {
    SELECTED_CLASS = cls.id;
    for (const button of classSelectorGrid.children) {
      button.setAttribute('aria-pressed', String(button.dataset.hero === cls.id));
    }
    preview.innerHTML = `<div><strong>${escapeHtml(cls.name)}</strong>
      <span>Güç <b>${cls.basePower}</b></span><span>Can <b>${cls.maxHp}</b></span></div>
      <p>${cls.passiveDesc}</p>`;
  };
  classSelectorGrid.replaceChildren();
  for (const cls of Object.values(CONFIG.heroClasses)) {
    const button = document.createElement('button');
    button.className = 'hero-choice';
    button.dataset.hero = cls.id;
    button.innerHTML = `<img src="${spriteSrc(cls.sprite + (PROFILE.look.hero === 'classic' ? '' : '~' + PROFILE.look.hero), 128)}" alt="" class="pixel-art"><span>${escapeHtml(cls.name)}</span>`;
    button.addEventListener('click', () => {
      choose(cls);
      window.retroAudio.playStep();
    });
    classSelectorGrid.appendChild(button);
  }
  choose(CONFIG.heroClasses[SELECTED_CLASS] || Object.values(CONFIG.heroClasses)[0]);
}

function getEffectiveActorId() {
  const mine = getMyIds();
  if (!STATE) return mine[0] || MY_PLAYER_ID;
  // OVERRIDE_ACTOR_ID is kept in sync with the current turn by the game_state handler
  // (and rotated during combat negotiation), so it is only honoured when it is mine.
  if (OVERRIDE_ACTOR_ID && mine.includes(OVERRIDE_ACTOR_ID)) return OVERRIDE_ACTOR_ID;
  const curr = STATE.players[STATE.turnIndex];
  if (curr && mine.includes(curr.id)) return curr.id;
  return mine[0] || MY_PLAYER_ID;
}

window.setHotseatActor = function (playerId) {
  if (!STATE || !isMine(playerId)) return;
  OVERRIDE_ACTOR_ID = playerId;
  renderAll();
};

function getSelectedWinLevel() {
  const el = document.getElementById('win-level-select');
  const v = el ? Number(el.value) : 8;
  return [5, 8, 10, 12].includes(v) ? v : 8;
}

function setupEventListeners() {
  const browser = document.getElementById('room-browser');
  document.getElementById('btn-rooms').onclick = () => browser.showModal();
  document.getElementById('close-browser').onclick = () => browser.close();
  browser.addEventListener('close', () => {
    if (!JOINING) return;
    JOINING = false; // closing the dialog calls the search off
    socket.cancelSearch();
    showJoining('');
  });
  setupHandConnect();
  setupInvite();
  document.getElementById('join-code-input').onkeydown = (e) => {
    if (e.key === 'Enter') document.getElementById('btn-join-code').click();
  };
  const bgmButton = document.getElementById('btn-bgm'), sfxButton = document.getElementById('btn-sfx');
  const showSound = () => {
    const { music, sfx } = window.retroAudio.on;
    bgmButton.classList.toggle('is-off', !music);
    bgmButton.dataset.tip = music ? 'Müzik: açık' : 'Müzik: kapalı';
    sfxButton.textContent = sfx ? '🔊' : '🔇';
    sfxButton.dataset.tip = sfx ? 'Ses efektleri: açık' : 'Ses efektleri: kapalı';
  };
  bgmButton.addEventListener('click', () => { window.retroAudio.toggleBGM(); showSound(); });
  sfxButton.addEventListener('click', () => { window.retroAudio.toggleMute(); showSound(); });
  showSound();

  // the button shows where the next tap goes
  const btnCameraMode = document.getElementById('btn-camera-mode');
  const showCamera = () => {
    const next = CAMERAS[visualEngine.nextCamera];
    btnCameraMode.textContent = next.icon;
    btnCameraMode.dataset.tip = next.name;
    btnCameraMode.setAttribute('aria-label', next.name);
    document.body.classList.toggle('map-view', visualEngine.cameraMode === 'map');
  };
  btnCameraMode.addEventListener('click', () => {
    if (!visualEngine) return;
    window.retroAudio.playStep();
    visualEngine.setCamera(visualEngine.nextCamera);
  });
  if (visualEngine) { visualEngine.onCamera = showCamera; showCamera(); }

  // Floating Drawers Toggles
  const logDrawer = document.getElementById('floating-log-drawer');
  const btnToggleLog = document.getElementById('btn-toggle-log');
  const btnCloseLog = document.getElementById('btn-close-log');
  if (btnToggleLog && logDrawer) {
    btnToggleLog.addEventListener('click', () => {
      logDrawer.style.display = logDrawer.style.display === 'none' ? 'block' : 'none';
    });
  }
  if (btnCloseLog && logDrawer) {
    btnCloseLog.addEventListener('click', () => {
      logDrawer.style.display = 'none';
    });
  }

  // Card tray: one tab open at a time, tapping the open tab closes it (closed by default)
  if (cardTray) {
    cardTray.querySelectorAll('.tray-tab').forEach((tab) => {
      tab.addEventListener('click', () => setTrayTab(cardTray.dataset.open === tab.dataset.tab ? '' : tab.dataset.tab));
    });
  }

  document.getElementById('btn-rules').addEventListener('click', () => {
    window.retroAudio.playStep();
    openRules(cardFor(STATE, getEffectiveActorId()));
  });

  document.getElementById('btn-quick-play').addEventListener('click', () => {
    window.retroAudio.playBuy();
    if (lessonSeen()) startQuickMatch();
    else openRules('goal', startQuickMatch);
  });
  function startQuickMatch() {
    const playerName = playerNameInput.value.trim() || 'Maceracı';
    socket.emit(
      'create_room',
      { playerName, heroClass: SELECTED_CLASS, look: PROFILE.look, quickBots: 3, autoEquip: quickGearEnabled(), hotseatMode: false, winLevel: getSelectedWinLevel(), settings: TABLE_RULES },
      (res) => {
        if (res && res.error) return showToast(res.error);
        if (res && res.ok) {
          MY_PLAYER_ID = res.playerId;
          saveSession(res);
          socket.emit('start_game', {}, errToast);
        }
      }
    );
  }

  document.getElementById('btn-create-room').addEventListener('click', () => {
    window.retroAudio.playCoin();
    const playerName = playerNameInput.value.trim() || 'Maceracı';
    socket.emit(
      'create_room',
      { playerName, heroClass: SELECTED_CLASS, look: PROFILE.look, quickBots: 0, hotseatMode: false, winLevel: getSelectedWinLevel(), settings: TABLE_RULES },
      (res) => {
        if (res && res.error) return showToast(res.error);
        if (res && res.ok) {
          MY_PLAYER_ID = res.playerId;
          saveSession(res);
        }
      }
    );
  });

  document.getElementById('btn-create-hotseat').addEventListener('click', () => {
    window.retroAudio.playCoin();
    const playerName = playerNameInput.value.trim() || 'Oyuncu 1';
    socket.emit(
      'create_room',
      { playerName, heroClass: SELECTED_CLASS, look: PROFILE.look, quickBots: 0, hotseatMode: true, winLevel: getSelectedWinLevel(), settings: TABLE_RULES },
      (res) => {
        if (res && res.error) return showToast(res.error);
        if (res && res.ok) {
          MY_PLAYER_ID = res.playerId;
          saveSession(res);
        }
      }
    );
  });

  document.getElementById('btn-join-code').addEventListener('click', () => {
    if (JOINING) return;
    const code = normaliseCode(document.getElementById('join-code-input').value);
    if (!code) return showJoining('Oda kodu 6 harf veya rakamdan oluşur.', true);
    joinRoom(code);
  });

  document.getElementById('btn-add-bot').addEventListener('click', () => {
    window.retroAudio.playStep();
    socket.emit('add_bot', {}, errToast);
  });

  document.getElementById('btn-add-local').addEventListener('click', () => {
    const count = STATE ? STATE.players.length + 1 : 2;
    const name = prompt('Yeni yerel oyuncunun kahraman adı:', `Oyuncu ${count}`);
    if (!name) return;
    const classes = Object.keys(CONFIG.heroClasses || {});
    const unused = classes.find((c) => !STATE?.players.some((p) => p.heroClass === c)) || 'paladin';
    socket.emit('add_hotseat_player', { playerName: name, heroClass: unused }, errToast);
  });

  waitingSeatsGrid.addEventListener('click', (e) => {
    const out = e.target.closest('[data-out]');
    if (!out) return;
    window.retroAudio.playStep();
    socket.emit('remove_player', { playerId: out.dataset.out }, errToast);
  });

  document.getElementById('btn-start-match').addEventListener('click', () => {
    socket.emit('start_game', {}, (res) => {
      if (res && res.error) showToast(res.error);
      else window.retroAudio.playVictory();
    });
  });

  activeActorSelect.addEventListener('change', (e) => {
    if (!isMine(e.target.value)) return;
    OVERRIDE_ACTOR_ID = e.target.value;
    renderAll();
  });

  document.getElementById('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text) return;
    socket.emit('chat_message', { text });
    input.value = '';
  });
}

// ==================== SOCKET LISTENERS ====================

// ---- connection / session handling ----
let HAD_GAME_ON_SCREEN = false;

// ---- finding a friend's room ----
let JOINING = false;

function showJoining(text, failed = false) {
  const el = document.getElementById('join-status');
  el.textContent = text;
  el.hidden = !text;
  el.classList.toggle('failed', failed);
  document.getElementById('btn-join-code').disabled = JOINING;
}

// code '' = the direct line is already open, made by hand
function joinRoom(code) {
  JOINING = true;
  showJoining(code ? 'Kurucu aranıyor… Kurucunun oyunu açık tutması gerekir.' : 'Bağlanıldı, odaya giriliyor…');
  const playerName = playerNameInput.value.trim() || 'Maceracı';
  socket.emit('join_room', { roomId: code, playerName, heroClass: SELECTED_CLASS, look: PROFILE.look, seat: keptSeats().find((s) => s.roomId === code) }, (res) => {
    JOINING = false;
    if (!res?.ok) return showJoining(res?.error || 'Odaya girilemedi.', true);
    showJoining('');
    MY_PLAYER_ID = res.playerId;
    saveSession(res);
    keepSeat(res);
    window.retroAudio.playBuy();
  });
}

// An invitation link carries the code: …/#oda=ABC-DEF
// Inside the Android app the page itself lives at an address only that phone knows; the app has the public one.
const APP = window.ZindanApp;
const inviteLink = (code) => `${APP ? APP.publicUrl() : location.href.split('#')[0]}#oda=${code}`;

// An invitation that arrived while a match is open waits here for an answer.
let INVITED_TO = null;
const inviteBar = document.getElementById('invite-bar');
async function takeInvite(code) {
  INVITED_TO = null;
  clearSession();
  await socket.leave();
  history.replaceState(null, '', `${location.href.split('#')[0]}#oda=${code}`);
  location.reload();
}
function offerInvite() {
  const code = INVITED_TO, sess = loadSession();
  inviteBar.hidden = true;
  if (!code) return;
  if (code === (STATE?.roomId ?? sess?.roomId)) INVITED_TO = null; // already in that room
  else if (STATE?.status === 'finished') takeInvite(code);
  else if (STATE || sess) { // in a match, or still looking for the last one
    inviteBar.querySelector('strong').textContent = code;
    inviteBar.hidden = false;
  } else {
    INVITED_TO = null;
    showInvite(code);
  }
}
inviteBar.onclick = (e) => {
  const answer = e.target.closest('button')?.dataset.answer;
  if (answer === 'go') takeInvite(INVITED_TO);
  else if (answer) { INVITED_TO = null; inviteBar.hidden = true; }
};

function showInvite(code) {
  document.getElementById('join-code-input').value = code;
  const button = document.getElementById('btn-invited');
  button.querySelector('small').textContent = code;
  button.hidden = false;
  document.getElementById('btn-quick-play').hidden = true;
}

function setupInvite() {
  const open = () => {
    const code = normaliseCode(location.hash);
    if (!location.hash.startsWith('#oda=') || !code) return;
    history.replaceState(null, '', location.href.split('#')[0]);
    INVITED_TO = code;
    offerInvite();
  };
  open();
  addEventListener('hashchange', open);
  document.getElementById('btn-invited').onclick = () => {
    document.getElementById('room-browser').showModal();
    document.getElementById('btn-join-code').click();
  };
  document.getElementById('btn-invite').onclick = async () => {
    if (APP && !APP.publicUrl()) return showToast('İnternet linki hazırlanıyor. Birkaç saniye sonra yeniden dene.', 'info');
    const url = inviteLink(STATE.roomId);
    try {
      if (APP) APP.share(`ZindanPoly odama katıl (${STATE.roomId}): ${url}`);
      else if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'ZindanPoly', text: `ZindanPoly odama katıl: ${STATE.roomId}`, url });
      else await copyText(url, 'Davet linki kopyalandı.');
    } catch { /* closed the share sheet */ }
  };
  document.getElementById('btn-leave-room').onclick = async () => {
    if (STATE) forgetSeat(STATE.roomId);
    clearSession();
    await socket.leave();
    returnToLobby();
  };
}

async function copyText(text, done) {
  if (APP) return APP.copy(text);
  try {
    await navigator.clipboard.writeText(text);
    showToast(done, 'info');
  } catch {
    prompt('Kopyala:', text);
  }
}

// Works without any meeting point: the two notes travel over whatever messenger the friends already use.
function setupHandConnect() {
  const el = (id) => document.getElementById(id);
  let offer = null;
  el('hand-make').onclick = async () => {
    try {
      offer?.cancel();
      el('hand-make').disabled = true;
      offer = await socket.handOffer();
      el('hand-offer').value = offer.note;
      el('hand-guest').classList.add('made');
      copyText(offer.note, 'Bağlantı kodun kopyalandı. Kurucuya gönder.');
    } catch (err) {
      showJoining(err.message, true);
    } finally {
      el('hand-make').disabled = false;
    }
  };
  el('hand-accept').onclick = async () => {
    if (!offer) return;
    showJoining('Bağlanılıyor…');
    try {
      await offer.accept(el('hand-answer').value);
      offer = null;
      joinRoom('');
    } catch (err) {
      showJoining(err.message, true);
    }
  };
  el('hand-reply').onclick = async () => {
    try {
      const note = await socket.handAnswer(el('hand-friend').value);
      el('hand-friend').value = '';
      el('hand-reply-out').value = note;
      el('hand-host').classList.add('made');
      copyText(note, 'Yanıt kodu kopyalandı. Arkadaşına gönder.');
    } catch (err) {
      showToast(err.message);
    }
  };
}

socket.on('door', (ways) => {
  const el = document.getElementById('door-status');
  el.dataset.state = ways > 0 ? 'open' : ways < 0 ? 'failed' : 'opening';
  el.textContent = ways > 0 ? 'Kod ve davet linki çalışıyor' : ways < 0 ? 'Kodla katılım açılamadı, elle bağlanmayı dene' : 'Davet kanalı açılıyor…';
});

function setConnBanner(show) {
  let el = document.getElementById('conn-banner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'conn-banner';
    el.className = 'conn-banner';
    el.textContent = 'Bağlantı koptu, yeniden bağlanılıyor…';
    document.body.appendChild(el);
  }
  el.style.display = show ? 'block' : 'none';
}

socket.on('connect', () => {
  setConnBanner(false);
  NOTES_PRIMED = false; // first state after (re)join is absorbed without replaying notes
  const sess = loadSession();
  if (!sess) return;
  socket.emit('rejoin_room', { roomId: sess.roomId, playerId: sess.playerId, token: sess.token }, (res) => {
    if (res && res.ok) {
      MY_PLAYER_ID = res.playerId || sess.playerId;
      if (res.token && res.token !== sess.token) saveSession({ roomId: res.roomId || sess.roomId, playerId: MY_PLAYER_ID, token: res.token });
    } else {
      clearSession();
      setConnBanner(false);
      showToast((res && res.error) || 'Odaya yeniden bağlanılamadı.');
      if (HAD_GAME_ON_SCREEN || STATE) {
        HAD_GAME_ON_SCREEN = false;
        returnToLobby();
      } else offerResume();
      offerInvite();
    }
  });
});

socket.on('disconnect', () => setConnBanner(true));
socket.on('reached', () => setConnBanner(false));

socket.on('room_closed', (info) => {
  const lost = loadSession()?.roomId;
  if (!info?.lost) forgetSeat(lost); // closed on purpose: there is nothing to come back to
  clearSession();
  setConnBanner(false);
  if (STATE?.status === 'finished') return; // let everyone look at the final table
  HAD_GAME_ON_SCREEN = false;
  showToast(info?.reason || 'Oda kapatıldı.');
  returnToLobby();
});

socket.on('game_state', (newState) => {
  const prevState = STATE;
  STATE = newState;
  if (INVITED_TO && prevState?.status !== newState.status) offerInvite();
  if (newState.status !== 'playing') {
    closeCardInspect();
    closeDeedDialog();
  }
  // newcomers read the cards while the room fills up, and the match never starts behind them
  if (newState.status === 'lobby' && prevState?.status !== 'lobby' && !lessonSeen()) openRules('goal');
  if (newState.status === 'playing' && prevState?.status === 'lobby') ruleBook.close();
  JOINING = false;
  autopilotBar.hidden = newState.status !== 'playing' || !newState.players.some((p) => p.autopilot && newState.myPlayerIds.includes(p.id));
  if (newState.status === 'finished') forgetSeat(newState.roomId);
  document.getElementById('room-browser').close();
  lobbyScreen.classList.toggle('waiting', newState.status === 'lobby');
  document.body.classList.toggle('in-combat', Boolean(newState.activeCombat));
  document.body.classList.toggle('match-finished',newState.status==='finished');
  if ((prevState?.phase==='PRE_ROLL' && newState.phase!=='PRE_ROLL') || (newState.activeCombat && !prevState?.activeCombat)) {
    SELECTED_TILE_INDEX = -1;
    window.showHeroHoverPopup(null);
    tileMapPopup.style.display = 'none';
    setTrayTab('');
  }
  if (newState.activeCombat && !prevState?.activeCombat) {
    clearCasts(juiceLayer);
    document.querySelector('.loot-reveal')?.remove();
    closeCardInspect();
  }
  STATE_RECEIVED_AT = Date.now();
  HAD_GAME_ON_SCREEN = true;
  processPrivateNotes(newState, Boolean(prevState?.activeCombat && !newState.activeCombat && getMyIds().length === 1));

  // a code is of no use once a match against bots is running
  const guests = newState.players.some((p) => (!p.isBot || p.autopilot) && !(newState.myPlayerIds || []).includes(p.id));
  roomCodeBadge.style.display = newState.status === 'lobby' || guests ? 'inline-block' : 'none';
  roomCodeBadge.textContent = `ODA: ${newState.roomId}`;

  if (newState.status === 'lobby') {
    lobbyScreen.style.display = 'block';
    gameScreen.style.display = 'none';
    document.body.classList.remove('in-game');
    renderWaitingRoom();
    return;
  }

  lobbyScreen.style.display = 'none';
  gameScreen.style.display = 'flex';
  document.body.classList.add('in-game');

  // Auto-sync Hotseat actor to current turn player or to the sequential combat intervention observer
  const currentTurnPlayer = newState.players[newState.turnIndex];
  const myIds = getMyIds();
  const isHotseatMode = myIds.length > 1;

  if (OVERRIDE_ACTOR_ID && !myIds.includes(OVERRIDE_ACTOR_ID)) OVERRIDE_ACTOR_ID = null;

  if (isHotseatMode) {
    if (newState.phase === 'COMBAT_NEGOTIATION' && newState.activeCombat?.stage === 'BATTLE') {
      const c = newState.activeCombat;
      if (prevState?.activeCombat?.stage !== 'BATTLE') {
        OVERRIDE_ACTOR_ID = c.units.find((u) => myIds.includes(u.playerId))?.playerId || myIds[0];
      }
    } else if (newState.phase === 'COMBAT_NEGOTIATION' && newState.activeCombat) {
      const c = newState.activeCombat;
      const humanObservers = newState.players.filter((p) => !p.isBot && myIds.includes(p.id) && p.id !== c.fighterId);
      const finished = (id) => c.passedPlayerIds.includes(id) || c.helpOffers.some((o) => o.helperId === id);
      const pendingHumans = humanObservers.filter((p) => !finished(p.id));

      if (LAST_HOTSEAT_COMBAT_ID !== c.id) {
        // Combat just started: give first turn to the first human observer (if any)
        LAST_HOTSEAT_COMBAT_ID = c.id;
        if (pendingHumans.length > 0) {
          OVERRIDE_ACTOR_ID = pendingHumans[0].id;
        } else {
          OVERRIDE_ACTOR_ID = myIds.includes(c.fighterId) ? c.fighterId : myIds[0];
        }
      } else {
        // If current active actor has finished/passed, advance to the next pending observer!
        const currentActorObj = newState.players.find((p) => p.id === OVERRIDE_ACTOR_ID);
        const currentActorHasPassed = currentActorObj && finished(currentActorObj.id);
        const isCurrentFighter = OVERRIDE_ACTOR_ID === c.fighterId;

        if (currentActorHasPassed && pendingHumans.length > 0) {
          OVERRIDE_ACTOR_ID = pendingHumans[0].id;
          window.retroAudio.playStep();
        } else if (pendingHumans.length === 0 && !isCurrentFighter && myIds.includes(c.fighterId)) {
          // All of my human observers have completed their decisions: switch back to the fighter!
          OVERRIDE_ACTOR_ID = c.fighterId;
          window.retroAudio.playSupport();
        } else if (!OVERRIDE_ACTOR_ID || !myIds.includes(OVERRIDE_ACTOR_ID)) {
          OVERRIDE_ACTOR_ID = pendingHumans.length > 0 ? pendingHumans[0].id : (myIds.includes(c.fighterId) ? c.fighterId : myIds[0]);
        }
      }
    } else {
      LAST_HOTSEAT_COMBAT_ID = null;
      if (currentTurnPlayer && !currentTurnPlayer.isBot && myIds.includes(currentTurnPlayer.id)) {
        OVERRIDE_ACTOR_ID = currentTurnPlayer.id;
      }
      // Same screen: the device goes round once, everyone answers in turn
      if (newState.auction?.stage === 'BID') {
        const waiting = newState.players.find((p) => myIds.includes(p.id) && !p.isBot && p.gold >= 40 && !newState.auction.answered.includes(p.id));
        if (waiting) OVERRIDE_ACTOR_ID = waiting.id;
      }
    }
  }

  if (newState.status !== 'finished') {
    document.getElementById('victory-modal').style.display = 'none';
    LAST_REWARD = null;
  }

  // Music follows the player's own hero, not every bot's turn; the final fight has its own score
  {
    const mine = myPlayers().find((p) => !p.isBot) || newState.players[newState.turnIndex];
    const fightNow = newState.activeCombat, final = fightNow?.mode === 'final_boss';
    const at = fightNow ? fightNow.tileIndex : mine?.position ?? 0;
    if (newState.status === 'playing') window.retroAudio.setScene(final ? 'boss' : ZONE_OF(at), Boolean(fightNow));
    else window.retroAudio.setScene('lobby');
    if (final && newState.activeCombat.id !== LAST_COMBAT_ID) window.retroAudio.dragon();
  }

  // Trigger combat start sound
  if (newState.activeCombat && newState.activeCombat.id !== LAST_COMBAT_ID) {
    LAST_COMBAT_ID = newState.activeCombat.id;
    window.retroAudio.playCombatStart();
  } else if (!newState.activeCombat) {
    LAST_COMBAT_ID = null;
  }

  try {
    trackProgress(prevState, newState);
  } catch (e) {
    console.error('[progress]', e);
  }
  renderAll();
  if (newState.auction && newState.auction.id !== prevState?.auction?.id) window.retroAudio.gavel();
  else if (newState.auction?.stage === 'REVEAL' && prevState?.auction?.stage === 'BID') window.retroAudio.gavel();
  try {
    runJuice(prevState, newState);
  } catch (e) {
    // reward animations are cosmetic; never let them break a state update
  }

  if (newState.status === 'finished' && newState.winner && prevState?.status!=='finished') {
    const delay = prevState?.activeCombat?.mode === 'final_boss' ? finalBlowMs(newState)+600 : 0;
    setTimeout(()=>{
      if (STATE?.roomId===newState.roomId && STATE.status==='finished') showVictoryModal(newState.winner);
    },delay);
  }
});

// ==================== JUICE: rewards & turn moments ====================
// Cosmetic only: compares the previous and new state and plays coin, level and turn animations.
const juiceLayer = (() => {
  const el = document.createElement('div');
  el.className = 'juice-layer';
  document.body.appendChild(el);
  return el;
})();

function runJuice(prev, next) {
  if (!prev || !next || prev.roomId !== next.roomId || next.status !== 'playing' || prev.status !== 'playing') return;
  const myIds = getMyIds();
  const cues = freshCues(prev,next);
  if (prev.activeCombat && !next.activeCombat && cues.length) {
    // Leave the last attack clear. The equipment animation accompanies the loot.
    setTimeout(()=>{
      if (STATE?.roomId === next.roomId && !STATE.activeCombat &&
          STATE.lastCombatRound?.seq === next.lastCombatRound?.seq) {
        showCasts(juiceLayer,cues);
      }
    }, finalBlowMs(next));
  } else showCasts(juiceLayer,cues);
  const prevTurnId = prev.players[prev.turnIndex]?.id;
  const cur = next.players[next.turnIndex];
  if (cur && cur.id !== prevTurnId && myIds.includes(cur.id) && !cur.isBot) {
    // a finishing blow on screen goes first
    const wait = prev.activeCombat && !next.activeCombat ? finalBlowMs(next) : 0;
    setTimeout(() => {
      if (STATE?.roomId === next.roomId && STATE.turnIndex === next.turnIndex && STATE.round === next.round && STATE.phase === 'PRE_ROLL') showTurnBanner(cur, myIds.length > 1);
    }, wait);
  }

  next.players.forEach((p, idx) => {
    const old = prev.players.find((o) => o.id === p.id);
    if (!old) return;
    const pill = playersHudList.children[idx];
    const mine = myIds.includes(p.id);
    const dg = (p.gold || 0) - (old.gold || 0);
    if (dg !== 0 && pill) goldJuice(pill, dg, old.gold || 0, p.gold || 0, mine);
    if (p.level > old.level && pill) levelJuice(pill, p, mine && !prev.activeCombat);
  });

  // A fight just ended: open a loot chest for each of my heroes that won levels or cards from it
  const pc = prev.activeCombat;
  if (pc && (!next.activeCombat || next.activeCombat.id !== pc.id)) {
    myIds.forEach((id) => {
      const before = prev.players.find((p) => p.id === id);
      const after = next.players.find((p) => p.id === id);
      if (!before || !after || after.isBot) return;
      const gained = gainedLoot(before, after, CONFIG.cardsPool);
      const levels = Math.max(0, after.level - before.level);
      const gold = (after.gold || 0) - (before.gold || 0);
      const won = pc.fighterId === id && levels > 0;
      if (gained.length || won) {
        // let the last blow of the battle play first
        const delay = finalBlowMs(next);
        const captured = next.boardState[pc.tileIndex]?.ownerId === id && !prev.boardState[pc.tileIndex]?.ownerId;
        const label = captured ? pc.tileName : '';
        setTimeout(() => {
          if (STATE?.roomId === next.roomId && !STATE.activeCombat && STATE.status === 'playing' && STATE.lastCombatRound?.seq === next.lastCombatRound?.seq) {
            showLootReveal(gained, won ? 'ZAFER!' : 'GANİMET', levels, gold, label);
          }
        }, delay);
      }
    });
  }
}

// Loot chest: shakes, bursts open with light, the won cards fly out face up, then into the hand.
const LOOT_RAR = { legendary: ['Efsanevi', '#fde047'], epic: ['Destansı', '#e879f9'], rare: ['Nadir', '#38bdf8'], common: ['Yaygın', '#94a3b8'] };
const LOOT_CAT = {
  combat_buff: ['#34d399', 'Destek'], combat_sabotage: ['#ef4444', 'Köstek'],
  skill: ['#c084fc', 'Beceri'], gear: ['#38bdf8', 'Eşya'], utility: ['#fbbf24', 'Büyü']
};
function finalBlowMs(state) {
  const ev = state.lastCombatRound;
  return ev?.monsterHp === 0 ? (ev.actions.length - 1) * (ev.actionMs || 430) + 1280 : 300;
}

// On a phone held sideways the tray's panel and tabs are placed apart and the tray itself has no box.
function trayBox() {
  const boxes = [cardTray, ...cardTray.children].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
  return boxes[0] || { left: innerWidth / 2, top: innerHeight * 0.7, width: 0 };
}

function showLootReveal(cards, title, levels, gold, label) {
  document.querySelector('.loot-reveal')?.remove();
  const ov = document.createElement('div');
  const quick=Boolean(STATE.conquest || STATE.finalRound);
  ov.className = quick ? 'loot-reveal quick-loot' : 'loot-reveal';
  const chips = [levels > 0 ? `<span class="lr-chip lv">⭐ +${levels} Seviye</span>` : '', gold ? `<span class="lr-chip gd">💰 ${gold > 0 ? '+' : ''}${gold}G</span>` : '']
    .filter(Boolean)
    .join('');
  const faces = cards
    .slice(0, 5)
    .map((card, i) => {
      const [rl, rc] = LOOT_RAR[card.rarity] || LOOT_RAR.common;
      const [cc, cn] = LOOT_CAT[card.category] || ['#94a3b8', 'Kart'];
      const n = Math.min(5, cards.length);
      const spread = (i - (n - 1) / 2) * 1;
      return `<div class="lr-slot" style="--k:${spread}; --d:${0.75 + i * 0.16}s">${cardFaceHTML(card, { style: `--rar:${rc}; --cat:${cc}`, rarLabel: rl, catName: card.worn ? 'Kuşanıldı' : cn })}</div>`;
    })
    .join('');
  ov.innerHTML = `
    <div class="lr-title">${title}</div>
    ${label ? `<strong class="lr-deed">${escapeHtml(label)} fethedildi</strong>` : ''}
    <div class="lr-chips">${chips}</div>
    <div class="lr-stage">
      <div class="lr-rays"></div>
      <div class="lr-chest"><div class="lr-lid"><span class="lr-lock"></span></div><div class="lr-box"><span class="lr-band"></span><span class="lr-band r"></span></div></div>
      <div class="lr-cards">${faces}</div>
    </div>`;
  if(quick && cards.length){
    const cardCount=document.createElement('span');
    cardCount.className='lr-chip lv';
    const worn = cards.filter(c=>c.worn).length;
    cardCount.textContent='+'+cards.length+' Kart'+(worn ? ' · '+worn+' kuşanıldı' : '');
    const badges = ov.querySelector('.lr-chips');
    badges.appendChild(cardCount);
    for (const card of cards.slice(0,5)) {
      const icon = new Image();
      icon.src = relicURL(card.id);
      icon.alt = card.name;
      icon.className = 'relic-mini';
      badges.appendChild(icon);
    }
  }
  document.body.appendChild(ov);
  window.retroAudio.playCoin();
  buzz([10, 30, 10, 30, 40]);
  setTimeout(() => window.retroAudio.playSupport(), 650);
  const hold = quick ? 1800 : 2480 + Math.min(5, cards.length) * 140; // the cards land after about a second; the rest is reading time
  const close = () => {
    if (!ov.isConnected || ov.classList.contains('lr-out')) return;
    // the cards fly down into the card tray
    const tr = trayBox();
    ov.querySelectorAll('.lr-slot').forEach((slot) => {
      const r = slot.getBoundingClientRect();
      slot.style.setProperty('--fx', `${tr.left + tr.width / 2 - (r.left + r.width / 2)}px`);
      slot.style.setProperty('--fy', `${tr.top - (r.top + r.height / 2)}px`);
    });
    ov.classList.add('lr-out');
    setTimeout(() => ov.remove(), 600);
  };
  ov.addEventListener('click', close);
  setTimeout(close, hold);
}

function showTurnBanner(player, showName) {
  const b = document.createElement('div');
  b.className = 'turn-banner';
  b.style.setProperty('--pc', player.color || '#fde047');
  b.innerHTML = `<div class="turn-banner-main">${showName ? escapeHtml(player.name.slice(0, 12)) + ': ' : ''}SENİN SIRAN!</div><div class="turn-banner-sub">🎲</div>`;
  juiceLayer.appendChild(b);
  buzz([12, 40, 12]);
  setTimeout(() => b.remove(), 1500);
}

function countUp(el, from, to, ms = 650) {
  if (!el) return;
  const t0 = performance.now();
  const step = (now) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.innerHTML = `<i class="coin">💰</i>${Math.round(from + (to - from) * e)}G`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function goldJuice(pill, delta, from, to, mine) {
  const r = pill.getBoundingClientRect();
  const goldEl = pill.querySelector('.pill-gold');
  const tx = r.left + r.width * 0.62;
  const ty = r.top + r.height * 0.55;
  if (delta > 0) {
    // coins burst from the middle of the board and arc into the player's purse
    const n = Math.max(3, Math.min(mine ? 12 : 6, Math.round(delta / 25)));
    const sx = window.innerWidth / 2;
    const sy = window.innerHeight * 0.45;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'juice-coin';
      juiceLayer.appendChild(c);
      const spreadX = (Math.random() - 0.5) * 120;
      const spreadY = (Math.random() - 0.5) * 60 - 40;
      const anim = c.animate(
        [
          { transform: `translate(${sx}px, ${sy}px) scale(0.4)`, opacity: 0 },
          { transform: `translate(${sx + spreadX}px, ${sy + spreadY}px) scale(1.15)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${tx}px, ${ty}px) scale(0.55)`, opacity: 0.9 }
        ],
        { duration: 760 + i * 45, delay: i * 40, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' }
      );
      anim.onfinish = () => c.remove();
    }
    setTimeout(() => {
      if (!pill.isConnected) return;
      pill.classList.remove('pill-gain');
      void pill.offsetWidth;
      pill.classList.add('pill-gain');
      countUp(pill.querySelector('.pill-gold'), from, to);
    }, 700);
    floatText(`+${delta}💰`, tx, ty + 18, '#fde047', 900);
  } else {
    pill.classList.remove('pill-loss');
    void pill.offsetWidth;
    pill.classList.add('pill-loss');
    if (goldEl) countUp(goldEl, from, to, 450);
    floatText(`${delta}💰`, tx, ty + 18, '#f87171', 0);
  }
}

function levelJuice(pill, player, mine) {
  pill.classList.remove('pill-level');
  void pill.offsetWidth;
  pill.classList.add('pill-level');
  const r = pill.getBoundingClientRect();
  const cx = r.left + 18;
  const cy = r.top + r.height / 2;
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('div');
    s.className = 'juice-star';
    s.textContent = '★';
    juiceLayer.appendChild(s);
    const ang = (Math.PI * 2 * i) / 10;
    const d = 34 + Math.random() * 22;
    const a = s.animate(
      [
        { transform: `translate(${cx}px, ${cy}px) scale(0.3)`, opacity: 1 },
        { transform: `translate(${cx + Math.cos(ang) * d}px, ${cy + Math.sin(ang) * d}px) scale(1)`, opacity: 0 }
      ],
      { duration: 700, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' }
    );
    a.onfinish = () => s.remove();
  }
  if (mine) {
    const b = document.createElement('div');
    b.className = 'level-banner';
    b.innerHTML = `<span class="level-banner-star">⭐</span><span>SEVİYE ${player.level}!</span>`;
    juiceLayer.appendChild(b);
    buzz([20, 40, 20, 40, 50]);
    setTimeout(() => b.remove(), 1700);
  }
}

function floatText(text, x, y, color, delay) {
  setTimeout(() => {
    const f = document.createElement('div');
    f.className = 'juice-float';
    f.textContent = text;
    f.style.color = color;
    f.style.left = `${x}px`;
    f.style.top = `${y}px`;
    juiceLayer.appendChild(f);
    setTimeout(() => f.remove(), 1100);
  }, delay);
}

// ==================== AUTO END TURN ====================
// When it is your POST_ACTION and you just wait, the END button fills up and ends the turn by
// itself, allowing extra time for playable cards. Any tap elsewhere cancels it for this turn.
const AUTO_END = { key: null, at: 0, ms: 0, timer: null, cancelledKey: null };

function autoEndKey() {
  return STATE ? `${STATE.roomId}:${STATE.round}:${STATE.turnIndex}` : null;
}

function clearAutoEnd() {
  clearTimeout(AUTO_END.timer);
  AUTO_END.timer = null;
  AUTO_END.key = null;
  document.querySelectorAll('.auto-end').forEach((b) => b.classList.remove('auto-end'));
}

function syncAutoEnd() {
  const key = autoEndKey();
  const cur = STATE && STATE.players[STATE.turnIndex];
  const mine = cur && !cur.isBot && getMyIds().includes(cur.id);
  const eligible = STATE && STATE.status === 'playing' && STATE.phase === 'POST_ACTION' && mine &&
    !visualEngine?.travelling && !STATE.conquest && !STATE.finalRound && !(STATE.pendingTrade && (isMine(STATE.pendingTrade.sellerId) || isMine(STATE.pendingTrade.buyerId))) &&
    !cardTray.dataset.open && !document.querySelector('#card-inspect[open],.deed-dialog[open]') && AUTO_END.cancelledKey !== key;
  if (!eligible) {
    if (AUTO_END.key) clearAutoEnd();
    return;
  }
  if (AUTO_END.key !== key) {
    clearAutoEnd();
    AUTO_END.key = key;
    AUTO_END.at = Date.now();
    const justWon = STATE.lastCombatRound?.monsterHp === 0 && STATE.serverNow - STATE.lastCombatRound.at < 1000;
    const upgradeHere = STATE.boardState[cur.position]?.ownerId===cur.id && !cur.upgradedThisTurn &&
      STATE.boardState[cur.position].metrics?.next && cur.gold>=STATE.boardState[cur.position].metrics.upgradeCost;
    AUTO_END.ms = Math.max(upgradeHere ? 4200 : document.querySelector('.hcard.usable') ? 3600 : 1850, justWon ? finalBlowMs(STATE) + 3300 : 0,
      Math.max(STATE.lastSet?.at || 0, STATE.lastCastle?.at || 0) + 3400 - STATE.serverNow);
    AUTO_END.timer = setTimeout(() => {
      if (autoEndKey() === key && STATE.phase === 'POST_ACTION' && AUTO_END.cancelledKey !== key) window.triggerEndTurn(true);
      clearAutoEnd();
    }, AUTO_END.ms);
  }
  // the dock re-renders often: resume the fill where it was
  const btn = [...document.querySelectorAll('#center-action-dock .dock-primary')].find((b) => (b.getAttribute('onclick') || '').includes('triggerEndTurn'));
  if (btn) {
    btn.classList.add('auto-end');
    btn.style.setProperty('--auto-ms', `${AUTO_END.ms}ms`);
    btn.style.setProperty('--auto-delay', `${-(Date.now() - AUTO_END.at)}ms`);
  }
}

document.addEventListener(
  'pointerdown',
  (e) => {
    if (!AUTO_END.key) return;
    const t = e.target;
    if (t?.closest?.('.auto-end, .loot-reveal')) return; // tapping END itself just ends now
    AUTO_END.cancelledKey = AUTO_END.key;
    clearAutoEnd();
  },
  true
);

function renderWaitingRoom() {
  waitingRoomBox.style.display = 'block';
  waitingRoomTitle.innerHTML = `Oda kodu <b>${escapeHtml(STATE.roomId)}</b> <small>${STATE.players.length}/4 maceracı</small>`;
  waitingSeatsGrid.innerHTML = '';

  const host = isHost();
  ['btn-add-bot', 'btn-add-local', 'btn-start-match'].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.style.display = host ? '' : 'none';
  });
  document.getElementById('waiting-invite').hidden = !STATE.online;
  document.getElementById('hand-host').hidden = !(STATE.online && socket.isHost);
  document.getElementById('door-status').hidden = !socket.isHost;
  const hostNote = document.getElementById('waiting-host-note');
  if (hostNote) hostNote.style.display = host ? 'none' : 'block';

  for (let i = 0; i < 4; i++) {
    const p = STATE.players[i];
    const div = document.createElement('div');
    if (p) {
      div.className = 'waiting-seat filled';
      div.innerHTML = `
        <img src="${spriteSrc(p.sprite, 104)}" class="pixel-art" style="width:52px; height:52px;" />
        <div class="seat-name">${p.id === STATE.hostId ? '👑 ' : ''}${escapeHtml(p.name)}${p.connected === false ? ' <span title="Bağlantı koptu">🔌</span>' : ''}</div>
        <div class="seat-class">${escapeHtml(p.className)} ${p.isBot ? '🤖' : '👤'}${p.autopilot ? ' <span title="Otomatik pilot">🤖</span>' : ''}</div>
        ${host && p.id !== STATE.hostId ? `<button class="seat-out" data-out="${escapeHtml(p.id)}" aria-label="${escapeHtml(p.name)} oyuncusunu çıkar">✕</button>` : ''}
      `;
    } else {
      div.className = 'waiting-seat';
      div.innerHTML = `
        <div style="font-size:1.6rem; opacity:0.35; margin:10px 0;">➕</div>
        <div style="font-size:0.8rem; color:var(--text-muted);">Boş Koltuk</div>
      `;
    }
    waitingSeatsGrid.appendChild(div);
  }
  renderRules(document.getElementById('waiting-rules'), STATE.settings || TABLE_RULES, host);
}

// ==================== MAIN GAME RENDERERS ====================

function renderAll() {
  if (!STATE) return;
  const goal = STATE.winLevel || 8;
  roundIndicator.innerHTML = `TUR ${STATE.round}<span class="goal"${tipAttr(`Hedef seviye ${goal}`)}> · <i>Hedef</i> Sv.${goal}</span>`;
  const finalPill = document.getElementById('final-round-pill');
  if (finalPill) {
    if (STATE.finalRound && STATE.status === 'playing') {
      finalPill.style.display = 'inline-block';
      finalPill.title = 'Kadim Ejderha’yı deviren şampiyon olur.';
      finalPill.textContent = '🐉 ' + (STATE.activeCombat?.mode === 'final_boss' ? 'FİNAL' : 'Ejderha bekliyor');
    } else {
      finalPill.style.display = 'none';
    }
  }
  renderActorSwitcher();
  renderPlayersHUD();
  renderOwnedAssets();
  deedDialog?.refresh();
  renderBoard();
  renderTileInspector(SELECTED_TILE_INDEX);
  renderHandCards();
  renderLogs();
  syncAutoEnd();
  showHint(coachBox, STATE, getEffectiveActorId(), Boolean(visualEngine?.travelling));
  emoteBox.hidden = !STATE.players.some((p) => !p.isBot && !isMine(p.id));
}

function renderActorSwitcher() {
  const humanPlayers = myPlayers().filter((p) => !p.isBot);
  if (humanPlayers.length > 1) {
    actorSwitcherBox.style.display = 'block';
    const currentActor = getEffectiveActorId();
    activeActorSelect.innerHTML = humanPlayers
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.id === currentActor ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.className)} - ${p.gold}G)</option>`
      )
      .join('');
  } else {
    actorSwitcherBox.style.display = 'none';
  }
}

function renderPlayersHUD() {
  playersHudList.innerHTML = STATE.players
    .map((p, idx) => {
      const isTurn = idx === STATE.turnIndex;
      const isMe = p.id === getEffectiveActorId();
      const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / p.maxHp) * 100)));
      const cb = p.combatBreakdown || { total: p.level };

      return `
        <div class="hero-mini-pill ${isTurn ? 'active-turn' : ''}"
             style="border-left: 4px solid ${p.color};"
             onmouseenter="showHeroPillPopup('${escapeHtml(p.id)}', this)"
             onmouseleave="showHeroHoverPopup(null, 0, 0)"
             onclick="showHeroPillPopup('${escapeHtml(p.id)}', this)">
          <div class="hero-mini-avatar" style="border-color:${p.color};">
            <span class="pawn-number" style="--pawn:${p.color}">${idx+1}</span>
            <img src="${spriteSrc(p.sprite, 56, 'head')}" class="pixel-art" alt="${escapeHtml(p.name)}" />
            <span class="hero-mini-lvl">SV.${p.level}</span>
            ${p.shackled ? `<span class="hero-mini-curse"${tipAttr('Pranga laneti: sonraki atışı tek zar')}>⛓️</span>` : ''}
          </div>
          ${p.level < (STATE.winLevel || 8) - 1 ? `<span class="grit"${tipAttr('Azim ' + (p.grit || 0) + '/3 · Seviyesiz geçen her turda bir çentik dolar, üçü dolunca +1 seviye')}>${[0, 1, 2].map((i) => `<i class="${i < (p.grit || 0) ? 'on' : ''}"></i>`).join('')}</span>` : ''}
          <div class="hero-mini-info">
            <div class="hero-mini-top">
              <span style="color:${isTurn ? '#fde047' : '#fff'};">${escapeHtml(p.name.slice(0, 10))}${isMe ? '*' : ''}${p.connected === false ? ' <span title="Bağlantı koptu">🔌</span>' : ''}${p.autopilot ? ' <span title="Otomatik pilot">🤖</span>' : ''}</span>
              <span class="pill-gold" style="color:var(--accent-gold);"><i class="coin">💰</i>${p.gold}G</span>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between; font-size:0.68rem; color:var(--text-muted);">
              <span>⚔️ <strong style="color:#4ade80;">${cb.total}</strong></span>
              <span>🏰${p.ownedCount}</span>
            </div>
            <div class="hero-mini-hp">
              <div class="hero-mini-hp-fill" style="width:${hpPct}%;"></div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  if (HOVERED_HERO_ID) {
    renderHeroPopupContent(HOVERED_HERO_ID);
  }
}

window.showHeroHoverPopup = function (playerId, cssX, cssY) {
  if (visualEngine) visualEngine.focusedHeroId = playerId;
  if (!playerId || !STATE || !heroHoverPopup) {
    HOVERED_HERO_ID = null;
    if (heroHoverPopup) heroHoverPopup.style.display = 'none';
    return;
  }
  HOVERED_HERO_ID = playerId;
  renderHeroPopupContent(playerId);

  placeFloatingPopup(heroHoverPopup, cssX + 18, cssY - 20);
};

// From a portrait pill: open the popup just under the top HUD row, aligned with the pill
window.showHeroPillPopup = function (playerId, pillEl) {
  const wrapRect = boardCanvas.getBoundingClientRect();
  const r = pillEl.getBoundingClientRect();
  const top = document.querySelector('.hud-top');
  const below = top ? top.getBoundingClientRect().bottom : r.bottom;
  window.showHeroHoverPopup(playerId, r.left - wrapRect.left - 18, below - wrapRect.top + 6 + 20);
};

// Info popups float next to their hero / tile on wide screens, but never on top of a HUD control:
// keep the preferred spot if it is free, otherwise take the nearest free spot on the board.
// On phones the popup is a bottom sheet inside the HUD column (static), so left/top are ignored.
const HUD_OBSTACLES = '.hero-mini-pill, #actor-switcher-box, .stage-top-hud > *, .live-toast-item, #btn-toggle-log, #floating-log-drawer, .tray-tabs, .tray-panel, #center-action-dock, .map-floating-popup';
function placeFloatingPopup(el, x, y) {
  el.style.display = 'block';
  if (!boardCanvas || getComputedStyle(el).position !== 'absolute') return;
  const wrap = boardCanvas.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const m = 8;
  const boxes = [...document.querySelectorAll(HUD_OBSTACLES)]
    .filter((o) => o !== el && o.offsetParent !== null && getComputedStyle(o).visibility !== 'hidden')
    .map((o) => o.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ l: r.left - wrap.left - m, t: r.top - wrap.top - m, r: r.right - wrap.left + m, b: r.bottom - wrap.top + m }));
  // Keep the occupied tile and nearby portraits available for a second click.
  const scale = wrap.width / boardCanvas.width;
  const reserve = (sx, sy, r) => {
    const cx = sx * scale, cy = sy * scale, pad = r * scale + m;
    boxes.push({ l: cx-pad, t: cy-pad, r: cx+pad, b: cy+pad });
  };
  for (const pawn of visualEngine?.playerHitBoxes || []) reserve(pawn.sx, pawn.sy, pawn.r);
  const tile = visualEngine?.boardHitCenters.find(t => t.index === SELECTED_TILE_INDEX);
  if (tile) reserve(tile.sx, tile.sy, tile.r);
  const maxX = Math.max(m, wrap.width - w - m);
  const maxY = Math.max(m, wrap.height - h - m);
  const px = Math.max(m, Math.min(maxX, x));
  const py = Math.max(m, Math.min(maxY, y));
  const cost = (cx, cy) => boxes.reduce((a, o) => {
    const ow = Math.min(cx + w, o.r) - Math.max(cx, o.l);
    const oh = Math.min(cy + h, o.b) - Math.max(cy, o.t);
    return ow > 0 && oh > 0 ? a + ow * oh : a;
  }, 0);
  let best = { x: px, y: py, a: cost(px, py), d: 0 };
  if (best.a > 0) {
    const steps = (max) => { const v = []; for (let i = m; i < max; i += 16) v.push(i); v.push(max); return v; };
    const ys = steps(maxY);
    for (const cx of steps(maxX)) for (const cy of ys) {
      const a = cost(cx, cy);
      if (a > best.a) continue;
      const d = Math.hypot(cx - px, cy - py);
      if (a < best.a || d < best.d) best = { x: cx, y: cy, a, d };
    }
  }
  el.style.left = `${Math.round(best.x)}px`;
  el.style.top = `${Math.round(best.y)}px`;
}

function renderHeroPopupContent(playerId) {
  const p = STATE.players.find((pl) => pl.id === playerId);
  if (!p || !heroHoverPopup) return;
  const cb = p.combatBreakdown || {
    level: p.level,
    basePower: 1,
    itemTilesBonus: 0,
    companionTilesBonus: 0,
    synergyBonus: 0,
    gearPowerBonus: 0,
    total: p.level
  };
  const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / p.maxHp) * 100)));

  const ownedTiles = Object.keys(STATE.boardState)
    .map(Number)
    .filter((idx) => STATE.boardState[idx].ownerId === p.id)
    .map((idx) => {
      const t = CONFIG.boardTiles[idx];
      const st = STATE.boardState[idx];
      return `<span style="display:inline-block; background:#140f21; border:1px solid ${t.color}; border-radius:4px; padding:2px 6px; font-size:0.7rem; margin:2px;">${escapeHtml(t.name)} ★${st.level}</span>`;
    })
    .join('');

  heroHoverPopup.innerHTML = `
    <div class="pawn-heading">
      <span>${STATE.players.indexOf(p)+1} · ${escapeHtml(CONFIG.boardTiles[p.position]?.name)}</span>
      <button class="pixel-btn btn-dark" aria-label="Oyuncu bilgilerini kapat" onclick="showHeroHoverPopup(null)">✕</button>
    </div>
    <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
      <img src="${spriteSrc(p.sprite, 88)}" class="pixel-art" style="width:44px; height:44px; background:#120d1d; padding:4px; border-radius:6px; border:2px solid ${p.color};" />
      <div style="flex:1;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:0.92rem; color:${p.color};">${escapeHtml(p.name)}</strong>
          <span style="background:var(--accent-gold); color:#120d1d; font-family:var(--font-pixel); font-size:0.58rem; padding:2px 6px; border-radius:4px;">SV.${p.level}/${STATE.winLevel || 8}</span>
        </div>
        <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
          ${escapeHtml(p.className)} · <strong style="color:var(--accent-gold);">💰 ${p.gold} Altın</strong>
          ${p.inJail ? ' · <span style="color:#ef4444;">🔒 Hapiste</span>' : ''}${p.shackled ? ' · <span style="color:#7dd3fc;">⛓️ Tek zar</span>' : ''}
        </div>
      </div>
    </div>

    <div style="margin-bottom:8px;">
      <div style="display:flex; justify-content:space-between; font-size:0.74rem; margin-bottom:2px;">
        <span>❤️ Can Puanı</span>
        <strong>${p.hp} / ${p.maxHp}</strong>
      </div>
      <div class="hero-mini-hp" style="height:8px;">
        <div class="hero-mini-hp-fill" style="width:${hpPct}%;"></div>
      </div>
    </div>

    <div style="background:#140f21; border:1px solid #3c2f59; border-radius:5px; padding:6px 8px; font-size:0.74rem; margin-bottom:6px;">
      <div style="display:flex; justify-content:space-between; color:#4ade80; font-weight:700; margin-bottom:3px;">
        <span>⚔️ Toplam Savaş Gücü:</span>
        <span>${cb.total}</span>
      </div>
      <div style="color:var(--text-muted); font-size:0.69rem; line-height:1.35;">
        Seviye(+${cb.level}) + Sınıf(+${cb.basePower}) + Eşya Ocakları(+${cb.itemTilesBonus}) + Yoldaşlar(+${cb.companionTilesBonus}) + Sinerji(+${cb.synergyBonus}) + Ekipman(+${cb.gearPowerBonus})${cb.roundPowerBuff ? ` + <span style="color:#fde047; font-weight:700;">Savaş Narası(+${cb.roundPowerBuff})</span>` : ''}${cb.tempPowerDebuff < 0 ? ` + <span style="color:#ef4444;">Lanet(${cb.tempPowerDebuff})</span>` : ''}
      </div>
    </div>

    ${equippedHTML(p)}
    <div style="font-size:0.73rem; margin-bottom:6px;">
      <div style="color:#c4b5fd; font-weight:700; margin-bottom:3px;">📖 Savaş Becerileri:</div>
      <div>${(p.skills || []).map((sk) => `<span class="skill-chip" title="${escapeHtml(sk.desc)}">${skillImage(sk)} ${escapeHtml(sk.name)}</span>`).join('') || '<span style="color:var(--text-muted);">Beceri yok.</span>'}</div>
    </div>

    <div style="font-size:0.73rem;">
      <div style="color:var(--accent-gold); font-weight:700; margin-bottom:3px;">🏰 Sahip Olduğu Kareler (${p.ownedCount}):</div>
      <div>${ownedTiles || '<span style="color:var(--text-muted);">Henüz tapulu mülkü yok.</span>'}</div>
    </div>
  `;
}

function colorSetChip(tile, ownerId) {
  const group = CONFIG.boardTiles.filter((t) => t.type === 'dungeon' && t.group === tile.group);
  const count = group.filter((t) => STATE.boardState[t.index]?.ownerId === ownerId).length;
  const full = count === group.length;
  const completes = !STATE.boardState[tile.index]?.ownerId && count === group.length - 1;
  const label = full ? 'Tam set' : completes ? 'Son tapu' : 'Set';
  const tip = group.map((t) => t.name).join(' · ') + ' — Tam sette %50 ek haraç ve +4 canavar gücü.';
  return chipHTML(`<i class="set-color" style="background:${tile.color}"></i>${label} ${count}/${group.length}`, full || completes ? '#ffcb60' : '#d4c8ee', tip);
}

function canManageProperty(player) {
  return player && player.id===STATE.currentPlayerId && STATE.status==='playing' &&
    !STATE.activeCombat && ['PRE_ROLL','TILE_CHOICE','POST_ACTION'].includes(STATE.phase);
}

function propertyIncome(tile, m, preview=false) {
  const dungeon = tile.type==='dungeon';
  const next = preview && m.next;
  const rent = `${dungeon?'Haraç':'Kira'} <b>${m.toll}${next?' → '+next.toll:''}G</b>`;
  const key = dungeon ? 'monsterPower' : 'combatProvided';
  const bonus = dungeon ? '' : '+';
  const power = `${dungeon?'Canavar':'Güç'} <b>${bonus}${m[key]}${next?' → '+bonus+next[key]:''}</b>`;
  return `${rent} · ${power}`;
}

function propertyPortrait(tile) {
  return `<img class="deed-art" src="${spriteSrc(tile.sprite,80)}" alt="" draggable="false" style="--trim:${tile.color}">`;
}

function costHint(price, gold) {
  return gold >= price ? `${gold-price}G kalır` : `${price-gold}G eksik`;
}

// The next level turns this dungeon into a castle
const makesCastle = (tile,level) => Boolean(STATE.settings?.castles && tile.type==='dungeon' && (level===2 || level===4));
const upgradeLabel = (tile,m) => `${makesCastle(tile,m.level) ? '🏰 '+(m.level===4?'Büyük kale':'Kale kur') : 'Geliştir'} · ${m.upgradeCost}G`;

function propertyActions(tile,me) {
  const m = STATE.boardState[tile.index].metrics;
  const manage = canManageProperty(me);
  const canUpgrade = manage && !me.upgradedThisTurn && m.next;
  const short = me.gold < m.upgradeCost;
  return `<div class="deed-actions">
    ${canUpgrade ? `<button class="deed-btn positive" onclick="upgradeTile(${tile.index})" ${short?'disabled':''}>
      ${upgradeLabel(tile,m)} <small>${costHint(m.upgradeCost,me.gold)}</small>
    </button>` : ''}
    ${manage ? `<button class="deed-btn sell" onclick="sellTile(${tile.index})">Sat · ${m.sellValue}G</button>` : ''}
  </div>`;
}

function renderOwnedAssets() {
  const me = STATE.players.find(p=>p.id===getEffectiveActorId());
  const owned = me ? CONFIG.boardTiles.filter(t=>STATE.boardState[t.index]?.ownerId===me.id) : [];
  const here = owned.findIndex(t=>t.index===me.position);
  if (here > 0) owned.unshift(owned.splice(here,1)[0]);
  ownedCountBadge.textContent = String(owned.length);
  const manage = canManageProperty(me);
  const ready = manage && !me.upgradedThisTurn;
  const canImprove = owned.some(t=>STATE.boardState[t.index].level<5);
  const tab = ownedCountBadge.closest('button');
  tab.classList.toggle('upgrade-ready', Boolean(ready && owned.some(t=>STATE.boardState[t.index].level<5 && me.gold>=STATE.boardState[t.index].metrics.upgradeCost)));
  if (!owned.length) {
    ownedAssetsList.innerHTML = '<div class="deed-empty"><strong>Henüz mülkün yok.</strong>Boş bir zindan, atölye veya yoldaş karesine geldiğinde satın alabilirsin.</div>';
    return;
  }
  const status = !canImprove ? 'Tüm mülklerin en üst seviyede' : !manage ? 'Kendi turunda geliştirebilirsin' :
    me.upgradedThisTurn ? 'Bu tur geliştirme yaptın' : 'Bu tur bir mülk geliştirebilirsin';
  const rows = owned.map(tile=>{
    const m = STATE.boardState[tile.index].metrics;
    const level = m.level===5 ? 'En üst seviye' : `Sv. ${m.level}${ready ? ' → '+(m.level+1) : ''}`;
    return `<article class="deed${tile.index===me.position ? ' here' : ''}">
      <button class="deed-info" onclick="setPropertyFocus(${tile.index})"${tipAttr('Haritada incele')}>
        ${propertyPortrait(tile)}
        <span><strong>${escapeHtml(tile.name)}</strong>
          <small>${propertyIncome(tile,m,ready)}</small>
          <span class="deed-level"><i style="--level:${m.level}"></i>${level}${m.fullSet?' · Tam set':''}</span>
        </span>
      </button>
      ${propertyActions(tile,me)}
    </article>`;
  }).join('');
  const html = `<div class="deed-summary"><strong>${status}</strong><b>${me.gold}G</b></div>${rows}`;
  if (renderOwnedAssets.last !== html || !ownedAssetsList.querySelector('.deed')) {
    ownedAssetsList.innerHTML = html;
    renderOwnedAssets.last = html;
  }
}

window.setPropertyFocus = function(index) {
  setTrayTab('');
  const spot = visualEngine?.boardHitCenters.find(t=>t.index===index);
  const scale = boardCanvas.getBoundingClientRect().width / boardCanvas.width;
  window.selectTile(index, spot?.sx*scale,spot?.sy*scale);
};

window.upgradeTile = function(tileIndex) {
  const me = STATE.players.find(p=>p.id===getEffectiveActorId());
  if (!canManageProperty(me) || me.upgradedThisTurn) return;
  socket.emit('upgrade_property',{actorId:me.id,tileIndex}, res=>{
    if (res?.error) return errToast(res);
    window.retroAudio.playBuy();
    buzz(15);
  });
};

// Native dialogs retain keyboard focus. Invalidate a quote if the holding changes while open.
let deedDialog = null;
function closeDeedDialog() {
  if (!deedDialog) return;
  deedDialog.close();
  deedDialog.remove();
  deedDialog = null;
}
function openDeedDialog(index, selling) {
  const me = STATE.players.find(p=>p.id===getEffectiveActorId());
  const tile = CONFIG.boardTiles[index];
  const st = STATE.boardState[index];
  const owner = STATE.players.find(p=>p.id===st?.ownerId);
  if (!me || !owner || STATE.activeCombat || selling !== (owner.id===me.id)) return;
  closeDeedDialog();
  const m = st.metrics;
  const price = selling ? m.sellValue : m.tradePrice;
  const exact = selling || owner.isBot;
  // Deeds that may go into the deal, valued the way the owner sees them
  const mineToo = selling ? [] : CONFIG.boardTiles.filter((t) => STATE.boardState[t.index]?.ownerId === me.id && STATE.pendingChoice?.tileIndex !== t.index);
  const worth = (i) => {
    const t = CONFIG.boardTiles[i], level = STATE.boardState[i].level;
    const last = t.type === 'dungeon' && CONFIG.boardTiles.every((x) => x.type !== 'dungeon' || x.group !== t.group || x.index === i || STATE.boardState[x.index].ownerId === owner.id);
    return Math.round((t.price + (level - 1) * t.upgradeCost) * (last ? 1.6 : 1));
  };
  const preview = !selling && me.id===STATE.currentPlayerId && m.afterPurchase;
  const income = preview ? propertyIncome(tile,{...m,...preview}) : propertyIncome(tile,m);
  const dialog = document.createElement('dialog');
  deedDialog = dialog;
  dialog.className = 'deed-dialog';
  dialog.setAttribute('aria-label',tile.name);
  dialog.innerHTML = `<form>
    <div class="deed-heading">${propertyPortrait(tile)}<div><strong>${escapeHtml(tile.name)} · Sv. ${m.level}</strong>
    <small>${selling ? '' : preview ? 'Alınca · ' : 'Şu an · '}${income}</small></div></div>
    ${selling ? `<p>Tapuyu loncaya satarsan ${m.sellValue}G alırsın.${m.fullSet?' Renk setin bozulur.':''}</p>` :
      `<p>${escapeHtml(owner.name)}${exact?' bu fiyata satıyor.':' için teklifini belirle. En az 40G.'} Seviye korunur.</p>`}
    ${exact ? '' : `<label>Teklifin <input type="number" required min="40" max="${me.gold}" inputmode="numeric" step="1" value="${Math.min(price,me.gold)}"> G</label>`}
    ${mineToo.length ? `<label>Tapu da ver <select><option value="">Yok</option>${mineToo.map((t) => `<option value="${t.index}">${escapeHtml(t.name)}${exact ? ` · ${worth(t.index)}G` : ''}</option>`).join('')}</select></label>` : ''}
    <output></output>
    <div class="deed-actions"><button class="deed-btn" type="button" autofocus>Vazgeç</button>
    <button class="deed-btn ${selling?'negative':'positive'}" type="submit"></button></div>
  </form>`;
  const field = dialog.querySelector('input');
  const submit = dialog.querySelector('[type=submit]');
  const swap = dialog.querySelector('select');
  const give = ()=>swap?.value ? Number(swap.value) : null;
  const amount = ()=>field ? field.valueAsNumber : give()===null ? price : Math.max(0,price-worth(give()));
  dialog.refresh = ()=>{
    const current = STATE.players.find(p=>p.id===me.id);
    const now = STATE.boardState[index];
    if (!current || me.id!==getEffectiveActorId() || STATE.status!=='playing' || STATE.activeCombat ||
        now.ownerId!==owner.id || now.level!==st.level || now.metrics.tradePrice!==m.tradePrice ||
        now.metrics.sellValue!==m.sellValue || now.metrics.toll!==m.toll ||
        (selling ? !canManageProperty(current) : STATE.pendingTrade || STATE.pendingChoice?.tileIndex===index || STATE.conquest?.tileIndex===index)) {
      return closeDeedDialog();
    }
    if (give()!==null && STATE.boardState[give()].ownerId!==me.id) return closeDeedDialog();
    if (field) field.max = current.gold;
    if (field) field.min = give()===null ? 40 : 0;
    const value = amount();
    const valid = selling || (Number.isInteger(value) && value>=(give()===null ? 40 : 0));
    dialog.querySelector('output').textContent = selling ? `Altının ${current.gold}G → ${current.gold+value}G` :
      valid ? costHint(value,current.gold) : 'En az 40G gir';
    submit.textContent = (selling?'Sat':give()!==null && exact?'Takas et':exact?'Satın al':'Teklif gönder') + (valid ? ` · ${value}G` : '');
    submit.disabled = !valid || (!selling && current.gold<value);
  };
  field?.addEventListener('input',dialog.refresh);
  swap?.addEventListener('change',dialog.refresh);
  dialog.querySelector('[type=button]').onclick = closeDeedDialog;
  dialog.onclose = ()=>{if (deedDialog===dialog) closeDeedDialog();};
  dialog.onsubmit = event=>{
    event.preventDefault();
    dialog.refresh();
    if (deedDialog!==dialog || submit.disabled) return;
    const offered = amount(), given = give();
    closeDeedDialog();
    socket.emit(selling?'sell_property':'propose_trade',{actorId:me.id,tileIndex:index,offerGold:offered,giveTileIndex:given},res=>{
      if (res?.error) return errToast(res);
      if (res?.accepted===false) return showToast(`Teklif reddedildi. İstenen fiyat ${res.minWanted}G.`);
      window.retroAudio.playCoin();
      if (SELECTED_TILE_INDEX===index) window.selectTile(-1);
    });
  };
  document.body.appendChild(dialog);
  dialog.showModal();
  dialog.refresh();
}
window.sellTile = index=>openDeedDialog(index,true);
window.proposeTileTrade = index=>openDeedDialog(index,false);

window.selectTile = function (tileIndex, cssX, cssY) {
  window.showHeroHoverPopup(null);
  SELECTED_TILE_INDEX = tileIndex;
  if (cssX !== undefined && cssY !== undefined && cssX > 0) {
    SELECTED_TILE_POS = { x: cssX, y: cssY };
  }
  if (tileIndex >= 0 && cardTray.dataset.open==='assets') setTrayTab('');
  if (tileIndex >= 0 && window.retroAudio) {
    window.retroAudio.playStep();
  }
  renderBoard();
  renderTileInspector(tileIndex);
};

function renderBoard() {
  if (!STATE) return;
  const currentTurnPlayer = STATE.players[STATE.turnIndex];

  if (stageTurnName && currentTurnPlayer) {
    stageTurnName.textContent = `${currentTurnPlayer.name} (${currentTurnPlayer.className})`;
    stageTurnName.style.color = currentTurnPlayer.color || '#fde047';
  }
  const omenPill = document.getElementById('omen-pill');
  if (omenPill) {
    const o = STATE.omen;
    omenPill.hidden = !o;
    if (o) {
      omenPill.textContent = `${o.icon} ${o.name}`;
      omenPill.dataset.tip = `Bu tur: ${o.desc}`;
      omenPill.style.setProperty('--omen', o.color);
    }
  }
  if (stageJackpotBadge) {
    const scaleBonus = STATE.monsterScaleBonus || 0;
    stageJackpotBadge.innerHTML = `🏆 ${STATE.treasurePoolGold}G${scaleBonus > 0 ? ` <span style="color:#f87171; margin-left:6px;">👹 +${scaleBonus}</span>` : ''}`;
    stageJackpotBadge.dataset.tip = `Hazine havuzu: ${STATE.treasurePoolGold} altın.${scaleBonus > 0 ? ` Yaratıklar güçlendi: +${scaleBonus} (kademe ${STATE.worldLapCount || 1}).` : ''}`;
  }

  if (visualEngine) {
    visualEngine.syncState(STATE, CONFIG, SELECTED_TILE_INDEX);
  }

  renderActionDock();
}

function renderActionDock() {
  if (centerActionDock) {
    // Animate only when something actually changed: a new panel kind, or a new battle round
    const c = STATE.activeCombat;
    const dockKey = !c && visualEngine?.travelling ? 'travel' : c ? `combat:${c.id}:${STATE.phase}` : `${STATE.phase}:${STATE.currentPlayerId}:${STATE.pendingChoice ? STATE.pendingChoice.type : ''}`;
    const html = buildCenterArenaHTML();
    centerActionDock.innerHTML = html;
    tickAuctionClock();
    centerActionDock.classList.toggle('dock-enter', dockKey !== LAST_DOCK_KEY);
    if (dockKey !== LAST_DOCK_KEY) {
      centerActionDock.style.animation = 'none';
      void centerActionDock.offsetWidth;
      centerActionDock.style.animation = '';
    }
    LAST_DOCK_KEY = dockKey;

  }
}

function buildCenterArenaHTML() {
  if (STATE.status==='finished') return '';
  const currentTurnPlayer = STATE.players[STATE.turnIndex];
  const actorId = getEffectiveActorId();
  const me = STATE.players.find((p) => p.id === actorId);
  const isMyTurn = currentTurnPlayer && currentTurnPlayer.id === actorId && !currentTurnPlayer.isBot;

  let tradeBanner = '';
  const trade = STATE.pendingTrade;
  if (trade && !STATE.activeCombat && (isMine(trade.sellerId) || isMine(trade.buyerId))) {
    const selling = isMine(trade.sellerId);
    const given = Number.isInteger(trade.giveTileIndex) ? CONFIG.boardTiles[trade.giveTileIndex] : null;
    const price = [given && `<b>${escapeHtml(given.name)}</b>${trade.giveTileLevel > 1 ? ` Sv. ${trade.giveTileLevel}` : ''}`, trade.offerGold && `<b>${trade.offerGold}G</b>`].filter(Boolean).join(' + ');
    const note = (selling ? `${escapeHtml(trade.buyerName)} veriyor: ${price}` : `${price} teklifin ${escapeHtml(trade.sellerName)} tarafından değerlendiriliyor`) +
      (selling && trade.completesBuyerSet ? '<em class="warn">Onun setini tamamlar</em>' : '') + (selling && trade.completesSellerSet ? '<em>Senin setini tamamlar</em>' : '');
    tradeBanner = `<div class="property-choice deed-trade">
      <div class="deed-heading">${propertyPortrait(CONFIG.boardTiles[trade.tileIndex])}${given ? `<span class="swap-arrow">⇄</span>${propertyPortrait(given)}` : ''}
        <div><strong>${escapeHtml(trade.tileName)} · Sv. ${trade.tileLevel}</strong><small>${note}</small></div>
      </div>
      <div class="deed-actions">
        ${selling ? `<button class="deed-btn positive" onclick="respondToTrade(true)">${given ? 'Takas et' : `Sat · ${trade.offerGold}G`}</button>
          <button class="deed-btn" onclick="respondToTrade(false)">Reddet</button>` :
        '<button class="deed-btn" onclick="cancelTrade()">Geri çek</button>'}
      </div>
    </div>`;
  }

  // If in combat (Negotiation or Escape), show the Combat Action Dock!
  if (STATE.activeCombat && (STATE.phase === 'COMBAT_NEGOTIATION' || STATE.phase === 'COMBAT_ESCAPE')) {
    return tradeBanner + buildCombatArenaHTML(STATE.activeCombat, actorId);
  }

  if (STATE.auction) return tradeBanner + buildAuctionHTML(STATE.auction, me);

  if (visualEngine?.travelling) {
    const sum = STATE.lastDice?.reduce((a,b)=>a+b,0);
    const double = STATE.lastDice?.[0]===STATE.lastDice?.[1] && !STATE.players[STATE.turnIndex]?.inJail;
    const status=visualEngine.dice3D.rolling || !sum ? 'Zar atılıyor…' : (double ? 'Çift zar! · ' : 'Zar · ')+sum;
    return tradeBanner + '<div class="dock-wait travel-status" role="status">'+status+'</div>';
  }
  const skillInfo = me ? CLASS_SKILL_INFO[me.heroClass] : null;
  const skillBtnHTML =
    isMyTurn && me && !me.skillUsedThisTurn && skillInfo
      ? turnSkillButton(me,skillInfo)
      : '';
  const waitHTML = (icon, extra = '') =>
    `<div class="dock-wait">${icon} <b style="color:${currentTurnPlayer?.color || '#fde047'};">${escapeHtml(currentTurnPlayer?.name)}</b>${extra}</div>`;

  let actionBox = '';

  if (STATE.phase === 'PRE_ROLL') {
    actionBox = isMyTurn
      ? `<div class="dock-bar solo roll-bar">
          ${rollButton(throwsOne(currentTurnPlayer))}
          ${currentTurnPlayer.inJail ? actBtn('btn-red', '🔓', '60G', 'triggerPayBail()', { tipText: 'Kefalet öde ve hapisten çık' }) : ''}
          ${skillBtnHTML}
        </div>`
      : waitHTML('🎲');
  } else if (STATE.phase === 'TILE_CHOICE' && STATE.pendingChoice) {
    actionBox = buildTileChoiceHTML(STATE.pendingChoice, isMyTurn, currentTurnPlayer);
  } else if (STATE.phase === 'POST_ACTION') {
    if (isMyTurn && STATE.conquest) return tradeBanner + conquestDecision(me,skillBtnHTML);
    actionBox = isMyTurn
      ? `<div class="dock-bar solo">
          ${STATE.finalRound ? actBtn('btn-red','🐉','FİNALE GİR','triggerEndTurn()',{primary:true,tipText:'Tam canla Kadim Ejderha’ya karşı savaş.'}) :
            actBtn('', '⏭️', 'Turu bitir', 'triggerEndTurn()', { primary: true, tipText: 'Turu bitir (Boşluk tuşu)' })}
          ${skillBtnHTML}
        </div>`
      : waitHTML('⏳');
  }

  return `${tradeBanner}${actionBox}`;
}

const PIPS = { 1: [4], 5: [0, 2, 4, 6, 8], 3: [0, 4, 8] };
const dieSVG = (n) => `<svg class="die-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="4"/>${PIPS[n].map((i) => `<circle cx="${6 + (i % 3) * 6}" cy="${6 + Math.floor(i / 3) * 6}" r="2.1"/>`).join('')}</svg>`;
const throwsOne = (p) => Boolean(p?.shackled && !p.inJail);
// Two dice, or a single one while the shackle curse holds. Holding or hovering shows the reach on the map.
function rollButton(shackled) {
  return `<button class="pixel-btn act-btn roll-btn dock-primary ${shackled ? 'btn-teal' : 'btn-green'}"${tipAttr(shackled ? 'Pranga laneti: bu atış tek zar, çift gelmez. (Boşluk)' : 'Zarları at. Çift gelirse altın kazanırsın. (Boşluk)')} onclick="triggerRollDice()">
    <span class="roll-dice">${dieSVG(5)}${shackled ? '' : dieSVG(3)}</span><span class="act-lbl">ZAR AT<small>${shackled ? '⛓️ 1–6' : '2–12'}</small></span></button>`;
}

function propertyDecision(choice, me) {
  const tile = CONFIG.boardTiles[choice.tileIndex];
  const m = STATE.boardState[tile.index].metrics;
  const purchase = m.afterPurchase || m;
  const portrait = propertyPortrait(tile);
  const frame = (note,actions,extra='')=>`<div class="property-choice ${choice.type}">
    <div class="deed-heading">${portrait}<div><strong>${escapeHtml(tile.name)}</strong><small>${note}</small>${extra}</div></div>
    <div class="deed-actions">${actions}</div></div>`;
  const button = (action,label,hint='',color='',primary=false,disabled=false) =>
    `<button class="deed-btn ${color}${primary?' dock-primary':''}" onclick="sendTileChoice('${action}')" ${disabled?'disabled':''}>${label}${hint?`<small>${hint}</small>`:''}</button>`;
  const pass = button('pass','Geç');
  const buy = button('buy',`Satın al · ${m.price}G`,costHint(m.price,me.gold),'positive',tile.type!=='dungeon',me.gold<m.price);
  // a golden monster: harder to beat, a better prize
  const hard = choice.hard ? `<button class="deed-btn elite" onclick="sendTileChoice('fight_hard')"${tipAttr(`Altın canavar çok daha güçlü ve dayanıklı. Kazanırsan +${choice.hard.reward.levels} seviye, +${choice.hard.reward.gold}G ve ${choice.hard.reward.cards} kart. Kaybedersen ceza aynı.`)}>💀 Zorlu · ${choice.hard.power}<small>+${choice.hard.reward.levels} sv. · +${choice.hard.reward.gold}G</small></button>` : '';
  const odds = `Gücün <b>${me.combatBreakdown.total} + zar</b> · Canavar <b>${m.monsterPower}</b>`;
  if (choice.type==='unowned_asset') {
    return frame(`Gücün <b>+${m.combatProvided}</b> · Kira <b>${purchase.toll}G</b>`,buy+pass);
  }
  if (choice.type==='unowned_dungeon') {
    const reward = choice.reward || {levels:1,gold:m.goldReward};
    const win = `Zaferde +${reward.levels} sv. · +${reward.gold}G`;
    const fight = button('fight','Savaş',`Tapu ${choice.conquestDiscountPrice}G`,'negative',true);
    return frame(`${odds} · Haraç <b>${purchase.toll}G</b>${purchase.fullSet?' · Tam set':''}`,
      fight+hard+buy+pass, `<small>${win} · Paran yeterse tapuyu alırsın</small>`);
  }
  if (choice.type==='rival_dungeon') {
    const debt = me.gold<choice.toll;
    return frame(`${escapeHtml(choice.ownerName)} · ${odds}`,
      button('fight','Savaş','Kazanırsan ücretsiz','negative',debt)+hard+
      button('pay_toll',`Haraç · ${choice.toll}G`,debt && me.ownedCount?'Mülkün satılabilir':costHint(choice.toll,me.gold),'gold',!debt));
  }
  if (choice.type==='own_property') {
    return frame(propertyIncome(tile,m,true),
      button('upgrade',upgradeLabel(tile,m),costHint(m.upgradeCost,me.gold),'positive',true,me.gold<m.upgradeCost)+pass,
      `<small>Seviye ${m.level} → ${m.level+1}</small>`);
  }
}

// ==================== AUCTION ====================
const MY_BIDS = new Map(); // my own answers: the server tells nobody who bid what until the reveal

function buildAuctionHTML(a, me) {
  const tile = CONFIG.boardTiles[a.tileIndex], m = STATE.boardState[tile.index].metrics;
  const gain = tile.type === 'dungeon' ? `Haraç <b>${m.toll}G</b>` : `Güç <b>+${m.combatProvided}</b> · Kira <b>${m.toll}G</b>`;
  const chip = tile.type === 'dungeon' && me ? colorSetChip(tile, me.id) : '';
  const head = `<div class="deed-heading">${propertyPortrait(tile)}<div><strong>${escapeHtml(tile.name)}</strong><small>${gain} · Değeri <b>${a.price}G</b></small></div>${chip}</div>`;
  const face = (p, cls = '') => `<img src="${spriteSrc(p.sprite, 40, 'head')}" class="pixel-art${cls}" alt="${escapeHtml(p.name)}" style="--hero:${p.color}">`;
  if (a.stage === 'REVEAL') {
    const { bids, winnerId } = a.result, best = Math.max(1, ...bids.map((b) => b.amount));
    return `<div class="property-choice auction reveal">${head}<div class="bid-list">${bids.map((b, i) => {
      const p = STATE.players.find((x) => x.id === b.id);
      return `<div class="bid${b.id === winnerId ? ' won' : ''}" style="--hero:${p.color};--w:${Math.round((100 * b.amount) / best)}%;--i:${bids.length - 1 - i}">${face(p)}<i></i><b>${b.amount}G</b></div>`;
    }).join('') || '<div class="fight-note">Teklif gelmedi, tapu loncada kaldı.</div>'}</div></div>`;
  }
  const key = `${a.id}:${me?.id}`, mine = MY_BIDS.get(key), answered = a.answered.includes(me?.id);
  const shared = getMyIds().length > 1;
  const waiting = `<span class="bidders">${STATE.players.map((p) => face(p, a.answered.includes(p.id) ? ' done' : '')).join('')}</span>`;
  const button = (amount, label) => `<button class="deed-btn${amount ? ' gold' : ''}" aria-pressed="${answered && !shared && mine === amount}" onclick="placeBid(${amount})" ${amount > (me?.gold || 0) ? 'disabled' : ''}>${label}</button>`;
  return `<div class="property-choice auction">
    <div class="auction-top">${head}<span class="fight-time"><b id="auction-time"></b> sn</span></div>
    <div class="fight-clock"><i id="auction-fill"></i></div>
    <div class="auction-row"><strong>${shared && !answered ? escapeHtml(me.name) + ', gizli teklifin' : answered ? (mine ? `Teklifin ${mine}G` : 'Pas geçtin') : 'Gizli teklifin'}</strong>${waiting}</div>
    <div class="deed-actions">${a.choices.map((n) => button(n, `${n}G`)).join('')}${button(0, 'Pas')}</div>
  </div>`;
}

window.placeBid = function (amount) {
  const a = STATE?.auction, actorId = getEffectiveActorId();
  if (a?.stage !== 'BID') return;
  MY_BIDS.set(`${a.id}:${actorId}`, amount);
  if (amount) window.retroAudio.playCoin();
  else window.retroAudio.playStep();
  buzz(12);
  socket.emit('auction_bid', { actorId, amount }, errToast);
};

function tickAuctionClock() {
  const a = STATE?.auction, label = document.getElementById('auction-time');
  if (!label || a?.stage !== 'BID') return;
  const left = Math.max(0, a.endsAt - serverClock());
  label.textContent = Math.ceil(left / 1000);
  label.parentElement.classList.toggle('time-low', left < 4000);
  document.getElementById('auction-fill').style.width = `${(100 * left) / Math.max(1, a.endsAt - a.startedAt)}%`;
}
setInterval(tickAuctionClock, 200);

function conquestDecision(me,skill) {
  const {tileIndex,cost} = STATE.conquest;
  const tile = CONFIG.boardTiles[tileIndex];
  const m = STATE.boardState[tileIndex].metrics;
  return `<div class="property-choice">
    <div class="deed-heading">${propertyPortrait(tile)}<div><strong>${escapeHtml(tile.name)} · Sv. ${m.level}</strong>
    <small>Zafer fiyatı · Haraç ${m.afterPurchase?.toll ?? m.toll}G</small></div></div>
    <div class="deed-actions">
      <button class="deed-btn positive" onclick="claimConquest()" ${me.gold<cost?'disabled':''}>Fethet · ${cost}G<small>${costHint(cost,me.gold)}</small></button>
      <button class="deed-btn dock-primary" onclick="triggerEndTurn()">${STATE.finalRound?'Finale gir':'Turu bitir'}<small>Tapuyu bırak</small></button>
      ${skill}
    </div></div>`;
}

function buildTileChoiceHTML(choice, isMyTurn, currentPlayer) {
  const tile = CONFIG.boardTiles[choice.tileIndex];
  const img = choice.type==='mystery_choice' ? '' : `<img src="${spriteSrc(choice.curse?.id || tile.sprite, 64)}" onerror="this.style.display='none'" class="pixel-art" alt="" />`;
  const passBtn = actBtn('btn-dark', '', 'Geç', "sendTileChoice('pass')", { tipText: 'Pas geç' });
  const card = (title, chips, buttons, style = '') => `
    <div class="center-action-panel dock-card decision ${choice.type}" ${style}>
      <div class="dock-head"><span class="dock-title">${img}${title}</span>${chips}</div>
      <div class="dock-bar">${buttons}</div>
    </div>`;

  if (!isMyTurn) {
    const label = choice.type === 'mystery_choice' ? choice.encounter?.title || '❓' : tile.name;
    return `<div class="dock-wait">🤔 <b style="color:${currentPlayer.color || '#fde047'};">${escapeHtml(currentPlayer.name)}</b> · ${label}</div>`;
  }

  if (choice.type === 'mystery_choice' && choice.encounter) {
    const enc = choice.encounter;
    const btnMap = { danger: 'btn-red', success: 'btn-green', gold: 'btn-purple' };
    return card(
      escapeHtml(enc.title),
      chipHTML('ⓘ', '#e9d5ff', stripTags(enc.desc)),
      (enc.options || [])
        .map((opt) => {
          const disabled = opt.id === 'buy_relic' && currentPlayer.gold < 60 ? 'disabled' : '';
          return `<button class="pixel-btn act-btn ${btnMap[opt.style] || ''}" ${disabled} onclick="sendTileChoice('${opt.id}')"><span>${escapeHtml(opt.label)}</span><small>${escapeHtml(opt.effect)}</small></button>`;
        })
        .join(''),
      `style="border-color:${enc.color || '#c084fc'};"`
    );
  }

  if (['unowned_asset','unowned_dungeon','rival_dungeon','own_property'].includes(choice.type)) {
    return propertyDecision(choice,currentPlayer);
  }

  if (choice.type === 'tavern_gamble') {
    return card(
      `🍺 ${tile.name}`,
      '<span class="choice-note">7 veya üstü atarsan 130G kazanırsın</span>',
      actBtn('btn-green', '🎲', 'Oyna · 50G', "sendTileChoice('gamble')", { disabled: currentPlayer.gold < 50, tipText: '50G bahis: 7 ve üstü gelirse 130G kazanırsın' }) + passBtn
    );
  }

  if (choice.type === 'curse_altar') {
    const rivals = STATE.players.filter((p) => p.id !== currentPlayer.id);
    const {gold,hp,power,shackle}=choice.cost;
    const loss=[`−${gold}G`,hp && `−${hp} can`,power && `${power} güç`,shackle && 'sonraki atış ⛓️ tek zar'].filter(Boolean).join(' · ');
    return card(
      `${escapeHtml(choice.curse?.name || tile.name)}`,
      `<span class="choice-note">Kabul edersen ${loss}</span><span class="choice-note">Veya ${choice.redirectCost}G ödeyip rakibe yolla</span>`,
      actBtn('btn-dark', '😖', 'Kabul et', "sendTileChoice('accept')", { tipText: 'Laneti kabul et' }) +
        rivals
          .map((r) =>
            actBtn('btn-purple', '😈', `${escapeHtml(r.name.replace(/ \(Bot\)$/, ''))}`, `sendTileChoice('redirect', '${escapeHtml(r.id)}')`, {
              disabled: currentPlayer.gold < choice.redirectCost,
              tipText: `${choice.redirectCost}G öde, laneti ${r.name} oyuncusuna yolla`
            })
          )
          .join('')
    );
  }

  return '';
}

// Elapsed negotiation time, based on the server clock captured when the state arrived
function getCombatElapsedMs(combat) {
  if (!STATE || !combat || combat.startedAt == null) return 0;
  const serverNowAtReceipt = STATE.serverNow || STATE_RECEIVED_AT || Date.now();
  const sinceReceipt = Date.now() - (STATE_RECEIVED_AT || Date.now());
  return Math.max(0, serverNowAtReceipt - combat.startedAt + sinceReceipt);
}

function buildCombatArenaHTML(combat, actorId) {
  const totals = combat.totals || {};
  const fighter = STATE.players.find((p) => p.id === combat.fighterId);
  const me = STATE.players.find((p) => p.id === actorId);
  const isFighter = actorId === combat.fighterId;
  const helpers = combat.helpers || [];
  const isHelper = helpers.some((h) => h.helperId === actorId);
  const sabIds = combat.saboteurIds || [];
  const isSaboteur = sabIds.includes(actorId);
  const rules = (combat.monster && combat.monster.rules) || {};

  if (STATE.phase === 'COMBAT_ESCAPE') {
    const bonus = fighter?.escapeBonusTotal || 0;
    return `
      <div class="combat-arena-box cbt">
        <div class="cbt-row">
          <span class="dock-title" style="color:#f87171;">🏃 KAÇIŞ</span>
          ${chipHTML('🎯 <b>5+</b>', '#fde047', 'Kaçış zarı: 5 veya 6 gelirse kurtulursun')}
          ${bonus ? chipHTML(`🍀 <b>+${bonus}</b>`, '#4ade80', 'Kaçış bonusu') : ''}
          ${chipHTML('💀', '#f87171', `Kaçamazsan: ${rules.loseText || combat.monster.badStuff}. Yardımcılar cezanın bir kısmını çeker; hayatta kalan köstekçiler ganimeti paylaşır.`)}
          <span class="cbt-spacer"></span>
          ${
            isFighter
              ? actBtn('btn-red', '🎲', 'Kaçış zarı at', 'triggerEscapeRoll()', { primary: true, tipText: 'Kaçış zarı at (Boşluk tuşu)' })
              : `<span class="dock-wait">🎲 ${escapeHtml(combat.fighterName)}</span>`
          }
        </div>
      </div>
    `;
  }

  const final = combat.mode === 'final_boss';

  // same-screen play: who is deciding now
  let hotseatHTML = '';
  const humans = myPlayers().filter((p) => !p.isBot);
  if (humans.length > 1) {
    hotseatHTML = `<div class="cbt-row">${chipHTML('🎭', '#a5b4fc', 'Aynı ekranda oynayanlar: kimin adına karar verdiğini seç')}${humans
      .map((p) => {
        const badge = p.id === combat.fighterId ? '⚔️' : (combat.passedPlayerIds || []).includes(p.id) ? '✅' : '⏳';
        return `<button class="pixel-btn ${p.id === actorId ? 'btn-yellow' : 'btn-dark'} mini-btn" onclick="setHotseatActor('${escapeHtml(p.id)}')">${badge} ${escapeHtml(p.name)}</button>`;
      })
      .join('')}</div>`;
  }

  if (combat.stage === 'BATTLE' && Array.isArray(combat.units)) {
    const unit = combat.units.find((u) => u.uid === actorId && u.alive);
    const live = unit && me && !unit.stun ? buildLiveActions(combat, unit, me) : null;
    const canReact = !unit && me?.hand?.some(card=>!cardLock(card,me,STATE));
    const declined = combat.playerDecisions?.[actorId]?.type === 'declined';
    let last = combat.roundLog?.[0] || '';
    if (unit?.stun) last = 'Sersemledin, bu tur hamle yapamazsın.';
    else if (combat.lateCards?.includes(actorId)) last = 'Kartını oynadın.';
    else if (!unit && declined) last = canReact ? 'Teklif kabul edilmedi. Bir kart oynayabilirsin.' : 'Teklif kabul edilmedi. Seyircisin.';
    else if (canReact) last = 'Savaş bitmeden bir kart oynayabilirsin.';
    const enemy = combat.units.find((u) => u.kind === 'monster');
    const pattern = rules.attack === 'boss' ? (enemy.attackTurn % 2 ? (rules.drainBoss ? 'drain' : 'heavy') : 'cleave') : rules.attack;
    const intent = enemy.stun ? 'Sersem' : ({ double: 'Çifte darbe', heavy: 'Ağır darbe', poison: 'Zehir', drain: 'Can emme', cleave: 'Alan saldırısı' }[pattern] || 'Saldırı');
    const plan = !enemy.stun && combat.intent?.heavy ? combat.intent : null;
    const moveName=enemy.stun ? intent : signature(monsterSprite(combat),plan ? 'heavy' : pattern)?.name || intent;
    const aimed = plan && combat.units.find((u) => u.uid === plan.targetUid);
    const threat = plan ? `<span class="intent heavy"${tipAttr(`Ağır darbe. ${plan.counter ? 'Hedef doğru anda savunursa canavar sersemler.' : 'Savunma hasarı %60 azaltır.'}`)}>⚠ ${moveName}${aimed ? ` → <b>${aimed.uid === actorId ? 'Sen' : escapeHtml(aimed.name.split(' ')[0])}</b>` : ''}</span>`
      : `<span class="intent"${tipAttr('Sıradaki hamle · '+intent)}>→ ${moveName}</span>`;
    return `<div class="combat-arena-box cbt cc-battle ${combat.boss ? 'boss-dock' : ''}">
      ${hotseatHTML}
      <div class="cbt-row">
        ${live?.status || ''}
        <span class="cbt-spacer"></span>
        ${threat}
        ${isFighter ? actBtn('btn-dark mini-btn', '↩', 'Kaç', "triggerCombatAction('flee')", { tipText: combat.mode==='final_boss' ? 'Seviye kaybederek geri çekil' : 'Savaştan çekil ve kaçış zarı at' }) : ''}
      </div>
      ${live?.controls || `<div class="cbt-log">${escapeHtml(last || 'Savaş başlıyor…')}</div>`}
    </div>`;
  }

  // ================= COUNCIL: who fights on which side, for what =================
  const durationMs = combat.negotiationDurationMs || 15000;
  const elapsedMs = getCombatElapsedMs(combat);
  const remainSec = Math.max(0, Math.ceil((durationMs - elapsedMs) / 1000));
  const pctRemain = Math.max(0, Math.min(100, ((durationMs - elapsedMs) / durationMs) * 100));
  const offers = combat.helpOffers || [];
  const myOffer = offers.find((o) => o.helperId === actorId);
  const decided = (combat.passedPlayerIds || []).includes(actorId);

  const payout = combat.payouts;
  const gold = payout?.monsterGold ?? combat.monster.goldReward;
  const percent = combat.supportPercent || 30;
  const share = Math.round(gold * percent / 100);
  const reward = share + (me?.supportBonus || 0);
  const timer = `<span class="fight-time"><b id="negotiation-timer-label">${remainSec}</b> sn</span>`;
  let power = `<span class="power-pair"${tipAttr('Takımların toplam gücü')}><b>${totals.heroTotal}</b> / <b>${totals.monsterTotal}</b> güç</span>`;
  let title = 'Savaş hazırlığı';
  let body = '';
  const feast = combat.feast, fedByMe = feast?.fed[actorId] || 0;
  const feed = feast && me ? `<button class="side-choice feed" ${fedByMe >= feast.max || me.gold < feast.cost || myOffer ? 'disabled' : ''} onclick="triggerFeedDragon()"${tipAttr(`Ejderhaya ${feast.cost}G yedir: bu savaşta +${feast.power} güç ve +${feast.hp} can kazanır. En fazla ${feast.max} kez.`)}>
      <strong>🍖 Besle · ${feast.cost}G</strong><small>+${feast.power} güç <i class="pips" style="--n:${fedByMe}"></i></small></button>` : '';
  if (isFighter) {
    const opening = final && elapsedMs < 3200;
    const skill = CLASS_SKILL_INFO[me.heroClass];
    const prize = final ? 'Zaferde şampiyonsun' : `Zaferde ${payout?.fighterGold ?? gold}G · ${payout?.fighterCards ?? 1} kart`;
    title = offers.length ? 'Destek kabul et' : prize;
    if (offers.length) power = `<span class="power-pair">${final ? 'Final' : 'Payın · ' + payout.fighterGold + 'G'}</span>`;
    const invitations = offers.map(o=>`<button class="side-choice ally" onclick="triggerAcceptHelpOffer('${escapeHtml(o.helperId)}')"
        ${tipAttr(`${o.helperName} yanında savaşır. Zaferde ${share}G alır, kartlar sende kalır.`)}>
        <strong>${escapeHtml(o.helperName.replace(/ \(Bot\)$/,''))}</strong><small>+${o.helperPower} güç · ${share}G pay</small>
      </button>`).join('');
    const gear = feast ? `<div class="final-gear">${Object.entries(feast.gear).map(([id, g]) => {
      const own = feast.bought[id];
      return `<button class="gear-choice" aria-pressed="${Boolean(own)}" ${own || me.gold < g.cost ? 'disabled' : ''} onclick="triggerFinalGear('${id}')"${tipAttr(g.desc)}>
        <img src="${relicURL(g.art)}" alt=""><strong>${escapeHtml(g.name)}</strong><small>${escapeHtml(g.short)}</small><b>${own ? '✓' : g.cost + 'G'}</b></button>`;
    }).join('')}</div>` : '';
    body = `${gear}${invitations ? `<div class="side-options">${invitations}</div>` : ''}
      <div class="fight-start">
        <span class="fight-note"${tipAttr(rules.loseText || combat.monster.badStuff)}>${offers.length ? 'Başlatınca kalan teklifler kapanır.' : final ? (feast ? `Kesende <b class="purse">${me.gold}G</b> · ` : '') + 'Yenilirsen bir seviye kaybedersin' : helpers.length ? `${helpers.length} destekçi yanında` : 'Hazırsan hemen başla.'}</span>
        ${!me.skillUsedThisTurn && skill ? classSkillBtn(skill) : ''}
        ${actBtn('btn-red','⚔️',opening ? 'Uyanıyor…' : 'Savaşa başla','triggerStartBattle()', {primary:true,disabled:opening,tipText:'Beklemeden başlat (Boşluk)'})}
      </div>`;
  } else if (isHelper) {
    title = `${fighter.name} ile savaşıyorsun`;
    body = `<div class="fight-note">Ayakta kalırsan zafer payın ${reward}G.</div>`;
  } else if (isSaboteur) {
    title = 'Canavarın yanındasın';
    body = `<div class="fight-note">${totals.coalition ? 'İttifak · Canavara +2 güç' : 'Ayakta kalırsan ganimetten pay alabilirsin.'}</div>${feed && `<div class="side-options">${feed}</div><div class="fight-note">Kesende <b class="purse">${me.gold}G</b></div>`}`;
  } else if (myOffer) {
    title = 'Destek teklifi gönderildi';
    body = `<div class="fight-note">${escapeHtml(fighter.name)} karar veriyor · Zafer payın ${reward}G</div>`;
  } else if (decided || !me) {
    title = combat.playerDecisions?.[actorId]?.type === 'declined' ? 'Destek kabul edilmedi' : 'Seyircisin';
    body = '<div class="fight-note">Savaş başlayınca bir kart oynayabilirsin.</div>';
  } else {
    const blocked = combat.sabotagedPlayerIds?.includes(actorId);
    const lock = sabIds.length >= 2 ? 'Takım dolu' : me.hp < me.maxHp * .25 ? 'Canın az' : '';
    const goldRisk = me.sabotageRisk ?? Math.min(me.gold, Math.max(40, Math.round(me.gold * .25)));
    const risk = [goldRisk && `${goldRisk}G`, me.hand?.length && '1 kart', me.level > 1 && '1 seviye'].filter(Boolean).join(' · ');
    title = `${fighter.name} savaşıyor`;
    body = `<div class="side-options${feed ? ' four' : ''}">
        <button class="side-choice ally" ${blocked ? 'disabled' : ''} onclick="triggerProposeHelpOffer()"${tipAttr(`Kabul edilirse +${me.combatBreakdown.total} güç katarsın. Zaferden %${percent} pay alırsın.`)}>
          <strong>Destek öner</strong><small>${blocked ? 'Köstek oynadın' : `Zaferde +${reward}G`}</small>
        </button>
        <button class="side-choice rival" ${lock ? 'disabled' : ''} onclick="triggerJoinMonster()"${tipAttr('Canavarla birlikte savaş. Kazanırsan ganimetten pay alabilirsin.')}>
          <strong>Köstek</strong><small>${lock || 'Canavara katıl'}</small>
        </button>
        ${feed}
        <button class="side-choice" onclick="triggerPassCombatIntervention()"><strong>Pas</strong><small>Seyirci kal</small></button>
      </div>
      ${risk && !lock ? `<div class="fight-note">${feast ? `Kesende <b class="purse">${me.gold}G</b> · ` : ''}<b>Köstek</b> olarak düşersen kaybın · ${risk}</div>` : ''}`;
  }
  return `<div class="fight-panel">${hotseatHTML}
    <div class="fight-head"><strong>${escapeHtml(title)}</strong>${power}${timer}</div>
    <div class="fight-clock"><i id="negotiation-timer-fill" style="width:${pctRemain}%"></i></div>
    ${body}
  </div>`;
}

const SKILL_ICON = { attack: '⚔️', defend: '🛡️', fireball: '🔥', thunder: '⚡', poison: '🗡️', shield: '🧊', heal: '✨', rage: '🩸', meteor: '☄️', smite: '🌟', ice_lance: '❄️', drain: '🦇', regrowth: '🍀' };

window.triggerStartBattle = function () {
  window.retroAudio.playCombatStart();
  socket.emit('start_battle_now', { actorId: getEffectiveActorId() }, errToast);
};

window.triggerJoinMonster = function () {
  window.retroAudio.playSabotage();
  socket.emit('combat_intervention', { actionType: 'join_monster', actorId: getEffectiveActorId() }, errToast);
};


// ==================== ICON-FIRST UI HELPERS ====================
// Text lives in tooltips: every control is an icon (+ one short word), details show on hover/tap.

// Haptics only after the player has touched the page (browsers block it before that)
function buzz(pattern) {
  try {
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(pattern);
  } catch (e) {
    // optional
  }
}

// Reuse the board artwork for DOM portraits and item tiles.
function spriteSrc(kind, size = 64, focus = 'full') {
  return relicURL(kind) || chibiPortraitURL(kind, size, focus) || `assets/sprites/${kind}.png`; // relative: the site lives in a subfolder
}

function stripTags(v) {
  return String(v ?? '').replace(/<[^>]+>/g, '');
}

function tipAttr(t) {
  return t ? ` data-tip="${escapeHtml(t)}"` : '';
}

function chipHTML(html, color = '#cbd5e1', tipText = '') {
  return `<span class="chip" style="--c:${color}"${tipAttr(tipText)}>${html}</span>`;
}

// Class power: own icon + one word, cost as a corner badge, the full rule in the tip
// The board action is different from the battle skill. Show its immediate return and cost.
function turnSkillButton(me, info) {
  const {effect,cost,lock} = turnSkillFacts(me, STATE.players);
  return `<button class="pixel-btn btn-purple act-btn class-skill-btn turn-skill"
    ${lock ? 'disabled' : ''} onclick="triggerClassSkill()"${tipAttr(info.name+' · '+(lock || effect)+' · Turda bir kez')}>
    <span class="act-ico">${info.icon}</span><span>${info.short}${cost ? ` · ${cost}` : ''}
      <small>${escapeHtml(lock || effect)}</small></span></button>`;
}

function classSkillBtn(info) {
  const badge = info.cost ? `<span class="cost-badge">${info.cost}</span>` : '';
  return `<button class="pixel-btn btn-purple act-btn class-skill-btn"${tipAttr(`${info.name} (${info.costText}): ${info.desc}`)} onclick="triggerClassSkill()"><span class="act-ico">${info.icon}</span><span class="act-lbl">${info.short}</span>${badge}</button>`;
}

function actBtn(cls, icon, label, onclick, { tipText = '', disabled = false, primary = false } = {}) {
  return `<button class="pixel-btn ${cls} act-btn${primary ? ' dock-primary' : ''}${label ? '' : ' ico-only'}" ${disabled ? 'disabled' : ''}${tipAttr(tipText)} onclick="${onclick}"><span class="act-ico">${icon}</span>${label ? `<span class="act-lbl">${label}</span>` : ''}</button>`;
}

(function setupTooltips() {
  const tipEl = document.createElement('div');
  tipEl.className = 'zp-tip';
  document.body.appendChild(tipEl);
  let target = null;
  let mx = 0;
  let my = 0;
  const place = (t) => {
    target = t;
    if (!t) {
      tipEl.style.display = 'none';
      return;
    }
    tipEl.textContent = t.dataset.tip;
    tipEl.style.display = 'block';
    const r = t.getBoundingClientRect();
    const w = tipEl.offsetWidth;
    const h = tipEl.offsetHeight;
    const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const y = r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8;
    tipEl.style.left = `${x}px`;
    tipEl.style.top = `${y}px`;
  };
  const under = (el) => (el && el.closest ? el.closest('[data-tip]') : null);

  // Touch: a tap acts at once; press and hold (~0.4s) shows the tip instead of acting.
  let lastTouchAt = 0;
  let pressTimer = null;
  let pressStart = null;
  let swallowClick = false;
  let hideTimer = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    lastTouchAt = Date.now();
    clearTimeout(pressTimer);
    const t = under(e.target);
    if (!t) {
      place(null);
      return;
    }
    pressStart = { x: e.clientX, y: e.clientY };
    const px = e.clientX;
    const py = e.clientY;
    pressTimer = setTimeout(() => {
      swallowClick = true;
      mx = px; // keeps the re-attach poll below pointed at the pressed control
      my = py;
      place(t);
      buzz(12);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => place(null), 2600);
    }, 420);
  }, { passive: true });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !pressStart) return;
    if (Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 10) clearTimeout(pressTimer);
  }, { passive: true });
  const endPress = (e) => {
    if (e.pointerType !== 'touch') return;
    lastTouchAt = Date.now();
    clearTimeout(pressTimer);
    pressStart = null;
    // a long press on something that does not click must not eat the next real tap
    if (swallowClick) setTimeout(() => { swallowClick = false; }, 400);
  };
  document.addEventListener('pointerup', endPress, { passive: true });
  document.addEventListener('pointercancel', endPress, { passive: true });
  document.addEventListener('click', (e) => {
    place(null);
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (Date.now() - lastTouchAt < 1000) e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (Date.now() - lastTouchAt < 900) return; // emulated mouse events after a tap
    mx = e.clientX;
    my = e.clientY;
    const t = under(e.target);
    if (t !== target) place(t);
  });
  document.addEventListener('mouseleave', () => place(null));
  // panels re-render often: keep the tooltip attached to whatever is under the pointer now
  setInterval(() => {
    if (!target) return;
    const t = under(document.elementFromPoint(mx, my));
    if (t !== target || tipEl.textContent !== (t && t.dataset.tip)) place(t);
  }, 250);
})();

// Space / Enter = the highlighted main action (roll, end turn, attack...)
document.addEventListener('keydown', (e) => {
  if (e.key==='Escape' && !document.querySelector('dialog[open]')) {
    if (HOVERED_HERO_ID) window.showHeroHoverPopup(null);
    else if (SELECTED_TILE_INDEX >= 0) window.selectTile(-1);
    else if (cardTray.dataset.open) setTrayTab('');
  }
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  if (e.repeat || e.target.closest('[role="button"], #card-tray, #card-inspect')) return;
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
  if (document.querySelector('.modal-backdrop[style*="flex"], dialog[open], .loot-reveal')) return;
  const btn = document.querySelector('#center-action-dock .dock-primary:not(:disabled)');
  if (!btn || btn.offsetParent === null) return;
  e.preventDefault();
  btn.click();
});

// Reach preview for the roll buttons
{
  const hint = (e) => {
    const b = e.target?.closest?.('.roll-btn');
    if (visualEngine) visualEngine.diceHint = Boolean(b);
  };
  document.addEventListener('pointerover', hint);
  document.addEventListener('pointerdown', hint);
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => { if (e.pointerType !== 'mouse' && visualEngine) visualEngine.diceHint = false; });
}

// ==================== ACTION TRIGGERS ====================

// The dice start tumbling at once and keep tumbling until the server's faces arrive (no double throw)
window.triggerRollDice = function () {
  if (visualEngine?.travelling || STATE?.phase!=='PRE_ROLL') return;
  window.retroAudio.playDiceRoll();
  if (visualEngine) {
    visualEngine.diceHint = false;
    visualEngine.triggerDiceRollAnim({ local: true, single: throwsOne(STATE.players[STATE.turnIndex]), from: visualEngine.diceThrowFrom });
    visualEngine.diceThrowFrom = null;
  }
  renderBoard();
  socket.emit('roll_dice', { actorId: getEffectiveActorId() }, (res) => {
    if (res && res.error && visualEngine) visualEngine.dice3D.awaiting = false;
    errToast(res);
  });
};

window.triggerPayBail = function () {
  window.retroAudio.playCoin();
  socket.emit('pay_bail', { actorId: getEffectiveActorId() }, errToast);
};

window.triggerClassSkill = function () {
  window.retroAudio.playSupport();
  socket.emit('use_class_skill', { actorId: getEffectiveActorId() }, errToast);
};

window.sendTileChoice = function (action, targetPlayerId = null) {
  if (action === 'buy' || action === 'upgrade') window.retroAudio.playBuy();
  else if (action === 'fight' || action === 'fight_hard') window.retroAudio.playCombatStart();
  else window.retroAudio.playStep();

  socket.emit(
    'tile_choice',
    { action, payload: { targetPlayerId }, actorId: getEffectiveActorId() },
    errToast
  );
};

window.triggerProposeHelpOffer = function () {
  window.retroAudio.playSupport();
  socket.emit('propose_help_offer', {actorId:getEffectiveActorId(), goldPercent:STATE.activeCombat?.supportPercent || 30, cardCount:0}, errToast);
};

window.triggerAcceptHelpOffer = function (helperId) {
  window.retroAudio.playSupport();
  socket.emit(
    'accept_help_offer',
    { helperId, actorId: getEffectiveActorId() },
    errToast
  );
};

window.triggerFeedDragon = function () {
  window.retroAudio.playCoin();
  buzz(14);
  socket.emit('feed_dragon', { actorId: getEffectiveActorId() }, errToast);
};

window.triggerFinalGear = function (item) {
  window.retroAudio.playBuy();
  buzz(14);
  socket.emit('buy_final_gear', { actorId: getEffectiveActorId(), item }, errToast);
};

window.triggerPassCombatIntervention = function () {
  window.retroAudio.playStep();
  socket.emit(
    'pass_combat_intervention',
    { actorId: getEffectiveActorId() },
    errToast
  );
};

// Turn deadline countdown (server clock offset, same approach as getCombatElapsedMs)
function updateTurnTimer() {
  const el = document.getElementById('stage-turn-timer');
  if (!el) return;
  if (!STATE || STATE.phase === 'COMBAT_NEGOTIATION' || !Number.isFinite(STATE.turnDeadlineAt)) {
    el.style.display = 'none';
    return;
  }
  const serverNowAtReceipt = STATE.serverNow || STATE_RECEIVED_AT || Date.now();
  const serverNow = serverNowAtReceipt + (Date.now() - (STATE_RECEIVED_AT || Date.now()));
  const remSec = Math.max(0, Math.ceil((STATE.turnDeadlineAt - serverNow) / 1000));
  el.textContent = `⏳ ${Math.floor(remSec / 60)}:${String(remSec % 60).padStart(2, '0')}`;
  el.style.color = remSec < 15 ? '#f87171' : '';
  el.style.display = 'inline';
}
setInterval(updateTurnTimer, 200);

setInterval(() => {
  if (!STATE || STATE.phase !== 'COMBAT_NEGOTIATION' || !STATE.activeCombat) return;
  const c = STATE.activeCombat;
  if (c.stage === 'BATTLE') return;
  const dur = c.negotiationDurationMs || 15000;
  const elapsed = getCombatElapsedMs(c);
  const remSec = Math.max(0, Math.ceil((dur - elapsed) / 1000));
  const pct = Math.max(0, Math.min(100, ((dur - elapsed) / dur) * 100));

  if (c.mode==='final_boss' && elapsed>=3200) {
    const startBtn=centerActionDock.querySelector('[onclick*="triggerStartBattle"]:disabled');
    if (startBtn) {startBtn.disabled=false;startBtn.querySelector('.act-lbl').textContent='Savaşa başla';}
  }
  const labelEl = document.getElementById('negotiation-timer-label');
  const fillEl = document.getElementById('negotiation-timer-fill');
  if (labelEl) {
    labelEl.textContent = String(remSec);
    labelEl.parentElement.classList.toggle('time-low',remSec<=4);
  }
  if (fillEl) fillEl.style.width = `${pct}%`;
}, 200);


// ==================== TURN-BASED BATTLE UI ====================
let LAST_DOCK_KEY = '';
// The server's clock as this screen knows it
const serverClock = () => (STATE.serverNow || Date.now()) + (Date.now() - STATE_RECEIVED_AT);

// The cast a teammate will have made just before this unit moves, so its button can show the team combo
function allyOpener(c, unit) {
  const team = c.units.filter((u) => u.side === unit.side && u.kind === 'player' && u.alive);
  const before = team[team.indexOf(unit) - 1], last = c.lastCast?.[unit.side];
  const step = before ? before.queuedStep || before.seq[before.seqIdx % before.seq.length] : last?.uid !== unit.uid ? last?.step : null;
  return step === 'defend' ? null : step;
}

function buildLiveActions(c, unit, player) {
  const moves = [...Object.values(SEQ_BASICS), ...(player.skills || [])];
  const ready = (sk) => (unit.cd[sk.id] || 0) <= c.round && player.hp > (sk.hpCost || 0);
  const intended = moves.find((sk) => sk.id === unit.seq[unit.seqIdx]);
  const next = moves.find((sk) => sk.id === unit.queuedStep) || (intended && ready(intended) ? intended : moves[0]);
  // The needle starts when the last blow has been shown and crosses the bar once.
  const now = serverClock(), opens = c.lastActionAt + (c.playMs || 0);
  const duration = Math.max(1, c.nextActionAt - opens), passed = now - opens;
  const opener = allyOpener(c, unit), heavy = c.intent?.counter && c.intent.targetUid === unit.uid;
  const zone = c.goldAt ? { left: 100 * (c.goldAt.from - opens) / duration, width: 100 * (c.goldAt.to - c.goldAt.from) / duration } : null;
  const buttons = moves.map((sk, idx) => {
    const own = seqCombo(unit.lastStep, sk.id), combo = own || seqCombo(opener, sk.id);
    const guard = heavy && sk.id === 'defend';
    const selected = unit.queuedStep === sk.id;
    const cd = (unit.cd[sk.id] || 0) - c.round;
    const locked = cd > 8 ? 'Kullanıldı' : cd > 0 ? cd + ' tur' : 'Can yetersiz';
    const name = guard ? 'Karşıla' : sk.id === 'attack' && unit.lastStep === 'defend' ? 'Karşı vuruş' : sk.name;
    return `<button class="beat-btn ${combo ? 'combo' : ''} ${guard ? 'guard' : ''}" aria-pressed="${selected}" ${ready(sk) ? '' : 'disabled'}
      data-move="${selected ? 'auto' : sk.id}"${tipAttr(combo || sk.desc)}>
      <kbd>${idx + 1}</kbd><span>${skillImage(sk)}</span>${escapeHtml(name)}
      ${ready(sk) ? (combo && !own ? '<small>Takım kombosu</small>' : '') : `<small>${locked}</small>`}</button>`;
  }).join('');
  const title = next.id === 'attack' && unit.lastStep === 'defend' ? 'Karşı vuruş' : next.name;
  const detail = seqCombo(unit.lastStep, next.id) || (unit.queuedStep ? 'Tekrar dokunarak iptal et' : 'Hamle seçmezsen bu hamle oynanır');
  return {
    status: `<span class="beat-status"${tipAttr(detail)}>${unit.queuedStep ? 'Seçimin' : 'Otomatik'} · <b>${escapeHtml(title)}</b></span>`,
    controls: `<div class="beat-meter${zone ? ' timed' : ''}">
        ${zone ? `<b style="left:${zone.left.toFixed(1)}%;width:${zone.width.toFixed(1)}%"></b>` : ''}
        <i style="animation-duration:${duration}ms;animation-delay:${-passed}ms"></i></div>
      <div class="beat-controls"${zone ? ` style="--gold-in:${Math.round(c.goldAt.from - now)}ms;--gold-len:${c.goldAt.to - c.goldAt.from}ms"` : ''}>${buttons}</div>`
  };
}

// Moves are taken when the finger lands, not when it lifts: the gold zone is short.
function queueMove(event) {
  if (event.type === 'click' && event.detail > 0) return; // the press already counted; this is not a key
  const button = event.target.closest('[data-move]');
  const c = STATE?.activeCombat;
  if (!button || button.disabled || c?.stage !== 'BATTLE') return;
  const spot = button.getBoundingClientRect();
  window.retroAudio.playStep();
  socket.emit('queue_battle_step', {
    actorId: getEffectiveActorId(), combatId: c.id, round: c.round, step: button.dataset.move, tapAt: serverClock()
  }, (res) => {
    if (!res?.perfect) return errToast(res);
    floatText('Tam isabet!', spot.left + spot.width / 2, spot.top - 64, '#ffe27a', 0);
    window.retroAudio.perfect();
    buzz([12, 24, 30]);
  });
}
centerActionDock.addEventListener('pointerdown', queueMove);
centerActionDock.addEventListener('click', queueMove);
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !/^[1-5]$/.test(e.key) ||
      e.target.closest('input,textarea,select,dialog,[contenteditable]') || document.querySelector('.modal-backdrop[style*="flex"]')) return;
  centerActionDock.querySelectorAll('.beat-btn')[Number(e.key) - 1]?.click();
});

window.triggerCombatAction = function (action, skillId = null) {
  if (action === 'attack') window.retroAudio.playCombatStart();
  else if (action === 'skill') window.retroAudio.playSupport();
  else window.retroAudio.playStep();
  socket.emit('combat_action', { action, skillId, actorId: getEffectiveActorId() }, (res) => {
    if (res && res.error) {
      showToast(res.error);
      return;
    }
    if (res && res.outcome === 'victory') window.retroAudio.playVictory();
    else if (res && (res.outcome === 'need_escape' || res.outcome === 'defeat')) window.retroAudio.playDamage();
  });
};

window.triggerEscapeRoll = function () {
  window.retroAudio.playDiceRoll();
  socket.emit('roll_escape', { actorId: getEffectiveActorId() }, (res) => {
    if (res && res.error) {
      showToast(res.error);
      return;
    }
    if (res && res.escaped) window.retroAudio.playSupport();
    else window.retroAudio.playDamage();
  });
};

window.claimConquest = () => socket.emit('claim_conquest',{actorId:getEffectiveActorId()},errToast);
window.toggleAutoEquip = enabled => socket.emit('auto_equip',{actorId:getEffectiveActorId(),enabled},res=>{
  if (res?.error) return errToast(res);
  if (getMyIds().length===1 && STATE.players.filter(p=>p.isBot).length===3) {
    try { localStorage.setItem(AUTO_GEAR_KEY,String(enabled)); } catch { /* private browser */ }
  }
});

window.triggerEndTurn = function (auto = false) {
  window.retroAudio.playStep();
  socket.emit('end_turn', { actorId: getEffectiveActorId(), auto }, errToast);
};

window.respondToTrade = function (accept) {
  const trade = STATE.pendingTrade;
  if (!trade || !isMine(trade.sellerId)) return;
  window.retroAudio.playCoin();
  socket.emit('respond_trade',{accept,actorId:trade.sellerId,tradeId:trade.id},errToast);
};

window.cancelTrade = function () {
  const trade = STATE.pendingTrade;
  if (trade && isMine(trade.buyerId)) socket.emit('cancel_trade',{actorId:trade.buyerId,tradeId:trade.id},errToast);
};

// ==================== TILE INSPECTOR & HAND CARDS ====================

function renderTileInspector(tileIndex) {
  if (tileIndex === undefined || tileIndex < 0 || !CONFIG.boardTiles[tileIndex]) {
    if (tileMapPopup) tileMapPopup.style.display = 'none';
    return;
  }

  const tile = CONFIG.boardTiles[tileIndex];
  const st = STATE.boardState[tileIndex];
  const owner = st && st.ownerId ? STATE.players.find((p) => p.id === st.ownerId) : null;
  const m = st ? st.metrics : null;
  const actorId = getEffectiveActorId();
  const isMyOwner = owner && owner.id === actorId;
  const me = STATE.players.find(p=>p.id===actorId);

  const lines=[];
  const isDungeon=tile.type==='dungeon';
  const isAsset=tile.type==='item' || tile.type==='companion';
  const mystery=STATE.mysteryTiles?.includes(tileIndex) ||
    (STATE.pendingChoice?.type==='mystery_choice' && STATE.pendingChoice.tileIndex===tileIndex);
  if (mystery && tile.subtype!=='mystery') lines.push('Önce gizemli bir olayla karşılaşırsın.');
  if (isDungeon || isAsset) {
    const rent=isDungeon?'Haraç':'Kira';
    lines.push(owner ? `<b style="color:${owner.color}">${escapeHtml(owner.name)}</b> · Sv. ${st.level} · ${rent} ${m.toll}G`
      : `Fiyat ${m.price}G · ${rent} ${(actorId===STATE.currentPlayerId && m.afterPurchase ? m.afterPurchase.toll : m.toll)}G`);
    if (!owner && STATE.pendingChoice?.tileIndex!==tileIndex) lines.push('Bu kareye gelince satın alabilirsin.');
    if (isDungeon) {
      lines.push(`${escapeHtml(tile.monster.name)} · <b>Güç ${m.monsterPower}</b>`);
      lines.push(colorSetChip(tile,owner?.id||actorId));
    } else {
      lines.push(`<b>+${m.combatProvided} güç</b>`);
    }
  } else {
    lines.push(escapeHtml(stripTags(tile.description)));
  }

  let ownerActionsHTML = '';
  if (isMyOwner) {
    if (m.next) {
      if (canManageProperty(me) && !me.upgradedThisTurn) lines.push('Geliştirince · '+propertyIncome(tile,m.next));
      else lines.push(me.upgradedThisTurn && me.id===STATE.currentPlayerId ? 'Bu tur geliştirme yaptın.' : 'Kendi turunda geliştirebilirsin.');
    } else lines.push('En üst seviye');
    ownerActionsHTML = propertyActions(tile,me);
  } else if (owner && me && !STATE.activeCombat) {
    const busy = STATE.pendingChoice?.tileIndex===tileIndex || STATE.conquest?.tileIndex===tileIndex;
    const locked = busy || STATE.pendingTrade || me.gold<40;
    const label = busy ? 'Önce kareyi tamamla' : STATE.pendingTrade ? 'Teklif bekleniyor' : me.gold<40 ? 'En az 40G gerekli' :
      owner.isBot ? `Satın al · ${m.tradePrice}G` : 'Teklif ver';
    ownerActionsHTML = `<button class="deed-btn positive" onclick="proposeTileTrade(${tileIndex})" ${locked?'disabled':''}>${label}</button>`;
  }
  const detailsHTML = `<div class="map-facts">${lines.map(line=>`<div>${line}</div>`).join('')}</div>${ownerActionsHTML ? `<div class="insp-actions">${ownerActionsHTML}</div>` : ''}`;


  tileInspectorContent.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
      <div style="display:flex; align-items:center; gap:8px;">
        <img src="${spriteSrc(tile.sprite, 80)}" onerror="this.style.display='none'" class="pixel-art" style="width:40px; height:40px; background:#120d1d; padding:3px; border-radius:6px; border:2px solid ${tile.color};" />
        <div>
          <div style="font-weight:700; font-size:0.88rem; color:var(--accent-gold);">#${tile.index} ${tile.name}</div>
          <div style="font-size:0.7rem; color:var(--text-muted);">${tile.groupName || 'Özel Alan'}</div>
        </div>
      </div>
      <button class="pixel-btn btn-dark" style="padding:2px 7px; font-size:0.7rem;" onclick="selectTile(-1)">✕</button>
    </div>
    ${detailsHTML}
    ${isDungeon || isAsset ? `<details class="tile-rules"><summary>${isDungeon?'Ödül ve risk':'Özel etki'}</summary>
      ${isDungeon ? `Temel ödül ${m.goldReward}G ve ${tile.monster.treasureDraws} kart. ${escapeHtml(tile.monster.badStuff)}` : escapeHtml(stripTags(tile.passiveDesc))}</details>` : ''}
  `;

  if (tileMapPopup) {
    const position = () => placeFloatingPopup(tileMapPopup, SELECTED_TILE_POS.x + 16, SELECTED_TILE_POS.y - 30);
    position();
    tileMapPopup.querySelector('details')?.addEventListener('toggle', position);
  }
}

// Card tray tabs: which card categories live in which pane
const TRAY_TABS = {
  cards: { cats: ['utility','combat_buff','combat_sabotage'], name: 'Kartlar' },
  item: { cats: ['gear'], name: 'Ekipman' },
  skill: { cats: ['skill'], name: 'Beceriler' }
};

const SEQ_BASICS = {
  attack: { id: 'attack', name: 'Saldırı', icon: '⚔️', target: 'single', desc: 'Tek hedefe temel saldırı.' },
  defend: { id: 'defend', name: 'Savun', icon: '🛡️', target: 'self', desc: 'Bu tur gelen hasar %60 azalır ve +6 Can.' }
};
const SEQ_COMBOS = [
  ['defend', 'attack', 'Karşı Vuruş · %50 fazla hasar'],
  ['shield', 'thunder', '❄️⚡ Donmuş Şok: +%50 hasar, tüm hedefler sersemler'],
  ['poison', 'fireball', '☠️🔥 Patlayan Zehir: kalan zehir tek seferde patlar'],
  ['heal', 'shield', '✨🧊 Kutsal Duvar: kalkan 2 darbe engeller'],
  ['smite', 'meteor', '🌟☄️ Yıldız Yağmuru: alan hasarı ×1.4'],
  ['ice_lance', 'fireball', '❄️🔥 Buhar Patlaması: hasar ×1.5'],
  ['drain', 'regrowth', '🦇🍀 Can Bağı: takım iyileşmesi ×2']
];
const SEQ_DAMAGE = ['attack', 'fireball', 'thunder', 'poison', 'meteor', 'smite', 'ice_lance', 'drain'];
function seqCombo(a, b) {
  const hit = SEQ_COMBOS.find(([x, y]) => x === a && y === b);
  if (hit) return hit[2];
  if (a === 'rage' && SEQ_DAMAGE.includes(b) && b !== 'rage') return '🩸⚔️ Kan Çılgınlığı: hasar ×1.25';
  return null;
}
// Placing a move works in either order: step first, then move, or move first, then step.
let SEQ_SELECTED = null; // the step waiting for a move
let SEQ_PICKED = null; // the move waiting for a step

function skillSequenceEditorHTML(me) {
  if (!me) return '';
  const known = me.skills || [];
  const seq = me.skillSequence || ['attack','attack','attack','attack'];
  const choices = [...known, SEQ_BASICS.defend, SEQ_BASICS.attack];
  const slots = seq.map((id,i) => {
    const d = choices.find(sk=>sk.id===id) || SEQ_BASICS.attack;
    const combo = i && seqCombo(seq[i-1],id);
    return `${i ? `<span class="seq-link${combo ? ' on' : ''}"${tipAttr(combo)}>${combo ? '✦' : '›'}</span>` : ''}
      <button class="seq-slot${SEQ_PICKED ? ' drop-ok' : ''}" data-i="${i}" aria-pressed="${i===SEQ_SELECTED}" onclick="seqTapSlot(${i})"${tipAttr(stripTags(d.desc))}>
      <span class="seq-n">${i+1}</span>${skillImage(d)}<span class="move-name">${escapeHtml(d.name)}</span></button>`;
  }).join('');
  const options = choices.map(sk=>`<button class="tray-skill" data-skill="${sk.id}" aria-pressed="${sk.id===SEQ_PICKED}" onclick="seqTapSkill('${sk.id}')"
    ${tipAttr(stripTags(sk.desc))}><span>${skillImage(sk)}</span><span class="move-name">${escapeHtml(sk.name)}</span></button>`).join('');
  const title = SEQ_SELECTED !== null ? `${SEQ_SELECTED+1}. hamleyi seç` : SEQ_PICKED ? 'Yerini seç' : 'Savaş sırası';
  return `<section class="rotation">
    <div class="pack-tools">
      <strong>${title}</strong>
      <button class="pack-link" data-auto-seq data-tip="Öğrendiğin becerileri uyumlu hamleler art arda gelecek şekilde dizer.">Otomatik diz</button>
    </div>
    <div class="seq-slots">${slots}</div>
    <div class="move-choices">${options}</div>
    <small>Hamleyi sıraya sürükle ya da dokun.</small>
  </section>`;
}

// The row shows the change at once; a refusal puts the old order back.
function saveSkillSequence(seq) {
  const actorId = getEffectiveActorId();
  const me = STATE?.players.find(p=>p.id === actorId);
  if (!me) return;
  const before = me.skillSequence;
  me.skillSequence = seq;
  SEQ_SELECTED = SEQ_PICKED = null;
  window.retroAudio.playSupport();
  renderHandCards();
  socket.emit('set_skill_sequence', { sequence:seq, actorId }, (res) => {
    if (!res?.error) return;
    errToast(res);
    const now = STATE?.players.find(p=>p.id === actorId);
    if (now?.skillSequence === seq) { now.skillSequence = before; renderHandCards(); }
  });
}
function placeMove(i, id) {
  const me = STATE?.players.find(p=>p.id === getEffectiveActorId());
  if (!me) return;
  const seq = [...me.skillSequence];
  seq[i] = id;
  saveSkillSequence(seq);
}

window.seqTapSlot = function (i) {
  if (SEQ_PICKED) return placeMove(i, SEQ_PICKED);
  SEQ_SELECTED = SEQ_SELECTED === i ? null : i;
  window.retroAudio.playStep();
  renderHandCards();
};

window.seqTapSkill = function (id) {
  if (SEQ_SELECTED !== null) return placeMove(SEQ_SELECTED, id);
  SEQ_PICKED = SEQ_PICKED === id ? null : id;
  window.retroAudio.playStep();
  renderHandCards();
};

function setTrayTab(tab) {
  if (!cardTray) return;
  if (tab === 'assets') {
    if (SELECTED_TILE_INDEX >= 0) window.selectTile(-1);
    window.showHeroHoverPopup(null);
  }
  if (tab && AUTO_END.key) {
    AUTO_END.cancelledKey = AUTO_END.key;
    clearAutoEnd();
  }
  if (tab !== 'skill' && (SEQ_SELECTED !== null || SEQ_PICKED)) {
    SEQ_SELECTED = SEQ_PICKED = null;
    renderHandCards.markup = null;
  }
  if (tab !== 'cards' && packFilter) {
    packFilter = '';
    renderHandCards.markup = null;
  }
  if (tab && STATE && !renderHandCards.markup) renderHandCards();
  cardTray.dataset.open = tab || '';
  cardTray.querySelector('.tray-panel').scrollTop = 0;
  cardTray.querySelectorAll('.tray-tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) b.classList.remove('has-new');
  });
}

function skillImage(skill) {
  const src = relicURL('sk_' + skill.id);
  return src ? `<img draggable="false" class="relic-mini" src="${src}" alt="">` : skill.icon;
}

function equippedHTML(player, interactive = false) {
  const counts = new Map();
  for (const name of player.equippedGear || []) counts.set(name, (counts.get(name) || 0) + 1);
  if (!counts.size) return '';
  const items = [...counts].map(([name,count]) => {
    const gear = CONFIG.cardsPool.find(c=>c.category==='gear' && c.name===name);
    if(!gear) return '';
    const body = `<img draggable="false" src="${relicURL(gear.id)}" alt="${escapeHtml(name)}">${count>1?`<b>×${count}</b>`:''}`;
    return interactive
      ? `<button type="button" data-gear="${gear.id}" class="worn-relic" aria-label="${escapeHtml(name)} · ${count} adet">${body}</button>`
      : `<span class="worn-relic"${tipAttr(name+' · '+gear.short)}>${body}</span>`;
  });
  return `<div class="gear-rack">Kuşanılanlar ${items.join('')}</div>`;
}

const battleCards = document.getElementById('battle-cards');
battleCards.addEventListener('click', event => {
  const button = event.target.closest('[data-combat-uid]');
  if (button) window.playCardFromHand(button.dataset.combatUid);
});
battleCards.addEventListener('wheel', event => {
  const row = event.target.closest('.quick-row');
  if (!row || !event.deltaY || event.ctrlKey || row.scrollWidth <= row.clientWidth) return;
  row.scrollLeft += event.deltaY;
  event.preventDefault();
}, {passive:false});

function renderBattleCards(me, combat) {
  const cards = combat && me?.hand ? me.hand.filter(card => card.category.startsWith('combat_') && !cardLock(card,me,STATE)) : [];
  const owner = cards.length ? combat.id + ':' + me.id : '';
  if (battleCards.dataset.owner !== owner) {
    battleCards.dataset.owner = owner;
    battleCards.replaceChildren();
  }
  battleCards.hidden = !cards.length;
  if (!cards.length) return;
  if (!battleCards.firstChild) {
    battleCards.innerHTML = '<strong>Kart oyna</strong><div class="quick-row"></div>';
  }
  const row = battleCards.lastElementChild;
  // Preserve focus, touch targets and scroll through unrelated combat broadcasts.
  const nodes = new Map([...row.children].map(button=>[button.dataset.combatUid,button]));
  for (const card of cards) {
    const {target, detail} = combatCardFacts(card,me);
    let button = nodes.get(card.uid);
    if (!button) {
      button = document.createElement('button');
      button.dataset.combatUid = card.uid;
      button.className = 'quick-card ' + (card.category === 'combat_buff' ? 'ally' : 'rival');
      button.innerHTML = `<img src="${relicURL(card.id)}" alt="" draggable="false"><strong></strong><small></small>`;
      row.append(button);
    }
    nodes.delete(card.uid);
    if (button.lastChild.textContent !== detail || button.children[1].textContent !== target) {
      button.children[1].textContent = target;
      button.lastChild.textContent = detail;
      button.dataset.tip = [card.name, target, detail !== card.name && detail, 'Dokununca oynanır'].filter(Boolean).join(' · ');
    }
  }
  for (const button of nodes.values()) button.remove();
}

let packFilter = '';
const packCards = (cards,me,seen) => {
  // Each stack plays one actual hand UID, even when several copies look identical.
  const stacks = new Map();
  for (const card of cards) {
    if (!stacks.has(card.id)) stacks.set(card.id,[]);
    stacks.get(card.id).push(card);
  }
  const entries = [...stacks.values()].map((group,i)=>{
    const card = group[0];
    const lock = cardLock(card,me,STATE);
    const facts = cardFacts(card,me,STATE);
    const battle = card.category.startsWith('combat_');
    const [rarLabel, rarColor] = LOOT_RAR[card.rarity] || LOOT_RAR.common;
    const [catCol, catName] = LOOT_CAT[card.category];
    const act = facts.act || 'Kullan';
    const face = cardFaceHTML({...card,...facts}, {
      cls: `${lock ? ' locked' : ' usable'}${group.some(c=>!seen.has(c.uid)) ? ' hcard-new' : ''}`,
      style: `--rar:${rarColor}; --cat:${catCol}; --i:${i}`, rarLabel, catName, act, lock
    });
    return `<div class="pack-entry">
      ${face}${group.length>1 ? `<b class="stack-size">×${group.length}</b>` : ''}
      ${battle ? '' : `<button class="pack-use" data-use="${escapeHtml(card.uid)}" ${lock ? 'disabled' : ''}
         aria-label="${escapeHtml((lock || act)+' · '+card.name)}">${escapeHtml(lock || act)}</button>`}
    </div>`;
  });
  return `<div class="tray-row tray-cards">${entries.join('')}</div>`;
};

function packPane(tab,cards,me,seen) {
  if (!me) return '';
  const empty = message => `<p class="pack-empty">${message}</p>`;
  if (tab === 'item') {
    const tools = `<div class="pack-tools">
      <label class="equip-option"${tipAttr('Sıran geldiğinde elindeki ve yeni kazandığın ekipmanları kuşanırsın.')}>
        <input type="checkbox" onchange="toggleAutoEquip(this.checked)" ${me.autoEquip ? 'checked' : ''}>Otomatik kuşan
      </label>
      ${cards.length>1 && STATE.currentPlayerId===me.id ? '<button class="pack-link" data-equip-all>Hepsini kuşan</button>' : ''}
    </div>`;
    const worn = equippedHTML(me,true);
    return tools + (cards.length ? packCards(cards,me,seen) : worn ? '' : empty('Ekipman kazandığında burada göreceksin.')) + worn;
  }
  if (tab === 'skill') {
    const hand = cards.length ? packCards(cards,me,seen) : '';
    return hand + skillSequenceEditorHTML(me);
  }
  const now = cards.filter(c=>c.category==='utility');
  const later = cards.filter(c=>c.category.startsWith('combat_'));
  if (!cards.length) return empty('Henüz kartın yok. Sandıkları açarak kart kazanabilirsin.');
  const combat = later.length > 0 && (!now.length || packFilter === 'combat');
  const filters = now.length && later.length ? `<div class="pack-switch">
      <button data-filter="now" aria-pressed="${!combat}">Tur kartları · ${now.length}</button>
      <button data-filter="combat" aria-pressed="${Boolean(combat)}">Savaş kartları · ${later.length}</button>
    </div>` : '';
  return filters + (combat ? '<small class="pack-info">Savaş başlayınca bu kartlar otomatik görünür.</small>' : '') +
    packCards(combat ? later : now,me,seen);
}

handCardsContainer.addEventListener('wheel', event=>{
  const row = event.target.closest('.tray-cards,.gear-rack');
  if (!row || !event.deltaY || event.ctrlKey || row.scrollWidth <= row.clientWidth) return;
  const before = row.scrollLeft;
  row.scrollLeft += event.deltaY;
  if (row.scrollLeft !== before) event.preventDefault();
}, {passive:false});

handCardsContainer.addEventListener('click', event=>{
  const btn = event.target.closest('button');
  if (!btn || btn.disabled) return;
  const actorId = getEffectiveActorId();
  const me = STATE?.players.find(p=>p.id===actorId);
  if (!me || STATE.activeCombat) return;
  if (btn.dataset.use) return window.playCardFromHand(btn.dataset.use);
  if (btn.hasAttribute('data-equip-all')) {
    btn.disabled = true;
    socket.timeout(5000).emit('equip_all',{actorId},(error,res)=>{
      btn.disabled = false;
      if (error) return showToast('Kuşanma sonucu alınamadı.');
      if (res?.error) return errToast(res);
      if (res?.count) window.retroAudio.playBuy();
    });
    return;
  }
  if (btn.dataset.filter) {
    packFilter = btn.dataset.filter;
    const row = btn.closest('.tray-pane').querySelector('.tray-cards');
    if (row) row.scrollLeft = 0;
  }
  else if (btn.hasAttribute('data-auto-seq')) {
    SEQ_SELECTED = SEQ_PICKED = null;
    socket.timeout(5000).emit('auto_skill_sequence',{actorId},(error,res)=>{
      if (error) return showToast('Sıralama sonucu alınamadı.');
      if (res?.error) return errToast(res);
      window.retroAudio.playSupport();
      showToast('Savaş sıran hazır.', 'info');
    });
  } else return;
  renderHandCards();
});

function renderHandCards() {
  const actorId = getEffectiveActorId();
  const me = STATE.players.find((p) => p.id === actorId);
  const myHand = (me && me.hand) || [];

  const c = STATE.activeCombat;
  if (CARD_DRAG.st) {
    // never swap the cards out from under a finger; repaint when the drag ends
    CARD_DRAG.repaint = true;
    return;
  }
  renderBattleCards(me,c);
  if (c) return;
  const ownerKey = STATE.roomId + ':' + actorId;
  const sameOwner = renderHandCards.ownerKey === ownerKey;
  if (!sameOwner) {
    if (cardTray.dataset.open) setTrayTab('');
    SEQ_SELECTED = SEQ_PICKED = null;
    packFilter = '';
    cardTray.querySelectorAll('.has-new').forEach(tab=>tab.classList.remove('has-new'));
  }
  const seen = sameOwner ? renderHandCards.seen : new Set(myHand.map(card=>card.uid));
  const panes = Object.entries(TRAY_TABS).map(([tab, def]) => {
    const cards = myHand.filter(card => def.cats.includes(card.category));
    const usable = cards.filter(card=>!cardLock(card,me,STATE)).length;
    const fresh = cards.some(card=>!seen.has(card.uid));
    const body = packPane(tab,cards,me,seen);
    return { tab, def, count: cards.length, usable, fresh, html: `<div class="tray-pane" data-pane="${tab}" role="tabpanel">${body}</div>` };
  });

  const markup=panes.map(p=>p.html).join('');
  // Keep touch targets stable across unrelated broadcasts. Restore the same section
  // of the hand when consuming one card changes the markup.
  if (!sameOwner || renderHandCards.markup !== markup) {
    const rows = () => handCardsContainer.querySelectorAll('.tray-pane, .tray-row, .gear-rack');
    const positions = sameOwner ? Array.from(rows(),r=>r.scrollLeft) : [];
    const focused = document.activeElement;
    const focusId = handCardsContainer.contains(focused) ? focused.dataset.uid : null;
    handCardsContainer.innerHTML = markup;
    rows().forEach((row,i)=>{ if (positions[i]) row.scrollLeft=positions[i]; });
    if (focusId) handCardsContainer.querySelector(`[data-uid="${CSS.escape(focusId)}"]`)?.focus({preventScroll:true});
    renderHandCards.markup = markup;
    renderHandCards.ownerKey = ownerKey;
  }
  syncCardInspect(me, c);

  // tab badges: number of cards playable right now; a dot when a new card arrived in a closed tab
  panes.forEach(({ tab, def, count, usable, fresh }) => {
    const btn = cardTray && cardTray.querySelector(`.tray-tab[data-tab="${tab}"]`);
    if (!btn) return;
    const badge = btn.querySelector('.tab-badge');
    badge.hidden = usable === 0;
    badge.textContent = String(usable);
    btn.classList.toggle('is-empty', count === 0 && tab === 'cards');
    if (!count || usable) btn.classList.remove('has-new');
    else if (fresh && cardTray.dataset.open !== tab) btn.classList.add('has-new');
    btn.dataset.tip = `${def.name}: ${count} kart${usable ? `, ${usable} kullanılabilir` : ''}`;
  });
  renderHandCards.seen = new Set(myHand.map(card=>card.uid));
}

// A real card: name banner, art window with the category gem, type line and the effect in a parchment box
function cardFaceHTML(card, { cls = '', style = '', rarLabel = '', catName = '', act = '', lock = '', big = false } = {}) {
  const uid = escapeHtml(card.uid || '');
  const text = card.short || stripTags(card.desc || '');
  const button = big || !card.uid || !cls ? '' : 'role="button" tabindex="0"';
  const src = relicURL(card.id);
  const art = src ? `<img class="relic-icon" draggable="false" src="${src}" alt="">` : escapeHtml(card.icon || '');
  return `<div class="hcard${big ? ' hcard-big' : ''} cat-${escapeHtml(card.category)} rar-${escapeHtml(card.rarity || 'common')}${cls}" data-relic="${escapeHtml(card.id)}" data-uid="${uid}" data-cat="${escapeHtml(card.category)}" data-act="${escapeHtml(act)}" data-lock="${escapeHtml(lock)}" ${button} aria-label="${escapeHtml(`${card.name}: ${text}`)}" style="${style}">
    <span class="hc-head"><span class="hc-name">${escapeHtml(card.name)}</span></span>
    <span class="hcard-art" style="background-image:url('${relicSky(card.id)}')">${art}</span>
    <span class="hc-type">${escapeHtml(catName)} · ${escapeHtml(rarLabel)}</span>
    <span class="hc-text">${escapeHtml(text)}</span>
    ${big ? `<span class="hc-lore">${escapeHtml(stripTags(card.desc || ''))}</span>` : ''}
    ${lock ? '<span class="hcard-lock">🔒</span>' : ''}
  </div>`;
}

// Always check the current actor and hand after a delayed tap or drag.
const pendingCards = new Set();
window.playCardFromHand = function (cardUid, ghost, replaceSkillId = null, step = null) {
  ghost?.remove?.();
  const actorId = getEffectiveActorId();
  const player = STATE?.players.find(p=>p.id===actorId);
  const card = player?.hand?.find(c=>c.uid===cardUid);
  if (!card || pendingCards.has(cardUid) || STATE.status !== 'playing') return;
  const reason = cardLock(card,player,STATE);
  if (reason) return showToast(reason);
  if (needsSkillSwap(card,player) && !replaceSkillId) {
    const face = handCardsContainer.querySelector(`.hcard[data-uid="${CSS.escape(cardUid)}"]`);
    if (face) openCardInspect(face, step);
    return;
  }
  pendingCards.add(cardUid);
  socket.timeout(5000).emit(replaceSkillId ? 'replace_skill' : 'use_card', { cardUid, actorId, replaceSkillId, step }, (error,res) => {
    pendingCards.delete(cardUid);
    if (error) return showToast('Kartın sonucu henüz gelmedi. Bağlantıyı kontrol et.');
    if (res?.error) return errToast(res);
    if (card.category === 'combat_sabotage') window.retroAudio.playSabotage();
    else if (card.category === 'combat_buff') window.retroAudio.playSupport();
    else window.retroAudio.playBuy();
    buzz(15);
  });
};

function closeCardInspect() {
  const view = document.getElementById('card-inspect');
  if (view) {
    view.close();
    view.remove();
  }
}

function syncCardInspect(player, combat) {
  const view = document.getElementById('card-inspect');
  if (!view) return;
  const {owner,uid,stage,lock} = view.dataset;
  const card = player?.hand?.find(c=>c.uid===uid);
  if (owner !== player?.id || stage !== (combat?.stage || '') || STATE.status !== 'playing' ||
      (uid && (!card || lock !== cardLock(card,player,STATE)))) {
    closeCardInspect();
  } else if (card) {
    const facts = cardFacts(card,player,STATE);
    view.querySelector('.hc-text').textContent = facts.short || card.short;
    view.querySelector('.hc-lore').textContent = stripTags(facts.desc || card.desc);
    if (card.category === 'skill' && view.dataset.known !== player.skills.map(sk=>sk.id).join(',')) return closeCardInspect();
    const play = view.querySelector('.ci-play');
    if (play && facts.act) play.textContent = facts.act;
  }
}

// A local replay is confined to the illustration, with no game action or sound.
function replayCardArt(container,id) {
  if (container.querySelector('canvas')) return;
  const preview = document.createElement('canvas');
  preview.width = 144;
  preview.height = 116;
  container.appendChild(preview);
  const g = preview.getContext('2d');
  g.translate(72,58);
  const start = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function frame(now) {
    if (!preview.isConnected) return;
    const t = (now-start)/1350;
    if (t >= 1) return preview.remove();
    g.clearRect(-72,-58,144,116);
    paintRelicCast(g,id,reduced ? .58 : Math.max(.13,t));
    if (reduced) setTimeout(()=>preview.remove(),800);
    else requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function openCardInspect(source, step = null) {
  const me = STATE?.players.find(p=>p.id===getEffectiveActorId());
  if (!me) return;
  const gearId = source.dataset.gear;
  const card = gearId ? CONFIG.cardsPool.find(c=>c.id===gearId && c.category==='gear')
    : me.hand.find(c=>c.uid===source.dataset.uid);
  if (!card) return;
  closeCardInspect();
  if (AUTO_END.key) {
    AUTO_END.cancelledKey = AUTO_END.key;
    clearAutoEnd();
  }
  const facts = cardFacts(card,me,STATE);
  const lock = gearId ? '' : cardLock(card,me,STATE);
  const count = gearId ? me.equippedGear.filter(n=>n===card.name).length : 0;
  if (count) {
    const gains = [];
    if (card.permPower) gains.push('+'+card.permPower * count+' güç');
    if (card.permEscape) gains.push('+'+card.permEscape * count+' kaçış');
    if (card.maxHpBonus) gains.push('+'+card.maxHpBonus * count+' maks. can');
    facts.short = gains.join(' · ');
    const extras = card.instantGold ? `+${card.instantGold * count} altın` : card.healHp ? `+${card.healHp * count} can` : '';
    facts.desc = extras ? `Kuşanırken ayrıca ${extras} kazandın.` : count > 1
      ? `Her biri +${card.permPower} güç verdi.` : 'Ekipman bonusun kuşandığında uygulandı.';
  }
  const [rarLabel,rar] = LOOT_RAR[card.rarity] || LOOT_RAR.common;
  const [cat,category] = LOOT_CAT[card.category];
  const swap = !lock && needsSkillSwap(card,me);
  const act = facts.act || source.dataset.act || 'Kullan';
  const view = document.createElement('dialog');
  view.id = 'card-inspect';
  view.className = 'ci-overlay';
  view.setAttribute('aria-label',card.name);
  Object.assign(view.dataset,{owner:me.id,known:me.skills.map(sk=>sk.id).join(','),uid:card.uid||'',stage:STATE.activeCombat?.stage||'',lock});
  const face = cardFaceHTML({...card,...facts}, {
    big:true, style:`--rar:${rar};--cat:${cat}`, rarLabel, catName:count ? `Kuşanıldı ×${count}` : category
  });
  view.innerHTML = `<div class="ci-stage">${face}</div>
    <div class="ci-actions">
      ${lock ? `<span class="ci-lock">${escapeHtml(lock)}</span>` : ''}
      ${swap ? `<div class="swap-skills">
        <strong>Hangisinin yerine öğrenilsin?</strong>
        ${me.skills.map(sk=>`<button data-replace="${sk.id}">${skillImage(sk)}${escapeHtml(sk.name)}</button>`).join('')}
      </div>` : ''}
      <div class="ci-buttons">
        ${!lock && !gearId && !swap ? `<button autofocus class="pixel-btn btn-green act-btn dock-primary ci-play">${escapeHtml(act)}</button>` : ''}
        <button class="pixel-btn btn-dark ci-close">Kapat</button>
      </div>
    </div>`;
  const art = view.querySelector('.hcard-art');
  const replay = document.createElement('button');
  replay.className = 'ci-replay';
  replay.textContent = '▶ Efekti izle';
  replay.onclick = ()=>replayCardArt(art,card.id);
  art.appendChild(replay);
  view.addEventListener('click', e=>{
    const replacement = e.target.closest('[data-replace]');
    if (replacement || e.target.closest('.ci-play')) {
      closeCardInspect();
      window.playCardFromHand(card.uid, null, replacement?.dataset.replace, step);
    } else if (e.target===view || e.target.closest('.ci-close')) closeCardInspect();
  });
  view.addEventListener('close',()=>view.remove(),{once:true});
  document.body.appendChild(view);
  view.showModal();
  if (!view.querySelector('.ci-play')) view.querySelector('.ci-close').focus();
  window.retroAudio.playStep();
}

// ---- drag & drop: hand cards up onto the board to play them; skill cards and moves onto the battle steps; steps onto steps ----
const CARD_DRAG = { st: null, repaint: false, swallowClickUntil: 0 };
(function setupCardDrag() {
  const SRC = '#hand-cards-container .hcard[data-uid], button.tray-skill[data-skill], button.seq-slot[data-i]';
  let zone = null;
  const trayTop = () => trayBox().top;
  const showZone = (st) => {
    zone = document.createElement('div');
    zone.className = `drop-zone${st.lock ? ' bad' : ''}`;
    zone.style.height = `${Math.max(80, trayTop() - 8)}px`;
    zone.innerHTML = `<span class="dz-label">${st.lock ? `🔒 ${escapeHtml(st.lock)}` : `⬆ Bırak: ${escapeHtml(st.act || 'Oyna')}`}</span>`;
    document.body.appendChild(zone);
  };
  // The nearest step within a fingertip's reach: the finger itself hides the small button.
  const slotUnder = (x, y) => {
    let best = null, nearest = 16;
    for (const b of document.querySelectorAll('#hand-cards-container button.seq-slot[data-i]')) {
      const r = b.getBoundingClientRect();
      if (!r.width) continue;
      const far = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (far < nearest) { nearest = far; best = b; }
    }
    return best;
  };
  const begin = (st, e) => {
    const r = st.src.getBoundingClientRect();
    const g = st.src.cloneNode(true);
    g.removeAttribute('onclick');
    g.removeAttribute('data-tip');
    g.classList.add('drag-ghost');
    g.classList.remove('hcard-new');
    g.style.left = `${r.left}px`;
    g.style.top = `${r.top}px`;
    g.style.width = `${r.width}px`;
    g.style.height = `${r.height}px`;
    g.style.transformOrigin = `${e.clientX - r.left}px ${e.clientY - r.top}px`;
    document.body.classList.add('card-dragging');
    // rebuild the surroundings as empty shells, so the copy looks exactly like the original
    let host = g;
    for (let up = st.src.parentElement; up && !up.classList.contains('tray-panes'); up = up.parentElement) {
      const shell = up.cloneNode(false);
      shell.append(host);
      host = shell;
    }
    const layer = document.createElement('div');
    layer.className = 'drag-host';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(host);
    document.body.appendChild(layer);
    g.remove = () => layer.remove();
    st.ghost = g;
    st.rect = r;
    st.offX = e.clientX - r.left;
    st.offY = e.clientY - r.top;
    st.started = true;
    st.lastX = e.clientX;
    st.tilt = 0;
    st.src.classList.add('drag-src');
    if (SEQ_SELECTED !== null || SEQ_PICKED) { // the drag takes over from a half-made tap choice
      SEQ_SELECTED = SEQ_PICKED = null;
      CARD_DRAG.repaint = true;
    }
    if (st.kind === 'card') showZone(st);
    if (st.steps) document.querySelectorAll('#hand-cards-container button.seq-slot[data-i]').forEach((b) => b.classList.add('drop-ok'));
    buzz(10);
    window.retroAudio.playStep();
  };
  const finish = (st) => {
    CARD_DRAG.st = null;
    document.body.classList.remove('card-dragging');
    if (zone) {
      zone.remove();
      zone = null;
    }
    document.querySelectorAll('.drop-ok, .drop-hot').forEach((b) => b.classList.remove('drop-ok', 'drop-hot'));
    if (st && st.src) st.src.classList.remove('drag-src');
    if (CARD_DRAG.repaint) {
      CARD_DRAG.repaint = false;
      if (STATE) renderHandCards();
    }
  };
  const snapBack = (st, shake) => {
    const g = st.ghost;
    g.classList.add('snap-back');
    if (shake) g.classList.add('shake');
    g.style.left = `${st.rect.left}px`;
    g.style.top = `${st.rect.top}px`;
    g.style.transform = 'none';
    setTimeout(() => g.remove(), 260);
  };

  // A drag whose release never reached the page (window switched, call came in) must not freeze the hand.
  const abandon = () => {
    const st = CARD_DRAG.st;
    if (!st) return;
    st.ghost?.remove();
    finish(st);
  };
  window.addEventListener('blur', abandon);
  document.addEventListener('visibilitychange', () => { if (document.hidden) abandon(); });

  document.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    if (CARD_DRAG.st) {
      if (!e.isPrimary) return; // a second finger while dragging
      abandon();
    }
    CARD_DRAG.swallowClickUntil = 0;
    const src = e.target.closest && e.target.closest(SRC);
    if (!src || src.disabled || src.closest('#card-inspect')) return;
    const kind = src.matches('.hcard') ? 'card' : src.matches('.tray-skill') ? 'skill' : 'slot';
    CARD_DRAG.st = {
      src, kind, owner:getEffectiveActorId(), id: e.pointerId, x0: e.clientX, y0: e.clientY, touch: e.pointerType === 'touch', started: false,
      uid: src.dataset.uid, act: src.dataset.act, lock: kind === 'card' ? src.dataset.lock : '',
      free: src.closest('.tray-cards')?.matches(':not(:has(.pack-entry:nth-child(4)))') && innerWidth >= 360,
      steps: kind !== 'card' || (src.dataset.cat === 'skill' && !src.dataset.lock),
      skill: src.dataset.skill, slot: src.dataset.i !== undefined ? Number(src.dataset.i) : null
    };
  });
  document.addEventListener('pointermove', (e) => {
    const st = CARD_DRAG.st;
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x0;
    const dy = e.clientY - st.y0;
    if (!st.started) {
      const far = Math.hypot(dx, dy) > 9;
      // touch on a hand card: a sideways swipe scrolls the tray, an upward pull picks the card up;
      // a skill card may also be pulled down onto the battle steps. Nothing to scroll: every direction picks up.
      const wants = st.kind === 'card' && st.touch && !st.free ? far && (dy < 0 || st.steps) && Math.abs(dy) > Math.abs(dx) * 0.8 : far;
      if (!wants) return;
      begin(st, e);
    }
    e.preventDefault();
    const g = st.ghost;
    const vx = e.clientX - st.lastX;
    st.lastX = e.clientX;
    st.tilt = Math.max(-18, Math.min(18, st.tilt * 0.7 + vx * 1.4));
    g.style.left = `${e.clientX - st.offX}px`;
    g.style.top = `${e.clientY - st.offY}px`;
    // over the tray a skill card shrinks under the finger, so the steps stay in sight
    const lift = st.kind !== 'card' ? 1.2 : st.steps && e.clientY > trayTop() ? 0.5 : 1.12;
    g.style.transform = `rotate(${st.tilt}deg) scale(${lift})`;
    if (st.kind === 'card') {
      const hot = e.clientY < trayTop() - 6;
      if (zone) zone.classList.toggle('hot', hot);
      st.hot = hot;
    }
    if (st.steps) {
      const slot = slotUnder(e.clientX, e.clientY);
      document.querySelectorAll('.drop-hot').forEach((b) => b !== slot && b.classList.remove('drop-hot'));
      if (slot) slot.classList.add('drop-hot');
    }
  }, { passive: false });
  const end = (e, cancelled) => {
    const st = CARD_DRAG.st;
    if (!st || e.pointerId !== st.id) return;
    if (!st.started) {
      CARD_DRAG.st = null;
      // Let the click reach the original card before a deferred repaint replaces it.
      if (CARD_DRAG.repaint) requestAnimationFrame(() => {
        if (!CARD_DRAG.st && STATE) {
          CARD_DRAG.repaint = false;
          renderHandCards();
        }
      });
      return;
    }
    CARD_DRAG.swallowClickUntil = Date.now() + 350;
    if (st.owner !== getEffectiveActorId()) cancelled = true;
    if (st.kind === 'card') {
      const step = cancelled || !st.steps ? null : slotUnder(e.clientX, e.clientY);
      if (!cancelled && (st.hot || step) && !st.lock) {
        finish(st);
        window.playCardFromHand(st.uid, st.ghost, null, step ? Number(step.dataset.i) : null);
        return;
      }
      if (!cancelled && st.hot && st.lock) {
        showToast(`🔒 ${st.lock}`);
        buzz([20, 40, 20]);
      }
      snapBack(st, Boolean(st.hot && st.lock));
      finish(st);
      return;
    }
    // skills and slots
    const me = STATE && STATE.players.find((p) => p.id === getEffectiveActorId());
    const slot = cancelled ? null : slotUnder(e.clientX, e.clientY);
    const seq = [...((me && me.skillSequence) || ['attack', 'attack', 'attack', 'attack'])];
    let changed = false;
    if (slot) {
      const j = Number(slot.dataset.i);
      if (st.kind === 'skill') {
        seq[j] = st.skill;
        changed = true;
      } else if (st.slot !== j) {
        [seq[st.slot], seq[j]] = [seq[j], seq[st.slot]];
        changed = true;
      }
    } else if (!cancelled && st.kind === 'slot') {
      const row = st.src.closest('.seq-slots');
      const rr = row ? row.getBoundingClientRect() : null;
      const home = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.move-choices');
      if (rr && (home || e.clientY < rr.top - 30 || e.clientY > rr.bottom + 30 || e.clientX < rr.left - 30 || e.clientX > rr.right + 30)) {
        seq[st.slot] = 'attack'; // dragged out of the row or back to the moves: a plain attack again
        changed = true;
      }
    }
    if (changed) {
      st.ghost.remove();
      finish(st);
      buzz(12);
      saveSkillSequence(seq);
    } else {
      snapBack(st, false);
      finish(st);
    }
  };
  document.addEventListener('pointerup', (e) => end(e, false));
  document.addEventListener('pointercancel', (e) => end(e, true));
  // a drag must not also fire the tap on the same element; a plain tap on a hand card opens the big view
  document.addEventListener('click', (e) => {
    if (e.detail && Date.now() < CARD_DRAG.swallowClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const gear = e.target.closest?.('button.worn-relic');
    if (gear) return openCardInspect(gear);
    const cardEl = e.target.closest && e.target.closest('#hand-cards-container .hcard[data-uid]');
    if (cardEl && !STATE?.activeCombat) openCardInspect(cardEl);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.target.closest?.('dialog')) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('#hand-cards-container .hcard[data-uid]')) {
      e.preventDefault();
      if (!STATE?.activeCombat) openCardInspect(e.target);
    }
  });
})();

function renderLogs() {
  const logs = STATE.logs || [];
  if (liveToastStrip) {
    liveToastStrip.innerHTML = logs
      .slice(0, STATE.phase === 'POST_ACTION' ? 1 : 0)
      .map((l) => `<div class="live-toast-item">${formatLogText(l.message)}</div>`)
      .join('');
  }
  adventureLogList.innerHTML = logs
    .map(
      (l) => `
      <div class="log-item log-${escapeHtml(l.type)}">
        <span style="color:var(--text-muted); font-size:0.68rem;">[${escapeHtml(l.time)}]</span>
        <span>${formatLogText(l.message)}</span>
      </div>
    `
    )
    .join('');
}

function formatLogText(msg) {
  return escapeHtml(msg).replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--accent-gold);">$1</strong>');
}

window.startNewAdventure = async function () {
  clearSession();
  await socket.leave();
  window.location.reload();
};

function showVictoryModal(winner) {
  window.retroAudio.playVictory();
  const modal = document.getElementById('victory-modal');
  const body = document.getElementById('victory-body');

  const sortedPlayers = [...STATE.players].sort((a,b)=>Number(b.id===winner.id)-Number(a.id===winner.id) || b.level-a.level || b.gold-a.gold);

  const short = (n) => escapeHtml(n.replace(/\s*[([]Bot[)\]]$/, ''));
  body.innerHTML = `
    <div class="champion">
      <img src="${spriteSrc(winner.sprite, 168)}" class="pixel-art" alt="">
      <strong style="color:${winner.color}">${short(winner.name)}</strong>
      <span>${escapeHtml(winner.className)} · Kadim Ejderha’yı devirdi</span>
    </div>
    ${LAST_REWARD ? `<div class="reward"><b>+${LAST_REWARD.stars} ★</b>${LAST_REWARD.quests.map((id) => `<span>${Profile.QUESTS[id][3]} · +${Profile.QUESTS[id][2]} ★</span>`).join('')}</div>` : ''}
    <ol class="standings">${sortedPlayers.map((p, i) => `
      <li style="--hero:${p.color}"${p.id === winner.id ? ' class="first"' : ''}>
        <b>${i + 1}</b><img src="${spriteSrc(p.sprite, 64)}" class="pixel-art" alt=""><strong>${short(p.name)}</strong>
        <span${tipAttr('Seviye')}>Sv. ${p.level}</span><span${tipAttr('Altın')}>${p.gold}G</span>
        <span${tipAttr('Yenilen canavar')}>👹 ${p.stats?.monstersSlain || 0}</span>
        <span${tipAttr('Destek ve köstek sayısı')}>🤝 ${p.stats?.helpedCount || 0} · 😈 ${p.stats?.sabotagedCount || 0}</span>
      </li>`).join('')}
    </ol>
  `;
  modal.style.display = 'flex';
}

initApp();
