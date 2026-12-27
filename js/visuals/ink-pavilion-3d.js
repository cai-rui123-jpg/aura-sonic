// AURA // SONIC V2 — Architecture 5: Ink Pavilion 3D (水墨云阁)
// Oriental floating ink-wash mountain sanctuary with parallax depth, Flow
// ui-ink-texture.png marbling sky/river blend, liquid gold ripples on kicks,
// golden kintsugi lightning on snares, and 3D rising sky lanterns on vocal/keys.

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uYaw;
uniform float uPitch;
uniform float uEnergy;
uniform float uSubBass;
uniform float uKickHit;
uniform float uSnareHit;
uniform float uVocal;
uniform float uSynthPad;
uniform float uEventFlash;
uniform float uReactivity;
uniform float uBloom;
uniform float uFlowBlend;
uniform float uHasInkTex;
uniform float uQuality;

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
  float v = 0.0, a = 0.5;
  int oct = uQuality < 0.25 ? 3 : 4;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    v += a * noise(p);
    p = M * p * 2.04 + vec2(7.1, -5.3);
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
  float panX = uYaw * 0.45;
  float horizonY = 0.02 - uPitch * 0.18;

  // Base rice-paper twilight sky with subtle ink marbling
  vec2 skyCoord = vec2(uv.x * 1.4 + panX * 0.4, uv.y * 1.6);
  vec2 q = vec2(fbm(skyCoord + uTime * 0.04), fbm(skyCoord + vec2(4.2, -1.7) - uTime * 0.03));
  float mist = fbm(skyCoord + q * 0.9);
  vec3 col = mix(uSecondary * (0.36 + uSynthPad * 0.2 * react), uBg * 0.85, clamp((uv.y - horizonY) * 1.8, 0.0, 1.0));

  // Blend optional Flow-generated ink & gold leaf marbling texture into the sky
  if (uHasInkTex > 0.5 && uFlowBlend > 0.01) {
    vec2 tuv = vec2(vUv.x + panX * 0.08 + (q.x - 0.5) * 0.045, vUv.y + (q.y - 0.5) * 0.035);
    vec3 flow = texture(uInkTex, tuv).rgb;
    float lum = dot(flow, vec3(0.299, 0.587, 0.114));
    vec3 graded = mix(col, flow * (0.65 + uPrimary * 0.42), smoothstep(0.12, 0.85, lum));
    col = mix(col, graded, clamp(uFlowBlend * 0.72, 0.0, 0.85));
  }

  // Luminous golden moon halo floating above mountain sanctuary
  vec2 moonPos = vec2(-panX * 0.16, horizonY + 0.28);
  float md = length(uv - moonPos);
  float mDisc = smoothstep(0.125, 0.118, md);
  float mHalo = exp(-md * 5.2);
  col = mix(col, mix(uPrimary, uHighlight, 0.72), mDisc * (0.85 + uVocal * 0.25));
  col += mix(uPrimary, uAccent, 0.45) * mHalo * (0.28 + uSynthPad * 0.26 * react + uEventFlash * 0.24) * (0.6 + uBloom * 0.45);

  // 5 Parallax 3D Ink-Wash Mountain Peaks with glowing golden ridges (kintsugi!)
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float depth = fi / 4.0;
    float sx = uv.x * (1.2 + depth * 0.85) + panX * (0.18 + depth * 0.55) + fi * 2.13;
    float spec = texture(uAudioTex, vec2(clamp(abs(sin(sx * 0.45)), 0.02, 0.96), 0.25)).r;
    float ridge = noise(vec2(sx * 1.4, fi * 3.1)) * 0.24 + noise(vec2(sx * 3.2, fi * 1.7)) * 0.09;
    float peakY = mix(horizonY + 0.18, horizonY - 0.14, depth) + (ridge - 0.08) * (0.85 + spec * 0.35 * react);

    float mask = smoothstep(peakY + 0.006, peakY - 0.006, uv.y);
    float rim = exp(-abs(uv.y - peakY) * mix(110.0, 62.0, depth));
    float mistLayer = exp(-max(0.0, peakY - uv.y) * 9.0) * (1.0 - depth * 0.5);

    vec3 inkCol = mix(uSecondary * 0.34, uBg * 0.55, depth);
    col = mix(col, inkCol, mask * (0.68 + depth * 0.28));
    // Soft ink-wash silk mist between mountain ranges
    col += mix(uSecondary, uPrimary, 0.42) * mistLayer * (0.10 + uSynthPad * 0.16 * react);
    // Molten golden kintsugi contour along mountain crests
    col += mix(uPrimary, uHighlight, 0.45 + uSnareHit * 0.45) * rim * (0.28 + uEnergy * 0.32 * react + uSnareHit * 0.55) * (0.55 + uBloom * 0.45);
  }

  // Liquid Gold Mirror River below horizon with kick shockwave ripples
  float riverY = horizonY - 0.14;
  if (uv.y < riverY + 0.02) {
    float wy = max(0.0, riverY - uv.y);
    float wMask = smoothstep(riverY + 0.02, riverY - 0.015, uv.y);
    float ripplePhase = wy * 42.0 - uTime * 2.5;
    float ripple = sin(ripplePhase + noise(vec2(uv.x * 8.0 + panX, wy * 25.0)) * 3.0) * 0.5 + 0.5;
    float kr = (wy - fract(uTime * 0.45) * 0.48) * 14.0;
    float kickBand = exp(-(kr * kr)) * uKickHit * react;

    float moonRef = exp(-abs(uv.x - moonPos.x) * (5.5 - wy * 3.0)) * exp(-wy * 2.8);
    vec3 river = uBg * 0.62;
    river += mix(uPrimary, uHighlight, 0.48) * moonRef * (0.55 + ripple * 0.35 + uSubBass * 0.28 * react);
    river += mix(uPrimary, uHighlight, 0.65) * kickBand * (0.55 + uBloom * 0.45);
    col = mix(col, river, wMask);
  }

  // Gold-leaf ambient veins across snare flash
  if (uSnareHit > 0.06) {
    float crack = 1.0 - abs(mist - 0.5) * 20.0;
    col += mix(uPrimary, uHighlight, 0.7) * max(0.0, crack) * uSnareHit * 0.45 * react;
  }

  float vig = smoothstep(1.5, 0.32, length(uv));
  col = mix(uBg * 0.45, col, mix(0.45, 1.0, vig));
  col = aces(col * (1.1 + uEventFlash * 0.14));
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 89.0) - 0.5) * 0.018;
  fragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
}
`;

function rgba(rgb, a) {
  return `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${a})`;
}

export function createInkPavilion3D() {
  let gl = null;
  let ctx2d = null;
  let program = null;
  let uniforms = null;
  let vao = null;
  const lanterns = [];

  function initLanterns() {
    lanterns.length = 0;
    for (let i = 0; i < 28; i++) {
      lanterns.push({
        x: (Math.random() - 0.5) * 2.2,
        y: (Math.random() - 0.5) * 1.4,
        z: 0.4 + Math.random() * 2.4,
        speed: 0.08 + Math.random() * 0.14,
        phase: Math.random() * Math.PI * 2,
        size: 0.7 + Math.random() * 0.9,
      });
    }
  }

  function renderOverlay(state) {
    if (!ctx2d) return;
    if (!lanterns.length) initLanterns();
    const { cssWidth, cssHeight, dpr, f, palette, params, camera, time, dt, formationIdx, qualityValue } = state;
    const inst = f.instruments;
    const hits = f.instrumentHits;
    const react = params.reactivity;
    const count = qualityValue < 0.25 ? 16 : lanterns.length;

    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);
    ctx2d.globalCompositeOperation = 'lighter';

    // Rising glowing sky lanterns reacting gently to vocal & guitarKeys
    const lift = 1 + (inst.vocal * 0.9 + inst.guitarKeys * 0.7) * react;
    for (let i = 0; i < count; i++) {
      const l = lanterns[i];
      l.y += l.speed * dt * lift * 0.55;
      if (l.y > 0.78) l.y = -0.68;

      const formBias = formationIdx === 6
        ? Math.sin((i / count) * Math.PI * 8 + time * 0.4) * 0.18
        : 0;
      const sx = cssWidth * (0.5 + ((l.x + camera.yaw * 0.28 + Math.sin(time * 0.4 + l.phase) * 0.05) * 0.48) / (0.65 + l.z * 0.35));
      const sy = cssHeight * (0.5 - ((l.y + formBias + camera.pitch * 0.22) * 0.52) / (0.65 + l.z * 0.28));
      const r = (5.5 * l.size / (0.55 + l.z * 0.55)) * (1 + inst.vocal * 0.35 * react + hits.kick * 0.22);

      // Soft warm halo
      const g = ctx2d.createRadialGradient(sx, sy, 0, sx, sy, r * 3.4);
      g.addColorStop(0, rgba(palette.highlight, 0.78 + inst.guitarKeys * 0.2));
      g.addColorStop(0.28, rgba(palette.primary, 0.42 + inst.vocal * 0.25));
      g.addColorStop(1, rgba(palette.primary, 0));
      ctx2d.fillStyle = g;
      ctx2d.beginPath();
      ctx2d.arc(sx, sy, r * 3.4, 0, Math.PI * 2);
      ctx2d.fill();
    }

    ctx2d.restore();
  }

  return {
    id: 'inkPavilion',
    usesWebGL: true,
    usesOverlay2D: true,

    init(webgl, overlay2d, helpers) {
      gl = webgl;
      ctx2d = overlay2d;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'InkPavilion3D');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uYaw', 'uPitch', 'uEnergy', 'uSubBass',
        'uKickHit', 'uSnareHit', 'uVocal', 'uSynthPad', 'uEventFlash',
        'uReactivity', 'uBloom', 'uFlowBlend', 'uHasInkTex', 'uQuality',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex', 'uInkTex',
      ]);
      initLanterns();
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, camera, qualityValue, audioTex, inkTex, hasInkTex, eventFlash } = state;
      const inst = f.instruments;
      const hits = f.instrumentHits;

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1f(uniforms.uYaw, camera.yaw);
      gl.uniform1f(uniforms.uPitch, camera.pitch);
      gl.uniform1f(uniforms.uEnergy, f.energy);
      gl.uniform1f(uniforms.uSubBass, inst.subBass);
      gl.uniform1f(uniforms.uKickHit, hits.kick);
      gl.uniform1f(uniforms.uSnareHit, hits.snare);
      gl.uniform1f(uniforms.uVocal, inst.vocal);
      gl.uniform1f(uniforms.uSynthPad, inst.synthPad);
      gl.uniform1f(uniforms.uEventFlash, eventFlash);
      gl.uniform1f(uniforms.uReactivity, params.reactivity);
      gl.uniform1f(uniforms.uBloom, params.bloom);
      gl.uniform1f(uniforms.uFlowBlend, params.flowBlend);
      gl.uniform1f(uniforms.uHasInkTex, hasInkTex ? 1.0 : 0.0);
      gl.uniform1f(uniforms.uQuality, qualityValue);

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
      renderOverlay(state);
    },

    dispose() {
      if (gl && program) gl.deleteProgram(program);
      program = null;
      uniforms = null;
      gl = null;
      ctx2d = null;
      lanterns.length = 0;
    },
  };
}
