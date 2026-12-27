// AURA // SONIC — Mode 2: Prism Resonance (极光棱镜)
// WebGL2 optical dispersion crystalline core + crisp Canvas2D mirrored
// radial spectrum petals and orbiting stereo-responsive harmonic filaments.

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
  p = fract(p * vec2(173.3, 291.7));
  p += dot(p, p + 31.7);
  return fract(p.x * p.y);
}

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Regular hexagon SDF
float sdHexagon(vec2 p, float r) {
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

// Equilateral triangle SDF
float sdTri(vec2 p, float r) {
  const float k = sqrt(3.0);
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// Spectral dispersion field for background caustics & crystal interior
vec3 dispersionField(vec2 p, float time, float bassHit, float midFlow, float specBias) {
  float ang = atan(p.y, p.x);
  float r = length(p);
  float facets = cos(ang * 6.0 + time * 0.45) * 0.5 + 0.5;
  float inner = sin(r * 14.0 - time * 1.15 - bassHit * 2.4 + facets * 2.2) * 0.5 + 0.5;
  float caustic = pow(max(0.0, sin(ang * 3.0 - r * 8.0 + time * 0.65) * 0.5 + 0.5), 3.0);

  vec3 c = mix(uSecondary, uPrimary, smoothstep(0.1, 0.9, inner));
  c = mix(c, uAccent, caustic * 0.72 + specBias * 0.28);
  c = mix(c, uHighlight, pow(max(0.0, facets * inner), 2.6) * (0.45 + midFlow * 0.45));
  return c;
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float react = uReactivity;
  float bassHit = (uSubBass * 0.6 + uBass * 0.4) * react;
  float midFlow = (uLowMid * 0.4 + uMid * 0.6) * react;
  float highSpark = (uHighMid * 0.45 + uHigh * 0.55) * react;
  float beat = uBeatPulse * react;

  float dist = length(uv);
  float ang = atan(uv.y, uv.x);

  // Subtle dark optical chamber background with radial studio falloff
  vec3 col = uBg * (0.78 + 0.42 * exp(-dist * dist * 1.6));

  // Faint angled chromatic light beams refracting out from the prism core
  float beamAng = ang + uTime * 0.08 + uStereoBalance * 0.12 * react;
  float beamPattern = pow(max(0.0, cos(beamAng * 3.0)), 6.0) * 0.75
                    + pow(max(0.0, sin(beamAng * 6.0 - 0.6)), 10.0) * 0.45;
  float beamMask = smoothstep(0.06, 0.32, dist) * exp(-dist * 1.55);
  vec3 beamCol = mix(uPrimary, uSecondary, 0.5 + 0.5 * sin(beamAng * 2.0));
  beamCol = mix(beamCol, uAccent, clamp(0.28 + uCentroid * 0.26 + 0.30 * cos(beamAng * 3.0 - uTime * 0.2), 0.0, 1.0));
  col += beamCol * beamPattern * beamMask * (0.14 + uEnergy * 0.24 * react + beat * 0.18) * (0.55 + uBloom * 0.45);

  // Optical refraction concentric rings reacting to bass & spectrum
  int ringCount = uQuality < 0.25 ? 2 : 3;
  for (int i = 0; i < 3; i++) {
    if (i >= ringCount) break;
    float fi = float(i);
    float ringR = 0.23 + fi * 0.085 + bassHit * (0.025 + fi * 0.015) + beat * 0.018;
    float spec = texture(uAudioTex, vec2(clamp(abs(ang) / 3.14159 * 0.85 + fi * 0.05, 0.02, 0.98), 0.25)).r;
    float rDist = abs(dist - (ringR + spec * 0.026 * react * (0.6 + fi * 0.25)));
    float line = exp(-rDist * (135.0 - fi * 28.0));
    float halo = exp(-rDist * (22.0 - fi * 4.0));
    vec3 rc = i == 0 ? uHighlight : (i == 1 ? uPrimary : uSecondary);
    col += rc * (line * 0.58 + halo * 0.14 * (0.55 + uBloom * 0.45)) * (0.34 + uEnergy * 0.42 * react + beat * 0.24);
  }

  // Faceted rotating crystal prism core (hex outer + dual counter-rotating triangles)
  float scale = 1.0 - bassHit * 0.09 - beat * 0.06;
  vec2 cp = uv * scale;
  float rotA = uTime * 0.26 + uStereoBalance * 0.22 * react;
  vec2 hp = rot2(rotA) * cp;
  vec2 tp1 = rot2(-rotA * 1.35 + 0.52) * cp;
  vec2 tp2 = rot2(rotA * 1.1 - 1.04) * cp;

  float hexR = 0.155 + bassHit * 0.02;
  float dHex = sdHexagon(hp, hexR);
  float dTri1 = sdTri(tp1, hexR * 0.72);
  float dTri2 = sdTri(tp2, hexR * 0.72);

  // Chromatic dispersion inside crystal via offset RGB evaluations
  vec2 dispOff = normalize(cp + vec2(0.0001, 0.0002)) * (0.009 + uPeak * 0.015 * react + beat * 0.012);
  float dHexR = sdHexagon(rot2(rotA) * (cp + dispOff), hexR);
  float dHexB = sdHexagon(rot2(rotA) * (cp - dispOff), hexR);

  float glassMask = smoothstep(0.006, -0.006, dHex);
  float glassR = smoothstep(0.008, -0.008, dHexR);
  float glassB = smoothstep(0.008, -0.008, dHexB);

  // Interior crystal refraction & facet shading
  if (glassMask > 0.001 || glassR > 0.001 || glassB > 0.001) {
    float facetAngle = floor((atan(hp.y, hp.x) + 3.14159) / 1.0471975) * 1.0471975;
    vec2 fNorm = vec2(cos(facetAngle), sin(facetAngle));
    float fShade = 0.5 + 0.5 * dot(fNorm, normalize(vec2(cos(uTime * 0.5), sin(uTime * 0.4))));
    float fresnel = pow(clamp(1.0 + dHex / hexR, 0.0, 1.0), 2.3);

    vec3 refractR = dispersionField(hp + dispOff * 4.5, uTime, bassHit, midFlow, 0.1);
    vec3 refractG = dispersionField(hp, uTime, bassHit, midFlow, 0.5);
    vec3 refractB = dispersionField(hp - dispOff * 4.5, uTime, bassHit, midFlow, 0.9);
    vec3 innerCol = vec3(refractR.r, refractG.g, refractB.b);

    // Internal triangular facet ridges
    float ridge1 = exp(-abs(dTri1) * 120.0);
    float ridge2 = exp(-abs(dTri2) * 120.0);
    float spoke = exp(-min(abs(hp.y), min(abs(hp.x * 0.866 - hp.y * 0.5), abs(hp.x * 0.866 + hp.y * 0.5))) * 110.0);

    vec3 crystal = innerCol * (0.42 + fShade * 0.35 + midFlow * 0.32);
    crystal += uHighlight * (fresnel * 0.55 + (ridge1 + ridge2) * 0.38 + spoke * 0.22);
    crystal += uPrimary * beat * 0.22;

    vec3 maskRgb = vec3(glassR, glassMask, glassB);
    col = mix(col, crystal, maskRgb * 0.88);
  }

  // Crisp glowing crystal outer edge & chromatic rim flare
  float edge = exp(-abs(dHex) * 145.0);
  float edgeHalo = exp(-abs(dHex) * 24.0);
  float edgeR = exp(-abs(dHexR) * 115.0);
  float edgeB = exp(-abs(dHexB) * 115.0);
  col += vec3(edgeR, edge, edgeB) * (0.72 + beat * 0.45 + highSpark * 0.35);
  col += mix(uPrimary, uHighlight, 0.45) * edgeHalo * (0.28 + bassHit * 0.26) * (0.6 + uBloom * 0.45);

  // Subtle floor caustic reflection glow beneath the prism
  vec2 fp = vec2(uv.x, (uv.y + 0.34) * 3.8);
  float floorPool = exp(-dot(fp, fp) * 5.2);
  col += mix(uPrimary, uSecondary, 0.42) * floorPool * (0.14 + uEnergy * 0.16 * react) * smoothstep(-0.18, -0.58, uv.y);

  // Delicate center glint
  float glint = exp(-dist * dist * 48.0);
  col += uHighlight * glint * (0.18 + uPeak * 0.32 * react + beat * 0.25);

  // Soft vignette + ACES + anti-banding grain
  float vig = smoothstep(1.45, 0.30, dist);
  col = mix(uBg * 0.55, col, mix(0.45, 1.0, vig));
  col = aces(col * 1.1);
  float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 97.0) - 0.5) * 0.015;
  col = clamp(col + grain, 0.0, 1.0);

  fragColor = vec4(col, 1.0);
}
`;

function rgba(rgb, a) {
  return `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${a})`;
}

export function createPrismResonance() {
  let gl = null;
  let ctx2d = null;
  let program = null;
  let uniforms = null;
  let vao = null;
  let rotAngle = 0;

  function renderOverlay(state) {
    if (!ctx2d) return;
    const { cssWidth, cssHeight, dpr, f, palette, params, time, dt, qualityValue } = state;
    ctx2d.save();
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, cssWidth, cssHeight);

    const cx = cssWidth * 0.5;
    const cy = cssHeight * 0.5;
    const unit = Math.min(cssWidth, cssHeight);
    const react = params.reactivity;
    const bassHit = (f.subBass * 0.6 + f.bass * 0.4) * react;
    const beat = f.beatPulse * react;

    rotAngle += dt * (0.12 + f.mid * 0.22 * react) * (0.4 + params.speed * 0.6);

    const priCol = rgba(palette.primary, 0.65);
    const secCol = rgba(palette.secondary, 0.52);
    const accCol = rgba(palette.accent, 0.6);
    const hiCol = rgba(palette.highlight, 0.85);

    ctx2d.globalCompositeOperation = 'lighter';

    // 1. Hairline optical instrument reticle arcs (ultra crisp gallery aesthetic)
    const arcR = unit * (0.375 + bassHit * 0.018);
    ctx2d.lineWidth = 1;
    ctx2d.strokeStyle = rgba(palette.highlight, 0.14 + f.high * 0.18 * react);
    for (let i = 0; i < 4; i++) {
      const start = rotAngle * 0.45 + i * Math.PI * 0.5 + 0.18;
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, arcR, start, start + 0.95);
      ctx2d.stroke();
    }

    // Subtle outer tick marks
    const tickCount = qualityValue < 0.25 ? 36 : 48;
    ctx2d.strokeStyle = rgba(palette.accent, 0.18 + f.highMid * 0.2 * react);
    ctx2d.beginPath();
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2 + rotAngle * 0.12;
      const major = i % 6 === 0;
      const r0 = unit * 0.415;
      const r1 = r0 + (major ? 9 : 4);
      ctx2d.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx2d.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx2d.stroke();

    // 2. Mirrored radial spectrum petals around the crystal prism
    const petals = qualityValue < 0.25 ? 32 : 48;
    const baseR = unit * (0.215 + bassHit * 0.022 + beat * 0.016);
    const maxLen = unit * (0.145 + params.bloom * 0.04);
    const spec = f.spectrum;

    for (let i = 0; i < petals; i++) {
      const t = i / petals;
      // Symmetric mirror from top & bottom for balanced cathedral optics
      const binIdx = Math.min(127, Math.floor((t < 0.5 ? t * 2 : (1 - t) * 2) * 96));
      const amp = (spec ? spec[binIdx] : 0.12) * react;
      const len = 3 + Math.pow(amp, 1.15) * maxLen;

      const a = t * Math.PI * 2 - Math.PI * 0.5 + rotAngle * 0.08;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const px = -sin;
      const py = cos;
      const halfW = (unit * 0.0045) * (0.65 + amp * 1.1);

      const x0 = cx + cos * baseR;
      const y0 = cy + sin * baseR;
      const x1 = cx + cos * (baseR + len);
      const y1 = cy + sin * (baseR + len);

      const petalAlpha = Math.min(0.92, 0.22 + amp * 0.65 + beat * 0.14);
      ctx2d.fillStyle = i % 3 === 0
        ? rgba(palette.highlight, petalAlpha * 0.62)
        : (i % 2 === 0 ? rgba(palette.primary, petalAlpha * 0.58) : rgba(palette.secondary, petalAlpha * 0.55));

      ctx2d.beginPath();
      ctx2d.moveTo(x0 + px * halfW, y0 + py * halfW);
      ctx2d.lineTo(x1, y1);
      ctx2d.lineTo(x0 - px * halfW, y0 - py * halfW);
      ctx2d.closePath();
      ctx2d.fill();
    }

    // 3. Orbiting stereo-balanced harmonic filaments & satellite nodes
    const orbitCount = qualityValue < 0.25 ? 2 : 3;
    for (let o = 0; o < orbitCount; o++) {
      const tilt = (o - 1) * 0.52 + f.stereoBalance * 0.35 * react;
      const rx = unit * (0.28 + o * 0.048 + bassHit * 0.015);
      const ry = unit * (0.11 + o * 0.025 + f.mid * 0.03 * react);
      const spin = time * (0.22 + o * 0.09) * (o % 2 === 0 ? 1 : -1);

      ctx2d.save();
      ctx2d.translate(cx, cy);
      ctx2d.rotate(tilt + spin * 0.18);

      ctx2d.strokeStyle = o === 0 ? priCol : (o === 1 ? accCol : secCol);
      ctx2d.globalAlpha = 0.24 + f.mid * 0.28 * react;
      ctx2d.lineWidth = o === 0 ? 1.4 : 1.0;
      ctx2d.beginPath();
      ctx2d.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx2d.stroke();

      // Orbiting luminous satellite bead
      const satA = spin * (1.8 + o * 0.5);
      const sx = Math.cos(satA) * rx;
      const sy = Math.sin(satA) * ry;
      ctx2d.globalAlpha = 0.55 + f.high * 0.35 * react;
      ctx2d.fillStyle = hiCol;
      ctx2d.beginPath();
      ctx2d.arc(sx, sy, 2.2 + beat * 2.2, 0, Math.PI * 2);
      ctx2d.fill();

      ctx2d.restore();
    }

    ctx2d.restore();
  }

  return {
    id: 'prism',
    usesWebGL: true,
    usesOverlay2D: true,

    init(webgl, overlay2d, helpers) {
      gl = webgl;
      ctx2d = overlay2d;
      program = helpers.createFullscreenProgram(gl, FRAG_SRC, 'PrismResonance');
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

      renderOverlay(state);
    },

    dispose() {
      if (gl && program) {
        gl.deleteProgram(program);
      }
      program = null;
      uniforms = null;
      gl = null;
      ctx2d = null;
    },
  };
}
