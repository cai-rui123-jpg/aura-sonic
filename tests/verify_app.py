#!/usr/bin/env python3
"""Automated verification suite for AURA // SONIC V2.

Checks:
1. All required V2 files listed in ARCHITECTURE.md exist.
2. JS ES module import/export paths & bindings resolve cleanly (including scan-worker.js).
3. V2 visual matrix integrity: 12 palettes × 6 architectures × 8 formations = 576 presets,
   plus >= 24 curated presets in js/visuals/preset-matrix.js.
4. Zero external CDN links in index.html and css/styles.css (offline / GitHub Pages safe).
5. .github/workflows/pages.yml stages static assets cleanly and excludes server/ and tests/.
6. Python syntax compilation (py_compile) of server/analyze_server.py and port 8799 policy.
7. Live FastAPI server benchmark on 127.0.0.1:8799:
   - GET /api/health returns ok
   - GET / returns 200 HTML
   - POST /api/analyze on a synthetic 30s stereo WAV returns full V2 songReport
     with instrumentProfile, instrumentCurves (8 × 120), events, topInstruments,
     and scanTimeMs < 30000.
"""

from __future__ import annotations

import argparse
import io
import json
import math
import os
import py_compile
import re
import socket
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER_PORT = 8799
SERVER_URL = f"http://127.0.0.1:{SERVER_PORT}"

REQUIRED_FILES = [
    # Docs & config
    "ARCHITECTURE.md",
    "README.md",
    "LICENSE",
    ".gitignore",
    ".github/workflows/pages.yml",
    "tests/verify_app.py",
    # UI shell (V2)
    "index.html",
    "css/styles.css",
    "js/app.js",
    "js/ui/hud.js",
    "js/ui/waveform.js",
    "js/ui/inspector.js",
    "js/ui/analysis-card.js",
    "js/ui/preset-browser.js",
    "js/ui/instrument-radar.js",
    # Audio core (V2) & optional server
    "js/audio/analyzer.js",
    "js/audio/offline-scanner.js",
    "js/audio/scan-worker.js",
    "js/audio/demo-synth.js",
    "server/analyze_server.py",
    "server/requirements.txt",
    "start_aura.bat",
    # Visual engine (V2)
    "js/visuals/palettes.js",
    "js/visuals/preset-matrix.js",
    "js/visuals/engine.js",
    "js/visuals/cathedral-3d.js",
    "js/visuals/nebula-sphere-3d.js",
    "js/visuals/cyber-tunnel-3d.js",
    "js/visuals/prism-lotus-3d.js",
    "js/visuals/ink-pavilion-3d.js",
    "js/visuals/particle-galaxy-3d.js",
    "js/visuals/luminous-bloom.js",
]

EXPECTED_PALETTES = [
    "aurora",
    "inkgold",
    "sakura",
    "glacier",
    "ember",
    "cyber",
    "emerald",
    "pearl",
    "cosmos",
    "sunset",
    "roseice",
    "obsidian",
]

EXPECTED_ARCHITECTURES = [
    "cathedral3d",
    "nebulaSphere",
    "cyberTunnel",
    "prismLotus",
    "inkPavilion",
    "particleGalaxy",
]

EXPECTED_FORMATIONS = [
    "sphere",
    "torus",
    "helix",
    "spiral",
    "columns",
    "matrix",
    "lotus",
    "waves",
]

EXPECTED_INSTRUMENTS = [
    "kick",
    "subBass",
    "snare",
    "hihat",
    "vocal",
    "guitarKeys",
    "synthPad",
    "fxRiser",
]

OPTIONAL_ASSETS = [
    "assets/ui-hero-backdrop.png",
    "assets/ui-ink-texture.png",
    "assets/ui-prism-cover.png",
]


class Reporter:
    def __init__(self) -> None:
        self.passed = 0
        self.failed = 0
        self.skipped = 0
        self.warnings = 0

    def ok(self, label: str, detail: str = "") -> None:
        self.passed += 1
        print(f"[PASS] {label}" + (f" — {detail}" if detail else ""))

    def fail(self, label: str, detail: str = "") -> None:
        self.failed += 1
        print(f"[FAIL] {label}" + (f" — {detail}" if detail else ""))

    def skip(self, label: str, detail: str = "") -> None:
        self.skipped += 1
        print(f"[SKIP] {label}" + (f" — {detail}" if detail else ""))

    def info(self, label: str, detail: str = "") -> None:
        print(f"[INFO] {label}" + (f" — {detail}" if detail else ""))

    def warn(self, label: str, detail: str = "") -> None:
        self.warnings += 1
        print(f"[WARN] {label}" + (f" — {detail}" if detail else ""))


def strip_js_comments(src: str) -> str:
    """Remove // line comments and /* ... */ block comments while preserving strings."""
    pattern = re.compile(
        r"""("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|//[^\n]*|/\*[\s\S]*?\*/"""
    )
    return pattern.sub(lambda m: m.group(1) if m.group(1) is not None else "", src)


def extract_js_exports(src: str) -> tuple[set[str], bool]:
    """Return (named_exports, has_default_export) using lightweight regex."""
    cleaned = strip_js_comments(src)
    named: set[str] = set()
    has_default = bool(re.search(r"\bexport\s+default\b", cleaned))

    for m in re.finditer(
        r"\bexport\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)",
        cleaned,
    ):
        named.add(m.group(1))

    for m in re.finditer(r"\bexport\s*\{([^}]*)\}", cleaned):
        for item in m.group(1).split(","):
            item = item.strip()
            if not item:
                continue
            parts = re.split(r"\s+as\s+", item)
            exported_name = parts[-1].strip()
            if exported_name == "default":
                has_default = True
            elif exported_name:
                named.add(exported_name)

    return named, has_default


def check_required_files(rep: Reporter) -> None:
    missing = [rel for rel in REQUIRED_FILES if not (ROOT / rel).is_file()]
    if missing:
        rep.fail("Required V2 files", f"Missing {len(missing)}: {', '.join(missing)}")
    else:
        rep.ok("Required V2 files", f"All {len(REQUIRED_FILES)} files present")

    present_assets = [rel for rel in OPTIONAL_ASSETS if (ROOT / rel).is_file()]
    missing_assets = [rel for rel in OPTIONAL_ASSETS if rel not in present_assets]
    if present_assets:
        rep.info("Optional Flow assets present", ", ".join(present_assets))
    if missing_assets:
        rep.info("Optional Flow assets absent (graceful fallback expected)", ", ".join(missing_assets))


def check_js_modules(rep: Reporter) -> None:
    js_files = sorted((ROOT / "js").rglob("*.js")) if (ROOT / "js").is_dir() else []
    if not js_files:
        rep.fail("JS ES modules", "No .js files found under js/")
        return

    export_cache: dict[Path, tuple[set[str], bool]] = {}
    wildcard_reexport_files: set[Path] = set()
    for f in js_files:
        cleaned = strip_js_comments(f.read_text(encoding="utf-8", errors="replace"))
        export_cache[f.resolve()] = extract_js_exports(cleaned)
        if re.search(r"""\bexport\s+\*\s+from\s*["'][^"']+["']""", cleaned):
            wildcard_reexport_files.add(f.resolve())

    import_re = re.compile(
        r"""\b(?:import|export)\s+(?:(?P<clause>[^"';]+?)\s+from\s+)?["'](?P<spec>[^"']+)["']""",
        re.MULTILINE,
    )
    dynamic_import_re = re.compile(r"""\bimport\s*\(\s*["'](?P<spec>[^"']+)["']\s*\)""")
    worker_url_re = re.compile(r"""new\s+URL\(\s*["'](?P<spec>\.[^"']+)["']\s*,\s*import\.meta\.url\s*\)""")

    broken_paths: list[str] = []
    missing_symbols: list[str] = []
    checked_edges = 0

    def validate_spec(src_file: Path, spec: str, clause: str | None) -> None:
        nonlocal checked_edges
        if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", spec) or spec.startswith("//"):
            broken_paths.append(f"{src_file.relative_to(ROOT)} -> external URL '{spec}'")
            return
        if not spec.startswith("."):
            broken_paths.append(f"{src_file.relative_to(ROOT)} -> bare specifier '{spec}'")
            return

        target = (src_file.parent / spec).resolve()
        checked_edges += 1
        if not target.is_file():
            broken_paths.append(f"{src_file.relative_to(ROOT)} -> missing '{spec}'")
            return

        if not clause or target not in export_cache or target in wildcard_reexport_files:
            return

        named_exports, has_default = export_cache[target]
        clause_norm = " ".join(clause.split())
        if clause_norm.startswith("* as "):
            return

        brace_match = re.search(r"\{([^}]*)\}", clause_norm)
        before_brace = clause_norm.split("{")[0].strip().rstrip(",").strip()
        if before_brace and not before_brace.startswith("*") and not before_brace.startswith("type "):
            if not has_default:
                missing_symbols.append(
                    f"{src_file.relative_to(ROOT)} imports default from '{spec}', but no default export found"
                )
        if brace_match and not clause_norm.startswith("export "):
            for item in brace_match.group(1).split(","):
                item = item.strip()
                if not item:
                    continue
                orig = re.split(r"\s+as\s+", item)[0].strip()
                if orig and orig not in named_exports:
                    missing_symbols.append(
                        f"{src_file.relative_to(ROOT)} imports '{{{orig}}}' from '{spec}', not in exports {sorted(named_exports)}"
                    )

    for f in js_files:
        cleaned = strip_js_comments(f.read_text(encoding="utf-8", errors="replace"))
        for m in import_re.finditer(cleaned):
            validate_spec(f, m.group("spec"), m.group("clause"))
        for m in dynamic_import_re.finditer(cleaned):
            validate_spec(f, m.group("spec"), None)
        for m in worker_url_re.finditer(cleaned):
            validate_spec(f, m.group("spec"), None)

    if broken_paths:
        rep.fail("JS ES module paths", "; ".join(broken_paths[:8]))
    else:
        rep.ok("JS ES module paths", f"{len(js_files)} files, {checked_edges} relative imports/URLs resolved")

    if missing_symbols:
        rep.fail("JS named/default exports", "; ".join(missing_symbols[:8]))
    else:
        rep.ok("JS named/default exports", "All imported bindings match target exports")


def _extract_js_block(src: str, marker: str) -> str:
    """Extract the balanced { ... } or [ ... ] literal following a marker string."""
    idx = src.find(marker)
    if idx < 0:
        return ""
    start = -1
    open_ch = ""
    close_ch = ""
    for i in range(idx + len(marker), len(src)):
        ch = src[i]
        if ch in "{[":
            start = i
            open_ch = ch
            close_ch = "}" if ch == "{" else "]"
            break
    if start < 0:
        return ""

    depth = 0
    in_str: str | None = None
    escaped = False
    for i in range(start, len(src)):
        ch = src[i]
        if in_str:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_str:
                in_str = None
            continue
        if ch in ("'", '"', "`"):
            in_str = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return src[start : i + 1]
    return ""


def check_v2_matrix(rep: Reporter) -> None:
    palettes_file = ROOT / "js/visuals/palettes.js"
    matrix_file = ROOT / "js/visuals/preset-matrix.js"

    if not palettes_file.is_file() or not matrix_file.is_file():
        rep.fail("V2 preset matrix", "palettes.js or preset-matrix.js missing")
        return

    pal_src = strip_js_comments(palettes_file.read_text(encoding="utf-8", errors="replace"))
    mat_src = strip_js_comments(matrix_file.read_text(encoding="utf-8", errors="replace"))

    pal_block = _extract_js_block(pal_src, "export const PALETTES")
    arch_block = _extract_js_block(pal_src, "export const ARCHITECTURES")
    form_block = _extract_js_block(pal_src, "export const FORMATIONS")

    missing_pal = [p for p in EXPECTED_PALETTES if not re.search(rf"""\b{p}\s*:|["']{p}["']""", pal_block)]
    missing_arch = [a for a in EXPECTED_ARCHITECTURES if not re.search(rf"""["']{a}["']""", arch_block)]
    missing_form = [f for f in EXPECTED_FORMATIONS if not re.search(rf"""["']{f}["']""", form_block)]

    if missing_pal or missing_arch or missing_form:
        details = []
        if missing_pal:
            details.append(f"palettes missing {missing_pal}")
        if missing_arch:
            details.append(f"architectures missing {missing_arch}")
        if missing_form:
            details.append(f"formations missing {missing_form}")
        rep.fail("V2 6×8×12 registries", "; ".join(details))
    else:
        combo = len(EXPECTED_ARCHITECTURES) * len(EXPECTED_FORMATIONS) * len(EXPECTED_PALETTES)
        rep.ok("V2 6×8×12 registries", f"6 arch × 8 form × 12 palettes = {combo} verified")

    # Verify required exports and counts in preset-matrix.js
    named_exports, _ = extract_js_exports(mat_src)
    req_exports = {"TOTAL_PRESETS", "PRESET_LIST", "CURATED_PRESETS", "getPresetById", "getRandomPreset", "filterPresets"}
    missing_exp = sorted(req_exports - named_exports)
    if missing_exp:
        rep.fail("preset-matrix.js exports", f"Missing: {', '.join(missing_exp)}")
    else:
        # Confirm TOTAL_PRESETS is 576 or product of the 3 registries
        total_ok = bool(
            re.search(r"\bTOTAL_PRESETS\s*=\s*576\b", mat_src)
            or re.search(r"\bTOTAL_PRESETS\s*=\s*ARCHITECTURES\.length\s*\*\s*FORMATIONS\.length\s*\*\s*PALETTES_?.*length", mat_src)
            or re.search(r"\bTOTAL_PRESETS\s*=\s*PRESET_LIST\.length\b", mat_src)
            or re.search(r"\bTOTAL_PRESETS\s*=\s*[^;\n]*(?:6\s*\*\s*8\s*\*\s*12|length)", mat_src)
        )
        # Count curated preset entries accurately (supports CURATED_SPECS { id: 'arch__form__pal' } and object specs)
        curated_block = (
            _extract_js_block(mat_src, "CURATED_SPECS")
            or _extract_js_block(mat_src, "CURATED_SEED")
            or _extract_js_block(mat_src, "CURATED_PRESETS")
        )
        curated_count = len(re.findall(r"""\bid\s*:\s*["'][^"']+__[^"']+__[^"']+["']""", curated_block))
        if curated_count == 0:
            curated_count = len(re.findall(r"""\{[^{}]*\b(?:archId|arch)\s*:[^{}]*\}""", curated_block))
        if curated_count == 0:
            curated_count = len(
                re.findall(
                    rf"""["'](?:{'|'.join(EXPECTED_ARCHITECTURES)})["']""",
                    curated_block,
                )
            )
        if not total_ok:
            rep.fail("TOTAL_PRESETS === 576", "Could not confirm TOTAL_PRESETS equals 576")
        elif curated_count < 24:
            rep.fail("CURATED_PRESETS >= 24", f"Detected only {curated_count} curated entries (expected >= 24)")
        else:
            rep.ok("preset-matrix.js V2 contract", f"TOTAL_PRESETS=576 path verified, CURATED_PRESETS>={curated_count}")

    # Verify engine.js wires all 6 3D scenes & new methods
    engine_file = ROOT / "js/visuals/engine.js"
    if engine_file.is_file():
        eng_src = strip_js_comments(engine_file.read_text(encoding="utf-8", errors="replace"))
        req_methods = ["applyPreset", "setFormation", "setCameraMode", "triggerSectionEvent", "setInstrumentBoost", "getCurrentPresetInfo"]
        missing_m = [m for m in req_methods if not re.search(rf"\b{m}\s*\(", eng_src)]
        if missing_m:
            rep.fail("VisualEngine V2 methods", f"Missing: {', '.join(missing_m)}")
        else:
            rep.ok("VisualEngine V2 methods", f"All {len(req_methods)} V2 methods present")


def check_index_offline_safe(rep: Reporter) -> None:
    index_path = ROOT / "index.html"
    if not index_path.is_file():
        rep.fail("index.html offline check", "index.html not found")
        return

    html_nc = re.sub(r"<!--[\s\S]*?-->", "", index_path.read_text(encoding="utf-8", errors="replace"))
    external_refs: list[str] = []

    for m in re.finditer(r"""\b(?:src|href|poster)\s*=\s*["']([^"']+)["']""", html_nc, re.IGNORECASE):
        val = m.group(1).strip()
        if re.match(r"^(?:https?:)?//", val, re.IGNORECASE):
            external_refs.append(val)
        elif val and not val.startswith(("#", "data:", "blob:", "mailto:", "javascript:")):
            rel = val.split("?")[0].split("#")[0].lstrip("./")
            if rel and not (ROOT / rel).exists() and rel not in OPTIONAL_ASSETS:
                rep.warn("index.html local ref missing", val)

    for m in re.finditer(r"""url\(\s*["']?((?:https?:)?//[^"')]+)""", html_nc, re.IGNORECASE):
        external_refs.append(m.group(1))
    for m in re.finditer(r"""@import\s+["']((?:https?:)?//[^"']+)""", html_nc, re.IGNORECASE):
        external_refs.append(m.group(1))

    css_path = ROOT / "css/styles.css"
    css_external: list[str] = []
    if css_path.is_file():
        css = re.sub(r"/\*[\s\S]*?\*/", "", css_path.read_text(encoding="utf-8", errors="replace"))
        for m in re.finditer(r"""(?:url\(\s*["']?|@import\s+(?:url\(\s*)?["']?)((?:https?:)?//[^"')]+)""", css, re.IGNORECASE):
            css_external.append(m.group(1))

    if external_refs:
        rep.fail("index.html zero external CDN", f"Found: {', '.join(external_refs)}")
    else:
        rep.ok("index.html zero external CDN", "Offline & GitHub Pages safe")

    if css_external:
        rep.fail("css/styles.css zero external CDN", f"Found: {', '.join(css_external)}")
    elif css_path.is_file():
        rep.ok("css/styles.css zero external CDN", "No remote fonts/URLs")


def check_pages_workflow(rep: Reporter) -> None:
    wf_path = ROOT / ".github/workflows/pages.yml"
    if not wf_path.is_file():
        rep.fail("GitHub Pages workflow", ".github/workflows/pages.yml missing")
        return

    wf = wf_path.read_text(encoding="utf-8", errors="replace")
    checks = [
        ("actions/deploy-pages" in wf, "uses deploy-pages action"),
        ("actions/upload-pages-artifact" in wf, "uses upload-pages-artifact"),
        ("cp index.html _site/" in wf, "stages index.html"),
        ("cp -r css _site/css" in wf, "stages css/"),
        ("cp -r js _site/js" in wf, "stages js/"),
        ("cp -r server" not in wf and "cp -r tests" not in wf, "excludes server/ and tests/"),
        ("\t" not in wf, "no tab indentation"),
    ]
    failed_items = [msg for ok, msg in checks if not ok]
    if failed_items:
        rep.fail("GitHub Pages workflow", f"Failed: {', '.join(failed_items)}")
    else:
        rep.ok("GitHub Pages workflow", "Clean static staging verified")


def check_python_syntax_and_ports(rep: Reporter) -> bool:
    server_file = ROOT / "server/analyze_server.py"
    if not server_file.is_file():
        rep.fail("Python server syntax", "server/analyze_server.py missing")
        return False

    try:
        py_compile.compile(str(server_file), doraise=True)
        rep.ok("Python server syntax", "py_compile succeeded")
    except py_compile.PyCompileError as exc:
        rep.fail("Python server syntax", str(exc))
        return False

    server_src = server_file.read_text(encoding="utf-8", errors="replace")
    if "8799" not in server_src:
        rep.fail("Server port policy", "Port 8799 not found in server/analyze_server.py")
    elif re.search(r"(?:port\s*[=:]\s*8765|127\.0\.0\.1:8765)", server_src):
        rep.fail("Server port policy", "Forbidden port 8765 referenced in analyze_server.py")
    else:
        rep.ok("Server port policy", "Uses 8799 (avoids reserved 8765)")

    scanner_file = ROOT / "js/audio/offline-scanner.js"
    if scanner_file.is_file():
        scanner_src = scanner_file.read_text(encoding="utf-8", errors="replace")
        if re.search(r"127\.0\.0\.1:8765|localhost:8765", scanner_src):
            rep.fail("Client endpoint port", "offline-scanner.js still references 8765")
        elif "8799" in scanner_src:
            rep.ok("Client endpoint port", "offline-scanner.js targets 8799")
        else:
            rep.warn("Client endpoint port", "Port 8799 not found in offline-scanner.js")

    return True


def make_synthetic_stereo_wav_bytes(duration_sec: float = 30.0, sample_rate: int = 22050) -> bytes:
    """Generate a rich 30s stereo 16-bit WAV (124 BPM kick/snare/hat/pad/vocal-tone/riser)."""
    n_samples = int(duration_sec * sample_rate)
    try:
        import numpy as np

        t = np.arange(n_samples, dtype=np.float32) / float(sample_rate)
        beat = 60.0 / 124.0
        bt = np.mod(t, beat)
        b2t = np.mod(t + beat, beat * 2.0)

        # Kick (every beat) + sub bass
        kick_env = np.exp(-bt * 18.0)
        kick = kick_env * np.sin(2.0 * np.pi * (52.0 + 100.0 * np.exp(-bt * 26.0)) * bt)
        sub = 0.28 * np.sin(2.0 * np.pi * 55.0 * t) * (0.4 + 0.6 * (t > 8.0))

        # Snare (beats 2 & 4) + crisp hi-hat (off-beats)
        rng = np.random.default_rng(42)
        noise = rng.uniform(-1.0, 1.0, size=n_samples).astype(np.float32)
        snare_env = np.exp(-b2t * 20.0)
        snare = 0.35 * snare_env * (0.65 * noise + 0.35 * np.sin(2.0 * np.pi * 210.0 * b2t))
        ht = np.mod(t + beat * 0.5, beat)
        hihat = 0.16 * np.exp(-ht * 55.0) * (noise - np.roll(noise, 1))

        # Harmonic keys/vocal/pad + subtle build riser (t in 4..8s)
        pad_l = 0.14 * np.sin(2.0 * np.pi * 220.0 * t) + 0.08 * np.sin(2.0 * np.pi * 329.6 * t)
        pad_r = 0.14 * np.sin(2.0 * np.pi * 220.0 * t + 0.6) + 0.08 * np.sin(2.0 * np.pi * 392.0 * t)
        vocal = 0.18 * np.sin(2.0 * np.pi * 660.0 * t + 0.4 * np.sin(2.0 * np.pi * 5.0 * t)) * ((t > 10.0) & (t < 24.0))
        riser_mask = (t > 4.0) & (t < 8.0)
        riser_f = np.where(riser_mask, 300.0 + 900.0 * ((t - 4.0) / 4.0), 0.0)
        riser = np.where(riser_mask, 0.18 * ((t - 4.0) / 4.0) * np.sin(2.0 * np.pi * riser_f * t), 0.0)

        # Macro drop envelope
        section_gain = np.where(t < 4.0, 0.45, np.where(t < 8.0, 0.65, np.where(t < 24.0, 1.0, 0.5)))

        left = np.clip((0.55 * kick + sub + snare + hihat + pad_l + vocal + riser) * section_gain, -0.98, 0.98)
        right = np.clip((0.55 * kick + sub + snare + hihat * 0.9 + pad_r + vocal * 0.85 + riser) * section_gain, -0.98, 0.98)

        interleaved = np.empty(n_samples * 2, dtype=np.int16)
        interleaved[0::2] = (left * 32767.0).astype(np.int16)
        interleaved[1::2] = (right * 32767.0).astype(np.int16)
        pcm_bytes = interleaved.tobytes()
    except ImportError:
        beat = 60.0 / 124.0
        frames = bytearray()
        for i in range(n_samples):
            t = i / sample_rate
            bt = t % beat
            kick = math.exp(-bt * 18.0) * math.sin(2.0 * math.pi * 65.0 * bt)
            pad = 0.2 * math.sin(2.0 * math.pi * 220.0 * t)
            v = max(-0.98, min(0.98, 0.65 * kick + pad))
            s = int(v * 32767)
            frames.extend(struct.pack("<hh", s, s))
        pcm_bytes = bytes(frames)

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


def encode_multipart_file(field_name: str, filename: str, content_type: str, data: bytes) -> tuple[bytes, str]:
    boundary = f"----AuraSonicVerify{int(time.time() * 1000)}"
    body = b"".join(
        [
            f"--{boundary}\r\n".encode("ascii"),
            f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode("utf-8"),
            f"Content-Type: {content_type}\r\n\r\n".encode("ascii"),
            data,
            f"\r\n--{boundary}--\r\n".encode("ascii"),
        ]
    )
    return body, f"multipart/form-data; boundary={boundary}"


def port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def check_server_runtime(rep: Reporter, port: int = SERVER_PORT) -> None:
    try:
        import fastapi  # noqa: F401
        import uvicorn  # noqa: F401
    except ImportError as exc:
        rep.skip("Server runtime test", f"Optional dependency missing ({exc.name})")
        return

    base_url = f"http://127.0.0.1:{port}"
    proc: subprocess.Popen[bytes] | None = None

    if port_in_use(port):
        # If the live server on port is already V2, test it in-place without disturbing it
        try:
            with urllib.request.urlopen(f"{base_url}/api/health", timeout=1.5) as resp:
                if resp.status == 200:
                    existing_health = json.loads(resp.read().decode("utf-8"))
                    if str(existing_health.get("version", "")).startswith("2."):
                        rep.info("Server runtime test", f"Reusing running V2 server on {base_url}")
                    else:
                        temp_port = 8809
                        while port_in_use(temp_port) and temp_port < 8830:
                            temp_port += 1
                        rep.info("Server runtime test", f"Port {port} busy (non-V2); launching V2 on temp port {temp_port}")
                        port = temp_port
                        base_url = f"http://127.0.0.1:{port}"
                        env = os.environ.copy()
                        env["PYTHONUTF8"] = "1"
                        proc = subprocess.Popen(
                            [sys.executable, "-m", "uvicorn", "server.analyze_server:app", "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning"],
                            cwd=str(ROOT),
                            stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE,
                            env=env,
                        )
        except Exception:
            temp_port = 8809
            while port_in_use(temp_port) and temp_port < 8830:
                temp_port += 1
            rep.info("Server runtime test", f"Port {port} busy; launching V2 on temp port {temp_port}")
            port = temp_port
            base_url = f"http://127.0.0.1:{port}"
            env = os.environ.copy()
            env["PYTHONUTF8"] = "1"
            proc = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "server.analyze_server:app", "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning"],
                cwd=str(ROOT),
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                env=env,
            )
    else:
        server_script = ROOT / "server/analyze_server.py"
        env = os.environ.copy()
        env["PYTHONUTF8"] = "1"
        cmd = (
            [sys.executable, str(server_script)]
            if port == SERVER_PORT
            else [sys.executable, "-m", "uvicorn", "server.analyze_server:app", "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning"]
        )
        proc = subprocess.Popen(
            cmd,
            cwd=str(ROOT),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env=env,
        )

    try:
        health_data = None
        deadline = time.time() + 10.0
        while time.time() < deadline:
            if proc is not None and proc.poll() is not None:
                err_out = (proc.stderr.read() or b"").decode("utf-8", errors="replace").strip()
                rep.fail("Server startup", f"Exited early (code {proc.returncode}): {err_out[:300]}")
                return
            try:
                with urllib.request.urlopen(f"{base_url}/api/health", timeout=1.0) as resp:
                    if resp.status == 200:
                        health_data = json.loads(resp.read().decode("utf-8"))
                        break
            except Exception:
                time.sleep(0.25)

        if health_data is None:
            rep.fail("GET /api/health", f"Timed out waiting for {base_url}/api/health")
            return

        status_val = str(health_data.get("status", "")).lower()
        if status_val == "ok" or health_data.get("ok") is True:
            rep.ok("GET /api/health", json.dumps(health_data, ensure_ascii=False))
        else:
            rep.fail("GET /api/health", f"Unexpected payload: {health_data}")

        # GET / -> 200 HTML
        try:
            with urllib.request.urlopen(f"{base_url}/", timeout=3.0) as resp:
                html = resp.read().decode("utf-8", errors="replace")
                ctype = resp.headers.get("Content-Type", "")
                if resp.status == 200 and "html" in ctype.lower() and len(html) > 100:
                    rep.ok("GET /", f"HTTP 200 ({len(html)} bytes, {ctype})")
                else:
                    rep.fail("GET /", f"Unexpected status={resp.status}, ctype={ctype}, len={len(html)}")
        except Exception as exc:
            rep.fail("GET /", str(exc))

        # POST /api/analyze with synthetic 30s stereo WAV
        wav_bytes = make_synthetic_stereo_wav_bytes(duration_sec=30.0, sample_rate=22050)
        body, content_type = encode_multipart_file("file", "verify_v2_30s_stereo.wav", "audio/wav", wav_bytes)
        req = urllib.request.Request(
            f"{base_url}/api/analyze",
            data=body,
            headers={"Content-Type": content_type},
            method="POST",
        )
        t0 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=30.0) as resp:
                report = json.loads(resp.read().decode("utf-8"))
                wall_ms = (time.perf_counter() - t0) * 1000.0
                required_v1 = {"bpm", "duration", "energyPeaks", "energyCurve", "bandBalance", "moodId", "sections"}
                required_v2 = {"scanTimeMs", "scanMode", "instrumentProfile", "instrumentCurves", "events", "topInstruments"}
                missing_keys = sorted((required_v1 | required_v2) - set(report.keys()))
                if resp.status != 200 or missing_keys:
                    rep.fail("POST /api/analyze (30s stereo V2)", f"status={resp.status}, missing={missing_keys}")
                    return

                inst_prof = report.get("instrumentProfile") or {}
                inst_curves = report.get("instrumentCurves") or {}
                missing_prof = [k for k in EXPECTED_INSTRUMENTS if k not in inst_prof]
                bad_curves = [k for k in EXPECTED_INSTRUMENTS if len(inst_curves.get(k) or []) != 120]
                scan_ms = float(report.get("scanTimeMs", 999999))

                if missing_prof or bad_curves:
                    rep.fail(
                        "POST /api/analyze V2 instruments",
                        f"missing_profile={missing_prof}, bad_curves_len={bad_curves}",
                    )
                elif scan_ms >= 30000:
                    rep.fail("POST /api/analyze speed budget", f"scanTimeMs={scan_ms:.0f}ms >= 30000ms")
                else:
                    top_names = [item.get("id") for item in (report.get("topInstruments") or [])[:3]]
                    rep.ok(
                        "POST /api/analyze (30s stereo V2)",
                        f"bpm={report.get('bpm')}, scanTimeMs={scan_ms:.0f}ms (wall={wall_ms:.0f}ms), "
                        f"events={len(report.get('events') or [])}, top={top_names}, mode={report.get('scanMode')}",
                    )
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:300]
            rep.fail("POST /api/analyze (30s stereo V2)", f"HTTP {exc.code}: {detail}")
        except Exception as exc:
            rep.fail("POST /api/analyze (30s stereo V2)", str(exc))
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=3.0)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=2.0)


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify AURA // SONIC V2 repository health")
    parser.add_argument("--skip-server", action="store_true", help="Skip live FastAPI server benchmark")
    parser.add_argument("--port", type=int, default=SERVER_PORT, help=f"Server port to test (default {SERVER_PORT})")
    args = parser.parse_args()

    print(f"=== AURA // SONIC V2 Verification ({ROOT}) ===")
    rep = Reporter()

    check_required_files(rep)
    check_js_modules(rep)
    check_v2_matrix(rep)
    check_index_offline_safe(rep)
    check_pages_workflow(rep)
    syntax_ok = check_python_syntax_and_ports(rep)

    if not args.skip_server and syntax_ok:
        check_server_runtime(rep, port=args.port)
    elif args.skip_server:
        rep.skip("Server runtime benchmark", "--skip-server passed")

    print(
        f"\nSummary: {rep.passed} passed, {rep.failed} failed, "
        f"{rep.skipped} skipped, {rep.warnings} warnings"
    )
    return 1 if rep.failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
