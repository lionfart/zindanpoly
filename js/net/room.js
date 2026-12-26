// One room, run by the browser of the player who opened it. It owns the engine, the bots, the seats and the clocks;
// everyone else, the host's own screen included, only talks to it through a connection: { id, send(event, data) }.
import { HERO_CLASSES } from '../game/boardData.js';
import { GameEngine } from '../game/gameEngine.js';
import { botLook } from '../game/looks.js';
import { cleanSettings } from '../game/settings.js';
import { BotAI, tileChoiceFallback } from '../game/botAI.js';
import { isPlainObject, sanitizeName, sanitizeChat, clampWinLevel, clampInt, createToken, tokensEqual, shortId, buildStateForRecipient } from './roomUtils.js';

const RECONNECT_GRACE_MS = 45 * 1000; // disconnect -> autopilot (phones drop out when another app is opened)
const LOBBY_GRACE_MS = 45 * 1000; // disconnect in the waiting room -> the seat is free again
const BOT_STEP_DELAY_MS = 320;
// Human-player deadlines (bots and autopilot are driven by BotAI instead).
const COMBAT_SLACK_MS = 15 * 1000; // after the combat negotiation window -> auto resolve
const ESCAPE_TIMEOUT_MS = 20 * 1000; // COMBAT_ESCAPE -> auto roll escape
const TURN_TIMEOUT_MS = 120 * 1000; // idle PRE_ROLL/TILE_CHOICE/POST_ACTION
const IDLE_LIMIT = 2; // deadlines missed in a row before a bot plays on, if other people are waiting
const CHAT_RATE_MAX = 5;
const CHAT_RATE_WINDOW_MS = 5000;
const EMOTES = ['laugh', 'angry', 'wow', 'thanks', 'cry', 'devil'];
const EMOTE_GAP_MS = 1500;
const PULSE_MS = 1000;
const ASLEEP_MS = 4000; // a pulse this late means the page itself was frozen

const ERR = {
  INTERNAL: 'Hamlen işlenemedi, lütfen tekrar dene.',
  NO_ROOM: 'Bir odada değilsin.',
  NOT_HOST: 'Bunu sadece oda kurucusu yapabilir!',
  NOT_LOBBY: 'Bu işlem sadece lobideyken yapılabilir.',
  NOT_PLAYING: 'Oyun aktif değil.',
  NO_SEAT: 'Bu odada kontrol ettiğin bir kahraman yok.',
  NOT_YOUR_HERO: 'Bu kahraman adına hamle yapamazsın!',
  ALREADY_IN_ROOM: 'Zaten bu odadasın.',
  GAME_STARTED: 'Oyun zaten başladı.',
  ROOM_FULL: 'Oda dolu (Maksimum 4 oyuncu).',
  BAD_REJOIN: 'Yeniden bağlanma bilgileri geçersiz.',
  CHAT_EMPTY: 'Boş mesaj gönderilemez.',
  CHAT_RATE: 'Çok hızlı yazıyorsun! Biraz yavaşla.'
};

const BOT_NAMES = ['Baron İhanet (Bot)', 'Leydi Ganimet (Bot)', 'Sinsi Ragnar (Bot)', 'Büyücü Zargoth (Bot)'];
const CLASS_IDS = Object.keys(HERO_CLASSES);
const validClass = (c, fallback) => (typeof c === 'string' && Object.hasOwn(HERO_CLASSES, c) ? c : fallback);

export class Room {
  /** options: { onChange() after every state change (for saving), online: other devices may join } */
  constructor(code, engine, { onChange = null, online = false, hotseatMode = false } = {}) {
    this.id = code;
    this.engine = engine;
    this.onChange = onChange;
    this.online = online;
    this.hotseatMode = hotseatMode;
    this.conns = new Map(); // every open connection
    this.hostId = null; // the player on the device that runs the room
    this.seats = new Map(); // playerId -> { token, connId, connected } (people only; tokens never leave this object)
    this.graceTimers = new Map(); // connId -> timer
    this.idle = new Map(); // playerId -> deadlines missed in a row
    this.deadline = null;
    this.deadlineFiredKey = null;
    this.closed = false;
    this.lastPulse = Date.now();
    this.pulse = setInterval(() => this.beat(), PULSE_MS);
  }

  /** Opens a new room and seats its host. Returns { room, player, token } or { error }. */
  static open(code, conn, payload, options = {}) {
    const quickBots = clampInt(payload.quickBots, 0, 3, 0);
    const engine = new GameEngine(code, {
      winLevel: clampWinLevel(payload.winLevel ?? 8),
      settings: cleanSettings(payload.settings),
      shuffleSeats: quickBots !== 3 // the one-tap game always seats the person first, open tables shuffle
    });
    const room = new Room(code, engine, { ...options, hotseatMode: Boolean(payload.hotseatMode) });
    room.conns.set(conn.id, conn);
    const id = 'p_' + shortId() + shortId();
    const seat = room.addHumanSeat(conn.id, {
      id, name: sanitizeName(payload.playerName), heroClass: validClass(payload.heroClass, 'warrior'), look: payload.look
    });
    if (seat.error) {
      room.close();
      return { error: seat.error };
    }
    room.hostId = id;
    if (quickBots === 3) seat.player.autoEquip = payload.autoEquip !== false;
    for (let i = 0; i < quickBots; i++) room.addBot();
    room.broadcast();
    return { room, playerId: id, token: seat.token };
  }

  // ---------- save and restore ----------

  snapshot() {
    return {
      v: 1, savedAt: Date.now(), id: this.id, hostId: this.hostId, online: this.online, hotseatMode: this.hotseatMode,
      seats: [...this.seats].map(([id, { token, connId }]) => [id, { token, connId }]), engine: this.engine.snapshot()
    };
  }

  static restore(data, options = {}) {
    if (data?.v !== 1 || !data.engine) return null;
    const engine = GameEngine.restore(data.engine, Date.now() - data.savedAt);
    const room = new Room(data.id, engine, { ...options, online: data.online, hotseatMode: data.hotseatMode });
    room.hostId = data.hostId;
    const own = data.seats.find(([id]) => id === data.hostId)?.[1].connId;
    for (const [id, { token, connId }] of data.seats) {
      room.seats.set(id, { token, connId, connected: false });
      if (connId !== own) room.startGrace(connId); // the host's own screen comes back by itself in a moment
    }
    return room;
  }

  // ---------- connections ----------

  attach(conn) {
    if (!this.closed) this.conns.set(conn.id, conn);
  }

  /** A connection is gone: its seats wait a while, then a bot plays on (or the seat is freed before the start). */
  detach(connId) {
    if (!this.conns.delete(connId) || this.closed) return;
    let changed = false;
    this.seats.forEach((seat, id) => {
      if (seat.connId !== connId || !seat.connected) return;
      seat.connected = false;
      changed = true;
      const p = this.engine.getPlayerById(id);
      if (p && this.engine.status === 'playing') this.engine.addLog(`🔌 ${p.name} bağlantısı koptu...`, 'system');
    });
    if (!changed) return;
    this.startGrace(connId);
    this.broadcast();
  }

  startGrace(connId) {
    if (this.graceTimers.has(connId)) return;
    this.graceTimers.set(connId, setTimeout(() => {
      this.graceTimers.delete(connId);
      this.giveUp(connId);
    }, this.engine.status === 'lobby' ? LOBBY_GRACE_MS : RECONNECT_GRACE_MS));
  }

  /** The players of a lost connection are not coming back (for now). */
  giveUp(connId) {
    if (this.closed) return;
    try {
      if (this.engine.status === 'lobby') this.freeSeats(connId);
      else this.activateAutopilot(connId);
    } catch (err) {
      console.error('[oda] kopan oyuncu', err);
    }
  }

  freeSeats(connId) {
    for (const [id, seat] of [...this.seats]) {
      if (seat.connId !== connId || seat.connected) continue;
      this.seats.delete(id);
      this.engine.removePlayer(id);
    }
    this.broadcast();
  }

  /** The host is leaving for good: everyone is told, every clock and bot stops. */
  close(reason = 'Oda kapatıldı.') {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.pulse);
    this.graceTimers.forEach((t) => clearTimeout(t));
    this.graceTimers.clear();
    this.clearDeadline();
    if (this.engine.status !== 'finished') this.engine.status = 'closed';
    BotAI.stopAll(this.engine);
    for (const conn of this.conns.values()) conn.send('room_closed', { roomId: this.id, reason });
    this.conns.clear();
  }

  // The page of the host may sleep (phone locked, tab in the background). Nobody loses time to that.
  beat() {
    const now = Date.now(), gap = now - this.lastPulse;
    this.lastPulse = now;
    if (this.closed || gap < ASLEEP_MS || this.engine.status !== 'playing') return;
    this.engine.shiftClocks(gap - PULSE_MS);
    this.clearDeadline();
    this.broadcast();
  }

  // ---------- seats ----------

  isPlayerConnected(p) {
    if (p.isBot && !p.autopilot) return true;
    return Boolean(this.seats.get(p.id)?.connected);
  }

  isHumanInControl(p) {
    return Boolean(p && !p.isBot && this.isPlayerConnected(p));
  }

  /** Everybody whose seat belongs to this connection, also while a bot plays on for them. */
  seatedPlayers(connId) {
    return this.engine.players.filter((p) => {
      const seat = this.seats.get(p.id);
      return Boolean(seat?.connected && seat.connId === connId);
    });
  }

  /** People currently played from this connection. */
  ownedPlayers(connId) {
    return this.seatedPlayers(connId).filter((p) => !p.isBot);
  }

  /** The acting player must belong to the calling connection. No actorId: whoever is on turn, else the first one. */
  resolveActor(connId, actorId) {
    const owned = this.ownedPlayers(connId);
    if (!owned.length) return { error: ERR.NO_SEAT };
    if (actorId !== undefined && actorId !== null && actorId !== '') {
      const p = owned.find((o) => o.id === actorId);
      return p ? { player: p } : { error: ERR.NOT_YOUR_HERO };
    }
    const current = this.engine.getCurrentPlayer();
    return { player: owned.find((o) => o.id === current?.id) || owned[0] };
  }

  addHumanSeat(connId, { id, name, heroClass, look }) {
    const res = this.engine.addPlayer({ id, name, heroClass, look, isBot: false });
    if (res.error) return res;
    const token = createToken();
    this.seats.set(id, { token, connId, connected: true });
    return { player: res.player, token };
  }

  addBot(heroClass) {
    const { players } = this.engine, used = new Set(players.map((p) => p.name));
    // bots take a random free class so every match has a different line-up
    const free = CLASS_IDS.filter((c) => !players.some((p) => p.heroClass === c));
    return this.engine.addPlayer({
      id: 'bot_' + shortId() + shortId(),
      name: BOT_NAMES.find((n) => !used.has(n)) || BOT_NAMES[0],
      heroClass: validClass(heroClass, free[Math.floor(Math.random() * free.length)] || 'rogue'),
      look: botLook(),
      isBot: true
    });
  }

  /** Switch every still-disconnected player of a lost connection to autopilot and unblock the game. */
  activateAutopilot(connId) {
    this.takeOver([...this.seats].filter(([, seat]) => seat.connId === connId && !seat.connected).map(([id]) => id), 'geri dönmediği');
  }

  /** Bots play on for these people, so nobody has to wait for them. */
  takeOver(ids, reason) {
    const engine = this.engine;
    if (engine.status !== 'playing') return;
    const taken = new Set();
    for (const id of ids) {
      const p = engine.getPlayerById(id);
      if (!p || p.autopilot) continue;
      p.isBot = true;
      p.autopilot = true;
      taken.add(id);
      engine.addLog(`🤖 ${p.name} ${reason} için kahramanı otomatik pilota geçti.`, 'system');
    }
    if (!taken.size) return;
    // An offer aimed at an absent seller would hang forever: decline it.
    if (engine.pendingTrade && taken.has(engine.pendingTrade.sellerId)) engine.respondTrade(engine.pendingTrade.sellerId, false);
    this.broadcast();
    const current = engine.getCurrentPlayer();
    if (current && taken.has(current.id)) this.kickBotTurn();
    else if (engine.phase === 'COMBAT_NEGOTIATION') this.kickCombat();
  }

  /** The person is here again: every move a bot still had planned for them is off. */
  handBack(p) {
    p.isBot = false;
    p.autopilot = false;
    BotAI.invalidatePlayer(this.engine, p.id);
    this.engine.addLog(`🔌 ${p.name} geri döndü ve kahramanının kontrolünü otomatik pilottan devraldı!`, 'system');
  }

  /** Somebody touched this device: missed deadlines are forgotten and a hero minded by a bot is theirs again. */
  wake(connId) {
    let changed = false;
    for (const p of this.seatedPlayers(connId)) {
      this.idle.delete(p.id);
      if (!p.autopilot) continue;
      this.handBack(p);
      changed = true;
    }
    if (changed) this.broadcast();
  }

  /** One more deadline went by without an answer. Alone at the table nobody is kept waiting, so nothing happens. */
  missed(playerId) {
    const n = (this.idle.get(playerId) || 0) + 1, { connId } = this.seats.get(playerId) || {};
    this.idle.set(playerId, n);
    const others = [...this.seats].some(([id, seat]) => seat.connId !== connId && this.isHumanInControl(this.engine.getPlayerById(id)));
    if (n >= IDLE_LIMIT && others) this.takeOver([playerId], 'ekran başında olmadığı');
  }

  // ---------- state ----------

  broadcast() {
    if (this.closed) return;
    try {
      this.armDeadline(); // every change goes through here, so the human clock always fits the state
    } catch (err) {
      console.error('[oda] süre', err);
    }
    const base = this.engine.serialize(), isConnected = (p) => this.isPlayerConnected(p);
    for (const conn of this.conns.values()) {
      const mine = new Set(this.seatedPlayers(conn.id).map((p) => p.id));
      if (!mine.size) continue; // not seated yet
      conn.send('game_state', {
        ...buildStateForRecipient(base, mine, isConnected, this.hostId, { turnDeadlineAt: this.deadline ? this.deadline.at : null }),
        online: this.online
      });
    }
    this.onChange?.();
  }

  // ---------- human deadlines ----------

  /** The deadline the current state calls for, or null. `key` names the situation; same key = keep the clock. */
  desiredDeadline(now) {
    const engine = this.engine, c = engine.activeCombat;
    if (engine.status !== 'playing') return null;
    if (engine.phase === 'COMBAT_NEGOTIATION' && c) {
      const f = engine.getPlayerById(c.fighterId);
      if (!this.isHumanInControl(f)) return null;
      // Each battle round re-arms the clock, so an active fighter is never auto-resolved mid-fight.
      const windowEnd = Math.max((c.startedAt || now) + (c.negotiationDurationMs || 25000), (c.lastActionAt || 0) + 20000) + COMBAT_SLACK_MS;
      return { key: `combat:${c.id}:${f.id}:${c.round || 1}`, kind: 'combat', playerId: f.id, at: Math.max(windowEnd, now + COMBAT_SLACK_MS) };
    }
    if (engine.phase === 'COMBAT_ESCAPE' && c) {
      const f = engine.getPlayerById(c.fighterId);
      return this.isHumanInControl(f) ? { key: `escape:${c.id}:${f.id}`, kind: 'escape', playerId: f.id, at: now + ESCAPE_TIMEOUT_MS } : null;
    }
    if (['PRE_ROLL', 'TILE_CHOICE', 'POST_ACTION'].includes(engine.phase)) {
      const cur = engine.getCurrentPlayer(), pc = engine.pendingChoice;
      if (!this.isHumanInControl(cur)) return null;
      return {
        key: `turn:${engine.round}:${engine.turnIndex}:${engine.phase}:${cur.id}:${pc ? `${pc.type}@${pc.tileIndex}` : '-'}`,
        kind: 'turn', playerId: cur.id, at: now + TURN_TIMEOUT_MS
      };
    }
    return null;
  }

  clearDeadline() {
    if (this.deadline) clearTimeout(this.deadline.timer);
    this.deadline = null;
  }

  armDeadline() {
    const now = Date.now(), want = this.closed ? null : this.desiredDeadline(now);
    // Only the very same situation is left alone. Losing to the dragon leads back to the end of the same turn.
    if (want?.key !== this.deadlineFiredKey) this.deadlineFiredKey = null;
    if (this.deadline && want && this.deadline.key === want.key) return;
    this.clearDeadline();
    // Each situation acts at most once (a refused automatic move must not spin).
    if (!want || want.key === this.deadlineFiredKey) return;
    const d = { ...want };
    d.timer = setTimeout(() => this.fireDeadline(d), Math.max(0, d.at - now));
    this.deadline = d;
  }

  fireDeadline(d) {
    if (this.deadline === d) this.deadline = null;
    if (this.closed) return;
    const engine = this.engine, want = this.desiredDeadline(Date.now());
    if (!want || want.key !== d.key) {
      this.armDeadline(); // the game moved on without a broadcast
      return;
    }
    this.deadlineFiredKey = d.key;
    const p = engine.getPlayerById(d.playerId);
    try {
      if (d.kind === 'combat') {
        engine.addLog(`⏰ ${p.name} için savaş süresi doldu! Savaş otomatik olarak çözümleniyor.`, 'warning');
        engine.resolveCombat(p.id);
      } else if (d.kind === 'escape') {
        engine.addLog(`⏰ ${p.name} kaçış zarını atmadı, süre doldu! Kaçış zarı otomatik atılıyor.`, 'warning');
        engine.rollEscape(p.id);
      } else if (engine.phase === 'PRE_ROLL') {
        engine.addLog(`⏰ ${p.name} için süre doldu! Zar otomatik atılıyor.`, 'warning');
        engine.rollDice(p.id);
      } else if (engine.phase === 'TILE_CHOICE') {
        engine.addLog(`⏰ ${p.name} için süre doldu! Varsayılan seçim yapılıyor.`, 'warning');
        const ch = engine.pendingChoice;
        if (!ch) engine.phase = 'POST_ACTION';
        else if (engine.handleTileChoice(p.id, tileChoiceFallback(ch.type))?.error && engine.phase === 'TILE_CHOICE' && engine.pendingChoice) {
          engine.handleTileChoice(p.id, 'pass');
        }
      } else if (engine.phase === 'POST_ACTION') {
        engine.addLog(`⏰ ${p.name} için süre doldu! Tur otomatik bitiriliyor.`, 'warning');
        engine.endTurn(p.id);
      }
    } catch (err) {
      console.error(`[oda] süre sonu ${d.kind}`, err);
    }
    this.missed(d.playerId);
    this.broadcast();
    this.continueFlow();
  }

  // ---------- bots ----------

  botCast = () => {
    try {
      this.broadcast();
    } catch (err) {
      console.error('[oda] yayın', err);
    }
  };

  safeBot(fn) {
    try {
      if (!this.closed) fn();
    } catch (err) {
      console.error('[oda] bot', err);
    }
  }

  kickBotTurn(delay = BOT_STEP_DELAY_MS) {
    this.safeBot(() => BotAI.startBotLoop(this.engine, this.botCast, delay));
  }

  kickCombat() {
    this.safeBot(() => {
      if (this.engine.phase !== 'COMBAT_NEGOTIATION' || !this.engine.activeCombat) return;
      BotAI.evaluateCombatInterventions(this.engine, this.botCast);
      BotAI.driveCombat(this.engine, this.botCast); // one driver per combat, safe to call again
    });
  }

  /** After any change: let observers react, run the auction, or hand the turn to a bot. */
  continueFlow() {
    if (this.closed || this.engine.status !== 'playing') return;
    if (this.engine.phase === 'COMBAT_NEGOTIATION') this.kickCombat();
    if (this.engine.phase === 'AUCTION') {
      this.safeBot(() => BotAI.driveAuction(this.engine, this.botCast)); // hands the turn on by itself
      return;
    }
    if (this.engine.getCurrentPlayer()?.isBot) this.kickBotTurn();
  }

  // ---------- requests ----------

  /** Whether any room can answer this request. */
  static knows(event) { return Object.hasOwn(REQUESTS, event) || Object.hasOwn(ACTIONS, event); }

  /** Handles one message of a connection. Never throws and answers at most once. */
  receive(conn, event, rawPayload, rawReply) {
    if (this.closed || this.conns.get(conn.id) !== conn) return;
    let replied = false;
    const reply = (res) => {
      if (replied || typeof rawReply !== 'function') return;
      replied = true;
      rawReply(res);
    };
    const payload = isPlainObject(rawPayload) ? rawPayload : {};
    try {
      if (payload.auto !== true && event !== 'leave_room') this.wake(conn.id); // the turn that ends by itself is no sign of life
      if (Object.hasOwn(REQUESTS, event)) REQUESTS[event](this, conn, payload, reply);
      else if (Object.hasOwn(ACTIONS, event)) this.act(conn, payload, reply, ...[].concat(ACTIONS[event]));
      else reply({ error: ERR.INTERNAL });
    } catch (err) {
      console.error(`[oda ${event}]`, err);
      reply({ error: ERR.INTERNAL });
    }
  }

  /** In-game move: status check -> actor -> engine -> broadcast -> answer -> follow-up. */
  act(conn, payload, reply, run, after) {
    if (this.engine.status !== 'playing') return reply({ error: ERR.NOT_PLAYING });
    const actor = this.resolveActor(conn.id, payload.actorId);
    if (actor.error) return reply({ error: actor.error });
    let res;
    try {
      res = run(this.engine, actor.player.id, payload) || { ok: true };
    } finally {
      this.broadcast(); // even when the engine threw half-way, so every screen shows the real state
    }
    reply(res);
    if (after && !res.error) after(this);
  }

  /** null if this connection may change the waiting room, else the error. */
  lobbyError(conn) {
    if (this.seats.get(this.hostId)?.connId !== conn.id) return ERR.NOT_HOST;
    return this.engine.status === 'lobby' ? null : ERR.NOT_LOBBY;
  }
}

// ---------- waiting room, reconnects, talk ----------

const REQUESTS = {
  join_room(room, conn, payload, reply) {
    if (room.seatedPlayers(conn.id).length) return reply({ error: ERR.ALREADY_IN_ROOM });
    // Somebody who closed the page and came back with the code gets their own hero again. A second tab in the waiting
    // room is a new player, and the host's seat never leaves the host's page.
    const ticket = isPlainObject(payload.seat) ? payload.seat : {}, own = room.seats.get(ticket.playerId);
    if (own && ticket.playerId !== room.hostId && tokensEqual(own.token, ticket.token) && (!own.connected || room.engine.status !== 'lobby')) {
      return REQUESTS.rejoin_room(room, conn, ticket, reply);
    }
    if (room.engine.status !== 'lobby') return reply({ error: ERR.GAME_STARTED });
    if (room.engine.players.length >= 4) return reply({ error: ERR.ROOM_FULL });
    const id = 'p_' + shortId() + shortId();
    const seat = room.addHumanSeat(conn.id, { id, name: sanitizeName(payload.playerName), heroClass: validClass(payload.heroClass, 'mage'), look: payload.look });
    if (seat.error) return reply({ error: seat.error });
    room.broadcast();
    reply({ ok: true, roomId: room.id, playerId: id, token: seat.token });
  },

  rejoin_room(room, conn, payload, reply) {
    const { engine } = room, playerId = typeof payload.playerId === 'string' ? payload.playerId : '';
    const seat = room.seats.get(playerId);
    if (!seat || !tokensEqual(seat.token, payload.token) || !engine.getPlayerById(playerId)) return reply({ error: ERR.BAD_REJOIN });
    const old = seat.connId;
    if (old !== conn.id) {
      // Another live connection still holds this seat (a stale tab): take over.
      const stale = room.conns.get(old);
      if (stale) {
        room.conns.delete(old);
        stale.send('room_closed', { roomId: room.id, lost: true, reason: 'Bu kahramana başka bir bağlantıdan girildi.' });
      }
      clearTimeout(room.graceTimers.get(old));
      room.graceTimers.delete(old);
    }
    // Re-bind the seat and every same-screen seat that shared the old connection.
    room.seats.forEach((s, id) => {
      if (id !== playerId && (s.connId !== old || old === conn.id)) return;
      const p = engine.getPlayerById(id);
      if (!p) return;
      const wasOffline = !s.connected;
      s.connId = conn.id;
      s.connected = true;
      room.idle.delete(id);
      if (p.autopilot) room.handBack(p);
      else if (wasOffline && engine.status === 'playing' && id !== room.hostId) {
        engine.addLog(`🔌 ${p.name} yeniden bağlandı.`, 'system');
      }
    });
    room.broadcast();
    reply({ ok: true, roomId: room.id, playerId, token: seat.token });
  },

  // Left on purpose: nobody has to wait for them.
  leave_room(room, conn) {
    if (conn.id === room.seats.get(room.hostId)?.connId) return;
    room.detach(conn.id);
    clearTimeout(room.graceTimers.get(conn.id));
    room.graceTimers.delete(conn.id);
    room.giveUp(conn.id);
  },

  // The device says that somebody is there; receive() has already done the rest.
  im_here(room, conn, payload, reply) { reply({ ok: true }); },

  // The host clears a seat before the start: a bot added by mistake or somebody who should not be here.
  remove_player(room, conn, { playerId }, reply) {
    const error = room.lobbyError(conn), p = room.engine.getPlayerById(playerId);
    if (error || !p || p.id === room.hostId) return reply({ error: error || ERR.INTERNAL });
    const seat = room.seats.get(p.id), guest = seat && seat.connId !== conn.id && room.conns.get(seat.connId);
    room.seats.delete(p.id);
    room.engine.removePlayer(p.id);
    if (guest) {
      room.conns.delete(guest.id);
      guest.send('room_closed', { roomId: room.id, reason: 'Kurucu seni odadan çıkardı.' });
    }
    room.hotseatMode = room.engine.sharedScreen = room.seatedPlayers(conn.id).length > 1;
    room.broadcast();
    reply({ ok: true });
  },

  room_settings(room, conn, payload, reply) {
    const error = room.lobbyError(conn);
    if (error) return reply({ error });
    room.engine.settings = cleanSettings(payload.settings, room.engine.settings);
    room.broadcast();
    reply({ ok: true });
  },

  add_bot(room, conn, payload, reply) {
    const error = room.lobbyError(conn) || room.addBot(payload.heroClass).error;
    if (error) return reply({ error });
    room.broadcast();
    reply({ ok: true });
  },

  add_hotseat_player(room, conn, payload, reply) {
    const error = room.lobbyError(conn);
    if (error) return reply({ error });
    const id = 'local_' + shortId() + shortId();
    const seat = room.addHumanSeat(conn.id, {
      id, name: sanitizeName(payload.playerName, `Oyuncu ${room.engine.players.length + 1}`), heroClass: validClass(payload.heroClass, 'paladin')
    });
    if (seat.error) return reply({ error: seat.error });
    room.hotseatMode = true;
    room.engine.sharedScreen = true;
    room.broadcast();
    reply({ ok: true, playerId: id, token: seat.token });
  },

  start_game(room, conn, payload, reply) {
    const error = room.lobbyError(conn) || room.engine.startGame().error;
    if (error) return reply({ error });
    room.broadcast();
    reply({ ok: true });
    room.continueFlow();
  },

  chat_message(room, conn, payload, reply) {
    const text = sanitizeChat(payload.text);
    if (!text) return reply({ error: ERR.CHAT_EMPTY });
    const actor = room.resolveActor(conn.id, payload.actorId);
    if (actor.error) return reply({ error: actor.error });
    const now = Date.now();
    conn.chatTimes = (conn.chatTimes || []).filter((t) => now - t < CHAT_RATE_WINDOW_MS);
    if (conn.chatTimes.length >= CHAT_RATE_MAX) return reply({ error: ERR.CHAT_RATE });
    conn.chatTimes.push(now);
    room.engine.addLog(`💬 [${actor.player.name}]: ${text}`, 'chat');
    room.broadcast();
    reply({ ok: true });
  },

  // One-tap reactions never enter the game state, so they cannot slow a turn down.
  emote(room, conn, payload, reply) {
    if (!EMOTES.includes(payload.emote)) return reply({ error: ERR.CHAT_EMPTY });
    const actor = room.resolveActor(conn.id, payload.actorId);
    if (actor.error) return reply({ error: actor.error });
    const now = Date.now();
    if (now - (conn.emoteAt || 0) < EMOTE_GAP_MS) return reply({ error: ERR.CHAT_RATE });
    conn.emoteAt = now;
    for (const c of room.conns.values()) c.send('emote', { playerId: actor.player.id, emote: payload.emote });
    reply({ ok: true });
  }
};

// ---------- moves: [engine call, follow-up] ----------

const watchCombat = (room) => room.kickCombat();
const text = (v, fallback = '') => (typeof v === 'string' ? v : fallback);

const ACTIONS = {
  roll_dice: [(e, id) => e.rollDice(id), watchCombat],
  pay_bail: (e, id) => e.payJailBail(id),
  tile_choice: [(e, id, { action, payload }) => e.handleTileChoice(id, text(action), isPlainObject(payload) ? payload : {}), watchCombat],
  propose_help_offer: (e, id) => e.offerSupport(id),
  accept_help_offer: (e, id, { helperId }) => e.acceptHelpOffer(id, text(helperId, null)),
  decline_help_offer: (e, id, { helperId }) => e.declineHelpOffer(id, text(helperId)),
  combat_intervention: (e, id, { actionType, cardUid }) => e.playCombatIntervention(id, actionType, cardUid),
  pass_combat_intervention: (e, id) => e.passCombatIntervention(id),
  start_battle_now: (e, id) => e.startBattleNow(id),
  auto_skill_sequence: (e, id) => e.autoSkillSequence(id),
  set_skill_sequence: (e, id, { sequence }) => e.setSkillSequence(id, Array.isArray(sequence) ? sequence.map(String) : []),
  claim_conquest: (e, id) => e.claimConquest(id),
  feed_dragon: (e, id) => e.feedDragon(id),
  buy_final_gear: (e, id, { item }) => e.buyFinalGear(id, text(item)),
  auto_equip: (e, id, { enabled }) => e.setAutoEquip(id, enabled),
  queue_battle_step: (e, id, { combatId, round, step, tapAt }) => e.queueBattleStep(id, combatId, round, step, typeof tapAt === 'number' ? tapAt : null),
  combat_action: (e, id, { action }) => e.combatAction(id, String(action || '')),
  roll_escape: (e, id) => e.rollEscape(id),
  upgrade_property: (e, id, { tileIndex }) => e.upgradeProperty(id, Number(tileIndex)),
  sell_property: (e, id, { tileIndex }) => e.sellProperty(id, Number(tileIndex)),
  use_class_skill: (e, id) => e.useClassSkill(id),
  propose_trade: (e, id, { tileIndex, offerGold, giveTileIndex }) => e.proposeTrade(id, Number(tileIndex), Number(offerGold), Number.isInteger(giveTileIndex) ? giveTileIndex : null),
  respond_trade: (e, id, { accept, tradeId }) => e.respondTrade(id, accept === true, tradeId),
  cancel_trade: (e, id, { tradeId }) => e.cancelTrade(id, tradeId),
  auction_bid: (e, id, { amount }) => e.placeBid(id, amount),
  equip_all: (e, id) => e.equipAll(id),
  use_card: (e, id, { cardUid, step }) => e.useHandCard(id, cardUid, null, Number.isInteger(step) ? step : null),
  replace_skill: (e, id, { cardUid, replaceSkillId, step }) =>
    (e.activeCombat || typeof replaceSkillId !== 'string' ? { error: 'Beceri değiştirilemedi.' } : e.useHandCard(id, cardUid, replaceSkillId, Number.isInteger(step) ? step : null)),
  end_turn: [(e, id) => e.endTurn(id), (room) => room.continueFlow()]
};
