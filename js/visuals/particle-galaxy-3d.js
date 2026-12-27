// AURA // SONIC V2 — Architecture 6: Particle Galaxy 3D (星海矩阵)
// High-craft 3D-projected Canvas2D surround particle symphony (900–2100 sprites).
// Smoothly morphs in real 3D across ALL 8 formations (sphere/torus/helix/spiral/
// columns/matrix/lotus/waves) using pre-rendered bokeh sprites (zero shadowBlur!).

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

function rgba(rgb, a) {
  return `rgba(${clampByte(rgb[0])}, ${clampByte(rgb[1])}, ${clampByte(rgb[2])}, ${a})`;
}

function makeSprite(rgb, size = 32) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const h = size * 0.5;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.24, rgba(rgb, 0.72));
  grad.addColorStop(0.58, rgba(rgb, 0.18));
  grad.addColorStop(1.0, rgba(rgb, 0.0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/**
 * Compute target 3D position for particle i/n in any of the 8 formations.
 */
function targetPos(i, n, formIdx, time, out) {
  const t = i / n;
  if (formIdx === 0) { // Fibonacci sphere
    const phi = Math.acos(1 - 2 * ((i + 0.5) / n));
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const r = 1.65;
    out[0] = Math.sin(phi) * Math.cos(theta) * r;
    out[1] = Math.cos(phi) * r;
    out[2] = Math.sin(phi) * Math.sin(theta) * r;
  } else if (formIdx === 1) { // Torus
    const u = t * Math.PI * 2 * 13;
    const v = t * Math.PI * 2;
    const R = 1.65, r = 0.58;
    out[0] = (R + r * Math.cos(u)) * Math.cos(v);
    out[1] = r * Math.sin(u);
    out[2] = (R + r * Math.cos(u)) * Math.sin(v);
  } else if (formIdx === 2) { // Double helix
    const strand = (i & 1) === 0 ? 0 : Math.PI;
    const a = t * Math.PI * 10 + strand;
    const r = 0.92 + ((i % 7) * 0.03);
    out[0] = Math.cos(a) * r;
    out[1] = (t - 0.5) * 3.1;
    out[2] = Math.sin(a) * r;
  } else if (formIdx === 3) { // Logarithmic spiral galaxy
    const arm = i % 4;
    const r = Math.pow(t, 0.72) * 2.55;
    const a = (arm / 4) * Math.PI * 2 + r * 2.15 + ((i % 13) - 6) * 0.03;
    out[0] = Math.cos(a) * r;
    out[1] = Math.sin(r * 2.2 - time * 0.4) * 0.14 * (1 - t * 0.6) + ((i % 11) - 5) * 0.035;
    out[2] = Math.sin(a) * r;
  } else if (formIdx === 4) { // Circular acoustic columns
    const col = i % 24;
    const row = Math.floor(i / 24) / Math.max(1, n / 24);
    const a = (col / 24) * Math.PI * 2;
    const r = 1.95;
    out[0] = Math.cos(a) * r;
    out[1] = (row - 0.5) * 2.35;
    out[2] = Math.sin(a) * r;
  } else if (formIdx === 5) { // 3D suspended cubic matrix
    const side = Math.max(3, Math.round(Math.cbrt(n)));
    const ix = i % side;
    const iy = Math.floor(i / side) % side;
    const iz = Math.floor(i / (side * side)) % side;
    const s = 2.6 / Math.max(1, side - 1);
    out[0] = ix * s - 1.3;
    out[1] = iy * s - 1.3;
    out[2] = iz * s - 1.3;
  } else if (formIdx === 6) { // Multi-tier 3D lotus
    const petals = 8;
    const a = t * Math.PI * 2 * 5;
    const petal = Math.abs(Math.sin(a * (petals * 0.5)));
    const tier = i % 3;
    const r = (0.45 + tier * 0.36) + petal * (1.25 - tier * 0.16);
    out[0] = Math.cos(a) * r;
    out[1] = (tier - 1) * 0.42 + petal * 0.52 * (tier === 0 ? 1 : 0.65);
    out[2] = Math.sin(a) * r;
  } else { // 7: 3D standing waves surface
    const side = Math.max(8, Math.round(Math.sqrt(n)));
    const ix = i % side;
    const iz = Math.floor(i / side);
    const nx = (ix / (side - 1) - 0.5) * 4.2;
    const nz = (iz / (side - 1) - 0.5) * 4.2;
    out[0] = nx;
    out[2] = nz;
    out[1] = Math.sin(Math.hypot(nx, nz) * 2.4 - time * 1.4) * 0.55;
  }
}

export function createParticleGalaxy3D() {
  let ctx = null;
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let count = 1400;
  let pos = new Float32Array(0);
  let band = new Uint8Array(0);
  let seed = new Float32Array(0);
  const tmpTarget = [0, 0, 0];
  let spriteSig = '';
  const sprites = [null, null, null, null];

  function ensureBuffers(targetCount) {
    if (pos.length === targetCount * 3) return;
    count = targetCount;
    pos = new Float32Array(count * 3);
    band = new Uint8Array(count);
    seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      targetPos(i, count, 3, 0, tmpTarget);
      pos[i * 3] = tmpTarget[0];
      pos[i * 3 + 1] = tmpTarget[1];
      pos[i * 3 + 2] = tmpTarget[2];
      band[i] = i % 4; // 0: kick/sub, 1: guitarKeys, 2: vocal, 3: hihat/fx
      seed[i] = Math.random() * Math.PI * 2;
    }
  }

  function rebuildSprites(palette) {
    const sig = `${clampByte(palette.primary[0])},${clampByte(palette.primary[1])},${clampByte(palette.secondary[2])},${clampByte(palette.accent[0])}`;
    if (sig === spriteSig && sprites[0]) return;
    spriteSig = sig;
    sprites[0] = makeSprite(palette.primary, 32);
    sprites[1] = makeSprite(palette.secondary, 32);
    sprites[2] = makeSprite(palette.accent, 32);
    sprites[3] = makeSprite(palette.highlight, 32);
  }

  return {
    id: 'particleGalaxy',
    usesWebGL: false,
    usesOverlay2D: true,

    init(_gl, ctx2d) {
      ctx = ctx2d;
      ensureBuffers(1350);
      return !!ctx;
    },

    resize(w, h, nextDpr) {
      if (w > 0 && h > 0) {
        dpr = nextDpr || 1;
        width = w / dpr;
        height = h / dpr;
      }
    },

    render(state) {
      if (!ctx) return;
      const { cssWidth, cssHeight, f, palette, params, camera, time, dt, formationIdx, qualityValue, eventFlash } = state;
      dpr = state.dpr || 1;
      width = cssWidth;
      height = cssHeight;

      const baseCount = qualityValue < 0.25 ? 850 : (qualityValue > 0.75 ? 1950 : 1350);
      const density = Math.max(0.5, Math.min(1.2, params.particleDensity || 1));
      const targetCount = Math.max(480, Math.min(2200, Math.round(baseCount * density)));
      ensureBuffers(targetCount);
      rebuildSprites(palette);

      const inst = f.instruments;
      const hits = f.instrumentHits;
      const react = params.reactivity;
      const cx = width * 0.5 + camera.shakeX;
      const cy = height * 0.5 + camera.shakeY;
      const unit = Math.min(width, height);
      const focal = unit * (0.98 - inst.fxRiser * 0.24);
      const camDist = 4.9 / Math.max(0.55, camera.zoom);
      const cyaw = Math.cos(camera.yaw + time * 0.06);
      const syaw = Math.sin(camera.yaw + time * 0.06);
      const cpitch = Math.cos(camera.pitch);
      const spitch = Math.sin(camera.pitch);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Soft persistence trail fade matching dark gallery background
      const fadeAlpha = 0.22 + (1 - Math.max(0, Math.min(1, params.trails))) * 0.52;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(palette.bg, fadeAlpha);
      ctx.fillRect(0, 0, width, height);

      // Subtle 3D soundfield coordinate ring
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(palette.secondary, 0.16 + inst.synthPad * 0.18 * react);
      ctx.lineWidth = 1;
      ctx.beginPath();
      let started = false;
      for (let s = 0; s <= 48; s++) {
        const a = (s / 48) * Math.PI * 2;
        const rx = Math.cos(a) * 2.15;
        const rz = Math.sin(a) * 2.15;
        const x1 = rx * cyaw - rz * syaw;
        const z1 = rx * syaw + rz * cyaw;
        const y2 = -z1 * spitch;
        const z2 = z1 * cpitch + camDist;
        if (z2 < 0.25) continue;
        const px = cx + (x1 * focal) / z2;
        const py = cy - (y2 * focal) / z2;
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Morph particles smoothly toward active formation & render
      const morphRate = 1 - Math.exp(-dt * 4.2);
      const burstOut = 1 + hits.kick * 0.14 * react + inst.fxRiser * 0.26 * react + eventFlash * 0.18;
      const spec = f.spectrum;
      const bloomScale = 0.65 + params.bloom * 0.55;

      for (let i = 0; i < count; i++) {
        targetPos(i, count, formationIdx, time, tmpTarget);
        const i3 = i * 3;
        const tx = tmpTarget[0] * burstOut;
        const ty = tmpTarget[1] * burstOut;
        const tz = tmpTarget[2] * burstOut;

        pos[i3]     += (tx - pos[i3]) * morphRate;
        pos[i3 + 1] += (ty - pos[i3 + 1]) * morphRate;
        pos[i3 + 2] += (tz - pos[i3 + 2]) * morphRate;

        const b = band[i];
        const instEnergy = b === 0 ? (inst.subBass * 0.6 + hits.kick * 0.5)
          : (b === 1 ? inst.guitarKeys : (b === 2 ? inst.vocal : (inst.hihat * 0.7 + inst.fxRiser * 0.5)));
        const bin = spec ? spec[i % 108] : 0.18;
        const jitter = Math.sin(time * 2.2 + seed[i]) * (0.04 + instEnergy * 0.16 * react);

        const x = pos[i3];
        const y = pos[i3 + 1] + jitter;
        const z = pos[i3 + 2];

        const x1 = x * cyaw - z * syaw;
        const z1 = x * syaw + z * cyaw;
        const y2 = y * cpitch - z1 * spitch;
        const z2 = y * spitch + z1 * cpitch + camDist;
        if (z2 < 0.35 || z2 > 14.0) continue;

        const scale = focal / z2;
        const sx = cx + x1 * scale;
        const sy = cy - y2 * scale;
        if (sx < -24 || sx > width + 24 || sy < -24 || sy > height + 24) continue;

        const depthFade = Math.max(0.14, Math.min(1.0, 4.8 / (z2 * z2 * 0.25 + 1.2)));
        const sz = Math.max(2.2, (1.6 + bin * 6.5 * react + instEnergy * 5.2 * react) * (scale / (unit * 0.26)) * bloomScale);
        ctx.globalAlpha = Math.min(0.92, (0.28 + bin * 0.42 + instEnergy * 0.35) * depthFade);
        ctx.drawImage(sprites[b], sx - sz, sy - sz, sz * 2, sz * 2);
      }

      ctx.restore();
    },

    dispose() {
      ctx = null;
    },
  };
}
