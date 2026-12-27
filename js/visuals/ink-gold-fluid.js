// AURA // SONIC — Mode 3: Ink & Gold Fluid (流体墨韵)
// Oriental wet-ink diffusion & liquid gold leaf marbling (湿拓金箔).
// Seamlessly blends optional Flow-generated ink marbling texture (uInkTex, uFlowBlend)
// with procedural turbulent ink veins and golden splash ripples on drum peaks/kicks.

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
uniform float uFlowBlend;
uniform float uHasInkTex;

uniform vec4 uRipples[4]; // xy: uv (-0.5..0.5 aspect-corrected), z: age (sec), w: strength

uniform vec3 uBg;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
uniform vec3 uHighlight;
uniform sampler2D uAudioTex;
uniform sampler2D uInkTex;

float hash21(vec2 p) {
  p = fract(p * vec2(211.7, 389.3));
  p += dot(p, p + 27.19);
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

const mat2 M = mat2(0.82, -0.57, 0.57, 0.82);

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  int oct = uQuality < 0.25 ? 3 : 4;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    v += a * noise(p);
    p = M * p * 2.05 + vec2(9.1, -6.4);
    a *= 0.5;
  }
  return v;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float react = uReactivity;
  float bassHit = (uSubBass * 0.65 + uBass * 0.35) * react;
  float midFlow = (uLowMid * 0.4 + uMid * 0.6) * react;
  float highSpark = (uHighMid * 0.4 + uHigh * 0.6) * react;
  float beat = uBeatPulse * react;

  // Calculate golden splash ripples triggered on kicks/beats
  float rippleDisp = 0.0;
  float rippleGold = 0.0;
  vec2 rippleDirSum = vec2(0.0);

  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    if (rp.w > 0.005 && rp.z < 3.4) {
      vec2 dVec = uv - rp.xy;
      float d = length(dVec);
      float radius = 0.04 + rp.z * 0.36;
      float decay = exp(-rp.z * 1.15) * rp.w;
      float rT = (d - radius) * 8.5;
      float cT = (d - radius) * 16.0;
      float wave = sin((d - radius) * 34.0) * exp(-(rT * rT)) * decay;
      float crest = exp(-(cT * cT)) * decay;
      rippleDisp += wave * 0.022;
      rippleGold += crest;
      if (d > 0.001) {
        rippleDirSum += (dVec / d) * wave * 0.03;
      }
    }
  }

  // Fluid marbling coordinate drift
  float t = uTime * 0.095;
  vec2 p = uv * 1.9 + rippleDirSum;
  p.x -= uStereoBalance * 0.06 * react;

  // Two-stage curl-like domain warp evoking Suminagashi / wet sumi ink
  vec2 q = vec2(
    fbm(p + vec2(t * 0.85, -t * 0.42)),
    fbm(p + vec2(-t * 0.55, t * 0.72) + vec2(5.2, 1.3))
  );
  float swirl = 1.1 + bassHit * 0.55 + midFlow * 0.35;
  vec2 r = vec2(
    fbm(p + swirl * q + vec2(1.7, 9.2) + t * 0.32),
    fbm(p + swirl * q + vec2(8.3, 2.8) - t * 0.25)
  );
  float field = fbm(p + swirl * r * 1.18);

  // Subtle paper-fiber grain & pooling capillary ink edges
  float paperTex = noise(gl_FragCoord.xy * 0.065) * 0.5 + noise(gl_FragCoord.xy * 0.19) * 0.5;
  float inkPool = smoothstep(0.24, 0.78, field);
  float edgeT = (field - 0.50) * 14.0;
  float inkEdge = exp(-(edgeT * edgeT)); // dark wet-edge capillary ring

  // Molten gold leaf veins along narrow ridge contours (kintsugi marbling!)
  float ridgeA = 1.0 - abs(field - 0.51) * 18.0;
  float ridgeB = 1.0 - abs(q.x - r.y) * 12.0;
  float goldVein = clamp(pow(max(0.0, ridgeA), 3.6) * 1.2 + pow(max(0.0, ridgeB), 5.2) * 0.9, 0.0, 1.5);

  // Modulate gold glow smoothly with spectrum across the marble field
  float spec = texture(uAudioTex, vec2(clamp(abs(q.x - 0.2) * 0.95, 0.02, 0.98), 0.25)).r;
  float sheen = 0.62 + 0.38 * sin((r.x * 7.0 + r.y * 5.0) - uTime * 0.85 + uCentroid * 3.0);

  // Deep obsidian-jade ink substrate blended with secondary indigo tint
  vec3 deepInk = mix(uBg * 0.82, uSecondary * 0.42, inkPool * 0.85);
  deepInk *= (0.94 + paperTex * 0.12);
  // Darkened capillary ink outline for tactile rice-paper feel
  deepInk = mix(deepInk, uBg * 0.28, inkEdge * 0.65);

  // Rich liquid gold palette tint (respects selected palette!)
  vec3 goldBase = mix(uAccent, uPrimary, 0.58 + 0.25 * sin(field * 6.0));
  vec3 goldSpec = mix(goldBase, uHighlight, 0.52 + sheen * 0.36);

  vec3 procCol = deepInk;
  float veinAmp = (0.48 + uEnergy * 0.28 * react + midFlow * 0.45 + spec * 0.38 * react + beat * 0.26) * (0.65 + uBloom * 0.45);
  procCol += goldSpec * goldVein * veinAmp;

  // Soft misty bloom pool in center tied to subBass
  float corePool = exp(-dot(uv, uv) * (2.6 - bassHit * 0.7));
  procCol += mix(uPrimary, uSecondary, 0.5) * corePool * (0.08 + bassHit * 0.18 + beat * 0.14);

  // Optional Flow-generated ink marbling artwork seamlessly warped & blended
  vec3 col = procCol;
  if (uHasInkTex > 0.5 && uFlowBlend > 0.005) {
    vec2 texUv = vUv + (q - 0.5) * (0.06 + bassHit * 0.045) + rippleDirSum * 0.9;
    texUv += vec2(sin(uTime * 0.05) * 0.02, cos(uTime * 0.04) * 0.02);
    vec3 flowSample = texture(uInkTex, texUv).rgb;
    // Gently grade Flow texture toward active palette luminance & preserve its crisp ink veins
    float lum = dot(flowSample, vec3(0.299, 0.587, 0.114));
    vec3 gradedFlow = mix(uBg * 0.7 + flowSample * 0.55, flowSample * (0.9 + goldSpec * 0.45), smoothstep(0.18, 0.78, lum));
    // Boost gold veins in the artwork on musical energy
    float flowGold = smoothstep(0.45, 0.92, lum);
    gradedFlow += goldSpec * flowGold * (0.18 + spec * 0.35 * react + beat * 0.25) * (0.55 + uBloom * 0.45);
    col = mix(procCol, mix(gradedFlow, procCol, 0.28), clamp(uFlowBlend, 0.0, 1.0));
  }

  // Overlay expanding golden splash ripples from beats/kicks
  col += mix(uPrimary, uHighlight, 0.55) * rippleGold * (0.48 + uPeak * 0.35 * react) * (0.65 + uBloom * 0.45);

  // Tiny drifting gold-leaf flecks glittering with highs
  vec2 fg = uv * 13.0 + vec2(t * 1.4, -t * 0.9);
  vec2 fid = floor(fg);
  float fh = hash21(fid + 4.3);
  if (fh > 0.90) {
    vec2 fp = fract(fg) - 0.5 - (vec2(hash21(fid + 1.1), hash21(fid + 7.7)) - 0.5) * 0.65;
    float fd = exp(-length(fp) * 24.0);
    float tw = 0.45 + 0.55 * sin(uTime * 2.8 + fh * 39.0);
    col += uHighlight * fd * tw * (0.28 + highSpark * 0.95);
  }

  // Gallery vignette + ACES filmic tonemap + fine paper grain
  float vig = smoothstep(1.48, 0.34, length(uv));
  col = mix(uBg * 0.48, col, mix(0.48, 1.0, vig));
  col = aces(col * 1.14);
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 73.0) - 0.5) * 0.020;
  col = clamp(col + grain, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;

export function createInkGoldFluid() {
  let gl = null;
  let program = null;
  let uniforms = null;
  let vao = null;
  let rippleCursor = 0;
  let lastBeat = false;
  let lastSpawnTime = -10;
  const ripples = [
    { x: 0, y: 0, birth: -10, strength: 0 },
    { x: 0, y: 0, birth: -10, strength: 0 },
    { x: 0, y: 0, birth: -10, strength: 0 },
    { x: 0, y: 0, birth: -10, strength: 0 },
  ];
  const rippleFlat = new Float32Array(16);

  function spawnRipple(time, strength, stereoBalance) {
    const r = ripples[rippleCursor % 4];
    rippleCursor++;
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * 0.28;
    r.x = Math.cos(angle) * rad + stereoBalance * 0.14;
    r.y = Math.sin(angle) * rad * 0.72;
    r.birth = time;
    r.strength = Math.max(0.25, Math.min(1.2, strength));
    lastSpawnTime = time;
  }

  return {
    id: 'ink',
    usesWebGL: true,
    usesOverlay2D: false,

    init(webgl, _ctx2d, helpers) {
      gl = webgl;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'InkGoldFluid');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uEnergy', 'uSubBass', 'uBass', 'uLowMid', 'uMid',
        'uHighMid', 'uHigh', 'uPeak', 'uCentroid', 'uStereoBalance', 'uBeatPulse',
        'uReactivity', 'uBloom', 'uQuality', 'uFlowBlend', 'uHasInkTex', 'uRipples',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex', 'uInkTex',
      ]);
      // Gentle opening ripple so the first frame already feels alive
      spawnRipple(0, 0.5, 0);
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, qualityValue, audioTex, inkTex, hasInkTex, isIdle } = state;

      // Spawn golden ink ripples on beats/kicks (or gently in idle mode)
      const isBeatEdge = f.beat && !lastBeat;
      lastBeat = !!f.beat;
      if (isBeatEdge && (time - lastSpawnTime > 0.28)) {
        spawnRipple(time, 0.55 + f.bass * 0.55, f.stereoBalance);
      } else if (isIdle && (time - lastSpawnTime > 3.6)) {
        spawnRipple(time, 0.42, Math.sin(time * 0.3) * 0.4);
      }

      for (let i = 0; i < 4; i++) {
        const rp = ripples[i];
        rippleFlat[i * 4 + 0] = rp.x;
        rippleFlat[i * 4 + 1] = rp.y;
        rippleFlat[i * 4 + 2] = Math.max(0, time - rp.birth);
        rippleFlat[i * 4 + 3] = rp.strength;
      }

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
      gl.uniform1f(uniforms.uFlowBlend, params.flowBlend);
      gl.uniform1f(uniforms.uHasInkTex, hasInkTex ? 1.0 : 0.0);
      gl.uniform4fv(uniforms.uRipples, rippleFlat);

      gl.uniform3fv(uniforms.uBg, palette.bg);
      gl.uniform3fv(uniforms.uPrimary, palette.primary);
      gl.uniform3fv(uniforms.uSecondary, palette.secondary);
      gl.uniform3fv(uniforms.uAccent, palette.accent);
      gl.uniform3fv(uniforms.uHighlight, palette.highlight);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, audioTex);
      gl.uniform1i(uniforms.uAudioTex, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, inkTex);
      gl.uniform1i(uniforms.uInkTex, 1);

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
