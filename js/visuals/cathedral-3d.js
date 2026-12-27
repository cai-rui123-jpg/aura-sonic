// AURA // SONIC V2 — Architecture 1: Acoustic Cathedral 3D (圣殿声穹)
// WebGL2 atmospheric vaulted sanctuary + mirror ripple floor + crisp Canvas2D
// 3D-projected colonnade pillars (guitarKeys+kick), vaulted ribs (vocal),
// levitating monolith (subBass), snare lightning bolts, hihat starlight rain.

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform float uYaw;
uniform float uPitch;
uniform float uZoom;
uniform float uEnergy;
uniform float uSubBass;
uniform float uKickHit;
uniform float uSnareHit;
uniform float uHihatHit;
uniform float uVocal;
uniform float uSynthPad;
uniform float uFxRiser;
uniform float uEventFlash;
uniform float uReactivity;
uniform float uBloom;
uniform float uDepth;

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
  float focal = mix(1.35, 0.85, clamp(uFxRiser * 0.65, 0.0, 1.0));

  vec3 rd = normalize(camRot(-uYaw, -uPitch) * vec3(uv, focal));
  vec3 ro = camRot(-uYaw, -uPitch) * vec3(0.0, 0.18, -3.6 / max(0.55, uZoom));

  // Panoramic cathedral dome ambient sky
  float elev = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  float az = atan(rd.z, rd.x);
  vec3 col = mix(uBg * 0.9, uSecondary * (0.28 + uSynthPad * 0.28 * react), smoothstep(0.35, 0.85, elev));

  // Volumetric stained-glass radial light ribs high on the dome
  float ribs = pow(max(0.0, cos(az * 6.0 + uTime * 0.05)), 12.0);
  float domeBand = smoothstep(0.08, 0.62, rd.y) * smoothstep(0.98, 0.42, rd.y);
  vec3 ribCol = mix(uPrimary, uAccent, 0.5 + 0.5 * sin(az * 3.0));
  col += ribCol * ribs * domeBand * (0.16 + uVocal * 0.32 * react + uSynthPad * 0.18) * (0.6 + uBloom * 0.45);

  // Subtle oculus halo overhead
  float oculus = exp(-max(0.0, 1.0 - max(0.0, rd.y)) * 11.0);
  col += mix(uPrimary, uHighlight, 0.55) * oculus * (0.24 + uVocal * 0.34 * react + uEventFlash * 0.28) * (0.6 + uBloom * 0.45);

  // Analytic mirror ripple floor plane (y = -1.25)
  float floorY = -1.25;
  if (rd.y < -0.02) {
    float tFloor = (floorY - ro.y) / rd.y;
    if (tFloor > 0.0 && tFloor < 40.0) {
      vec3 hp = ro + rd * tFloor;
      float rDist = length(hp.xz);
      float fog = exp(-tFloor * (0.11 / max(0.4, uDepth)));

      // Subtle architectural radial stone rings + kick shockwave ripple
      float waveR = 0.8 + fract(uTime * 0.32) * 6.5;
      float wr = (rDist - waveR) * 2.1;
      float kickRing = exp(-(wr * wr)) * uKickHit * react;
      float stoneRings = exp(-abs(fract(rDist * 0.72) - 0.5) * 38.0);
      float spokes = exp(-abs(sin(atan(hp.z, hp.x) * 6.0)) * 22.0);
      float ripple = sin(rDist * 5.2 - uTime * 3.4) * 0.5 + 0.5;

      float spec = texture(uAudioTex, vec2(clamp(rDist * 0.11, 0.02, 0.96), 0.25)).r;
      vec3 floorCol = uBg * 0.65;
      floorCol += mix(uSecondary, uPrimary, 0.45) * (stoneRings * 0.22 + spokes * 0.14) * (0.5 + spec * react);
      floorCol += mix(uPrimary, uHighlight, 0.6) * kickRing * (0.8 + uBloom * 0.5);
      floorCol += mix(uPrimary, uAccent, 0.5) * exp(-rDist * 0.38) * (0.18 + uSubBass * 0.32 * react + ripple * 0.06);

      // Subtle snare sheen flash across floor
      floorCol += uHighlight * uSnareHit * exp(-rDist * 0.25) * 0.22;

      col = mix(col, floorCol, fog * smoothstep(-0.02, -0.14, rd.y));
    }
  }

  // Horizon cathedral atmospheric mist
  float horizMist = exp(-abs(rd.y) * 9.0);
  col += mix(uSecondary, uPrimary, 0.45) * horizMist * (0.22 + uEnergy * 0.25 * react + uEventFlash * 0.25) * (0.6 + uBloom * 0.4);

  // Subtle high twinkling ceiling sparks for hihat
  vec2 sg = vec2(az * 6.0, rd.y * 12.0);
  vec2 sid = floor(sg);
  float sh = hash21(sid + 11.3);
  if (sh > 0.91 && rd.y > 0.02) {
    vec2 sp = fract(sg) - 0.5;
    float sd = exp(-length(sp) * 18.0);
    col += uHighlight * sd * (0.18 + uHihatHit * 0.85 * react);
  }

  float vig = smoothstep(1.5, 0.28, length(uv));
  col = mix(uBg * 0.48, col, mix(0.45, 1.0, vig));
  col = aces(col * (1.06 + uEventFlash * 0.18));
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 79.0) - 0.5) * 0.015;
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
  if (z2 < 0.25) return null;
  const scale = focal / z2;
  return { sx: cx + x1 * scale, sy: cy - y2 * scale, z: z2, s: scale };
}

export function createCathedral3D() {
  let gl = null;
  let ctx2d = null;
  let program = null;
  let uniforms = null;
  let vao = null;
  const bolts = [];
  let lastSnare = 0;

  function renderOverlay(state) {
    if (!ctx2d) return;
    const { cssWidth, cssHeight, dpr, f, palette, params, camera, time, formationIdx, qualityValue, eventFlash } = state;
    const inst = f.instruments;
    const hits = f.instrumentHits;
    const react = params.reactivity;
    const cx = cssWidth * 0.5 + camera.shakeX;
    const cy = cssHeight * 0.5 + camera.shakeY;
    const unit = Math.min(cssWidth, cssHeight);
    const focal = unit * (0.98 - inst.fxRiser * 0.22);
    const camDist = (4.6 / Math.max(0.55, camera.zoom));
    const cyaw = Math.cos(camera.yaw), syaw = Math.sin(camera.yaw);
    const cpitch = Math.cos(camera.pitch), spitch = Math.sin(camera.pitch);

    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);
    ctx2d.globalCompositeOperation = 'lighter';

    // 1. Acoustic surround colonnade pillars arranged according to formationIdx (0..7)
    const count = qualityValue < 0.25 ? 16 : 24;
    const spec = f.spectrum;
    const floorY = -1.25;
    const colsToDraw = [];

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = t * Math.PI * 2 + time * 0.05;
      let px = 0, pz = 0, baseY = floorY;
      let rRing = 2.45 * (0.85 + camera.depth * 0.22);

      if (formationIdx === 0) { // sphere arcade
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        px = Math.sin(phi) * Math.cos(a * 2.4) * rRing;
        pz = Math.sin(phi) * Math.sin(a * 2.4) * rRing;
        baseY = -Math.cos(phi) * 0.9 - 0.35;
      } else if (formationIdx === 1) { // torus colonnade
        px = Math.cos(a) * (rRing * 1.05);
        pz = Math.sin(a) * (rRing * 0.72);
      } else if (formationIdx === 2) { // double helix towers
        const strand = i % 2 === 0 ? 0 : Math.PI;
        px = Math.cos(a * 1.5 + strand) * (rRing * 0.78);
        pz = Math.sin(a * 1.5 + strand) * (rRing * 0.78);
        baseY = floorY + (t - 0.5) * 0.65;
      } else if (formationIdx === 3) { // spiral nave
        const sr = 1.05 + t * 2.1;
        px = Math.cos(a * 2.2) * sr;
        pz = Math.sin(a * 2.2) * sr;
      } else if (formationIdx === 5) { // matrix pillars
        const gx = (i % 6) - 2.5;
        const gz = Math.floor(i / 6) - 1.5;
        px = gx * 0.95;
        pz = gz * 1.15;
      } else if (formationIdx === 6) { // lotus sanctuary ring
        const lr = rRing * (i % 2 === 0 ? 0.74 : 1.08);
        px = Math.cos(a) * lr;
        pz = Math.sin(a) * lr;
      } else if (formationIdx === 7) { // undulating wave colonnade
        px = (t - 0.5) * 6.4;
        pz = Math.sin(t * Math.PI * 2 + time * 0.4) * 1.45;
      } else { // 4: classic cathedral ring columns
        px = Math.cos(a) * rRing;
        pz = Math.sin(a) * rRing;
      }

      const bin = spec ? spec[Math.floor(Math.abs(Math.sin(a * 1.5)) * 84)] : 0.2;
      const pillarH = 0.75 + (bin * 1.35 + inst.guitarKeys * 0.85 + hits.kick * 0.55) * react;
      const pBot = project(px, baseY, pz, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
      const pTop = project(px, baseY + pillarH, pz, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
      if (pBot && pTop) {
        colsToDraw.push({ pBot, pTop, z: (pBot.z + pTop.z) * 0.5, amp: bin, idx: i, px, pz, topY: baseY + pillarH });
      }
    }
    colsToDraw.sort((a, b) => b.z - a.z);

    // Draw vaulted arch ribs connecting opposite/adjacent tops (driven by vocal!)
    ctx2d.lineWidth = 1.1 + inst.vocal * 1.4 * react;
    ctx2d.strokeStyle = rgba(palette.secondary, 0.16 + inst.vocal * 0.34 * react);
    ctx2d.beginPath();
    for (let i = 0; i < colsToDraw.length; i += 2) {
      const a = colsToDraw[i];
      const apex = project(a.px * 0.28, Math.max(1.55, a.topY + 0.75 + inst.vocal * 0.5), a.pz * 0.28, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
      if (!apex) continue;
      ctx2d.moveTo(a.pTop.sx, a.pTop.sy);
      ctx2d.quadraticCurveTo(a.pTop.sx * 0.65 + apex.sx * 0.35, apex.sy - 20, apex.sx, apex.sy);
    }
    ctx2d.stroke();

    // Draw pillars with luminous caps
    for (let i = 0; i < colsToDraw.length; i++) {
      const c = colsToDraw[i];
      const depthFade = Math.max(0.18, Math.min(1.0, 5.2 / c.z));
      const w = Math.max(1.5, c.pBot.s * (0.045 + c.amp * 0.032 + hits.kick * 0.025));
      const grad = ctx2d.createLinearGradient(c.pBot.sx, c.pBot.sy, c.pTop.sx, c.pTop.sy);
      const isAcc = c.idx % 3 === 0;
      grad.addColorStop(0, rgba(palette.secondary, 0.18 * depthFade));
      grad.addColorStop(0.55, rgba(isAcc ? palette.accent : palette.primary, (0.42 + c.amp * 0.4) * depthFade));
      grad.addColorStop(1, rgba(palette.highlight, (0.62 + hits.kick * 0.32) * depthFade));

      ctx2d.strokeStyle = grad;
      ctx2d.lineWidth = w;
      ctx2d.lineCap = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(c.pBot.sx, c.pBot.sy);
      ctx2d.lineTo(c.pTop.sx, c.pTop.sy);
      ctx2d.stroke();

      // Pillar crown node
      ctx2d.fillStyle = rgba(palette.highlight, (0.4 + inst.hihat * 0.5) * depthFade);
      ctx2d.beginPath();
      ctx2d.arc(c.pTop.sx, c.pTop.sy, Math.max(1.4, w * 0.72), 0, Math.PI * 2);
      ctx2d.fill();
    }

    // 2. Central levitating subBass monolith (rotating wireframe octahedron)
    const coreH = 0.25 + Math.sin(time * 0.9) * 0.08 + inst.subBass * 0.22 * react;
    const coreS = 0.56 + inst.subBass * 0.24 * react + hits.kick * 0.18;
    const rot = time * 0.42;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const verts = [
      [0, coreS * 1.45, 0],
      [0, -coreS * 1.45, 0],
      [coreS * cr, 0, coreS * sr],
      [-coreS * sr, 0, coreS * cr],
      [-coreS * cr, 0, -coreS * sr],
      [coreS * sr, 0, -coreS * cr],
    ].map(([x, y, z]) => project(x, y + coreH, z, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal));

    if (verts.every(Boolean)) {
      const edges = [
        [0, 2], [0, 3], [0, 4], [0, 5],
        [1, 2], [1, 3], [1, 4], [1, 5],
        [2, 3], [3, 4], [4, 5], [5, 2],
      ];
      ctx2d.strokeStyle = rgba(palette.primary, 0.55 + inst.subBass * 0.35 + eventFlash * 0.25);
      ctx2d.lineWidth = 2.6 + hits.kick * 2.5;
      ctx2d.beginPath();
      for (let i = 0; i < edges.length; i++) {
        const [a, b] = edges[i];
        ctx2d.moveTo(verts[a].sx, verts[a].sy);
        ctx2d.lineTo(verts[b].sx, verts[b].sy);
      }
      ctx2d.stroke();
      ctx2d.strokeStyle = rgba(palette.highlight, 0.72 + inst.vocal * 0.26);
      ctx2d.lineWidth = 1.0;
      ctx2d.stroke();
    }

    // 3. Snare-triggered vertical cathedral lightning bolts
    if (hits.snare > 0.52 && time - lastSnare > 0.14) {
      lastSnare = time;
      const a = Math.random() * Math.PI * 2;
      bolts.push({
        x: Math.cos(a) * 1.85,
        z: Math.sin(a) * 1.85,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.12,
        seed: Math.random() * 100,
      });
      if (bolts.length > 5) bolts.shift();
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life += state.dt;
      if (b.life >= b.maxLife) { bolts.splice(i, 1); continue; }
      const alpha = (1 - b.life / b.maxLife) * 0.85;
      ctx2d.strokeStyle = rgba(palette.highlight, alpha);
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      let started = false;
      for (let s = 0; s <= 7; s++) {
        const yy = floorY + (s / 7) * 3.1;
        const jx = b.x + Math.sin(s * 3.7 + b.seed) * 0.18 * (s === 0 || s === 7 ? 0 : 1);
        const jz = b.z + Math.cos(s * 4.1 + b.seed) * 0.18 * (s === 0 || s === 7 ? 0 : 1);
        const p = project(jx, yy, jz, cyaw, syaw, cpitch, spitch, camDist, cx, cy, focal);
        if (!p) continue;
        if (!started) { ctx2d.moveTo(p.sx, p.sy); started = true; }
        else ctx2d.lineTo(p.sx, p.sy);
      }
      ctx2d.stroke();
    }

    ctx2d.restore();
  }

  return {
    id: 'cathedral3d',
    usesWebGL: true,
    usesOverlay2D: true,

    init(webgl, overlay2d, helpers) {
      gl = webgl;
      ctx2d = overlay2d;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'Cathedral3D');
      if (!program) return false;
      vao = helpers.quadVao;
      uniforms = helpers.getUniforms(gl, program, [
        'uResolution', 'uTime', 'uYaw', 'uPitch', 'uZoom', 'uEnergy',
        'uSubBass', 'uKickHit', 'uSnareHit', 'uHihatHit', 'uVocal', 'uSynthPad',
        'uFxRiser', 'uEventFlash', 'uReactivity', 'uBloom', 'uDepth',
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
      gl.uniform1f(uniforms.uZoom, camera.zoom);
      gl.uniform1f(uniforms.uEnergy, f.energy);
      gl.uniform1f(uniforms.uSubBass, inst.subBass);
      gl.uniform1f(uniforms.uKickHit, hits.kick);
      gl.uniform1f(uniforms.uSnareHit, hits.snare);
      gl.uniform1f(uniforms.uHihatHit, hits.hihat);
      gl.uniform1f(uniforms.uVocal, inst.vocal);
      gl.uniform1f(uniforms.uSynthPad, inst.synthPad);
      gl.uniform1f(uniforms.uFxRiser, inst.fxRiser);
      gl.uniform1f(uniforms.uEventFlash, eventFlash);
      gl.uniform1f(uniforms.uReactivity, params.reactivity);
      gl.uniform1f(uniforms.uBloom, params.bloom);
      gl.uniform1f(uniforms.uDepth, camera.depth);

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
      bolts.length = 0;
    },
  };
}
