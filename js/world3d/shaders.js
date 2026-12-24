const LIGHTS = 16;
export const MAX_LIGHTS = LIGHTS;

const COMMON = `
uniform vec3 uSun, uSunC, uSky, uGround, uFogC, uEye;
uniform vec2 uFog;
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadow;
uniform float uTexel;
float shadowAt(vec3 w, vec3 n) {
  vec4 q = uShadow * vec4(w + n * 0.05 + uSun * 0.03, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  if (s.x <= 0.0 || s.y <= 0.0 || s.x >= 1.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
  s.z -= 0.0012;
  float r = 0.0;
  r += texture(uShadowMap, s + vec3(-0.7, -0.3, 0.0) * uTexel);
  r += texture(uShadowMap, s + vec3(0.3, -0.7, 0.0) * uTexel);
  r += texture(uShadowMap, s + vec3(0.7, 0.3, 0.0) * uTexel);
  r += texture(uShadowMap, s + vec3(-0.3, 0.7, 0.0) * uTexel);
  return r * 0.25;
}
vec3 haze(vec3 c, vec3 w) {
  float d = distance(w, uEye);
  float f = clamp((d - uFog.x) / uFog.y, 0.0, 0.82);
  f = max(f, smoothstep(-1.4, -6.5, w.y) * 0.92);
  return mix(c, uFogC, f);
}`;

const POINTS = `
uniform vec4 uLightP[${LIGHTS}];
uniform vec3 uLightC[${LIGHTS}];
vec3 points(vec3 w, vec3 n, float wrap) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 d = uLightP[i].xyz - w;
    float l = length(d);
    float a = max(0.0, 1.0 - l / max(0.001, uLightP[i].w));
    s += uLightC[i] * a * a * mix(max(0.0, dot(n, d / max(l, 0.001))), 1.0, wrap);
  }
  return s;
}`;

const MOVE = `
uniform float uTime;
vec3 animate(vec3 p, vec3 n, vec4 a, inout float glow) {
  int k = int(a.x * 255.0 + 0.5);
  float ph = a.y * 6.283, m = a.z;
  if (k == 1) { p.x += sin(uTime * 1.5 + ph + p.z) * 0.07 * m; p.z += cos(uTime * 1.2 + ph) * 0.045 * m; }
  else if (k == 2) {
    float s = sign(n.x + n.z * 1.7);
    p += n * s * sin(uTime * 5.0 - m * 5.5 + p.x) * 0.1 * m;
    p.y += sin(uTime * 3.5 - m * 4.0) * 0.04 * m;
  } else if (k == 3) p.y += sin(uTime * 2.0 + ph) * 0.16 * m;
  else if (k == 4) {
    float f = sin(uTime * 13.0 + ph) * 0.5 + sin(uTime * 23.0 + ph * 2.0) * 0.5;
    p.x += f * 0.05 * m; p.y += f * 0.07 * m; glow *= 0.86 + 0.14 * f;
  }
  return p;
}`;

export const SOLID_VS = `
in vec3 aPos; in vec3 aNormal; in vec4 aColor; in vec4 aAnim;
uniform mat4 uVP, uModel;
out vec3 vWorld, vNormal, vPoint; out vec4 vColor;
${MOVE}
${POINTS}
void main() {
  float glow = aColor.a;
  vec3 p = animate(aPos, aNormal, aAnim, glow);
  vec4 w = uModel * vec4(p, 1.0);
  vNormal = normalize(mat3(uModel) * aNormal);
  vWorld = w.xyz;
  vColor = vec4(pow(aColor.rgb, vec3(2.2)), glow);
  vPoint = points(w.xyz, vNormal, 0.35);
  gl_Position = uVP * w;
}`;
export const SOLID_FS = `
in vec3 vWorld, vNormal, vPoint; in vec4 vColor;
out vec4 o;
uniform vec4 uTint;
${COMMON}
void main() {
  vec3 n = normalize(vNormal);
  vec3 base = mix(vColor.rgb, uTint.rgb, uTint.a);
  float ndl = max(dot(n, uSun), 0.0);
  float sh = ndl > 0.0 ? shadowAt(vWorld, n) : 0.0;
  vec3 light = mix(uGround, uSky, n.y * 0.5 + 0.5) + uSunC * ndl * sh + vPoint;
  vec3 c = base * light;
  c = mix(c, base * 3.4, vColor.a);
  o = vec4(haze(c, vWorld), 1.0);
}`;

export const DEPTH_VS = `
in vec3 aPos; in vec3 aNormal; in vec4 aColor; in vec4 aAnim;
uniform mat4 uVP, uModel;
${MOVE}
void main() {
  float g = 1.0;
  gl_Position = uVP * uModel * vec4(animate(aPos, aNormal, aAnim, g), 1.0);
}`;
export const DEPTH_FS = `void main() {}`;

// aPos = corner; aNormal.xy = uv; aColor = tint rgb + amount; aAnim = glow, alpha
export const SPRITE_VS = `
in vec3 aPos; in vec3 aNormal; in vec4 aColor; in vec4 aAnim;
uniform mat4 uVP;
out vec3 vWorld, vPoint; out vec2 vUv; out vec4 vTint; out vec2 vFx;
${POINTS}
void main() {
  vWorld = aPos;
  vUv = aNormal.xy;
  vTint = aColor;
  vFx = aAnim.xy;
  vPoint = points(aPos, vec3(0.0, 1.0, 0.0), 0.8);
  gl_Position = uVP * vec4(aPos, 1.0);
}`;
export const SPRITE_FS = `
in vec3 vWorld, vPoint; in vec2 vUv; in vec4 vTint; in vec2 vFx;
out vec4 o;
uniform sampler2D uAtlas;
${COMMON}
vec4 crisp(vec2 uv) {
  // sharp art pixels when enlarged, mipmapped when small
  vec2 s = vec2(textureSize(uAtlas, 0)), p = uv * s, w = fwidth(p), seam = floor(p + 0.5);
  vec2 q = seam + clamp((p - seam) / max(w, 1e-5), -0.5, 0.5);
  return textureGrad(uAtlas, max(w.x, w.y) > 1.0 ? uv : q / s, dFdx(uv), dFdy(uv));
}
void main() {
  vec4 t = crisp(vUv);
  if (t.a < 0.55) discard;
  if (vFx.y > 0.5 && mod(floor(gl_FragCoord.x * 0.5) + floor(gl_FragCoord.y * 0.5), 2.0) < 1.0) discard; // see-through
  vec3 base = pow(t.rgb / t.a, vec3(2.2));
  float sh = shadowAt(vWorld + uSun * 0.9, vec3(0.0));
  vec3 light = mix(uGround, uSky, 0.72) * 1.12 + uSunC * 0.52 * mix(0.35, 1.0, sh) + vPoint * 0.8;
  vec3 c = base * mix(light, vec3(2.2), vFx.x);
  c = mix(c, pow(vTint.rgb, vec3(2.2)) * 2.0, vTint.a);
  o = vec4(haze(c, vWorld), 1.0);
}`;
export const SPRITE_DEPTH_VS = `
in vec3 aPos; in vec3 aNormal; in vec4 aColor; in vec4 aAnim;
uniform mat4 uVP;
out vec2 vUv;
void main() { vUv = aNormal.xy; gl_Position = uVP * vec4(aPos, 1.0); }`;
export const SPRITE_DEPTH_FS = `
in vec2 vUv;
uniform sampler2D uAtlas;
void main() { if (texture(uAtlas, vUv).a < 0.5) discard; }`;

// soft or square additive quads: particles, beams, halos
export const PUFF_VS = `
in vec3 aPos; in vec3 aNormal; in vec4 aColor; in vec4 aAnim;
uniform mat4 uVP;
out vec2 vUv; out vec4 vC; out vec2 vK;
void main() { vUv = aNormal.xy; vC = aColor; vK = aAnim.xy; gl_Position = uVP * vec4(aPos, 1.0); }`;
export const PUFF_FS = `
in vec2 vUv; in vec4 vC; in vec2 vK;
out vec4 o;
void main() {
  // vK.x: 0 square, .5 soft disc, 1 vertical beam; vK.y: 0 = additive, 1 = covering
  float a = vC.a;
  if (vK.x > 0.75) a *= (1.0 - vUv.y) * smoothstep(1.0, 0.0, abs(vUv.x * 2.0 - 1.0));
  else if (vK.x > 0.25) { float d = length(vUv * 2.0 - 1.0); a *= smoothstep(1.0, 0.0, d); a *= a; }
  vec3 c = pow(vC.rgb, vec3(2.2)) * mix(2.2, 1.0, vK.y);
  o = vec4(c * a, a * vK.y);
}`;

export const WATER_VS = `
in vec3 aPos; in vec3 aNormal; in vec4 aColor; in vec4 aAnim;
uniform mat4 uVP;
out vec3 vWorld;
void main() { vWorld = aPos; gl_Position = uVP * vec4(aPos, 1.0); }`;
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;
export const WATER_FS = `
in vec3 vWorld;
out vec4 o;
uniform sampler2D uShore;
uniform float uTime, uSpan;
uniform vec3 uDeep, uShallow;
${COMMON}
${NOISE}
void main() {
  vec2 uv = vWorld.xz / uSpan + 0.5;
  float d = texture(uShore, uv).r;
  if (d < 0.02) discard;
  vec2 p = floor(vWorld.xz * 9.0) / 9.0;
  float w = vnoise(p * 1.5 + vec2(uTime * 0.35, uTime * 0.22)) * 0.6 + vnoise(p * 3.4 - vec2(uTime * 0.42, -uTime * 0.3)) * 0.4;
  vec3 c = mix(uShallow, uDeep, smoothstep(0.05, 0.62, d));
  c *= 0.82 + 0.4 * step(0.52, w);
  float foam = step(d + w * 0.12 + sin(uTime * 1.4 + p.x + p.y) * 0.02, 0.2);
  c = mix(c, vec3(0.75, 0.92, 1.0), foam * 0.6);
  float sh = shadowAt(vWorld, vec3(0.0, 1.0, 0.0));
  c *= uSky * 0.9 + uSunC * 0.5 * sh;
  c += uSunC * 0.55 * step(0.8, w) * sh;
  float centre = length(vWorld.xz);
  c += vec3(1.0, 0.3, 0.07) * exp(-max(0.0, centre - 4.4) * 0.8) * (0.25 + 0.5 * step(0.55, w));
  o = vec4(haze(c, vWorld), 1.0);
}`;

export const FULL_VS = `
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.9999, 1.0); }`;
export const SKY_FS = `
in vec2 vUv;
out vec4 o;
uniform vec3 uRight, uUp, uFwd, uEye, uTop, uLow, uCloudA, uCloudB, uMoonC;
uniform vec2 uTan, uLens;
uniform float uTime, uStars;
${NOISE}
float fbm(vec2 p) { return vnoise(p) * 0.5 + vnoise(p * 2.1 + 7.3) * 0.28 + vnoise(p * 4.3 + 1.7) * 0.15 + vnoise(p * 8.9) * 0.07; }
void main() {
  vec2 s = (vUv * 2.0 - 1.0 + uLens) * uTan;
  vec3 r = normalize(uFwd + uRight * s.x + uUp * s.y);
  vec3 c = mix(uLow, uTop, smoothstep(-0.05, 0.55, r.y));
  if (r.y > -0.02) {
    vec2 q = floor(vec2(atan(r.x, r.z) * 150.0, r.y * 170.0));
    float h = hash(q);
    c += uStars * step(0.9965, h) * (0.5 + 0.5 * sin(uTime * 2.0 + h * 900.0));
    vec3 m = normalize(vec3(-0.55, 0.27, -0.78));
    float dm = dot(r, m);
    c += uMoonC * (smoothstep(0.9962, 0.9968, dm) * 1.4 + pow(max(dm, 0.0), 90.0) * 0.45);
  }
  if (r.y < 0.0) {
    float t = (-8.0 - uEye.y) / r.y;
    vec2 p = uEye.xz + r.xz * t;
    float far = smoothstep(150.0, 30.0, t);
    p = floor(p * 2.2) / 2.2;
    float n = fbm(p * 0.11 + vec2(uTime * 0.018, uTime * 0.007));
    float e = fbm(p * 0.11 + vec2(uTime * 0.018, uTime * 0.007) + vec2(0.09, -0.11));
    float k = floor(smoothstep(0.34, 0.68, n) * 6.0) / 6.0;
    vec3 cl = mix(uCloudA, uCloudB, clamp(k * 0.75 + (n - e) * 2.4, 0.0, 1.0));
    c = mix(uLow, cl, far);
  }
  o = vec4(c, 1.0);
}`;

export const DOWN_FS = `
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uPx;
uniform float uFirst;
void main() {
  vec3 c = texture(uTex, vUv + uPx * vec2(-0.5, -0.5)).rgb + texture(uTex, vUv + uPx * vec2(0.5, -0.5)).rgb
         + texture(uTex, vUv + uPx * vec2(-0.5, 0.5)).rgb + texture(uTex, vUv + uPx * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.9, 3.4, l); c = min(c, vec3(5.0)); }
  o = vec4(c, 1.0);
}`;
export const UP_FS = `
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uPx;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 4.0;
  c += (texture(uTex, vUv + uPx * vec2(1, 0)).rgb + texture(uTex, vUv - uPx * vec2(1, 0)).rgb + texture(uTex, vUv + uPx * vec2(0, 1)).rgb + texture(uTex, vUv - uPx * vec2(0, 1)).rgb) * 2.0;
  c += texture(uTex, vUv + uPx).rgb + texture(uTex, vUv - uPx).rgb + texture(uTex, vUv + uPx * vec2(1, -1)).rgb + texture(uTex, vUv + uPx * vec2(-1, 1)).rgb;
  o = vec4(c / 16.0, 1.0);
}`;
export const FINAL_FS = `
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex, uBloom;
uniform vec2 uPx, uFocus;
uniform float uBlur, uDim;
uniform vec3 uGrade;
void main() {
  // tilt-shift: the miniature look, sharp around the active hero
  float d = clamp((abs(vUv.y - uFocus.x) - uFocus.y) * 2.6, 0.0, 1.0) * uBlur;
  vec3 c = texture(uTex, vUv).rgb;
  if (d > 0.02) {
    vec2 r = uPx * d * 3.4;
    c += texture(uTex, vUv + r * vec2(1.0, 0.2)).rgb + texture(uTex, vUv + r * vec2(-0.2, 1.0)).rgb + texture(uTex, vUv + r * vec2(-1.0, -0.2)).rgb + texture(uTex, vUv + r * vec2(0.2, -1.0)).rgb;
    c += texture(uTex, vUv + r * vec2(0.6, 0.6)).rgb + texture(uTex, vUv + r * vec2(-0.6, 0.6)).rgb + texture(uTex, vUv + r * vec2(-0.6, -0.6)).rgb + texture(uTex, vUv + r * vec2(0.6, -0.6)).rgb;
    c /= 9.0;
  }
  c += texture(uBloom, vUv).rgb * 0.34;
  c *= uGrade * 0.62;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = max(mix(vec3(l), c, 1.16), 0.0);
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.62;
  o = vec4(pow(c, vec3(1.0 / 2.2)) * uDim, 1.0);
}`;
