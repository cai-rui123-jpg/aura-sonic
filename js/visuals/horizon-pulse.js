// AURA // SONIC — Mode 4: Horizon Pulse (赛博波峰)
// Atmospheric perspective sound-mountain valley, undulating luminous silk wave
// ribbons fading into misty twilight horizon, glowing reflected orb & crisp crest.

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
uniform float uQuality;

uniform vec3 uBg;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
uniform vec3 uHighlight;
uniform sampler2D uAudioTex;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 41.3);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float ridgeHeight(float x, float layer, float react, float time) {
  // Audio frequency bin smoothly mapped symmetrically outward from center valley
  float sx = clamp(abs(x) * 0.52 + layer * 0.06, 0.02, 0.96);
  float spec = texture(uAudioTex, vec2(sx, 0.25)).r;
  float wave = (texture(uAudioTex, vec2(clamp(x * 0.35 + 0.5, 0.02, 0.98), 0.75)).r - 0.5) * 2.0;

  // Natural valley dip in the center framing the sun orb
  float valley = smoothstep(0.10, 0.95, abs(x));
  float n1 = noise(vec2(x * (1.8 + layer * 0.25) + layer * 3.7, time * 0.28 + layer * 1.4));
  float n2 = sin(x * (3.2 + layer * 0.45) - time * (0.45 + layer * 0.07) + layer * 2.1) * 0.5 + 0.5;

  float base = (0.04 + n1 * 0.14 + n2 * 0.06) * (0.35 + valley * 0.95);
  float audioLift = spec * (0.14 + valley * 0.18) * react + wave * 0.018 * react;
  return base + audioLift;
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 aspectUv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float react = uReactivity;
  float bassHit = (uSubBass * 0.65 + uBass * 0.35) * react;
  float beat = uBeatPulse * react;
  float highSpark = (uHighMid * 0.4 + uHigh * 0.6) * react;

  float horizonY = 0.055;
  vec2 uv = aspectUv;
  uv.x -= uStereoBalance * 0.035 * react;

  // --- Twilight Atmospheric Sky ---
  float skyT = clamp((uv.y - horizonY) / 0.65, 0.0, 1.0);
  vec3 horizonGlow = mix(uSecondary, uPrimary, 0.52 + uCentroid * 0.22);
  vec3 skyCol = mix(horizonGlow * 0.48, uBg * 0.95, pow(skyT, 0.68));
  skyCol += uAccent * exp(-abs(uv.y - horizonY) * 7.5) * (0.28 + bassHit * 0.24 + beat * 0.18) * (0.65 + uBloom * 0.4);

  // Subtle high-altitude silk cirrus clouds
  if (uv.y > horizonY - 0.02) {
    float cy = (uv.y - horizonY) * 7.5;
    float cx = uv.x * 1.3 + uTime * 0.045;
    float cl = noise(vec2(cx * 1.5, cy * 0.65)) * 0.6 + noise(vec2(cx * 3.1 - 1.7, cy * 1.3)) * 0.4;
    float cloudMask = smoothstep(0.45, 0.85, cl) * smoothstep(0.02, 0.28, uv.y - horizonY) * smoothstep(0.72, 0.18, uv.y - horizonY);
    skyCol += mix(uSecondary, uPrimary, 0.55) * cloudMask * (0.14 + (uLowMid * 0.08 + uMid * 0.12) * react);

    // Distant twilight stars in upper sky
    vec2 sg = uv * 18.0;
    vec2 sid = floor(sg);
    float sh = hash21(sid + 9.2);
    if (sh > 0.92) {
      vec2 sp = fract(sg) - 0.5 - (vec2(hash21(sid + 2.1), hash21(sid + 5.4)) - 0.5) * 0.6;
      float sd = exp(-length(sp) * 28.0);
      float stw = 0.55 + 0.45 * sin(uTime * 2.3 + sh * 37.0);
      skyCol += uHighlight * sd * stw * smoothstep(0.08, 0.48, uv.y - horizonY) * (0.35 + highSpark * 0.65);
    }
  }

  vec3 col = skyCol;

  // --- Celestial Acoustic Orb / Sun ---
  vec2 orbCenter = vec2(0.0, horizonY + 0.155 + bassHit * 0.015);
  float orbDist = length(uv - orbCenter);
  float orbRad = 0.145 + bassHit * 0.036 + beat * 0.024;
  float orbMask = smoothstep(orbRad + 0.006, orbRad - 0.006, orbDist);

  // Soft vertical silk louver striations across the lower half of the orb
  float louverY = (uv.y - (orbCenter.y - orbRad)) / (orbRad * 2.0);
  float cut = 1.0 - smoothstep(0.0, 0.18, abs(fract(uv.y * 26.0 - uTime * 0.18) - 0.5)) * smoothstep(0.58, 0.05, louverY) * 0.72;
  vec3 orbGrad = mix(uAccent, uHighlight, clamp(louverY * 1.15, 0.0, 1.0));
  orbGrad = mix(uPrimary, orbGrad, clamp(0.45 + louverY * 0.55, 0.0, 1.0));
  col = mix(col, orbGrad * (0.95 + beat * 0.35), orbMask * cut * smoothstep(horizonY - 0.01, horizonY + 0.03, uv.y));

  // Atmospheric orb halo
  float orbHalo = exp(-max(orbDist - orbRad * 0.85, 0.0) * 6.0);
  col += mix(uPrimary, uAccent, 0.4) * orbHalo * (0.32 + bassHit * 0.30 + beat * 0.22) * (0.55 + uBloom * 0.55);

  // Delicate concentric orbital acoustic ring around orb
  float orbRingR = orbRad + 0.055 + uMid * 0.028 * react + beat * 0.03;
  float orbRing = exp(-abs(orbDist - orbRingR) * 140.0) * smoothstep(horizonY, horizonY + 0.04, uv.y);
  col += uHighlight * orbRing * (0.18 + uMid * 0.25 * react);

  // --- Crisp Frequency Horizon Crest ---
  float hSpec = texture(uAudioTex, vec2(clamp(abs(uv.x) * 0.65, 0.02, 0.96), 0.25)).r;
  float crestY = horizonY + hSpec * 0.075 * react * smoothstep(1.25, 0.05, abs(uv.x));
  float crestLine = exp(-abs(uv.y - crestY) * 125.0);
  float crestGlow = exp(-abs(uv.y - crestY) * 26.0);
  col += uHighlight * crestLine * (0.45 + uPeak * 0.45 * react);
  col += mix(uPrimary, uAccent, 0.5) * crestGlow * (0.18 + bassHit * 0.22) * (0.6 + uBloom * 0.4);

  // --- Atmospheric Perspective Sound-Mountain Ridges ---
  float waterY = -0.145;
  int layers = uQuality < 0.25 ? 6 : 8;
  float flowScroll = uTime * 0.42;

  for (int i = 0; i < 8; i++) {
    if (i >= layers) break;
    float depth = float(i) / float(max(layers - 1, 1)); // 0 = farthest, 1 = nearest
    float scrollLayer = fract(depth - flowScroll * 0.08 + 10.0);
    // Keep stable ordered back-to-front baseline for clean occlusion
    float z = mix(0.08, 1.0, depth);
    float baseY = mix(horizonY - 0.015, waterY, pow(depth, 1.25));
    float scaleX = mix(1.45, 0.62, depth);
    float h = ridgeHeight(uv.x * scaleX, float(i) + scrollLayer * 0.01, react, uTime) * mix(0.45, 1.15, depth);
    float ry = baseY + h * (0.78 + bassHit * 0.22);

    float below = smoothstep(ry + 0.004, ry - 0.004, uv.y);
    float rim = exp(-abs(uv.y - ry) * mix(160.0, 88.0, depth));
    float softRim = exp(-abs(uv.y - ry) * mix(28.0, 16.0, depth));

    // Aerial perspective fill: distant ridges dissolve softly into horizon haze
    vec3 ridgeBase = mix(mix(uSecondary, uPrimary, 0.35) * 0.38, uBg * 0.62, pow(depth, 0.85));
    vec3 rimCol = mix(uAccent, uPrimary, depth);
    rimCol = mix(rimCol, uHighlight, 0.32 + beat * 0.25);

    col = mix(col, ridgeBase, below * (0.58 + depth * 0.38));
    float rimEnergy = (0.30 + uEnergy * 0.35 * react + bassHit * 0.22);
    col += rimCol * (rim * 0.82 + softRim * 0.16 * (0.5 + uBloom * 0.5)) * rimEnergy * (0.45 + 0.55 * z);
  }

  // --- Mirror Water / Obsidian Reflection Below waterY ---
  if (uv.y < waterY + 0.01) {
    float wy = waterY - uv.y;
    float waterMask = smoothstep(waterY + 0.01, waterY - 0.012, uv.y);

    // Subtle animated horizontal ripple distortion synced to waveform
    float rippleWave = sin(wy * 95.0 - uTime * 2.8) * 0.007 * (0.4 + bassHit * 0.8)
                     + (texture(uAudioTex, vec2(clamp(wy * 1.4, 0.02, 0.96), 0.75)).r - 0.5) * 0.016 * react;
    vec2 ruv = vec2(uv.x + rippleWave, waterY + wy * 1.05);

    // Reflected orb glow pillar
    float rx = abs(ruv.x);
    float pillarWidth = 0.08 + wy * 0.45 + bassHit * 0.05;
    float pRatio = rx / pillarWidth;
    float sunReflect = exp(-(pRatio * pRatio)) * exp(-wy * 2.2);
    float shimmerLines = 0.55 + 0.45 * sin(wy * 180.0 - uTime * 3.6 + noise(vec2(ruv.x * 12.0, wy * 40.0)) * 4.0);

    vec3 waterCol = mix(uBg * 0.55, uSecondary * 0.22, exp(-wy * 4.0));
    waterCol += mix(uPrimary, uHighlight, 0.42) * sunReflect * shimmerLines * (0.52 + bassHit * 0.38 + beat * 0.28) * (0.65 + uBloom * 0.4);

    // Reflected crisp horizon silk line right along shore
    float shore = exp(-wy * 75.0);
    waterCol += mix(uPrimary, uHighlight, 0.5) * shore * (0.35 + uMid * 0.3 * react);

    // Reflected faint mountain tint
    float mRef = exp(-abs(ruv.x) * 1.2) * exp(-wy * 4.5);
    waterCol += uAccent * mRef * (0.10 + uEnergy * 0.14 * react);

    // Subtle side wave silk ribbon dancing on foreground water
    float fgWave = (texture(uAudioTex, vec2(clamp(vUv.x, 0.02, 0.98), 0.75)).r - 0.5) * 2.0;
    float fgLine = exp(-abs(wy - 0.095 - fgWave * 0.04 * react) * 95.0) * smoothstep(0.02, 0.2, vUv.x) * smoothstep(0.98, 0.8, vUv.x);
    waterCol += uHighlight * fgLine * (0.08 + uEnergy * 0.28 * react);

    col = mix(col, waterCol, waterMask);
  }

  // Vignette, ACES tonemap, subtle anti-banding grain
  float vig = smoothstep(1.5, 0.35, length(aspectUv * vec2(0.85, 1.0)));
  col = mix(uBg * 0.5, col, mix(0.42, 1.0, vig));
  col = aces(col * 1.08);
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 131.0) - 0.5) * 0.016;
  col = clamp(col + grain, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;

export function createHorizonPulse() {
  let gl = null;
  let program = null;
  let uniforms = null;
  let vao = null;

  return {
    id: 'horizon',
    usesWebGL: true,
    usesOverlay2D: false,

    init(webgl, _ctx2d, helpers) {
      gl = webgl;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'HorizonPulse');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uEnergy', 'uSubBass', 'uBass', 'uLowMid', 'uMid',
        'uHighMid', 'uHigh', 'uPeak', 'uCentroid', 'uStereoBalance', 'uBeatPulse',
        'uReactivity', 'uBloom', 'uQuality',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex',
      ]);
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, qualityValue, audioTex } = state;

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
      gl.uniform1f(uniforms.uQuality, qualityValue);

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
