// AURA // SONIC — Mode 1: Aurora Nebula (星云液光)
// Domain-warped FBM liquid nebula clouds, chromatic aurora silk ribbons,
// beat shockwave refraction ring, twinkling starfield synced to highs.

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uEnergy;
uniform float uSubBass;
uniform float uBass;
uniform float uLowMid;
uniform float uMid;
uniform float uHighMid;
uniform float uHigh;
uniform float uPeak;
uniform float uCentroid;
uniform float uStereoBalance;
uniform float uBeatPulse;
uniform float uReactivity;
uniform float uBloom;
uniform float uTrails;
uniform float uQuality;
uniform float uIdle;

uniform vec3 uBg;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
uniform vec3 uHighlight;
uniform sampler2D uAudioTex;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  int oct = uQuality < 0.25 ? 3 : 4;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    v += a * noise(p);
    p = ROT * p * 2.04 + vec2(13.7, -9.2);
    a *= 0.5;
  }
  return v;
}

float fbmLight(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = ROT * p * 2.02 + vec2(7.3, 11.1);
    a *= 0.48;
  }
  return v;
}

float starLayer(vec2 uv, float scale, float seed, float twinkleAmp) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale) + seed;
  float h = hash21(id);
  float present = step(0.86, h);
  if (present < 0.5) return 0.0;

  vec2 offs = (vec2(hash21(id + 1.3), hash21(id + 7.9)) - 0.5) * 0.65;
  vec2 p = gv - offs;
  float d = length(p);
  float size = mix(0.015, 0.048, fract(h * 19.7));
  float core = smoothstep(size, 0.0, d);
  float crossFlare = exp(-abs(p.x) * 48.0) * exp(-abs(p.y) * 9.0)
                   + exp(-abs(p.y) * 48.0) * exp(-abs(p.x) * 9.0);
  float tw = 0.62 + 0.38 * sin(uTime * (1.8 + fract(h * 31.3) * 3.2) + h * 40.0);
  float spark = mix(1.0, 1.0 + twinkleAmp * 1.4, fract(h * 47.1));
  return (core * core + crossFlare * 0.16 * smoothstep(0.94, 0.995, h)) * tw * spark;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  vec2 rawUv = vUv;

  float react = uReactivity;
  float bassHit = (uSubBass * 0.65 + uBass * 0.35) * react;
  float midFlow = (uLowMid * 0.4 + uMid * 0.6) * react;
  float highSpark = (uHighMid * 0.45 + uHigh * 0.55) * react;
  float beat = uBeatPulse * react;

  float dist = length(uv);

  // Subtle beat shockwave refraction bending UVs radially
  float waveRadius = mix(0.18, 1.25, 1.0 - pow(max(0.0, clamp(uBeatPulse, 0.0, 1.0)), 0.65));
  float wbT = (dist - waveRadius) * 10.5;
  float waveBand = exp(-(wbT * wbT)) * beat;
  vec2 dir = dist > 0.0001 ? uv / dist : vec2(0.0);
  vec2 p = uv - dir * waveBand * 0.045;

  // Gentle camera drift biased by stereo balance
  p.x -= uStereoBalance * 0.07 * react;
  float breath = 1.0 - bassHit * 0.075;
  p *= breath;

  // Spectrum radial modulation (silky smooth hardware linear interp)
  float specPos = clamp(dist * 0.85, 0.02, 0.96);
  float specVal = texture(uAudioTex, vec2(specPos, 0.25)).r * react;

  // Slow swirling base coordinate for domain-warped nebula
  float t = uTime * 0.13;
  float ca = cos(t * 0.35 + sin(t * 0.7) * 0.2);
  float sa = sin(t * 0.35 + sin(t * 0.7) * 0.2);
  vec2 np = mat2(ca, -sa, sa, ca) * (p * 1.65);

  vec2 q = vec2(
    fbmLight(np + vec2(t * 0.9, -t * 0.5)),
    fbmLight(np + vec2(-t * 0.65, t * 0.8) + vec2(4.2, -1.7))
  );
  float warpAmp = 0.85 + bassHit * 0.48 + midFlow * 0.25;
  vec2 r = vec2(
    fbm(np + warpAmp * q + vec2(1.7, 9.2) + t * 0.35),
    fbm(np + warpAmp * q + vec2(8.3, 2.8) - t * 0.28)
  );
  float f = fbm(np + warpAmp * r * 1.05 + specVal * 0.16);

  // Build deep gallery background with soft nebula luminosity
  vec3 col = uBg * (0.85 + 0.35 * (1.0 - smoothstep(0.0, 1.35, dist)));
  float nebMask = smoothstep(0.18, 0.92, f);
  float nebCore = smoothstep(0.42, 0.98, f);

  vec3 nebColor = mix(uSecondary, uPrimary, smoothstep(0.2, 0.85, q.x * 0.8 + r.y * 0.4));
  nebColor = mix(nebColor, uAccent, smoothstep(0.45, 0.95, r.x));
  float nebIntensity = (0.36 + bassHit * 0.42 + uEnergy * 0.25 * react) * (0.55 + uBloom * 0.5);
  col += nebColor * nebMask * nebIntensity * 0.78;
  col += uHighlight * pow(max(0.0, nebCore), 2.2) * (0.14 + uCentroid * 0.18 * react + beat * 0.18);

  // Chromatic flowing aurora silk ribbons
  vec2 ap = uv;
  float ribbonTotal = 0.0;
  vec3 ribbonCol = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float phase = uTime * (0.28 + fi * 0.09) + fi * 2.15;
    float wave = sin(ap.x * (2.0 + fi * 0.55) + phase + q.y * 2.2) * (0.18 + midFlow * 0.11)
               + cos(ap.x * (1.15 - fi * 0.15) - phase * 0.7) * 0.10;
    float yOff = (fi - 1.0) * 0.24;
    float specWave = (texture(uAudioTex, vec2(clamp(rawUv.x * 0.9 + 0.05, 0.02, 0.98), 0.75)).r - 0.5) * 0.14 * react;
    float dy = ap.y - (wave + yOff + specWave * (1.0 - fi * 0.25));

    // Chromatic offset silk curtain
    float w = 0.055 + uBloom * 0.035 + bassHit * 0.03;
    float gBand = exp(-abs(dy) / w);
    float rBand = exp(-abs(dy - 0.014) / (w * 0.92));
    float bBand = exp(-abs(dy + 0.014) / (w * 1.08));

    // Upward soft curtain fade
    float curtain = smoothstep(-0.32, 0.02, dy) * smoothstep(0.55, -0.06, dy);
    vec3 tint = i == 0 ? uPrimary : (i == 1 ? uSecondary : uAccent);
    float shimmer = 0.65 + 0.35 * sin(ap.x * 5.0 - uTime * 1.1 + fi * 1.7 + r.x * 3.0);

    vec3 ribbon = vec3(rBand, gBand, bBand) * tint * (0.34 + curtain * 0.72) * shimmer;
    ribbonCol += ribbon * (0.22 + midFlow * 0.26 + uEnergy * 0.16 * react);
    ribbonTotal += gBand;
  }
  col += ribbonCol * (0.55 + uBloom * 0.45);

  // Luminous central breathing core halo
  float coreSize = 0.18 + bassHit * 0.13 + beat * 0.08;
  float coreGlow = exp(-dist * dist / (coreSize * coreSize));
  float irT = (dist - (0.22 + bassHit * 0.08 + beat * 0.05)) * 18.0;
  float innerRing = exp(-(irT * irT));
  col += mix(uPrimary, uHighlight, 0.45) * coreGlow * (0.16 + bassHit * 0.22 + beat * 0.20) * (0.6 + uBloom * 0.5);
  col += mix(uAccent, uHighlight, 0.6) * innerRing * (0.10 + uPeak * 0.22 * react) * (0.5 + uBloom * 0.5);

  // Crisp beat shockwave chromatic halo
  if (waveBand > 0.002) {
    float wrT = (dist - (waveRadius + 0.012)) * 11.5;
    float wb2T = (dist - (waveRadius - 0.012)) * 11.5;
    float wR = exp(-(wrT * wrT)) * beat;
    float wB = exp(-(wb2T * wb2T)) * beat;
    vec3 shock = uHighlight * waveBand * 0.42 + uPrimary * wR * 0.32 + uSecondary * wB * 0.32;
    col += shock * (0.6 + uBloom * 0.5) * smoothstep(1.3, 0.35, dist);
  }

  // Subtle waveform filament across center horizon
  float wf = (texture(uAudioTex, vec2(clamp(rawUv.x, 0.01, 0.99), 0.75)).r - 0.5) * 2.0;
  float wfLine = exp(-abs(uv.y - wf * 0.11 * react) * 85.0) * smoothstep(0.05, 0.35, rawUv.x) * smoothstep(0.95, 0.65, rawUv.x);
  col += uHighlight * wfLine * (0.04 + uEnergy * 0.24 * react) * (1.0 - uIdle * 0.55);

  // Two-layer crisp twinkling starfield synced to highMid / high
  vec2 sUv = uv + vec2(uTime * 0.006, -uTime * 0.004);
  float s1 = starLayer(sUv, 7.5, 3.1, highSpark);
  float s2 = starLayer(uv + vec2(-uTime * 0.011, uTime * 0.007), 14.0, 17.7, highSpark * 1.15);
  vec3 starCol = mix(uHighlight, uAccent, 0.25) * s1 * 0.75 + mix(uHighlight, uPrimary, 0.35) * s2 * 0.55;
  col += starCol * (0.42 + highSpark * 0.75);

  // Filmic tone mapping + gentle gallery vignette + anti-banding grain
  float vig = smoothstep(1.42, 0.32, dist * 0.95);
  col = mix(uBg * 0.55, col, mix(0.45, 1.0, vig));
  col *= 1.0 + uTrails * 0.06;
  col = aces(col * 1.12);

  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 197.0) - 0.5) * 0.018;
  col = clamp(col + grain, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;

export function createAuroraNebula() {
  let gl = null;
  let program = null;
  let uniforms = null;
  let vao = null;

  return {
    id: 'aurora',
    usesWebGL: true,
    usesOverlay2D: false,

    init(webgl, _ctx2d, helpers) {
      gl = webgl;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'AuroraNebula');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uEnergy', 'uSubBass', 'uBass', 'uLowMid', 'uMid',
        'uHighMid', 'uHigh', 'uPeak', 'uCentroid', 'uStereoBalance', 'uBeatPulse',
        'uReactivity', 'uBloom', 'uTrails', 'uQuality', 'uIdle',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex',
      ]);
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, qualityValue, isIdle, audioTex } = state;

      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1f(uniforms.uEnergy, f.energy);
      gl.uniform1f(uniforms.uSubBass, f.subBass);
      gl.uniform1f(uniforms.uBass, f.bass);
      gl.uniform1f(uniforms.uLowMid, f.lowMid);
      gl.uniform1f(uniforms.uMid, f.mid);
      gl.uniform1f(uniforms.uHighMid, f.highMid);
      gl.uniform1f(uniforms.uHigh, f.high);
      gl.uniform1f(uniforms.uPeak, f.peak);
      gl.uniform1f(uniforms.uCentroid, f.centroid);
      gl.uniform1f(uniforms.uStereoBalance, f.stereoBalance);
      gl.uniform1f(uniforms.uBeatPulse, f.beatPulse);
      gl.uniform1f(uniforms.uReactivity, params.reactivity);
      gl.uniform1f(uniforms.uBloom, params.bloom);
      gl.uniform1f(uniforms.uTrails, params.trails);
      gl.uniform1f(uniforms.uQuality, qualityValue);
      gl.uniform1f(uniforms.uIdle, isIdle ? 1.0 : 0.0);

      gl.uniform3fv(uniforms.uBg, palette.bg);
      gl.uniform3fv(uniforms.uPrimary, palette.primary);
      gl.uniform3fv(uniforms.uSecondary, palette.secondary);
      gl.uniform3fv(uniforms.uAccent, palette.accent);
      gl.uniform3fv(uniforms.uHighlight, palette.highlight);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, audioTex);
      gl.uniform1i(uniforms.uAudioTex, 0);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    dispose() {
      if (gl && program) {
        gl.deleteProgram(program);
      }
      program = null;
      uniforms = null;
      gl = null;
    },
  };
}
