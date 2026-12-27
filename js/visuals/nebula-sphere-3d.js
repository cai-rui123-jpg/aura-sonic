// AURA // SONIC V2 — Architecture 2: Nebula Sphere 3D (星核球穹)
// Panoramic 3D volumetric WebGL2 cosmic nebula sky dome + Canvas2D 3D orbital
// instrument constellation featuring 8 distinct satellite nodes tethered to core.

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
uniform float uVocal;
uniform float uSynthPad;
uniform float uHihat;
uniform float uFxRiser;
uniform float uKickHit;
uniform float uEventFlash;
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
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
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

const mat2 ROT = mat2(0.80, -0.60, 0.60, 0.80);

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  int oct = uQuality < 0.25 ? 3 : 4;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    v += a * noise(p);
    p = ROT * p * 2.03 + vec2(11.3, -7.1);
    a *= 0.5;
  }
  return v;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

mat3 camRot(float yaw, float pitch) {
  float cy = cos(yaw), sy = sin(yaw);
  float cp = cos(pitch), sp = sin(pitch);
  return mat3(
    cy, 0.0, sy,
    sy * sp, cp, -cy * sp,
    -sy * cp, sp, cy * cp
  );
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float react = uReactivity;
  float dist = length(uv);
  float focal = mix(1.2, 0.72, clamp(uFxRiser * 0.7, 0.0, 1.0));

  vec3 rd = normalize(camRot(-uYaw, -uPitch) * vec3(uv, focal));
  // Spherical sky dome coordinates -> true 360° panoramic wrap!
  vec2 sky = vec2(atan(rd.z, rd.x) * 0.45, asin(clamp(rd.y, -0.999, 0.999)) * 0.85);
  float t = uTime * 0.08;

  vec2 q = vec2(fbm(sky * 2.2 + vec2(t, -t * 0.6)), fbm(sky * 2.2 + vec2(-t * 0.5, t * 0.7) + 4.1));
  float neb = fbm(sky * 2.6 + (0.85 + uSynthPad * 0.55 * react) * q + vec2(t * 0.35, 0.0));
  float band = exp(-rd.y * rd.y * 5.0);

  vec3 col = uBg * 0.88;
  vec3 nebTint = mix(uSecondary, uPrimary, smoothstep(0.2, 0.82, q.x));
  nebTint = mix(nebTint, uAccent, smoothstep(0.45, 0.95, q.y));
  col += nebTint * smoothstep(0.22, 0.88, neb) * (0.28 + band * 0.45) * (0.45 + uSynthPad * 0.55 * react + uEnergy * 0.25 * react) * (0.6 + uBloom * 0.45);

  // Pulsing central 3D acoustic star core (subBass + vocal)
  float spec = texture(uAudioTex, vec2(clamp(dist * 0.7, 0.02, 0.96), 0.25)).r;
  float coreRad = 0.16 + uSubBass * 0.11 * react + uKickHit * 0.07;
  float coreGlow = exp(-(dist * dist) / (coreRad * coreRad * 1.35));
  float innerHot = exp(-(dist * dist) / (coreRad * coreRad * 0.18));
  col += mix(uPrimary, uAccent, uVocal * 0.55) * coreGlow * (0.34 + uSubBass * 0.32 * react + uVocal * 0.24 * react) * (0.6 + uBloom * 0.5);
  col += uHighlight * innerHot * (0.42 + uKickHit * 0.45 + uEventFlash * 0.35);

  // Kick shockwave halo
  float wr = mix(0.18, 1.1, 1.0 - max(0.0, uKickHit));
  float wt = (dist - wr) * 11.0;
  col += mix(uPrimary, uHighlight, 0.55) * exp(-(wt * wt)) * uKickHit * 0.38 * react;

  // FX Riser radial warp streaks
  if (uFxRiser > 0.05) {
    float ang = atan(uv.y, uv.x);
    float rays = pow(max(0.0, sin(ang * 24.0 + uTime * 2.5)), 8.0);
    float mask = smoothstep(0.15, 0.85, dist);
    col += mix(uAccent, uHighlight, 0.5) * rays * mask * uFxRiser * 0.36 * react;
  }

  // Crisp twinkling panoramic starfield driven by hihat
  vec2 sg = sky * 18.0;
  vec2 sid = floor(sg);
  float sh = hash21(sid + 3.7);
  if (sh > 0.88) {
    vec2 sp = fract(sg) - 0.5;
    float sd = exp(-length(sp) * 20.0);
    float tw = 0.55 + 0.45 * sin(uTime * 2.4 + sh * 41.0);
    col += uHighlight * sd * tw * (0.34 + uHihat * 0.95 * react);
  }

  // Subtle spectrum corona whisper
  float cLine = exp(-abs(dist - (0.26 + spec * 0.12 * react + uSubBass * 0.04)) * 65.0);
  col += mix(uPrimary, uHighlight, 0.4) * cLine * (0.18 + uEnergy * 0.25 * react);

  float vig = smoothstep(1.5, 0.3, dist);
  col = mix(uBg * 0.5, col, mix(0.48, 1.0, vig));
  col = aces(col * (1.08 + uEventFlash * 0.15));
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 113.0) - 0.5) * 0.015;
  fragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
}
`;

const INST_KEYS = ['kick', 'subBass', 'snare', 'hihat', 'vocal', 'guitarKeys', 'synthPad', 'fxRiser'];
const INST_LABELS = ['KICK', 'SUB', 'SNARE', 'HAT', 'VOCAL', 'KEYS', 'PAD', 'FX'];

function rgba(rgb, a) {
  return `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${a})`;
}

function project(x, y, z, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal) {
  const x1 = x * cyaw - z * syaw;
  const z1 = x * syaw + z * cyaw;
  const y2 = y * cpitch - z1 * spitch;
  const z2 = y * spitch + z1 * cpitch + camDist;
  if (z2 < 0.2) return null;
  const scale = focal / z2;
  return { sx: cx + x1 * scale, sy: cy - y2 * scale, z: z2, s: scale };
}

export function createNebulaSphere3D() {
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
    const cx = cssWidth * 0.5 + camera.shakeX;
    const cy = cssHeight * 0.5 + camera.shakeY;
    const unit = Math.min(cssWidth, cssHeight);
    const focal = unit * (0.95 - inst.fxRiser * 0.2);
    const camDist = 4.5 / Math.max(0.55, camera.zoom);
    const cyaw = Math.cos(camera.yaw), syaw = Math.sin(camera.yaw);
    const cpitch = Math.cos(camera.pitch), spitch = Math.sin(camera.pitch);

    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);
    ctx2d.globalCompositeOperation = 'lighter';

    // 1. Subtle 3D wireframe latitude/longitude formation shell
    const shellPts = qualityValue < 0.25 ? 48 : 72;
    const baseR = 1.65 + inst.synthPad * 0.28 * react + hits.kick * 0.14;
    ctx2d.strokeStyle = rgba(palette.primary, 0.16 + inst.synthPad * 0.22 * react);
    ctx2d.lineWidth = 1.0;
    const nodes = [];
    for (let i = 0; i < shellPts; i++) {
      const t = i / shellPts;
      const a = t * Math.PI * 2 + time * 0.14;
      let x = 0, y = 0, z = 0;
      if (formationIdx === 1) { // torus
        const u = a * 2;
        const v = t * Math.PI * 10 + time * 0.4;
        const R = baseR * 0.92, r = 0.42;
        x = (R + r * Math.cos(v)) * Math.cos(u);
        y = r * Math.sin(v);
        z = (R + r * Math.cos(v)) * Math.sin(u);
      } else if (formationIdx === 2) { // helix
        x = Math.cos(a * 3) * baseR * 0.65;
        y = (t - 0.5) * 2.6;
        z = Math.sin(a * 3) * baseR * 0.65;
      } else if (formationIdx === 3) { // spiral
        const sr = 0.35 + t * baseR * 1.15;
        x = Math.cos(a * 3.5) * sr;
        y = Math.sin(t * 10 + time) * 0.22;
        z = Math.sin(a * 3.5) * sr;
      } else if (formationIdx === 4) { // columns
        x = Math.cos(a) * baseR;
        y = (i % 2 === 0 ? -0.9 : 0.9) * (0.65 + inst.guitarKeys * 0.45);
        z = Math.sin(a) * baseR;
      } else if (formationIdx === 5) { // matrix cube
        x = ((i % 5) - 2) * 0.68;
        y = ((Math.floor(i / 5) % 3) - 1) * 0.72;
        z = (Math.floor(i / 15) - 2) * 0.68;
      } else if (formationIdx === 6) { // lotus
        const petal = Math.abs(Math.sin(a * 4));
        const lr = baseR * (0.55 + petal * 0.65);
        x = Math.cos(a) * lr;
        y = Math.sin(a * 4) * 0.48;
        z = Math.sin(a) * lr;
      } else if (formationIdx === 7) { // waves
        x = Math.cos(a) * baseR;
        y = Math.sin(x * 2.1 + time * 1.2) * 0.52;
        z = Math.sin(a) * baseR;
      } else { // sphere
        const phi = Math.acos(1 - 2 * ((i + 0.5) / shellPts));
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + time * 0.1;
        x = Math.sin(phi) * Math.cos(theta) * baseR;
        y = Math.cos(phi) * baseR;
        z = Math.sin(phi) * Math.sin(theta) * baseR;
      }
      const p = project(x, y, z, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
      if (p) nodes.push(p);
    }

    ctx2d.beginPath();
    for (let i = 0; i < nodes.length - 1; i++) {
      ctx2d.moveTo(nodes[i].sx, nodes[i].sy);
      ctx2d.lineTo(nodes[i + 1].sx, nodes[i + 1].sy);
    }
    ctx2d.stroke();

    // 2. Three angled orbital rings
    for (let r = 0; r < 3; r++) {
      const rr = baseR * (0.85 + r * 0.24);
      const tiltX = (r - 1) * 0.58 + time * 0.08 * (r % 2 === 0 ? 1 : -1);
      ctx2d.strokeStyle = rgba(r === 0 ? palette.primary : (r === 1 ? palette.secondary : palette.accent), 0.22 + inst.vocal * 0.25);
      ctx2d.lineWidth = r === 0 ? 1.4 : 1.0;
      ctx2d.beginPath();
      let started = false;
      for (let s = 0; s <= 48; s++) {
        const a = (s / 48) * Math.PI * 2;
        const ox = Math.cos(a) * rr;
        const oy = Math.sin(a) * rr * Math.sin(tiltX);
        const oz = Math.sin(a) * rr * Math.cos(tiltX);
        const p = project(ox, oy, oz, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
        if (!p) continue;
        if (!started) { ctx2d.moveTo(p.sx, p.sy); started = true; }
        else ctx2d.lineTo(p.sx, p.sy);
      }
      ctx2d.stroke();
    }

    // 3. 8 Orbiting 3D Instrument Satellite Nodes with energy tethers
    const center = project(0, 0, 0, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
    const sats = [];
    for (let i = 0; i < 8; i++) {
      const key = INST_KEYS[i];
      const val = Math.min(1, (inst[key] || 0) * react);
      const orbitR = 1.38 + (i % 3) * 0.42 + val * 0.28;
      const a = (i / 8) * Math.PI * 2 + time * (0.22 + (i % 2) * 0.08);
      const elev = Math.sin(a * 2 + i) * 0.72;
      const p = project(Math.cos(a) * orbitR, elev, Math.sin(a) * orbitR, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
      if (p) sats.push({ p, val, idx: i, label: INST_LABELS[i] });
    }
    sats.sort((a, b) => b.p.z - a.p.z);

    for (let i = 0; i < sats.length; i++) {
      const s = sats[i];
      const tint = s.idx % 3 === 0 ? palette.primary : (s.idx % 3 === 1 ? palette.accent : palette.highlight);
      // Energy tether from core to satellite
      if (center) {
        ctx2d.strokeStyle = rgba(tint, 0.14 + s.val * 0.56);
        ctx2d.lineWidth = 0.8 + s.val * 2.2;
        ctx2d.beginPath();
        ctx2d.moveTo(center.sx, center.sy);
        ctx2d.lineTo(s.p.sx, s.p.sy);
        ctx2d.stroke();
      }
      // Halo + crisp core dot
      const rad = Math.max(3, s.p.s * (0.042 + s.val * 0.068));
      ctx2d.fillStyle = rgba(tint, 0.22 + s.val * 0.35);
      ctx2d.beginPath();
      ctx2d.arc(s.p.sx, s.p.sy, rad * 2.3, 0, Math.PI * 2);
      ctx2d.fill();

      ctx2d.fillStyle = rgba(palette.highlight, 0.6 + s.val * 0.4);
      ctx2d.beginPath();
      ctx2d.arc(s.p.sx, s.p.sy, rad * 0.75, 0, Math.PI * 2);
      ctx2d.fill();

      // Tiny crisp telemetry micro-label
      if (qualityValue > 0.1 && s.p.z < 6.8) {
        ctx2d.fillStyle = rgba(palette.highlight, 0.28 + s.val * 0.52);
        ctx2d.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx2d.fillText(s.label, s.p.sx + rad * 1.4 + 3, s.p.sy + 3);
      }
    }

    ctx2d.restore();
  }

  return {
    id: 'nebulaSphere',
    usesWebGL: true,
    usesOverlay2D: true,

    init(webgl, overlay2d, helpers) {
      gl = webgl;
      ctx2d = overlay2d;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'NebulaSphere3D');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uYaw', 'uPitch', 'uEnergy', 'uSubBass',
        'uVocal', 'uSynthPad', 'uHihat', 'uFxRiser', 'uKickHit', 'uEventFlash',
        'uReactivity', 'uBloom', 'uQuality',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex',
      ]);
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, camera, qualityValue, audioTex, eventFlash } = state;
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
      gl.uniform1f(uniforms.uVocal, inst.vocal);
      gl.uniform1f(uniforms.uSynthPad, inst.synthPad);
      gl.uniform1f(uniforms.uHihat, inst.hihat);
      gl.uniform1f(uniforms.uFxRiser, inst.fxRiser);
      gl.uniform1f(uniforms.uKickHit, hits.kick);
      gl.uniform1f(uniforms.uEventFlash, eventFlash);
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
