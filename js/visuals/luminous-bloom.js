// AURA // SONIC — Mode 5: Luminous Bloom (光尘花境)
// Pure Canvas2D curl-noise flow-field particle symphony with silk ribbon trails,
// pre-rendered radial bokeh bloom sprites (zero heavy shadowBlur!), and spectral
// color mapping. Runs silky smooth at 60fps on Intel HD 620 and serves as the
// automatic zero-WebGL fallback renderer.

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

function rgbStr(rgb, a = 1) {
  return `rgba(${clampByte(rgb[0])}, ${clampByte(rgb[1])}, ${clampByte(rgb[2])}, ${a})`;
}

/**
 * Create a tiny pre-rendered radial bokeh sprite canvas tinted with white alpha
 * (or colored RGB). Using cached drawImage sprites avoids expensive shadowBlur.
 */
function makeGlowSprite(rgb, size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  const r = clampByte(rgb[0]);
  const gr = clampByte(rgb[1]);
  const b = clampByte(rgb[2]);
  grad.addColorStop(0.0, `rgba(255, 255, 255, 0.92)`);
  grad.addColorStop(0.18, `rgba(${r}, ${gr}, ${b}, 0.72)`);
  grad.addColorStop(0.50, `rgba(${r}, ${gr}, ${b}, 0.22)`);
  grad.addColorStop(1.0, `rgba(${r}, ${gr}, ${b}, 0.0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function createLuminousBloom() {
  let ctx = null;
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let needsClear = true;
  let lastBeat = false;
  let lastBurstTime = -10;
  let paletteKeySignature = '';

  const particles = [];
  const bursts = [];
  const sprites = { primary: null, secondary: null, accent: null, highlight: null };

  function rebuildSprites(palette) {
    const sig = [
      clampByte(palette.primary[0]), clampByte(palette.primary[1]), clampByte(palette.primary[2]),
      clampByte(palette.secondary[0]), clampByte(palette.accent[0]), clampByte(palette.highlight[0]),
    ].join(',');
    if (sig === paletteKeySignature && sprites.primary) return;
    paletteKeySignature = sig;
    sprites.primary = makeGlowSprite(palette.primary, 64);
    sprites.secondary = makeGlowSprite(palette.secondary, 64);
    sprites.accent = makeGlowSprite(palette.accent, 64);
    sprites.highlight = makeGlowSprite(palette.highlight, 64);
  }

  function resetParticle(p, scatter = false) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const unit = Math.min(width, height);
    const angle = Math.random() * Math.PI * 2;
    const radius = scatter
      ? Math.sqrt(Math.random()) * Math.max(width, height) * 0.58
      : unit * (0.04 + Math.random() * 0.16);
    p.x = cx + Math.cos(angle) * radius;
    p.y = cy + Math.sin(angle) * radius;
    p.px = p.x;
    p.py = p.y;
    p.vx = 0;
    p.vy = 0;
    p.life = Math.random() * 2.5;
    p.maxLife = 4.5 + Math.random() * 6.5;
    p.band = Math.floor(Math.random() * 3); // 0 bass/pri, 1 mid/sec, 2 high/acc
    p.size = 0.8 + Math.random() * 1.9;
    p.speedMul = 0.65 + Math.random() * 0.9;
  }

  function ensureParticleCount(target) {
    while (particles.length < target) {
      const p = {};
      resetParticle(p, true);
      particles.push(p);
    }
    if (particles.length > target) {
      particles.length = target;
    }
  }

  function spawnBurst(x, y, strength, band) {
    if (bursts.length >= 18) bursts.shift();
    bursts.push({
      x,
      y,
      r: 8,
      maxR: Math.min(width, height) * (0.14 + strength * 0.18),
      life: 0,
      maxLife: 0.95 + strength * 0.55,
      strength,
      band,
    });
  }

  return {
    id: 'bloom',
    usesWebGL: false,
    usesOverlay2D: true,

    init(_gl, ctx2d) {
      ctx = ctx2d;
      needsClear = true;
      ensureParticleCount(150);
      return !!ctx;
    },

    resize(w, h, nextDpr) {
      // Engine calls resize with physical w/h or css? We accept cssWidth/height in render too.
      if (w > 0 && h > 0) {
        dpr = nextDpr || 1;
        width = w / dpr;
        height = h / dpr;
      }
      needsClear = true;
    },

    render(state) {
      if (!ctx) return;
      const { cssWidth, cssHeight, f, palette, params, time, dt, qualityValue, isIdle } = state;
      dpr = state.dpr || 1;
      if (Math.abs(cssWidth - width) > 1 || Math.abs(cssHeight - height) > 1) {
        width = cssWidth;
        height = cssHeight;
        needsClear = true;
      }

      rebuildSprites(palette);

      // Scale particle count cleanly for Intel HD 620
      const targetCount = qualityValue < 0.25 ? 88 : (qualityValue > 0.75 ? 210 : 145);
      ensureParticleCount(targetCount);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Trail persistence fade (darker obsidian ground keeps zero muddy ghosting)
      const bg = palette.bg;
      if (needsClear) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgbStr(bg, 1);
        ctx.fillRect(0, 0, width, height);
        needsClear = false;
      } else {
        const trailFactor = Math.max(0.0, Math.min(1.0, params.trails));
        const fadeAlpha = 0.045 + (1.0 - trailFactor) * 0.24;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgbStr(bg, fadeAlpha);
        ctx.fillRect(0, 0, width, height);
      }

      const cx = width * 0.5;
      const cy = height * 0.5;
      const unit = Math.min(width, height);
      const react = params.reactivity;
      const bassHit = (f.subBass * 0.65 + f.bass * 0.35) * react;
      const midFlow = (f.lowMid * 0.4 + f.mid * 0.6) * react;
      const highSpark = (f.highMid * 0.45 + f.high * 0.55) * react;
      const beat = f.beatPulse * react;

      // Subtle central ambient aura breathing with music
      ctx.globalCompositeOperation = 'lighter';
      const auraSize = unit * (0.36 + bassHit * 0.16 + beat * 0.12) * (0.65 + params.bloom * 0.45);
      ctx.globalAlpha = 0.065 + bassHit * 0.08 + beat * 0.05;
      ctx.drawImage(sprites.secondary, cx - auraSize, cy - auraSize, auraSize * 2, auraSize * 2);
      ctx.globalAlpha = 0.05 + uClamp(f.energy * 0.09 * react) + beat * 0.06;
      const innerSize = auraSize * 0.58;
      ctx.drawImage(sprites.primary, cx - innerSize, cy - innerSize, innerSize * 2, innerSize * 2);

      // Spawn bokeh bursts on beat onset (or gentle idle blossom)
      const beatEdge = f.beat && !lastBeat;
      lastBeat = !!f.beat;
      if (beatEdge && time - lastBurstTime > 0.24) {
        lastBurstTime = time;
        const n = f.bass > 0.55 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.random() * unit * 0.26;
          spawnBurst(
            cx + Math.cos(ang) * dist + f.stereoBalance * unit * 0.12,
            cy + Math.sin(ang) * dist * 0.72,
            0.45 + bassHit * 0.65,
            i % 3
          );
        }
      } else if (isIdle && time - lastBurstTime > 2.4) {
        lastBurstTime = time;
        const ang = Math.random() * Math.PI * 2;
        const dist = unit * (0.08 + Math.random() * 0.18);
        spawnBurst(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.65, 0.35, Math.floor(Math.random() * 3));
      }

      // Draw expanding soft bokeh bloom rings
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          bursts.splice(i, 1);
          continue;
        }
        const p = b.life / b.maxLife;
        const ease = 1 - Math.pow(1 - p, 3);
        const rad = b.r + (b.maxR - b.r) * ease;
        const alpha = (1 - p) * (1 - p) * (0.28 + params.bloom * 0.24);
        const sprite = b.band === 0 ? sprites.primary : (b.band === 1 ? sprites.accent : sprites.highlight);

        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, b.x - rad, b.y - rad, rad * 2, rad * 2);

        // Delicate expanding petal contour ring
        ctx.strokeStyle = rgbStr(b.band === 0 ? palette.primary : palette.highlight, alpha * 0.62);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Lightweight fast curl-like flow-field silk particles
      const fieldScale = 0.0028 + midFlow * 0.0014;
      const tSlow = time * 0.28;
      const flowSpeed = (34 + f.energy * 95 * react + beat * 65) * (0.45 + params.speed * 0.65);
      const spec = f.spectrum;

      // Batch stroke per palette color for ultra low Canvas2D state-change overhead
      const priPaths = [];
      const secPaths = [];
      const accPaths = [];
      const hiPaths = [];

      const attractX = cx + f.stereoBalance * unit * 0.2 * react + Math.sin(time * 0.35) * unit * 0.08;
      const attractY = cy + Math.cos(time * 0.27) * unit * 0.06;

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        pt.px = pt.x;
        pt.py = pt.y;
        pt.life += dt;

        // Analytic curl approximation via trigonometric stream function gradient
        const nx = (pt.x - cx) * fieldScale;
        const ny = (pt.y - cy) * fieldScale;
        const angle = Math.sin(nx * 2.1 + tSlow) * Math.cos(ny * 2.1 - tSlow * 0.8) * Math.PI * 1.45
                    + Math.sin((nx + ny) * 1.6 - tSlow * 0.55) * 1.2;

        // Gentle orbital swirl around drifting acoustic attractor
        const dx = pt.x - attractX;
        const dy = pt.y - attractY;
        const dist = Math.hypot(dx, dy) + 1;
        const swirlForce = (0.35 + midFlow * 0.45) / (0.6 + dist / (unit * 0.45));
        const tx = -dy / dist;
        const ty = dx / dist;
        // Soft radial breath outward on beats
        const radialPush = beat * 0.55 - Math.max(0, (dist - unit * 0.42) / unit) * 0.85;

        const vx = Math.cos(angle) * 0.85 + tx * swirlForce + (dx / dist) * radialPush;
        const vy = Math.sin(angle) * 0.85 + ty * swirlForce + (dy / dist) * radialPush;

        const spd = flowSpeed * pt.speedMul * dt;
        pt.x += vx * spd;
        pt.y += vy * spd;

        const margin = 48;
        if (pt.life >= pt.maxLife || pt.x < -margin || pt.x > width + margin || pt.y < -margin || pt.y > height + margin) {
          resetParticle(pt, false);
          continue;
        }

        const seg = [pt.px, pt.py, pt.x, pt.y];
        const bin = spec ? spec[(i * 3) % 96] : 0.2;
        if (bin > 0.65 && highSpark > 0.2) {
          hiPaths.push(seg);
        } else if (pt.band === 0) {
          priPaths.push(seg);
        } else if (pt.band === 1) {
          secPaths.push(seg);
        } else {
          accPaths.push(seg);
        }

        // Occasional sparkling bokeh node on bright high-frequency particles
        if (i % 6 === 0 || (bin > 0.55 && i % 2 === 0)) {
          const glowR = (3.2 + pt.size * 2.8 + bin * 7.5 * react + beat * 4.5) * (0.65 + params.bloom * 0.5);
          const sp = pt.band === 0 ? sprites.primary : (pt.band === 1 ? sprites.secondary : sprites.accent);
          const lifeAlpha = Math.sin((pt.life / pt.maxLife) * Math.PI);
          ctx.globalAlpha = Math.min(0.85, (0.22 + bin * 0.45 * react + highSpark * 0.25) * lifeAlpha);
          ctx.drawImage(sp, pt.x - glowR, pt.y - glowR, glowR * 2, glowR * 2);
        }
      }

      // Batched silky ribbon stroke passes
      const drawBatch = (segs, rgb, lw, alpha) => {
        if (!segs.length) return;
        ctx.beginPath();
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          ctx.moveTo(s[0], s[1]);
          ctx.lineTo(s[2], s[3]);
        }
        ctx.strokeStyle = rgbStr(rgb, alpha);
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.stroke();
      };

      const baseA = 0.28 + f.energy * 0.34 * react + beat * 0.16;
      ctx.globalAlpha = 1;
      drawBatch(secPaths, palette.secondary, 1.8 + bassHit * 1.1, Math.min(0.85, baseA * 0.9));
      drawBatch(priPaths, palette.primary, 1.5 + midFlow * 0.9, Math.min(0.9, baseA));
      drawBatch(accPaths, palette.accent, 1.3 + highSpark * 0.8, Math.min(0.9, baseA * 0.95));
      drawBatch(hiPaths, palette.highlight, 1.4, Math.min(0.95, 0.45 + highSpark * 0.4));

      // Subtle blooming flower waveform ring around center
      const ringR = unit * (0.14 + bassHit * 0.055 + beat * 0.032);
      const wf = f.waveform;
      const pts = qualityValue < 0.25 ? 48 : 72;
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const t = i / pts;
        const a = t * Math.PI * 2 + time * 0.16;
        const wSample = wf ? wf[Math.floor((i % pts) / pts * wf.length)] : 0;
        const petalWave = Math.sin(a * 6.0 - time * 0.8) * 0.012 * unit * (0.6 + midFlow);
        const r = ringR + wSample * unit * 0.065 * react + petalWave;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = rgbStr(palette.highlight, 0.18 + f.energy * 0.32 * react + beat * 0.18);
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.restore();
    },

    dispose() {
      ctx = null;
      particles.length = 0;
      bursts.length = 0;
    },
  };
}

function uClamp(v) {
  return Math.max(0, Math.min(1, v));
}
