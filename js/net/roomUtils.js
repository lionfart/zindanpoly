// Pure helpers for the networking layer (no transport, no engine side effects).

const NAME_MAX_LEN = 20;
const CHAT_MAX_LEN = 120;
const DEFAULT_NAME = 'Maceracı';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;
const HTML_UNSAFE = /[<>&"'`]/g;

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function sanitizeName(raw, fallback = DEFAULT_NAME) {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(CONTROL_CHARS, '').replace(HTML_UNSAFE, '').trim().slice(0, NAME_MAX_LEN).trim();
  return clean || fallback;
}

function sanitizeChat(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(CONTROL_CHARS, ' ').trim().slice(0, CHAT_MAX_LEN).trim();
}

function clampWinLevel(raw) {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return 10;
  return Math.min(15, Math.max(3, n));
}

function clampInt(raw, min, max, fallback) {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// The room code is also the key to the meeting point, so it is drawn from a billion instead of a few thousand.
// No 0/O or 1/I: people read it out to each other.
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LEN = 6;

function randomHex(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateRoomId() {
  const code = Array.from(crypto.getRandomValues(new Uint8Array(CODE_LEN)), (b) => CODE_CHARS[b % 32]).join('');
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

// 'abc def', 'ABCDEF' and a whole invitation link all mean ABC-DEF. Returns '' if it cannot be a room code.
function normaliseCode(raw) {
  if (typeof raw !== 'string') return '';
  const text = raw.includes('#oda=') ? raw.split('#oda=')[1] : raw;
  const code = text.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, CODE_LEN + 1);
  return code.length === CODE_LEN && [...code].every((ch) => CODE_CHARS.includes(ch)) ? `${code.slice(0, 3)}-${code.slice(3)}` : '';
}

function createToken() {
  return randomHex(24);
}

function tokensEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function shortId() {
  return randomHex(4);
}

/**
 * Build the game_state payload for one recipient socket.
 * @param {object} base        result of engine.serialize()
 * @param {Set<string>} mine   player ids controlled by the recipient
 * @param {(p) => boolean} isConnected
 * @param {string|null} hostId
 * @param {{ turnDeadlineAt?: number|null }} [extra]  room-level fields (turnDeadlineAt: epoch ms of the
 *        current human deadline, or null)
 */
function buildStateForRecipient(base, mine, isConnected, hostId, extra = {}) {
  const sanitizePlayer = (p) => {
    // eslint-disable-next-line no-unused-vars
    const { socketId, token, hand, privateNotes, ...rest } = p;
    const realHand = Array.isArray(hand) ? hand : [];
    const realNotes = Array.isArray(privateNotes) ? privateNotes : [];
    return {
      ...rest,
      hand: mine.has(p.id) ? realHand : [],
      privateNotes: mine.has(p.id) ? realNotes : [],
      handCount: realHand.length,
      connected: Boolean(isConnected(p))
    };
  };

  const players = (base.players || []).map(sanitizePlayer);
  let winner = base.winner || null;
  if (winner) {
    winner = players.find((p) => p.id === winner.id) || sanitizePlayer(winner);
  }

  const myPlayerIds = players.filter((p) => mine.has(p.id)).map((p) => p.id);
  return {
    ...base,
    players,
    winner,
    myPlayerIds,
    hostId: hostId || null,
    hotseatMode: myPlayerIds.length > 1,
    turnDeadlineAt: Number.isFinite(extra && extra.turnDeadlineAt) ? extra.turnDeadlineAt : null
  };
}

export {
  NAME_MAX_LEN,
  CHAT_MAX_LEN,
  DEFAULT_NAME,
  isPlainObject,
  sanitizeName,
  sanitizeChat,
  clampWinLevel,
  clampInt,
  generateRoomId,
  normaliseCode,
  randomHex,
  createToken,
  tokensEqual,
  shortId,
  buildStateForRecipient
};
