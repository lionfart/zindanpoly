// A direct connection between two browsers.
import { toFrames, frameReader } from './wire.js';

// Public address lookup only; no game data passes through these.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const GATHER_MS = 2500;
const PING_MS = 2500;
const SILENT_MS = 11000; // this long without a sign of life: the other side is gone
const FULL_BYTES = 600 * 1024;

export const canConnect = () => typeof RTCPeerConnection === 'function';

// The whole address list goes into one note, so wait for it (or for as much as arrives in time).
function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState !== 'complete') return;
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Messages both ways as objects. onMessage and onClose are set by the owner; onClose is called once. */
class Channel {
  constructor(pc, dc, inboundLimit) {
    this.pc = pc;
    this.dc = dc;
    this.onMessage = null;
    this.onClose = null;
    this.onDrain = null;
    this.closed = false;
    this.seen = this.ticked = Date.now();
    const read = frameReader((text) => {
      let m;
      try { m = JSON.parse(text); } catch { return; }
      this.onMessage?.(m);
    }, inboundLimit);
    dc.onmessage = ({ data }) => {
      this.seen = Date.now();
      if (data !== 'ping' && !read(data)) this.close();
    };
    dc.onclose = () => this.close();
    dc.bufferedAmountLowThreshold = FULL_BYTES / 4;
    dc.onbufferedamountlow = () => this.onDrain?.();
    pc.addEventListener('connectionstatechange', () => ['failed', 'closed'].includes(pc.connectionState) && this.close());
    this.timer = setInterval(() => {
      const now = Date.now();
      if (now - this.ticked > PING_MS * 2) this.seen = now; // this page was asleep, not the other one
      this.ticked = now;
      if (now - this.seen > SILENT_MS) return this.close();
      if (dc.readyState === 'open') dc.send('ping');
    }, PING_MS);
  }
  get full() { return this.dc.bufferedAmount > FULL_BYTES; }
  send(message) {
    if (this.closed || this.dc.readyState !== 'open') return false;
    try {
      for (const frame of toFrames(JSON.stringify(message))) this.dc.send(frame);
      return true;
    } catch {
      this.close();
      return false;
    }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    try { this.pc.close(); } catch { /* already closed */ }
    this.onClose?.();
  }
}

function opened(pc, dc, limit, waitMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail(), waitMs);
    const fail = () => { clearTimeout(timer); pc.close(); reject(new Error('Doğrudan bağlantı kurulamadı.')); };
    const done = () => { clearTimeout(timer); resolve(new Channel(pc, dc, limit)); };
    if (dc.readyState === 'open') done();
    else dc.onopen = done;
    pc.addEventListener('connectionstatechange', () => pc.connectionState === 'failed' && fail());
  });
}

/** Guest: { sdp, accept(answerSdp) -> Promise<Channel>, cancel() } */
export async function makeOffer({ limit, waitMs = 15000 }) {
  const pc = new RTCPeerConnection(ICE), dc = pc.createDataChannel('zindanpoly');
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  return {
    sdp: pc.localDescription.sdp,
    async accept(sdp) {
      await pc.setRemoteDescription({ type: 'answer', sdp });
      return opened(pc, dc, limit, waitMs);
    },
    cancel: () => pc.close()
  };
}

/** Host: { sdp, channel: Promise<Channel> } */
export async function takeOffer(sdp, { limit, waitMs = 30000 }) {
  const pc = new RTCPeerConnection(ICE);
  const channel = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pc.close(); reject(new Error('timeout')); }, waitMs);
    pc.ondatachannel = ({ channel: dc }) => {
      clearTimeout(timer);
      opened(pc, dc, limit, waitMs).then(resolve, reject);
    };
  });
  channel.catch(() => {}); // a guest that never arrives is no error
  await pc.setRemoteDescription({ type: 'offer', sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  return { sdp: pc.localDescription.sdp, channel };
}
