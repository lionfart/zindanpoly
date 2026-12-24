// What travels between two devices: JSON messages, cut into frames every browser accepts.

const FRAME_CHARS = 12000; // at most 36 KB as UTF-8, well under the smallest limit in use (64 KB)

/** '1' + part … '0' + last part */
export function toFrames(text, size = FRAME_CHARS) {
  const out = [];
  for (let i = 0; i < text.length || !out.length; i += size) out.push((i + size < text.length ? '1' : '0') + text.slice(i, i + size));
  return out;
}

/** Puts frames together again. Calls onText for every whole message; returns false once a sender goes over the limit. */
export function frameReader(onText, limit) {
  let held = '';
  return (frame) => {
    if (typeof frame !== 'string' || held.length + frame.length > limit) return false;
    held += frame.slice(1);
    if (frame[0] === '1') return true;
    const text = held;
    held = '';
    onText(text);
    return true;
  };
}

/** Most of the game state stays the same from one message to the next: only the parts that changed are sent. */
export function stateSender() {
  const last = new Map();
  return (state) => {
    const set = {}, gone = [];
    for (const [k, v] of Object.entries(state)) {
      const text = JSON.stringify(v);
      if (text === undefined || last.get(k) === text) continue;
      last.set(k, text);
      set[k] = v;
    }
    for (const k of [...last.keys()]) if (state[k] === undefined) { last.delete(k); gone.push(k); }
    return { set, gone };
  };
}
export function stateReader() {
  let state = {};
  return ({ set, gone }) => {
    state = { ...state, ...set };
    for (const k of gone || []) delete state[k];
    return state;
  };
}

// The host's state is drawn as HTML on the guests' screens, and a host is just another player.
// Nothing that could open a tag, close an attribute or spell an entity gets through; the text still reads the same.
const SAFE = { '<': '‹', '>': '›', '"': '”', "'": '’', '`': '’' };
export function harmless(v) {
  if (typeof v === 'string') return v.replace(/[<>"'`]/g, (ch) => SAFE[ch]).replace(/&(?=[#\w])/g, '＆');
  if (Array.isArray(v)) return v.map(harmless);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [harmless(k), harmless(x)]));
  return v;
}
