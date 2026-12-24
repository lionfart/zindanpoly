// What the interface talks to. It looks like a socket (on / emit with an answer), but there is no server behind it:
// either the room runs in this very page, or the messages go straight to the browser of the player who opened it.
import { Room } from './room.js';
import { generateRoomId, normaliseCode, randomHex } from './roomUtils.js';
import { openDoor, knock } from './rendezvous.js';
import { makeOffer, takeOffer, canConnect } from './peer.js';
import { stateSender, stateReader, harmless } from './wire.js';

const SAVE_KEY = 'zindanpoly.room'; // for a reload of this tab
const LAST_KEY = 'zindanpoly.match'; // the running match, for a tab that was closed
const LAST_MS = 3 * 24 * 3600 * 1000;
const FROM_GUEST = 100 * 1024, FROM_HOST = 4 * 1024 * 1024; // the most characters one message may have
const JOIN_MS = 40 * 1000; // looking for a room
const RETURN_MS = 150 * 1000; // looking for a host who was here a moment ago
const TRIES = 3;

const NOT_FOUND = 'Oda bulunamadı. Kodu ve kurucunun oyunu açık tuttuğunu kontrol et.';
const NO_PATH = 'Kurucu bulundu ama iki cihaz doğrudan bağlanamadı. Aynı Wi‑Fi’yi veya başka bir ağı deneyin.';

const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private browser or full */ } };
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export function createLink() {
  const listeners = new Map();
  let room = null, door = null; // this page runs the room …
  let channel = null, code = '', calls = new Map(), read = stateReader(); // … or is a guest in someone else's
  let search = null, saving = null, keeping = null, letGo = null, wakeLock = null, playing = false, lastCall = 0;

  const fire = (event, data) => { for (const fn of listeners.get(event) || []) fn(data); };

  // ---------- running the room ----------

  // Deliveries keep their order and never run inside the engine call that caused them. The copy keeps the engine's
  // own objects out of the interface, which compares one state with the next.
  const own = { id: 'own_' + randomHex(6), send: (event, data) => { const d = copy(data); queueMicrotask(() => room && deliver(event, d)); } };

  function deliver(event, data) {
    if (event === 'game_state') {
      const now = data.status === 'playing';
      if (now !== playing) { playing = now; keepAwake(); }
    }
    fire(event, data);
  }

  function save() {
    clearTimeout(saving);
    saving = null;
    if (!room || room.closed) return;
    try { sessionStorage.setItem(SAVE_KEY, JSON.stringify(room.snapshot())); } catch { /* private browser or full */ }
  }
  // Written less often: it is only needed when the tab is gone, and hiding or closing it writes at once.
  function keep() {
    clearTimeout(keeping);
    keeping = null;
    if (!room || room.closed || room.engine.status === 'lobby') return;
    if (room.engine.status === 'playing') write(LAST_KEY, room.snapshot());
    else forgetMatch(room.id);
  }
  const changed = () => {
    saving ??= setTimeout(save, 250);
    keeping ??= setTimeout(keep, 2000);
    // Nobody can join a running match. Without guests there is no one to wait for either: stop listening.
    if (door && room?.engine.status !== 'lobby' && ![...room.seats.values()].some((s) => s.connId !== own.id)) {
      door.close();
      door = null;
    }
  };

  async function openRoom(r) {
    room = r;
    // Only one tab runs a match. The browser frees the lock the moment that tab is gone.
    navigator.locks?.request('zindanpoly.' + r.id, () => (room === r ? new Promise((free) => { letGo = free; }) : null));
    if (!room.online) return;
    fire('door', 0);
    try {
      const opened = await openDoor(room.id, async ({ sdp }) => {
        const { sdp: answer, channel: coming } = await takeOffer(sdp, { limit: FROM_GUEST });
        coming.then((ch) => welcome(r, ch), () => {});
        return answer;
      });
      if (room !== r) return opened.close();
      door = opened;
      door.onWays = (n) => fire('door', n);
      fire('door', door.ways());
      setTimeout(() => { if (door === opened && !opened.ways()) fire('door', -1); }, 10000); // opens by itself if one answers later
    } catch (err) {
      console.warn('[bağlantı]', err);
      fire('door', -1);
    }
  }

  // A guest has arrived: from here on it is a connection like the host's own
  function welcome(r, ch) {
    if (room !== r || r.closed) return ch.close();
    const pack = stateSender();
    let waiting = null;
    const conn = {
      id: 'dev_' + randomHex(6),
      send(event, data) {
        if (event !== 'game_state') return ch.send({ e: event, d: data });
        if (ch.full) waiting = data; // a slow line gets the newest state, not every one in between
        else ch.send({ s: pack(copy(data)) });
      },
      bye: () => ch.pc.close()
    };
    ch.onDrain = () => { if (waiting) { ch.send({ s: pack(copy(waiting)) }); waiting = null; } };
    ch.onMessage = (m) => {
      if (typeof m?.e === 'string') r.receive(conn, m.e, m.p, (res) => Number.isInteger(m.i) && ch.send({ r: m.i, d: res }));
    };
    ch.onClose = () => r.detach(conn.id);
    r.attach(conn);
  }

  function dropRoom(reason) {
    const r = room;
    room = null;
    door?.close();
    door = null;
    clearTimeout(saving);
    clearTimeout(keeping);
    saving = keeping = null;
    letGo?.();
    letGo = null;
    if (r) forgetMatch(r.id);
    r?.conns.delete(own.id); // our own screen knows already
    r?.close(reason);
    try { sessionStorage.removeItem(SAVE_KEY); } catch { /* private browser */ }
  }

  const lastMatch = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY)); } catch { return null; } };
  function forgetMatch(id) { if (lastMatch()?.id === id) try { localStorage.removeItem(LAST_KEY); } catch { /* private browser */ } }

  function saved(roomId) {
    try {
      const data = JSON.parse(sessionStorage.getItem(SAVE_KEY));
      return data?.id === roomId ? data : null;
    } catch {
      return null;
    }
  }

  // ---------- being a guest ----------

  function useChannel(ch) {
    channel = ch;
    calls = new Map();
    read = stateReader();
    ch.onMessage = (m) => {
      if (m?.s?.set) deliver('game_state', read({ set: harmless(m.s.set), gone: m.s.gone }));
      else if (Number.isInteger(m?.r)) { const cb = calls.get(m.r); calls.delete(m.r); cb?.(harmless(m.d)); }
      else if (m?.e === 'room_closed') { forget(); deliver('room_closed', harmless(m.d)); }
      else if (m?.e === 'emote') deliver('emote', harmless(m.d));
    };
    ch.onClose = () => {
      if (channel !== ch) return;
      channel = null;
      calls.forEach((cb) => cb({ error: 'Bağlantı koptu.' }));
      fire('disconnect');
      // The host may be reloading or have the phone locked: keep knocking for a while.
      if (!code) return fire('room_closed', { lost: true, reason: 'Kurucuyla bağlantı koptu.' });
      reach(code, RETURN_MS).then(() => fire('connect'), (err) => err && fire('room_closed', { lost: true, reason: 'Kurucuya ulaşılamadı. ' + err.message }));
    };
  }
  function forget() {
    const ch = channel;
    channel = null;
    code = '';
    if (ch?.send({ e: 'leave_room' })) setTimeout(() => ch.close(), 100); // the seat is free at once
    else ch?.close();
  }

  /** Finds the host and opens the direct line. Rejects with an Error, or with null when it was called off. */
  async function reach(target, patience) {
    search?.abort();
    if (!canConnect()) throw new Error('Bu tarayıcı doğrudan bağlantıyı desteklemiyor.');
    const job = search = new AbortController(), until = Date.now() + patience;
    let answered = false;
    try {
      for (let n = 0; n < TRIES || !answered; n++) {
        const left = until - Date.now();
        if (left < 1500) break;
        const offer = await makeOffer({ limit: FROM_HOST });
        // a fresh offer now and then: addresses change when a phone moves between networks
        const round = new AbortController(), stop = () => round.abort(), timer = setTimeout(stop, Math.min(left, 25000));
        job.signal.addEventListener('abort', stop);
        const answer = await knock(target, offer.sdp, round.signal);
        clearTimeout(timer);
        if (job.signal.aborted) { offer.cancel(); throw null; }
        if (!answer) { offer.cancel(); continue; }
        answered = true;
        try {
          const ch = await offer.accept(answer);
          if (job.signal.aborted) { ch.close(); throw null; }
          code = target;
          useChannel(ch);
          return;
        } catch (err) {
          if (err === null) throw null;
        }
      }
      throw new Error(answered ? NO_PATH : NOT_FOUND);
    } finally {
      if (search === job) search = null;
    }
  }

  function call(event, payload, cb) {
    const i = ++lastCall;
    if (cb) calls.set(i, cb);
    if (!channel.send({ e: event, p: payload, i })) { calls.delete(i); cb?.({ error: 'Bağlantı koptu.' }); }
  }

  // ---------- requests of the interface ----------

  async function create(payload, cb) {
    leave();
    const online = !payload.hotseatMode && !payload.quickBots;
    const made = Room.open(generateRoomId(), own, payload, { online, onChange: changed });
    if (made.error) return cb?.({ error: made.error });
    openRoom(made.room);
    queueMicrotask(() => cb?.({ ok: true, roomId: made.room.id, playerId: made.playerId, token: made.token }));
  }

  async function join(payload, cb) {
    if (channel && !code) { // connected by hand; from now on the code can bring us back
      return call('join_room', payload, (res) => { code = normaliseCode(res?.roomId); cb?.(res); });
    }
    const target = normaliseCode(payload.roomId);
    if (!target) return cb?.({ error: 'Oda kodu 6 harf veya rakamdan oluşur.' });
    if (room?.id === target) return cb?.({ error: 'Zaten bu odadasın.' });
    leave();
    try {
      await reach(target, JOIN_MS);
      call('join_room', payload, (res) => {
        if (res?.error) forget();
        cb?.(res);
      });
    } catch (err) {
      if (err) cb?.({ error: err.message });
    }
  }

  // After a reload: our own room comes back from this tab, somebody else's is looked for again.
  async function rejoin(payload, cb) {
    if (channel) return call('rejoin_room', payload, cb);
    if (room) return room.receive(own, 'rejoin_room', payload, cb);
    const data = saved(payload.roomId);
    if (data) return reopen(data, payload, cb);
    const target = normaliseCode(payload.roomId);
    if (!target) return cb?.({ error: 'Önceki oyun artık açık değil.' });
    try {
      fire('disconnect');
      await reach(target, RETURN_MS);
      fire('reached');
      call('rejoin_room', payload, cb);
    } catch (err) {
      if (err) cb?.({ error: err.message });
    }
  }

  /** Our own room goes on from its saved state. */
  function reopen(data, payload, cb) {
    const r = Room.restore(data, { onChange: changed });
    if (!r) return cb?.({ error: 'Kayıtlı oyun açılamadı.' });
    r.attach(own);
    openRoom(r);
    r.receive(own, 'rejoin_room', payload, (res) => {
      if (res?.error) dropRoom();
      else r.continueFlow();
      queueMicrotask(() => cb?.(res));
    });
  }

  // The tab with the match was closed: its last state is still in this browser.
  function resume(cb) {
    const data = lastMatch(), seat = data?.seats?.find(([id]) => id === data.hostId)?.[1];
    if (!seat) return cb?.({ error: 'Kayıtlı oyun açılamadı.' });
    leave();
    reopen(data, { playerId: data.hostId, token: seat.token }, cb);
  }

  function leave(reason = 'Kurucu odayı kapattı.') {
    search?.abort();
    if (room) dropRoom(reason);
    forget();
    playing = false;
    keepAwake();
  }

  // ---------- phones ----------

  // A sleeping phone freezes the page, and on the host's phone that is everybody's game.
  async function keepAwake() {
    try {
      if (playing && !wakeLock && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock?.request('screen') || null;
        wakeLock?.addEventListener('release', () => { wakeLock = null; });
      } else if (!playing && wakeLock) await wakeLock.release();
    } catch { /* not allowed right now */ }
  }
  document.addEventListener('visibilitychange', () => {
    keepAwake();
    if (document.visibilityState === 'hidden') keep(); // a phone may drop the page without another word
  });
  addEventListener('pagehide', () => {
    save();
    keep();
    channel?.pc.close(); // tells the other side at once
    for (const conn of room?.conns.values() || []) if (conn !== own) conn.bye?.();
  });
  addEventListener('beforeunload', (e) => {
    if (room && playing && room.conns.size > 1) e.preventDefault(); // guests are playing in this page
  });

  const link = {
    on(event, fn) { if (!listeners.has(event)) listeners.set(event, []); listeners.get(event).push(fn); },
    emit(event, payload, cb) {
      if (event === 'create_room') create(payload, cb);
      else if (event === 'join_room') join(payload, cb);
      else if (event === 'rejoin_room') rejoin(payload, cb);
      else if (event === 'resume_match') resume(cb);
      else if (room) room.receive(own, event, copy(payload), cb && ((res) => { const r = copy(res); queueMicrotask(() => cb(r)); }));
      else if (channel) call(event, payload, cb);
      else cb?.({ error: 'Bağlantı yeniden kuruluyor…' });
    },
    /** Like emit, but the callback always comes, as (error, answer): with an error after `ms` of silence. */
    timeout(ms) {
      return {
        emit(event, payload, cb) {
          let open = true;
          const end = (error, res) => { if (!open) return; open = false; clearTimeout(timer); cb?.(error, res); };
          const timer = setTimeout(() => end(new Error('timeout')), ms);
          link.emit(event, payload, (res) => end(null, res));
        }
      };
    },
    /** Leaves for good. The host closes the room for everyone; the short wait lets the message out. */
    async leave() {
      leave();
      await new Promise((r) => setTimeout(r, 120));
    },
    cancelSearch() { search?.abort(); },
    /** A match of ours whose tab was closed: { roomId, round, level, at }, or null. */
    async unfinished() {
      const data = lastMatch();
      if (room || data?.v !== 1 || !(Date.now() - data.savedAt < LAST_MS)) return null;
      const free = !navigator.locks || await navigator.locks.request('zindanpoly.' + data.id, { ifAvailable: true }, (lock) => Boolean(lock));
      const { round, players } = data.engine;
      return free ? { roomId: data.id, round, level: players.find((p) => p.id === data.hostId)?.level, at: data.savedAt } : null;
    },
    /** The player does not want it any more. */
    discard: forgetMatch,
    get isHost() { return Boolean(room); },
    /** For looking inside a running match from the console and in tests. */
    get room() { return room; },

    // Without any meeting point at all: two notes are passed on by hand, over any messenger.
    async handOffer() {
      const offer = await makeOffer({ limit: FROM_HOST, waitMs: 20000 });
      return {
        note: await fold(offer.sdp),
        async accept(note) {
          const sdp = await unfold(note);
          if (!sdp) throw new Error('Yanıt kodu okunamadı. Tamamını yapıştırdığından emin ol.');
          leave();
          useChannel(await offer.accept(sdp));
        },
        cancel: offer.cancel
      };
    },
    async handAnswer(note) {
      const sdp = await unfold(note), r = room;
      if (!sdp || !r) throw new Error('Bağlantı kodu okunamadı. Tamamını yapıştırdığından emin ol.');
      const { sdp: answer, channel: coming } = await takeOffer(sdp, { limit: FROM_GUEST, waitMs: 10 * 60 * 1000 });
      coming.then((ch) => welcome(r, ch), () => {});
      return fold(answer);
    }
  };
  setTimeout(() => fire('connect'), 0); // the interface has registered its listeners by now
  return link;
}

// ---------- notes small enough for a message ----------

async function squeeze(bytes, Stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer());
}
async function fold(sdp) {
  const bytes = await squeeze(new TextEncoder().encode(sdp), CompressionStream);
  return 'ZP1.' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
async function unfold(note) {
  try {
    const text = String(note).replace(/\s/g, '').match(/ZP1\.([\w-]+)/)[1].replaceAll('-', '+').replaceAll('_', '/');
    return new TextDecoder().decode(await squeeze(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), DecompressionStream));
  } catch {
    return '';
  }
}
