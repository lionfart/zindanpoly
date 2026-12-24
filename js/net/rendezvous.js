// How two devices that share a room code find each other without a server of ours.
// Free public meeting points (MQTT brokers and WebTorrent trackers) pass exactly two notes, the offer and the answer.
// Both are encrypted with a key made from the room code. After that the devices talk directly and nothing else goes here.
import { randomHex } from './roomUtils.js';

const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const TRACKERS = ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev'];
const KEEPALIVE_S = 50;
const REANNOUNCE_MS = 60 * 1000;
const KNOCK_MS = 2000; // an unanswered offer is repeated: the host's phone may only just be waking up
const enc = new TextEncoder(), dec = new TextDecoder();

// ---------- secrets from the room code ----------

/** { topic, seal(object) -> string, open(string) -> object | null } */
export async function roomSecrets(code) {
  if (!globalThis.crypto?.subtle) throw new Error('Çevrimiçi oda için sayfa https üzerinden açılmalı.');
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('zindanpoly/p2p/1'), iterations: 150000 }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    topic: Array.from(bits.slice(32, 42), (b) => b.toString(16).padStart(2, '0')).join(''), // 20 characters, as trackers want it
    async seal(data) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data))));
      return btoa(String.fromCharCode(...iv, ...body));
    },
    async open(text) {
      try {
        const raw = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
        return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))));
      } catch {
        return null; // somebody else's note, or noise
      }
    }
  };
}

// ---------- a socket that comes back ----------

class Line {
  constructor(url, protocol) {
    this.url = url;
    this.protocol = protocol;
    this.wait = 1500;
    this.up = false;
    this.dead = false;
    this.wake = () => { if (!this.up && !this.dead && document.visibilityState !== 'hidden') this.open(); };
    globalThis.document?.addEventListener('visibilitychange', this.wake);
    globalThis.addEventListener?.('online', this.wake);
    this.open();
  }
  open() {
    clearTimeout(this.retry);
    this.drop();
    let ws;
    try {
      ws = this.ws = this.protocol ? new WebSocket(this.url, this.protocol) : new WebSocket(this.url);
    } catch {
      return this.later();
    }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => this.ws === ws && this.hello();
    ws.onmessage = (e) => this.ws === ws && this.read(e.data);
    ws.onclose = () => { if (this.ws === ws) { this.up = false; this.later(); } };
  }
  ready() {
    this.up = true;
    this.wait = 1500;
    this.onReady?.();
  }
  later() {
    if (this.dead) return;
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.open(), this.wait);
    this.wait = Math.min(20000, this.wait * 1.8);
  }
  drop() {
    const ws = this.ws;
    this.ws = null;
    this.up = false;
    if (ws && ws.readyState < 2) try { ws.close(); } catch { /* already closing */ }
  }
  close() {
    this.dead = true;
    clearTimeout(this.retry);
    clearInterval(this.timer);
    globalThis.document?.removeEventListener('visibilitychange', this.wake);
    globalThis.removeEventListener?.('online', this.wake);
    this.drop();
  }
}

// ---------- MQTT 3.1.1, only what is needed: connect, subscribe, publish at most once, ping ----------

const field = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
export function packet(type, body) {
  const size = [];
  let n = body.length;
  do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  return new Uint8Array([type, ...size, ...body]);
}
/** Splits a byte stream into packets: [packets, rest] */
export function unpack(bytes) {
  const out = [];
  let at = 0;
  for (;;) {
    let size = 0, shift = 0, i = at + 1, b;
    do { b = bytes[i++]; size |= (b & 127) << shift; shift += 7; } while (b & 128 && i < bytes.length);
    if (b === undefined || b & 128 || i + size > bytes.length) return [out, bytes.slice(at)];
    out.push({ type: bytes[at], body: bytes.slice(i, i + size) });
    at = i + size;
  }
}

class Broker extends Line {
  constructor(url, topic, onNote) {
    super(url, 'mqtt');
    this.topic = topic;
    this.onNote = onNote;
    this.timer = setInterval(() => this.up && this.write(packet(0xc0, [])), KEEPALIVE_S * 800);
  }
  write(bytes) { if (this.ws?.readyState === 1) this.ws.send(bytes); }
  hello() {
    this.rest = new Uint8Array();
    this.write(packet(0x10, [...field('MQTT'), 4, 2, 0, KEEPALIVE_S, ...field('zp' + randomHex(9))]));
  }
  read(data) {
    const chunk = new Uint8Array(data), all = new Uint8Array(this.rest.length + chunk.length);
    all.set(this.rest);
    all.set(chunk, this.rest.length);
    const [packets, rest] = unpack(all);
    this.rest = rest;
    for (const { type, body } of packets) {
      if (type === 0x20 && body[1] === 0) this.write(packet(0x82, [0, 1, ...field(this.topic), 0]));
      else if (type === 0x90) this.ready();
      else if ((type & 0xf0) === 0x30) {
        const len = (body[0] << 8) | body[1];
        this.onNote(dec.decode(body.slice(2 + len)));
      }
    }
  }
  publish(topic, text) { if (this.up) this.write(packet(0x30, [...field(topic), ...enc.encode(text)])); }
}

// ---------- WebTorrent trackers: the room is a swarm, an offer is handed to whoever else is in it ----------

class Tracker extends Line {
  constructor(url, topic, onMessage) {
    super(url);
    this.topic = topic;
    this.onMessage = onMessage;
    this.peer = randomHex(10);
    this.timer = setInterval(() => this.up && this.announce(), REANNOUNCE_MS);
  }
  tell(extra) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ action: 'announce', info_hash: this.topic, peer_id: this.peer, ...extra }));
  }
  announce(offers = []) { this.tell({ numwant: offers.length, uploaded: 0, downloaded: 0, left: 1, event: 'started', offers }); }
  hello() { this.ready(); }
  read(data) {
    let m = null;
    try { m = JSON.parse(data); } catch { return; }
    if (m?.info_hash === this.topic && m.peer_id !== this.peer) this.onMessage(m);
  }
}

// ---------- the two sides ----------

/**
 * The host waits for guests. answer({ guest, sdp }) -> Promise<sdp>
 * Returns { ways(): meeting points reachable right now, onWays, close() }.
 */
export async function openDoor(code, answer) {
  const secrets = await roomSecrets(code), base = 'zindanpoly/' + secrets.topic;
  const known = new Map(); // the same offer arrives over several ways and more than once: one answer
  const handle = async (sealed, send) => {
    const note = await secrets.open(sealed);
    if (!note || typeof note.guest !== 'string' || typeof note.sdp !== 'string') return;
    if (!known.has(note.guest)) {
      if (known.size > 40) known.delete(known.keys().next().value);
      known.set(note.guest, answer(note).then((sdp) => secrets.seal({ guest: note.guest, sdp })));
    }
    try {
      send(await known.get(note.guest), note.guest);
    } catch {
      known.delete(note.guest);
    }
  };
  const door = { onWays: null, ways: () => lines.filter((l) => l.up).length };
  const lines = [
    ...BROKERS.map((url) => {
      const line = new Broker(url, base + '/host', (note) => handle(note, (sealed, guest) => line.publish(`${base}/${guest}`, sealed)));
      return line;
    }),
    ...TRACKERS.map((url) => {
      const line = new Tracker(url, secrets.topic, (m) => {
        if (typeof m.offer?.sdp !== 'string') return;
        handle(m.offer.sdp, (sealed) => line.tell({ to_peer_id: m.peer_id, offer_id: m.offer_id, answer: { type: 'answer', sdp: sealed } }));
      });
      return line;
    })
  ];
  let shown = 0;
  const watch = setInterval(() => {
    if (door.ways() !== shown) door.onWays?.(shown = door.ways());
  }, 700);
  for (const line of lines) if (line.announce) line.onReady = () => line.announce();
  door.close = () => { clearInterval(watch); lines.forEach((l) => l.close()); };
  return door;
}

/** A guest shows its offer until the host answers. Resolves with the answer's sdp, or null when the signal aborts. */
export async function knock(code, sdp, signal) {
  const secrets = await roomSecrets(code), base = 'zindanpoly/' + secrets.topic, guest = randomHex(8);
  const sealed = await secrets.seal({ guest, sdp });
  return new Promise((resolve) => {
    const hear = async (text) => {
      const note = await secrets.open(text);
      if (note?.guest === guest && typeof note.sdp === 'string') finish(note.sdp);
    };
    const lines = [
      ...BROKERS.map((url) => new Broker(url, `${base}/${guest}`, hear)),
      ...TRACKERS.map((url) => new Tracker(url, secrets.topic, (m) => typeof m.answer?.sdp === 'string' && hear(m.answer.sdp)))
    ];
    const show = (line) => {
      if (!line.up) return;
      if (line.publish) line.publish(base + '/host', sealed);
      else line.announce(Array.from({ length: 5 }, () => ({ offer_id: randomHex(10), offer: { type: 'offer', sdp: sealed } })));
    };
    lines.forEach((line) => { line.onReady = () => show(line); });
    const again = setInterval(() => lines.forEach(show), KNOCK_MS);
    const finish = (result) => {
      clearInterval(again);
      signal.removeEventListener('abort', stop);
      lines.forEach((l) => l.close());
      resolve(result);
    };
    const stop = () => finish(null);
    signal.addEventListener('abort', stop);
    if (signal.aborted) stop();
  });
}
