// AURA // SONIC V2 — Architecture 3: Hyper Tunnel 3D (时空隧道)
// True 3D curved vortex tunnel morphing across all 8 formations with kick ring
// thickness surge, snare hex lightning arcs, hihat speed lines, & fxRiser warp!

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uFlyZ;
uniform float uYaw;
uniform float uPitch;
uniform float uFormationIdx;
uniform float uEnergy;
uniform float uSubBass;
uniform float uKickHit;
uniform float uSnareHit;
uniform float uHihatHit;
uniform float uGuitarKeys;
uniform float uFxRiser;
uniform float uEventFlash;
uniform float uReactivity;
uniform float uBloom;

uniform vec3 uBg;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
uniform vec3 uHighlight;
uniform sampler2D uAudioTex;

float hash21(vec2 p) {
  p = fract(p * vec2(173.3, 291.7));
  p += dot(p, p + 31.7);
  return fract(p.x * p.y);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float react = uReactivity;

  // Steering curve driven by orbit drag + organic vortex sway
  vec2 steer = vec2(sin(uYaw) * 0.42, sin(uPitch) * 0.34);
  vec2 p = uv - steer * 0.35;
  float r = length(p);
  float a = atan(p.y, p.x);

  // Morph tunnel cross-section across 8 formations
  float shapeMod = 1.0;
  float fi = uFormationIdx;
  if (fi > 1.5 && fi < 2.5) shapeMod = 1.0 + 0.14 * cos(a * 2.0 + uTime * 0.8);         // helix oval
  else if (fi > 2.5 && fi < 3.5) shapeMod = 1.0 + 0.12 * sin(a * 3.0 - uTime * 1.1);    // spiral trefoil
  else if (fi > 3.5 && fi < 4.5) shapeMod = max(0.75, cos(mod(a + 3.14159, 0.7854) - 0.3927)); // octagon columns
  else if (fi > 4.5 && fi < 5.5) shapeMod = max(0.7, max(abs(cos(a)), abs(sin(a))));    // matrix square
  else if (fi > 5.5 && fi < 6.5) shapeMod = 1.0 + 0.16 * abs(sin(a * 4.0));             // lotus petals
  else if (fi > 6.5) shapeMod = 1.0 + 0.10 * sin(a * 6.0 + uTime * 1.5);                // wave ripple

  float rr = max(0.035, r * shapeMod);
  float tunnelZ = (1.15 / rr) + uFlyZ + uFxRiser * 2.2;
  float twist = a + tunnelZ * (0.14 + uSubBass * 0.12 * react) + uYaw * 0.6;

  // Depth fog & bright warp core vanishing point
  float depthFade = smoothstep(0.03, 0.42, r);
  float vanish = exp(-r * (4.2 - uFxRiser * 1.6));

  // Audio-reactive tunnel ribs
  float ringPhase = fract(tunnelZ * 0.42);
  float ringW = 0.08 + uKickHit * 0.12 * react + uEventFlash * 0.08;
  float ringLine = exp(-abs(ringPhase - 0.5) / ringW);
  float ribStrands = pow(max(0.0, cos(twist * (fi > 4.5 && fi < 5.5 ? 4.0 : 6.0))), 8.0);
  float spec = texture(uAudioTex, vec2(clamp(abs(sin(twist * 1.5)), 0.02, 0.98), 0.25)).r;

  vec3 col = uBg * 0.72;
  vec3 wallTint = mix(uSecondary, uPrimary, 0.5 + 0.5 * sin(tunnelZ * 0.32));
  wallTint = mix(wallTint, uAccent, 0.25 + spec * 0.55 * react);

  col += wallTint * ringLine * (0.42 + uKickHit * 0.55 * react + uGuitarKeys * 0.28 * react) * depthFade * (0.65 + uBloom * 0.45);
  col += mix(uPrimary, uHighlight, 0.45) * ribStrands * (0.24 + uEnergy * 0.35 * react + uSnareHit * 0.42) * depthFade;

  // Crisp speed-line streaks on hihat & fxRiser
  float streakAng = floor((a + 3.14159) / 0.14);
  float sh = hash21(vec2(streakAng, floor(tunnelZ * 0.65)));
  float streak = smoothstep(0.86, 0.98, sh) * (0.35 + uHihatHit * 0.9 + uFxRiser * 1.1) * smoothstep(0.1, 0.55, r);
  col += uHighlight * streak * 0.38 * react;

  // Luminous distant vanishing core
  col += mix(uPrimary, uHighlight, 0.62) * vanish * (0.55 + uSubBass * 0.45 * react + uFxRiser * 0.65 + uEventFlash * 0.45) * (0.6 + uBloom * 0.45);

  // Subtle snare chromatic pulse
  if (uSnareHit > 0.05) {
    float sr = exp(-abs(r - (0.35 + (1.0 - uSnareHit) * 0.55)) * 18.0);
    col += mix(uAccent, uHighlight, 0.65) * sr * uSnareHit * 0.55 * react;
  }

  col = aces(col * (1.08 + uEventFlash * 0.16));
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 67.0) - 0.5) * 0.016;
  fragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
}
`;

function rgba(rgb, a) {
  return `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${a})`;
}

export function createCyberTunnel3D() {
  let gl = null;
  let ctx2d = null;
  let program = null;
  let uniforms = null;
  let vao = null;

  function renderOverlay(state) {
    if (!ctx2d) return;
    const { cssWidth, cssHeight, dpr, f, palette, params, camera, time, formationIdx, qualityValue } = state;
    const inst = f.instruments;
    const hits = f.instrumentHits;
    const react = params.reactivity;
    const cx = cssWidth * 0.5 + Math.sin(camera.yaw) * cssWidth * 0.08 + camera.shakeX;
    const cy = cssHeight * 0.5 + Math.sin(camera.pitch) * cssHeight * 0.07 + camera.shakeY;
    const unit = Math.min(cssWidth, cssHeight);

    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);
    ctx2d.globalCompositeOperation = 'lighter';

    // Crisp 3D-projected morphing geometric rings rushing past the camera
    const ringCount = qualityValue < 0.25 ? 8 : 12;
    const sides = formationIdx === 5 ? 4 : (formationIdx === 4 ? 8 : (formationIdx === 6 ? 12 : (formationIdx === 0 ? 24 : 6)));
    const spec = f.spectrum;

    for (let i = 0; i < ringCount; i++) {
      const zNorm = (i / ringCount + ((camera.flyZ * 0.14) % 1)) % 1;
      const z = 0.25 + (1 - zNorm) * 6.5;
      const scale = (unit * (0.72 + inst.fxRiser * 0.22)) / z;
      const rad = scale * (0.95 + hits.kick * 0.16 * react + (spec ? spec[i * 6] * 0.16 * react : 0));
      const rot = time * 0.28 + z * 0.22 + camera.yaw * 0.35;
      const alpha = Math.pow(zNorm, 1.35) * (0.28 + hits.kick * 0.32 + inst.guitarKeys * 0.22);

      ctx2d.strokeStyle = i % 2 === 0
        ? rgba(palette.primary, Math.min(0.85, alpha))
        : rgba(palette.accent, Math.min(0.75, alpha * 0.85));
      ctx2d.lineWidth = (1.1 + zNorm * 2.2) * (1 + hits.kick * 0.7);
      ctx2d.beginPath();
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2 + rot;
        let rr = rad;
        if (formationIdx === 6) rr *= (0.85 + 0.22 * Math.abs(Math.sin(a * 4)));
        else if (formationIdx === 7) rr *= (1 + 0.12 * Math.sin(a * 5 + time * 2));
        else if (formationIdx === 2) rr *= (1 + 0.16 * Math.cos(a * 2));
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (s === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.stroke();
    }

    // Snare hexagonal lightning arc flashes
    if (hits.snare > 0.32) {
      ctx2d.strokeStyle = rgba(palette.highlight, hits.snare * 0.75);
      ctx2d.lineWidth = 1.6;
      const rArc = unit * (0.24 + (1 - hits.snare) * 0.25);
      ctx2d.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + time * 3;
        const x0 = cx + Math.cos(a) * (rArc * 0.65);
        const y0 = cy + Math.sin(a) * (rArc * 0.65);
        const x1 = cx + Math.cos(a + 0.2) * rArc;
        const y1 = cy + Math.sin(a + 0.2) * rArc;
        ctx2d.moveTo(x0, y0);
        ctx2d.lineTo(x1, y1);
      }
      ctx2d.stroke();
    }

    ctx2d.restore();
  }

  return {
    id: 'cyberTunnel',
    usesWebGL: true,
    usesOverlay2D: true,

    init(webgl, overlay2d, helpers) {
      gl = webgl;
      ctx2d = overlay2d;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'CyberTunnel3D');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uFlyZ', 'uYaw', 'uPitch', 'uFormationIdx',
        'uEnergy', 'uSubBass', 'uKickHit', 'uSnareHit', 'uHihatHit',
        'uGuitarKeys', 'uFxRiser', 'uEventFlash', 'uReactivity', 'uBloom',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex',
      ]);
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, camera, formationIdx, audioTex, eventFlash } = state;
      const inst = f.instruments;
      const hits = f.instrumentHits;

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uniforms.uResolution, width, height);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1f(uniforms.uFlyZ, camera.flyZ);
      gl.uniform1f(uniforms.uYaw, camera.yaw);
      gl.uniform1f(uniforms.uPitch, camera.pitch);
      gl.uniform1f(uniforms.uFormationIdx, formationIdx);
      gl.uniform1f(uniforms.uEnergy, f.energy);
      gl.uniform1f(uniforms.uSubBass, inst.subBass);
      gl.uniform1f(uniforms.uKickHit, hits.kick);
      gl.uniform1f(uniforms.uSnareHit, hits.snare);
      gl.uniform1f(uniforms.uHihatHit, hits.hihat);
      gl.uniform1f(uniforms.uGuitarKeys, inst.guitarKeys);
      gl.uniform1f(uniforms.uFxRiser, inst.fxRiser);
      gl.uniform1f(uniforms.uEventFlash, eventFlash);
      gl.uniform1f(uniforms.uReactivity, params.reactivity);
      gl.uniform1f(uniforms.uBloom, params.bloom);

      gl.uniform3fv(uniforms.uBg, palette.bg);
      gl.uniform3fv(uniforms.uPrimary, palette.primary);
      gl.uniform3fv(uniforms.uSecondary, palette.secondary);
      gl.uniform3fv(uniforms.uAccent, palette.accent);
      gl.uniform3fv(uniforms.uHighlight, palette.highlight);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, audioTex);
      gl.uniform1i(uniforms.uAudioTex, 0);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      renderOverlay(state);
    },

    dispose() {
      if (gl && program) gl.deleteProgram(program);
      program = null;
      uniforms = null;
      gl = null;
      ctx2d = null;
    },
  };
}
