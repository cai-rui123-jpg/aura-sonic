"""
AURA // SONIC V2 — Optional Local Precision Audio Analysis Server
Binds strictly to 127.0.0.1:8799 (port 8765 is reserved for FlowAutoStudio!).

Serves:
  - Static web app from repository root on /
  - GET  /api/health  -> capability & status JSON
  - POST /api/analyze -> fast vectorized NumPy V2 songReport (< 3s typical)
                         including 8-instrument profile/curves, multi-type events,
                         topInstruments, BPM/beat grid, drops, sections, mood.
"""

from __future__ import annotations

import math
import os
import shutil
import subprocess
import tempfile
import time
import wave
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

try:
    from scipy.signal import butter, sosfilt  # type: ignore
    HAS_SCIPY = True
except Exception:
    HAS_SCIPY = False

REPO_ROOT = Path(__file__).resolve().parent.parent
PORT = 8799
TARGET_SR = 22050
HOP_SEC = 0.005  # 5ms precision onset hop
CURVE_POINTS = 240
INST_CURVE_POINTS = 120
MAX_ANALYZE_SECONDS = 600
FFMPEG_PATH = shutil.which("ffmpeg")

INST_LABELS = {
    "kick": "底鼓 Kick",
    "subBass": "贝斯 Sub",
    "snare": "军鼓 Snare",
    "hihat": "踩镲 Hi-Hat",
    "vocal": "人声 Vocal",
    "guitarKeys": "琴键/吉他 Keys",
    "synthPad": "氛围铺底 Pad",
    "fxRiser": "音效 FX",
}
INST_KEYS = list(INST_LABELS.keys())

app = FastAPI(title="AURA // SONIC V2 Precision Analyzer", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _clean_title(filename: str | None) -> str:
    if not filename:
        return "Untitled"
    return Path(filename).stem.strip() or "Untitled"


def _decode_with_ffmpeg(file_path: Path, sr: int = TARGET_SR) -> tuple[np.ndarray, int]:
    """Decode to mono f32 PCM (+ quick stereo width proxy if stereo via 2ch pipe)."""
    if not FFMPEG_PATH:
        raise RuntimeError("ffmpeg not found")
    cmd = [
        FFMPEG_PATH, "-nostdin", "-hide_banner", "-loglevel", "error",
        "-t", str(MAX_ANALYZE_SECONDS), "-i", str(file_path),
        "-ac", "2", "-ar", str(sr), "-f", "f32le", "-",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60)
    if proc.returncode != 0 or not proc.stdout:
        raise RuntimeError(proc.stderr.decode("utf-8", errors="ignore")[:240] or "ffmpeg decode failed")
    stereo = np.frombuffer(proc.stdout, dtype=np.float32).reshape(-1, 2).copy()
    return stereo, sr


def _decode_wav_stdlib(file_path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(file_path), "rb") as wf:
        n_channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        sr = wf.getframerate()
        n_frames = min(wf.getnframes(), sr * MAX_ANALYZE_SECONDS)
        raw = wf.readframes(n_frames)

    if sampwidth == 2:
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    elif sampwidth == 1:
        data = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    elif sampwidth == 4:
        data = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
    else:
        raise RuntimeError(f"Unsupported WAV sample width: {sampwidth}")

    if n_channels >= 2:
        arr = data.reshape(-1, n_channels)[:, :2].copy()
    else:
        arr = np.column_stack([data, data])

    if sr > TARGET_SR:
        step = max(1, int(round(sr / TARGET_SR)))
        arr = arr[::step].copy()
        sr = int(round(sr / step))
    return arr, sr


def _split_3_bands(signal: np.ndarray, sr: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    nyq = sr * 0.5
    if HAS_SCIPY and nyq > 3600:
        sos_low = butter(2, min(250.0 / nyq, 0.9), btype="lowpass", output="sos")
        sos_mid = butter(2, [min(250.0 / nyq, 0.45), min(3200.0 / nyq, 0.9)], btype="bandpass", output="sos")
        sos_high = butter(2, min(3200.0 / nyq, 0.9), btype="highpass", output="sos")
        return (
            sosfilt(sos_low, signal).astype(np.float32),
            sosfilt(sos_mid, signal).astype(np.float32),
            sosfilt(sos_high, signal).astype(np.float32),
        )
    freqs = np.fft.rfftfreq(len(signal), d=1.0 / sr)
    spec = np.fft.rfft(signal)
    return (
        np.fft.irfft(spec * (freqs <= 250.0), n=len(signal)).astype(np.float32),
        np.fft.irfft(spec * ((freqs > 250.0) & (freqs <= 3200.0)), n=len(signal)).astype(np.float32),
        np.fft.irfft(spec * (freqs > 3200.0), n=len(signal)).astype(np.float32),
    )


def _normalize_curve(arr: np.ndarray, count: int, power: float = 1.0) -> list[float]:
    m = float(np.max(arr)) if arr.size else 0.0
    if m <= 1e-6:
        return [0.0] * count
    norm = np.clip((arr / m) ** power, 0.0, 1.0)
    return [round(float(x), 4) for x in norm]


def _classify_mood(bpm: float, brightness: float, dynamic_range: float, band_balance: dict[str, float], energy_mean: float) -> tuple[str, str, list[str]]:
    bass, mid, high = band_balance["bass"], band_balance["mid"], band_balance["high"]
    if (bpm >= 118 and bass >= 0.42 and energy_mean >= 0.48) or (bpm >= 126 and energy_mean >= 0.44):
        return "ember", "炽烈脉冲", ["高燃律动", "强劲低频", "舞台能量"]
    if brightness >= 0.56 and (bpm >= 104 or high >= 0.24):
        return "sakura", "流光绯樱", ["清澈明亮", "轻盈跃动", "抒情梦幻"]
    if brightness >= 0.50 and dynamic_range >= 0.45 and bpm < 118:
        return "glacier", "凛冽星辉", ["通透空间", "冷调质感", "层次分明"]
    if mid >= 0.36 and 86 <= bpm <= 116 and brightness < 0.58:
        return "inkgold", "东方墨韵", ["温润叙事", "丝竹层次", "沉静留白"]
    return "aurora", "空灵深邃", ["星云氛围", "缓慢呼吸", "沉浸声场"]


def _extract_instruments_stft(mono: np.ndarray, diff: np.ndarray, sr: int, duration: float) -> tuple[dict[str, float], dict[str, list[float]], list[dict[str, Any]]]:
    """Ultra-fast vectorized NumPy STFT extracting 8-channel instrument profiles & 120-pt curves."""
    n_fft = 512
    n_samples = mono.size
    if n_samples < n_fft:
        zeros = [0.0] * INST_CURVE_POINTS
        return {k: 0.0 for k in INST_KEYS}, {k: zeros for k in INST_KEYS}, []

    target_frames = int(np.clip(duration * 12, 180, 1800))
    step = max(n_fft // 2, (n_samples - n_fft) // max(1, target_frames))
    starts = np.arange(0, n_samples - n_fft, step, dtype=np.int64)
    n_f = starts.size

    window = np.hanning(n_fft).astype(np.float32)
    idx_grid = starts[:, None] + np.arange(n_fft, dtype=np.int64)[None, :]

    # Compute STFT magnitude in fast vectorized batches
    mags = np.abs(np.fft.rfft(mono[idx_grid] * window, axis=1)).astype(np.float32) * (2.0 / n_fft)
    d_rms = np.sqrt(np.mean(diff[idx_grid] ** 2, axis=1) + 1e-10)
    m_rms = np.sqrt(np.mean(mono[idx_grid] ** 2, axis=1) + 1e-10)
    stereo_width = np.clip((d_rms / (m_rms + 1e-5)) * 1.6, 0.0, 1.0)

    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    def band_mean(f_lo: float, f_hi: float) -> np.ndarray:
        mask = (freqs >= f_lo) & (freqs <= f_hi)
        if not np.any(mask):
            return np.zeros(n_f, dtype=np.float32)
        return np.mean(mags[:, mask], axis=1)

    sub_m = band_mean(20.0, 105.0)
    kick_m = band_mean(35.0, 130.0)
    sn_lo = band_mean(170.0, 420.0)
    sn_hi = band_mean(1400.0, 5200.0)
    hat_m = band_mean(5800.0, min(freqs[-1], 16500.0))
    voc_mask = (freqs >= 300.0) & (freqs <= 3400.0)
    voc_slice = mags[:, voc_mask] + 1e-6
    voc_m = np.mean(voc_slice, axis=1)
    voc_peak = np.max(voc_slice, axis=1)
    key_m = band_mean(210.0, 2400.0)
    pad_m = band_mean(180.0, 1200.0)
    fx_m = band_mean(1800.0, min(freqs[-1], 10800.0))

    # Spectral flatness & crest inside vocal band
    flatness = np.clip(np.exp(np.mean(np.log(voc_slice), axis=1)) / (voc_m + 1e-6), 0.0, 1.0)
    tonality = np.clip(1.0 - flatness, 0.0, 1.0)
    crest = np.clip((voc_peak / (voc_m + 1e-6) - 1.2) / 5.2, 0.0, 1.0)

    # Spectral centroid
    f_norm = (freqs / max(1.0, freqs[-1])).astype(np.float32)
    centroid = np.clip((np.sum(mags * f_norm[None, :], axis=1) / (np.sum(mags, axis=1) + 1e-6)) ** 0.65, 0.0, 1.0)

    kick_t = np.maximum(0.0, np.diff(kick_m, prepend=kick_m[0]) * 2.6)
    sn_t = np.maximum(0.0, np.diff(sn_hi, prepend=sn_hi[0]) * 2.4)
    hat_t = np.maximum(0.0, np.diff(hat_m, prepend=hat_m[0]) * 3.8)
    rise_slope = np.maximum(0.0, np.diff(centroid, prepend=centroid[0])) * 2.8 + np.maximum(0.0, np.diff(fx_m, prepend=fx_m[0])) * 1.4

    series = {
        "kick": kick_m * 0.45 + kick_t,
        "subBass": sub_m * 1.15,
        "snare": np.sqrt(np.maximum(0.0, sn_lo * sn_hi)) * (0.65 + flatness * 0.8) + sn_t,
        "hihat": hat_m * 1.9 + hat_t,
        "vocal": voc_m * (0.45 + tonality * 1.2) * (0.6 + crest * 0.7),
        "guitarKeys": key_m * (0.55 + tonality * 0.75) * (1.15 - crest * 0.3),
        "synthPad": pad_m * (0.55 + stereo_width * 0.85) * (1.0 - np.minimum(0.45, kick_t * 1.5)),
        "fxRiser": fx_m * 0.55 + rise_slope * 1.65,
    }

    buckets = np.linspace(0, n_f, INST_CURVE_POINTS + 1, dtype=int)
    weights = {"hihat": 2.4, "fxRiser": 1.8, "snare": 1.9, "vocal": 1.35, "guitarKeys": 1.25}
    smooth_k = np.array([0.2, 0.6, 0.2], dtype=np.float32)

    curves: dict[str, list[float]] = {}
    raw_prof: dict[str, float] = {}
    for k in INST_KEYS:
        arr = series[k]
        raw_prof[k] = float(np.mean(arr)) * weights.get(k, 1.0)
        b_arr = np.zeros(INST_CURVE_POINTS, dtype=np.float32)
        for i in range(INST_CURVE_POINTS):
            s, e = min(buckets[i], n_f - 1), min(max(buckets[i] + 1, buckets[i + 1]), n_f)
            b_arr[i] = float(np.mean(arr[s:e]))
        sm = np.convolve(b_arr, smooth_k, mode="same")
        curves[k] = _normalize_curve(sm, INST_CURVE_POINTS, 0.9)

    max_p = max(raw_prof.values(), default=1e-6) or 1e-6
    profile = {k: round(float(np.clip(raw_prof[k] / max_p, 0.0, 1.0)), 3) for k in INST_KEYS}
    top = sorted(
        [{"id": k, "label": INST_LABELS[k], "score": profile[k]} for k in INST_KEYS],
        key=lambda x: x["score"],
        reverse=True,
    )[:3]
    return profile, curves, top


def _detect_drops(energy_curve: np.ndarray, duration: float, bpm: float) -> list[dict[str, Any]]:
    n = int(energy_curve.size)
    if n < 24 or duration < 14.0:
        return []
    dt = duration / n
    min_spacing = max(12.0, (60.0 / max(60.0, bpm)) * 16.0)
    p70, p85 = float(np.percentile(energy_curve, 70)), float(np.percentile(energy_curve, 85))
    high_thresh = max(0.56, p70 * 0.92)
    lb, la = max(3, int(round(5.0 / dt))), max(3, int(round(4.5 / dt)))

    candidates: list[tuple[float, float]] = []
    for i in range(lb, n - max(3, int(round(3.0 / dt)))):
        before = float(np.mean(energy_curve[i - lb : i]))
        after_seg = energy_curve[i : min(n, i + la)]
        after, peak = float(np.mean(after_seg)), float(np.max(after_seg))
        rise = after - before
        if after >= high_thresh and rise >= 0.14 and float(energy_curve[i]) >= before + 0.08:
            candidates.append((rise * 1.4 + after * 0.8 + peak * 0.25, i * dt))

    if not candidates:
        for i in range(int(n * 0.12), int(n * 0.90)):
            if energy_curve[i] >= p85 and energy_curve[i] >= energy_curve[i - 1] and energy_curve[i] >= energy_curve[i + 1]:
                candidates.append((float(energy_curve[i]), i * dt))

    candidates.sort(key=lambda x: x[0], reverse=True)
    picked: list[tuple[float, float]] = []
    for score, t in candidates:
        if len(picked) >= 4:
            break
        if all(abs(t - pt) >= min_spacing for _, pt in picked):
            picked.append((score, t))

    picked.sort(key=lambda x: x[1])
    max_s = max((s for s, _ in picked), default=0.001)
    return [
        {"time": round(float(t), 2), "strength": round(float(np.clip(0.55 + (s / max_s) * 0.45, 0.0, 1.0)), 2), "label": f"高能主段 #{idx + 1}"}
        for idx, (s, t) in enumerate(picked)
    ]


def _build_sections(energy_curve: np.ndarray, duration: float, drops: list[dict[str, Any]]) -> list[dict[str, Any]]:
    n = int(energy_curve.size)
    if n < 12 or duration <= 0:
        return [{"start": 0.0, "end": round(duration, 2), "label": "Intro", "energy": 0.4}]

    def avg_slice(s_sec: float, e_sec: float) -> float:
        i0 = max(0, min(n - 1, int(math.floor((s_sec / duration) * n))))
        i1 = max(i0 + 1, min(n, int(math.ceil((e_sec / duration) * n))))
        return round(float(np.mean(energy_curve[i0:i1])), 3)

    if duration < 22.0:
        s1, s2 = duration * 0.22, duration * 0.78
        return [
            {"start": 0.0, "end": round(s1, 2), "label": "Intro", "energy": avg_slice(0.0, s1)},
            {"start": round(s1, 2), "end": round(s2, 2), "label": "Drop", "energy": avg_slice(s1, s2)},
            {"start": round(s2, 2), "end": round(duration, 2), "label": "Outro", "energy": avg_slice(s2, duration)},
        ]

    raw_secs: list[tuple[float, float, str]] = []
    cursor = 0.0
    if drops:
        first_drop = drops[0]["time"]
        intro_end = min(first_drop * 0.55, max(4.0, duration * 0.14))
        if intro_end >= 2.0:
            raw_secs.append((0.0, intro_end, "Intro"))
            cursor = intro_end
        for d_idx, drop in enumerate(drops):
            ds = float(drop["time"])
            next_d = float(drops[d_idx + 1]["time"]) if d_idx + 1 < len(drops) else duration
            if ds - cursor >= 3.0:
                if d_idx > 0 and ds - cursor >= 12.0:
                    mid = cursor + (ds - cursor) * 0.55
                    raw_secs.append((cursor, mid, "Break"))
                    raw_secs.append((mid, ds, "Build"))
                else:
                    raw_secs.append((cursor, ds, "Build"))
            d_end = min(duration, ds + min(next_d - ds, max(10.0, min(28.0, duration * 0.26))))
            raw_secs.append((ds, d_end, "Drop"))
            cursor = d_end
        outro_start = max(cursor, duration - max(6.0, duration * 0.12))
        if outro_start - cursor >= 3.0:
            raw_secs.append((cursor, outro_start, "Break"))
            cursor = outro_start
        if duration - cursor >= 1.0:
            raw_secs.append((cursor, duration, "Outro"))
    else:
        marks = [0.0, duration * 0.14, duration * 0.30, duration * 0.56, duration * 0.76, duration * 0.88, duration]
        labels = ["Intro", "Build", "Drop", "Break", "Drop", "Outro"]
        raw_secs = [(marks[i], marks[i + 1], labels[i]) for i in range(len(labels))]

    cleaned: list[dict[str, Any]] = []
    for i, (_, e_val, lbl) in enumerate(raw_secs):
        s_v = 0.0 if not cleaned else cleaned[-1]["end"]
        e_v = duration if i == len(raw_secs) - 1 else max(s_v + 0.5, e_val)
        if e_v - s_v >= 0.4:
            cleaned.append({"start": round(s_v, 2), "end": round(min(duration, e_v), 2), "label": lbl, "energy": avg_slice(s_v, e_v)})
    if cleaned:
        cleaned[-1]["end"] = round(duration, 2)
    return cleaned


def _detect_events(duration: float, drops: list[dict[str, Any]], sections: list[dict[str, Any]], fx_curve: list[float], energy_curve: np.ndarray) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = [
        {"time": d["time"], "type": "drop", "strength": d["strength"], "label": d["label"]} for d in drops
    ]
    dt_fx = duration / max(1, len(fx_curve))
    riser_cnt = 0
    for i in range(3, len(fx_curve) - 2):
        v = fx_curve[i]
        if v >= 0.62 and v >= fx_curve[i - 1] and v >= fx_curve[i + 1]:
            t = round(i * dt_fx, 2)
            near_drop = any(d["time"] - 8.0 <= t < d["time"] - 0.8 for d in drops)
            if (near_drop or v >= 0.78) and all(abs(e["time"] - t) > 5.0 or e["type"] != "riser" for e in events):
                riser_cnt += 1
                events.append({"time": t, "type": "riser", "strength": round(float(np.clip(v, 0.0, 1.0)), 2), "label": f"铺垫爬升 #{riser_cnt}"})
                if riser_cnt >= 4:
                    break
    break_cnt = 0
    for s in sections:
        if s["label"] == "Break" and s["end"] - s["start"] >= 4.0:
            break_cnt += 1
            events.append({"time": s["start"], "type": "break", "strength": round(float(np.clip(1.0 - s["energy"] * 0.6, 0.35, 0.85)), 2), "label": f"留白间奏 #{break_cnt}"})
    dt_e = duration / max(1, energy_curve.size)
    imp_cnt = 0
    for i in range(2, energy_curve.size - 2):
        if float(energy_curve[i] - energy_curve[i - 2]) >= 0.24 and float(energy_curve[i]) >= 0.7:
            t = round(i * dt_e, 2)
            if all(abs(e["time"] - t) > 6.5 for e in events):
                imp_cnt += 1
                events.append({"time": t, "type": "impact", "strength": round(float(energy_curve[i]), 2), "label": f"强冲击 #{imp_cnt}"})
                if imp_cnt >= 3:
                    break
    events.sort(key=lambda e: e["time"])
    return events


def _analyze_pcm(signal: np.ndarray, sr: int, title: str) -> dict[str, Any]:
    t0 = time.perf_counter()
    if signal.ndim == 2:
        mono = ((signal[:, 0] + signal[:, 1]) * 0.5).astype(np.float32)
        diff = (signal[:, 0] - signal[:, 1]).astype(np.float32)
    else:
        mono = signal.astype(np.float32)
        diff = np.zeros_like(mono)

    n_samples = int(mono.size)
    if n_samples == 0 or sr <= 0:
        raise ValueError("音频内容为空")

    duration = n_samples / float(sr)
    hop = max(32, int(round(sr * HOP_SEC)))
    n_frames = max(1, n_samples // hop)
    usable = n_frames * hop
    frame_rate = sr / float(hop)

    sig = mono[:usable]
    low, mid, high = _split_3_bands(sig, sr)

    frames = sig.reshape(n_frames, hop)
    low_f, mid_f, high_f = low.reshape(n_frames, hop), mid.reshape(n_frames, hop), high.reshape(n_frames, hop)

    frame_rms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
    frame_peak = np.max(np.abs(frames), axis=1)
    l_rms = np.sqrt(np.mean(low_f * low_f, axis=1) + 1e-12)
    m_rms = np.sqrt(np.mean(mid_f * mid_f, axis=1) + 1e-12)
    h_rms = np.sqrt(np.mean(high_f * high_f, axis=1) + 1e-12)

    dl = np.maximum(0.0, np.diff(np.log1p(l_rms * 12.0), prepend=0.0))
    dm = np.maximum(0.0, np.diff(np.log1p(m_rms * 12.0), prepend=0.0))
    dh = np.maximum(0.0, np.diff(np.log1p(h_rms * 14.0), prepend=0.0))
    novelty = (dl * 2.2 + dm * 1.15 + dh * 0.55).astype(np.float32)

    win = max(9, int(round(frame_rate * 0.45)))
    local_mean = np.convolve(novelty, np.ones(win, dtype=np.float32) / win, mode="same")
    nov_norm = np.maximum(0.0, novelty - local_mean * 0.85)
    max_nov = float(np.max(nov_norm)) if nov_norm.size else 0.0
    if max_nov > 1e-6:
        nov_norm /= max_nov

    bucket_idx = np.linspace(0, n_frames, CURVE_POINTS + 1, dtype=int)
    raw_peaks = np.zeros(CURVE_POINTS, dtype=np.float32)
    raw_rms = np.zeros(CURVE_POINTS, dtype=np.float32)
    for b in range(CURVE_POINTS):
        s, e = min(bucket_idx[b], n_frames - 1), min(max(bucket_idx[b] + 1, bucket_idx[b + 1]), n_frames)
        raw_peaks[b] = float(np.max(frame_peak[s:e]))
        raw_rms[b] = float(np.mean(frame_rms[s:e]))

    rms_smooth = np.convolve(raw_rms, np.array([0.1, 0.2, 0.4, 0.2, 0.1], dtype=np.float32), mode="same")
    energy_peaks = _normalize_curve(raw_peaks, CURVE_POINTS, 0.85)
    energy_curve = _normalize_curve(rms_smooth, CURVE_POINTS, 0.92)
    e_arr = np.array(energy_curve, dtype=np.float32)

    b_bass, b_mid, b_high = float(np.sum(l_rms)), float(np.sum(m_rms)) * 1.25, float(np.sum(h_rms)) * 2.15
    b_tot = b_bass + b_mid + b_high
    band_balance = (
        {"bass": round(b_bass / b_tot, 3), "mid": round(b_mid / b_tot, 3), "high": round(b_high / b_tot, 3)}
        if b_tot > 1e-6 else {"bass": 0.34, "mid": 0.36, "high": 0.30}
    )

    frame_bright = np.clip((m_rms * 0.45 + h_rms * 1.35) / (l_rms + m_rms + h_rms + 1e-6), 0.0, 1.0)
    brightness = round(float(np.sum(frame_bright * frame_rms) / (np.sum(frame_rms) + 1e-6)), 3)
    p15, p92 = float(np.percentile(e_arr, 15)), float(np.percentile(e_arr, 92))
    dynamic_range = round(float(np.clip((p92 - p15) / max(0.15, p92), 0.0, 1.0)), 3)
    energy_mean = float(np.mean(e_arr))

    if duration < 4.0 or n_frames < 120:
        bpm, confidence = 120.0, 0.25
        beats = [round(float(t), 3) for t in np.arange(0.0, duration, 0.5)]
    else:
        slice_len = min(n_frames, int(round(frame_rate * 75)))
        slice_start = max(0, int((n_frames - slice_len) * 0.45))
        seg = nov_norm[slice_start : slice_start + slice_len]
        nfft = 1 << int(math.ceil(math.log2(slice_len * 2)))
        spec = np.fft.rfft(seg, n=nfft)
        ac = np.maximum(0.0, np.fft.irfft(spec * np.conj(spec), n=nfft)[:slice_len]) / np.maximum(1.0, np.arange(slice_len, 0, -1))

        min_lag = max(10, int(math.floor(frame_rate * 60.0 / 185.0)))
        max_lag = min(slice_len // 2, int(math.ceil(frame_rate * 60.0 / 65.0)))
        lags = np.arange(min_lag, max_lag + 1)
        bpms = (frame_rate * 60.0) / lags
        oct_dist = np.log2(bpms / 118.0)
        prior = np.exp(-(oct_dist * oct_dist) / (2.0 * 0.56 * 0.56))
        base_ac = ac[lags]
        harm_2 = np.array([ac[l * 2] if l * 2 < slice_len else 0.0 for l in lags])
        harm_h = np.array([ac[l // 2] if l // 2 >= min_lag else 0.0 for l in lags])
        best_lag = int(lags[int(np.argmax((base_ac + harm_2 * 0.35 + harm_h * 0.18) * prior))])
        refined_lag = float(best_lag)
        if min_lag < best_lag < max_lag:
            y0, y1, y2 = float(ac[best_lag - 1]), float(ac[best_lag]), float(ac[best_lag + 1])
            denom = y0 - 2.0 * y1 + y2
            if abs(denom) > 1e-9:
                refined_lag += float(np.clip(0.5 * (y0 - y2) / denom, -0.5, 0.5))
        bpm = round(float(np.clip(frame_rate * 60.0 / refined_lag, 65.0, 185.0)), 1)
        avg_raw = float(np.mean(base_ac)) if base_ac.size else 1e-4
        confidence = round(float(np.clip(ac[best_lag] / max(1e-4, avg_raw * 2.4), 0.15, 0.99)), 2)

        period = frame_rate * 60.0 / bpm
        steps = max(24, min(120, int(round(period))))
        best_phase, best_p_score = 0.0, -1.0
        for s_idx in range(steps):
            phase = (s_idx / steps) * period
            idxs = np.round(np.arange(phase, n_frames, period)).astype(int)
            idxs = idxs[(idxs >= 0) & (idxs < n_frames)]
            if idxs.size:
                sc = float(np.mean(nov_norm[idxs]))
                if sc > best_p_score:
                    best_p_score, best_phase = sc, phase
        snap_r = max(1, int(round(period * 0.08)))
        beats = []
        for pos in np.arange(best_phase, n_frames, period):
            c = int(round(pos))
            lo, hi = max(0, c - snap_r), min(n_frames, c + snap_r + 1)
            local = nov_norm[lo:hi]
            best_i = lo + int(np.argmax(local)) if local.size else c
            t = float(np.clip(best_i / frame_rate, 0.0, duration))
            if not beats or t - beats[-1] > 0.22:
                beats.append(round(t, 3))

    inst_profile, inst_curves, top_instruments = _extract_instruments_stft(mono, diff, sr, duration)
    drops = _detect_drops(e_arr, duration, bpm)
    sections = _build_sections(e_arr, duration, drops)
    events = _detect_events(duration, drops, sections, inst_curves["fxRiser"], e_arr)
    mood_id, mood_label, mood_tags = _classify_mood(bpm, brightness, dynamic_range, band_balance, energy_mean)
    scan_time_ms = int(round((time.perf_counter() - t0) * 1000))

    return {
        "title": title,
        "duration": round(duration, 2),
        "sampleRate": sr,
        "bpm": bpm,
        "confidence": confidence,
        "energyPeaks": energy_peaks,
        "energyCurve": energy_curve,
        "bandBalance": band_balance,
        "dynamicRange": dynamic_range,
        "brightness": brightness,
        "moodId": mood_id,
        "moodLabel": mood_label,
        "moodTags": mood_tags,
        "beats": beats,
        "drops": drops,
        "sections": sections,
        "scanTimeMs": scan_time_ms,
        "scanMode": "server",
        "instrumentProfile": inst_profile,
        "instrumentCurves": inst_curves,
        "events": events,
        "topInstruments": top_instruments,
    }


@app.get("/api/health")
async def health() -> JSONResponse:
    return JSONResponse({
        "status": "ok",
        "service": "aura-sonic",
        "version": "2.0.0",
        "port": PORT,
        "precision_hop_ms": int(HOP_SEC * 1000),
        "numpy": True,
        "scipy": HAS_SCIPY,
        "ffmpeg": bool(FFMPEG_PATH),
    })


@app.post("/api/analyze")
async def analyze(file: UploadFile = File(...)) -> JSONResponse:
    suffix = Path(file.filename or "audio.wav").suffix.lower() or ".bin"
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp_path = Path(tmp.name)
            total = 0
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > 120 * 1024 * 1024:
                    raise HTTPException(status_code=413, detail="文件超过 120MB 限制，请使用浏览器本地分析")
                tmp.write(chunk)
        if total == 0:
            raise HTTPException(status_code=400, detail="上传文件为空")

        if FFMPEG_PATH:
            samples, sr = _decode_with_ffmpeg(tmp_path)
        elif suffix == ".wav":
            samples, sr = _decode_wav_stdlib(tmp_path)
        else:
            raise HTTPException(status_code=422, detail="未检测到 ffmpeg，暂仅支持 WAV 服务端解析")

        return JSONResponse(_analyze_pcm(samples, sr, _clean_title(file.filename)))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"音频解析失败: {exc}") from exc
    finally:
        if tmp_path and tmp_path.exists():
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


app.mount("/", StaticFiles(directory=str(REPO_ROOT), html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    print(f"[AURA // SONIC V2] Serving http://127.0.0.1:{PORT} (scipy={HAS_SCIPY}, ffmpeg={bool(FFMPEG_PATH)})")
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
