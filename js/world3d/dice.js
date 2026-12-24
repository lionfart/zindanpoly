// A throw: where each die is and how it is turned at any moment. The faces are decided by the server;
// the tumble is worked out backwards from the final pose, so a die always comes to rest on its face.
const TAU = Math.PI * 2;
const rot = (axis, a) => {
  const c = Math.cos(a), s = Math.sin(a), [x, y, z] = axis, t = 1 - c;
  return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c];
};
const mul = (a, b) => {
  const o = new Array(9);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
  return o;
};
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
// turns the cube so that `value` looks up (faces as in build.js)
const TOP = { 1: rot(X, 0), 6: rot(X, Math.PI), 2: rot(X, -Math.PI / 2), 5: rot(X, Math.PI / 2), 3: rot(Z, Math.PI / 2), 4: rot(Z, -Math.PI / 2) };
const FACE = { 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0] };
export const topFace = (m) => {
  let best = 0, up = -2;
  for (const [v, n] of Object.entries(FACE)) {
    const y = m[1] * n[0] + m[4] * n[1] + m[7] * n[2];
    if (y > up) { up = y; best = +v; }
  }
  return best;
};

// [end of arc, height] in die sizes: the drop and three shrinking hops
const HOPS = [[0.4, 2.7], [0.68, 1.05], [0.86, 0.36], [1, 0.09]];
export const LANDINGS = [[0.4, 1], [0.68, 0.6], [0.86, 0.32]];

// t 0..1; from/to on the ground plane; returns centre and 3x3 orientation (column-major)
export function throwPose(t, { from, to, size, value, yaw, hand }) {
  const q = Math.max(0, Math.min(1, t));
  const slide = 1 - (1 - q) ** 2.1;
  let start = 0, y = 0;
  for (const [end, h] of HOPS) {
    if (q <= end) {
      const k = (q - start) / (end - start);
      // the first arc leaves the hand already high up
      y = start === 0 ? h * (1 - k * k) : 4 * h * k * (1 - k);
      break;
    }
    start = end;
  }
  const dx = to[0] - from[0], dz = to[2] - from[2], len = Math.hypot(dx, dz) || 1;
  const axis = [dz / len, 0, -dx / len], left = 12.6 * (1 - q) ** 2 * (hand < 0 ? 1 : 1.12);
  const turn = mul(rot(axis, -left), mul(rot(Y, yaw + (1 - q) ** 2 * hand * 1.4), TOP[value]));
  // a tilted cube stands taller: keep its lowest corner on the ground
  const half = (Math.abs(turn[1]) + Math.abs(turn[4]) + Math.abs(turn[7])) / 2;
  return { p: [from[0] + dx * slide, to[1] + (half + y) * size, from[2] + dz * slide], m: turn };
}
export function shakePose(time, { from, size, hand }) {
  const a = time * 17 + hand * 2;
  return {
    p: [from[0] + Math.sin(time * 41 + hand) * size * 0.18, from[1] + size * (3.2 + Math.sin(time * 33 + hand * 2) * 0.25), from[2] + Math.cos(time * 37) * size * 0.14],
    m: mul(rot(Y, a), rot(X, (a * 1.3) % TAU))
  };
}
