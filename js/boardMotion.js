// Motion in seconds, independent of screen refresh. The server still determines every face and destination.
const PI = Math.PI;
const clamp = (n) => Math.max(0, Math.min(1, n));
const ease = (n) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const blend = (a, b, t) => a + (b - a) * t;
export const SETTLE = 0.82,
  RETURN = 0.29;

// In portrait follow mode unroll the loop around the current step. Wrapping
// happens on the far side of the board, so crossing Start has no camera cut.
export function journeyLayout(width,height,ratio,top,bottom,zoom,position,pan,count) {
  const start=height*top;
  const space=Math.max(height*.34,height*bottom-start);
  const stageWidth=Math.min(width*1.04,space*1.5);
  const stageY=start+space*.34;
  const y=start+space*.72;
  const step=Math.min(86*ratio,Math.max(48*ratio,width/5.5))*zoom;
  const focus=position-pan/step;
  const at=(i,z=8)=>{
    const dx=((i-focus+count/2)%count+count)%count-count/2;
    const k=step/55;
    return {sx:width/2+dx*step,sy:y-(z-8)*k,scaleRef:k/zoom};
  };
  return {at,stageY,stageWidth,y,step};
}

export function route(from, to, count) {
  const forward = (to - from + count) % count;
  const distance = forward > count - 8 ? forward - count : forward;
  const length = Math.abs(distance);
  // Bots advance after 960 ms + 118 ms per square, including the dice animation.
  return { from, to, count, distance, length, elapsed: 0, duration: 0.106 * length + 0.02 };
}

export function stepAt(m, elapsed) {
  const t = clamp(elapsed / m.duration);
  // Quadratic entry and exit over half a cell, constant speed on the middle stretch.
  const edge = Math.min(0.4, 1 / (1 + m.length));
  const q = t < edge ? (t * t) / (2 * edge) : t > 1 - edge ? 1 - edge - (1 - t) ** 2 / (2 * edge) : t - edge / 2;
  const travelled = t === 1 ? m.length : (m.length * q) / (1 - edge);
  const pos = m.from + Math.sign(m.distance) * travelled;
  const f = travelled % 1;
  const arc = 4 * f * (1 - f);
  const lift = arc * (travelled > m.length - 1 ? 13 : 7.5);
  return { pos: t === 1 ? m.to : (pos + m.count) % m.count, lift, travelled, done: t === 1 };
}

// Cube coordinates: +Y top, +Z front, +X right. Opposite faces add to seven.
const orientations = [
  [0, 0],
  [0, 0],
  [-PI / 2, 0],
  [0, PI / 2],
  [0, -PI / 2],
  [PI / 2, 0],
  [PI, 0]
];
const faces = [
  [1, [0, 1, 0], [1, 0, 0], [0, 0, 1]],
  [6, [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [2, [0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [5, [0, 0, -1], [1, 0, 0], [0, 1, 0]],
  [3, [1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [4, [-1, 0, 0], [0, 0, 1], [0, 1, 0]]
];
const pips = [
  [],
  [[0, 0]],
  [
    [-1, -1],
    [1, 1]
  ],
  [
    [-1, -1],
    [0, 0],
    [1, 1]
  ],
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ],
  [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1]
  ],
  [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1]
  ]
];

export function cubeView(start, end, progress, spin, hand) {
  const [a, b] = orientations[start],
    [c, d] = orientations[end];
  const pitch = 0.89;
  const yaw = hand * 0.63 + spin;
  const roll = blend(b, d, progress) + Math.sin(spin) * 0.63;
  const tip = blend(a, c, progress) + spin * hand;
  const A = Math.cos(tip),
    B = Math.sin(tip),
    C = Math.cos(roll),
    D = Math.sin(roll);
  const E = Math.cos(yaw),
    F = Math.sin(yaw),
    G = Math.cos(pitch),
    H = Math.sin(pitch);
  function view([x, y, z]) {
    const i = C * x - D * y,
      j = D * x + C * y;
    const v = A * j - B * z,
      w = B * j + A * z;
    const u = E * i + F * w,
      r = E * w - F * i;
    return [u, H * r - G * v, H * v + G * r];
  }
  return faces.map(([val, n, u, v]) => ({ val, n: view(n), u: view(u), v: view(v) })).filter((f) => f.n[2] > 0.0001);
}

export function paintDie(g, x, y, scale, d, hand, grab = false) {
  const left = hand < 0,
    value = left ? d.d1 : d.d2;
  const t = d.rolling ? clamp((d.decayT - (left ? 0 : 0.038)) / (SETTLE - (left ? 0.045 : 0.038))) : 1;
  const u = t < 0.64 ? t / 0.64 : t < 0.88 ? (t - 0.64) / 0.24 : (t - 0.88) / 0.12;
  const bounce = 4 * u * (1 - u) * (t < 0.64 ? 25 : t < 0.88 ? 6 : 1.4);
  const z = grab ? 5 : d.awaiting ? 10 + Math.sin(d.t * 21 + hand) * 3 : bounce;
  const spin = grab
    ? Math.sin(d.rot1) * 0.4
    : d.rolling
      ? 2 * PI * (1 - (1 - t) ** 2) + (d.t - d.decayT) * 16 * (1 - ease(t))
      : 0;
  const start = left ? d.start1 : d.start2;
  const visible = cubeView(d.rolling ? start : value, value, ease(t), spin, hand);
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = 'rgba(5,2,18,' + (0.48 - z * 0.013) + ')';
  g.beginPath();
  g.ellipse(1, 18, 18 - z * 0.25, 6 - z * 0.09, 0, 0, 2 * PI);
  g.fill();
  g.translate(0, -z);
  g.scale(12.6, 12.6);
  g.lineJoin = 'round';
  for (const { val, n, u, v } of visible) {
    g.save();
    g.transform(u[0], u[1], v[0], v[1], n[0], n[1]);
    const bright = n[1] < -0.24;
    const dark = n[0] > 0.2;
    g.fillStyle = bright ? '#ffdf99' : dark ? '#99614c' : '#c18758';
    g.strokeStyle = '#2c142b';
    g.lineWidth = 0.12;
    g.beginPath();
    g.roundRect(-1, -1, 2, 2, 0.14);
    g.fill();
    g.stroke();
    g.fillStyle = bright ? '#fff5d5' : dark ? '#cf9980' : '#efd09f';
    g.beginPath();
    g.roundRect(-0.91, -0.91, 1.82, 1.82, 0.15);
    g.fill();
    g.lineWidth = 0.046;
    g.strokeStyle = bright ? '#fffef3' : '#ffdc91';
    g.stroke();
    for (const [px, py] of pips[val]) {
      const r = val === 1 ? 0.295 : 0.168;
      g.fillStyle = '#fff4cd';
      g.beginPath();
      g.arc(px * 0.54, py * 0.54 + 0.04, r + 0.025, 0, PI * 2);
      g.fill();
      g.fillStyle = val === 1 ? '#b62732' : '#271632';
      g.beginPath();
      g.arc(px * 0.54, py * 0.54, r, 0, PI * 2);
      g.fill();
      g.fillStyle = '#ffffff59';
      g.fillRect(px * 0.54 - 0.07, py * 0.54 - 0.09, 0.085, 0.06);
    }
    g.restore();
  }
  g.restore();
}

export function paintTray(g, x, y, s, active, hover, time) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  const ring = (w, h, cy, c) => {
    g.beginPath();
    for (let j = 0; j < 12; j++) {
      const a = (PI * (j + 0.5)) / 6;
      g.lineTo(Math.round(w * Math.cos(a)), cy + Math.round(h * Math.sin(a)));
    }
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  if (active || hover) {
    g.shadowColor = hover ? '#ffda79' : '#6ffbd3';
    g.shadowBlur = 8 + 5 * Math.sin(time * 4);
    ring(85, 46, 1, hover ? '#fff1a2' : '#78efc3');
    g.shadowBlur = 0;
  }
  ring(83, 44, 5, '#0c0817');
  ring(82, 43, 4, '#553044');
  ring(82, 43, 0, '#1f1226');
  ring(80, 42, -1, '#ffc867');
  ring(78, 40, -1, '#91523c');
  ring(74, 37, -1, '#f9ad53');
  ring(72, 35, -1, '#241427');
  ring(70, 33, 1, '#321c4e');
  ring(65, 30, 2, '#45265e');
  ring(63, 29, 2, '#301d4a');
  for (const dx of [-72, 72]) {
    g.save();
    g.translate(dx, 0);
    g.rotate(PI / 4);
    g.fillStyle = '#24162e';
    g.fillRect(-6, -6, 12, 12);
    g.fillStyle = '#ffd776';
    g.fillRect(-5, -5, 10, 10);
    g.fillStyle = '#629bdb';
    g.fillRect(-3, -3, 6, 6);
    g.fillStyle = '#b5ffff';
    g.fillRect(-3, -3, 3, 3);
    g.restore();
  }
  g.restore();
}

export function flight(d) {
  if (d.fly < 0) return 0;
  if (d.fly >= d.holdUntil) return 1 - ease((d.fly - d.holdUntil) / RETURN);
  return 1 - (1 - clamp(d.fly / 0.42)) ** 3;
}
