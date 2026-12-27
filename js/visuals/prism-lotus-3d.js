// AURA // SONIC V2 — Architecture 4: Prism Lotus 3D (琉璃莲境)
// WebGL2 faceted chromatic dispersion core + Canvas2D 3D-projected multi-tier
// rotating glass lotus petals responding to kick bloom, vocal radiance,
// snare prism flare, and hihat shimmer motes.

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
uniform float uGuitarKeys;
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
  p = fract(p * vec2(191.3, 317.9));
  p += dot(p, p + 29.3);
  return fract(p.x * p.y);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdHex(vec2 p, float r) {
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float react = uReactivity;
  float dist = length(uv);
  float ang = atan(uv.y, uv.x);

  // Clean dark optical chamber with soft iridescent radial depth
  vec3 col = uBg * (0.76 + 0.45 * exp(-dist * dist * 1.4));

  // Chromatic caustic rays refracted outward from the lotus core
  float rayAng = ang + uYaw * 0.45 + uTime * 0.06;
  float rays = pow(max(0.0, cos(rayAng * 4.0)), 6.0) * 0.65
             + pow(max(0.0, sin(rayAng * 8.0 - 0.4)), 10.0) * 0.4;
  float rayMask = smoothstep(0.08, 0.34, dist) * exp(-dist * 1.45);
  vec3 rayCol = mix(uPrimary, uSecondary, 0.5 + 0.5 * sin(rayAng * 3.0));
  rayCol = mix(rayCol, uAccent, 0.35 + 0.35 * cos(rayAng * 2.0 + uPitch));
  col += rayCol * rays * rayMask * (0.16 + uGuitarKeys * 0.28 * react + uVocal * 0.22 * react + uEventFlash * 0.22) * (0.6 + uBloom * 0.45);

  // Faceted dispersion crystal heart
  float hexR = 0.145 + uSubBass * 0.045 * react + uKickHit * 0.035;
  vec2 hp = rot2(uTime * 0.24 + uYaw * 0.7) * (uv * (1.0 - uKickHit * 0.08));
  vec2 dOff = normalize(uv + vec2(0.0001, 0.0002)) * (0.01 + uSnareHit * 0.025 + uVocal * 0.01 * react);
  float dG = sdHex(hp, hexR);
  float dR = sdHex(rot2(uTime * 0.24 + uYaw * 0.7) * (uv + dOff), hexR);
  float dB = sdHex(rot2(uTime * 0.24 + uYaw * 0.7) * (uv - dOff), hexR);

  float edgeR = exp(-abs(dR) * 105.0);
  float edgeG = exp(-abs(dG) * 125.0);
  float edgeB = exp(-abs(dB) * 105.0);
  float fillG = smoothstep(0.008, -0.008, dG);

  float innerWave = sin(dist * 24.0 - uTime * 2.2) * 0.5 + 0.5;
  vec3 heart = mix(uSecondary, uPrimary, innerWave) * (0.52 + uVocal * 0.42 * react + uGuitarKeys * 0.26 * react);
  heart += uHighlight * (0.28 + uSnareHit * 0.65);
  col = mix(col, heart, fillG * 0.72);
  col += vec3(edgeR, edgeG, edgeB) * (0.72 + uSnareHit * 0.55 + uEventFlash * 0.35);

  // Snare crystalline flare burst
  if (uSnareHit > 0.04) {
    float flare = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 5.0)
                + exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 5.0);
    col += uHighlight * flare * uSnareHit * 0.35 * react;
  }

  // Spectrum halo ring
  float spec = texture(uAudioTex, vec2(clamp(abs(ang) / 3.14159, 0.02, 0.98), 0.25)).r;
  float hDist = abs(dist - (0.31 + uSubBass * 0.06 * react + spec * 0.055 * react));
  col += mix(uPrimary, uHighlight, 0.45) * exp(-hDist * 80.0) * (0.28 + uEnergy * 0.35 * react);

  float vig = smoothstep(1.48, 0.30, dist);
  col = mix(uBg * 0.5, col, mix(0.45, 1.0, vig));
  col = aces(col * (1.08 + uEventFlash * 0.14));
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 53.0) - 0.5) * 0.015;
  fragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
}
`;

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

export function createPrismLotus3D() {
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
    const focal = unit * 0.96;
    const camDist = 4.4 / Math.max(0.55, camera.zoom);
    const cyaw = Math.cos(camera.yaw), syaw = Math.sin(camera.yaw);
    const cpitch = Math.cos(camera.pitch + 0.36), spitch = Math.sin(camera.pitch + 0.36);

    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);
    ctx2d.globalCompositeOperation = 'lighter';

    // Multi-tier 3D glass lotus petals blooming smoothly with kick & guitarKeys
    const tiers = qualityValue < 0.25 ? 2 : 3;
    const spec = f.spectrum;
    const petalItems = [];

    for (let tier = 0; tier < tiers; tier++) {
      const petals = tier === 0 ? 8 : (tier === 1 ? 12 : 16);
      const baseR = 0.65 + tier * 0.44 + hits.kick * 0.14 * react;
      const openTilt = 0.32 + tier * 0.26 + inst.vocal * 0.22 * react + hits.kick * 0.16;
      const rotSpeed = (tier % 2 === 0 ? 1 : -1) * (0.14 + tier * 0.05);

      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2 + time * rotSpeed;
        const bin = spec ? spec[(i * 5 + tier * 17) % 108] : 0.2;
        const len = (0.58 + tier * 0.22) * (0.85 + bin * 0.55 * react + inst.guitarKeys * 0.25);
        const wAng = (Math.PI / petals) * (formationIdx === 4 ? 0.42 : 0.72);
        const tierLift = (tier - 1) * 0.12 + (formationIdx === 2 ? Math.sin(a * 2 + time) * 0.32 : 0);

        const baseX = Math.cos(a) * (baseR * 0.38);
        const baseZ = Math.sin(a) * (baseR * 0.38);
        const baseY = tierLift - 0.18;

        const tipR = baseR * 0.38 + Math.sin(openTilt) * len;
        const tipY = baseY + Math.cos(openTilt) * len * (formationIdx === 7 ? 0.6 + 0.4 * Math.sin(a * 3 + time) : 1);
        const midR = (baseR * 0.38 + tipR) * 0.54;
        const midY = (baseY + tipY) * 0.5 + 0.12;

        const p0 = project(baseX, baseY, baseZ, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
        const pTip = project(Math.cos(a) * tipR, tipY, Math.sin(a) * tipR, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
        const pL = project(Math.cos(a - wAng) * midR, midY, Math.sin(a - wAng) * midR, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
        const pR = project(Math.cos(a + wAng) * midR, midY, Math.sin(a + wAng) * midR, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);

        if (p0 && pTip && pL && pR) {
          petalItems.push({ p0, pTip, pL, pR, tier, amp: bin, z: (pTip.z + p0.z) * 0.5 });
        }
      }
    }
    petalItems.sort((a, b) => b.z - a.z);

    for (let i = 0; i < petalItems.length; i++) {
      const pt = petalItems[i];
      const depthA = Math.max(0.2, Math.min(1, 5.2 / pt.z));
      const baseRgb = pt.tier === 0 ? palette.highlight : (pt.tier === 1 ? palette.primary : palette.secondary);
      const fillA = (0.06 + pt.amp * 0.16 * react + hits.snare * 0.08) * depthA;
      const strokeA = (0.28 + pt.amp * 0.45 * react + hits.kick * 0.18) * depthA;

      ctx2d.beginPath();
      ctx2d.moveTo(pt.p0.sx, pt.p0.sy);
      ctx2d.lineTo(pt.pL.sx, pt.pL.sy);
      ctx2d.lineTo(pt.pTip.sx, pt.pTip.sy);
      ctx2d.lineTo(pt.pR.sx, pt.pR.sy);
      ctx2d.closePath();

      ctx2d.fillStyle = rgba(baseRgb, fillA);
      ctx2d.fill();
      ctx2d.strokeStyle = rgba(pt.tier === 2 ? palette.accent : palette.highlight, strokeA);
      ctx2d.lineWidth = pt.tier === 0 ? 1.3 : 0.95;
      ctx2d.stroke();
    }

    // Floating crystalline hihat shimmer motes circling the lotus
    const motes = qualityValue < 0.25 ? 20 : 34;
    for (let i = 0; i < motes; i++) {
      const a = (i / motes) * Math.PI * 2 + time * (0.2 + (i % 4) * 0.06);
      const rr = 1.45 + (i % 5) * 0.24;
      const yy = Math.sin(a * 3 + time * 1.1 + i) * 0.65;
      const p = project(Math.cos(a) * rr, yy, Math.sin(a) * rr, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
      if (!p) continue;
      const sz = Math.max(1.2, p.s * (0.015 + inst.hihat * 0.025 * react));
      ctx2d.fillStyle = rgba(palette.highlight, 0.25 + inst.hihat * 0.65 * react);
      ctx2d.beginPath();
      ctx2d.arc(p.sx, p.sy, sz, 0, Math.PI * 2);
      ctx2d.fill();
    }

    ctx2d.restore();
  }

  return {
    id: 'prismLotus',
    usesWebGL: true,
    usesOverlay2D: true,

    init(webgl, overlay2d, helpers) {
      gl = webgl;
      ctx2d = overlay2d;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'PrismLotus3D');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uYaw', 'uPitch', 'uEnergy', 'uSubBass',
        'uKickHit', 'uSnareHit', 'uVocal', 'uGuitarKeys', 'uEventFlash',
        'uReactivity', 'uBloom',
        'uBg', 'uPrimary', 'uSecondary', 'uAccent', 'uHighlight', 'uAudioTex',
      ]);
      return true;
    },

    resize() {},

    render(state) {
      if (!gl || !program) return;
      const { f, palette, params, width, height, time, camera, audioTex, eventFlash } = state;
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
      gl.uniform1f(uniforms.uGuitarKeys, inst.guitarKeys);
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
