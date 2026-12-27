/**
 * AURA // SONIC V2 — Blazing-Fast Offline Full-Song Audio Scanner
 * Spawns dedicated ES Module Web Worker (`scan-worker.js`) with pure-JS Radix-2 FFT
 * and zero-copy ArrayBuffer transfer. Automatically falls back to non-blocking
 * main-thread Radix-2 FFT scanner if Worker is unavailable (e.g. `file://` origin).
 *
 * Guarantees resolution well under 30s with live progress callback.
 */

import { runFastScan } from './scan-worker.js';

function cleanTitle(fileName) {
  if (!fileName || typeof fileName !== 'string') return 'Untitled';
  const base = fileName.split(/[\\/]/).pop() || fileName;
  return base.replace(/\.(mp3|wav|flac|ogg|m4a|aac|opus|webm|wma)$/i, '').trim() || 'Untitled';
}

function emptyReport(fileName, sampleRate = 44100) {
  const zeros240 = Array.from({ length: 240 }, () => 0);
  const zeros120 = Array.from({ length: 120 }, () => 0);
  return {
    title: cleanTitle(fileName),
    duration: 0,
    sampleRate,
    bpm: 120,
    confidence: 0,
    energyPeaks: zeros240,
    energyCurve: zeros240,
    bandBalance: { bass: 0.34, mid: 0.36, high: 0.30 },
    dynamicRange: 0,
    brightness: 0.5,
    moodId: 'aurora',
    moodLabel: '空灵深邃',
    moodTags: ['静谧待机', '等待音频', '星云氛围'],
    beats: [],
    drops: [],
    sections: [],
    scanTimeMs: 0,
    scanMode: 'main',
    instrumentProfile: { kick: 0, subBass: 0, snare: 0, hihat: 0, vocal: 0, guitarKeys: 0, synthPad: 0, fxRiser: 0 },
    instrumentCurves: {
      kick: zeros120, subBass: zeros120, snare: zeros120, hihat: zeros120,
      vocal: zeros120, guitarKeys: zeros120, synthPad: zeros120, fxRiser: zeros120,
    },
    events: [],
    topInstruments: [],
  };
}

function scanInWorker({ ch0, ch1, sampleRate, duration, fileName, maxDurationBudgetMs, onProgress }) {
  return new Promise((resolve, reject) => {
    if (typeof Worker !== 'function') {
      reject(new Error('Web Worker unsupported'));
      return;
    }

    let worker = null;
    let settled = false;
    const hardTimeoutMs = Math.min(29000, Math.max(8000, maxDurationBudgetMs + 3500));

    const cleanup = () => {
      clearTimeout(timer);
      if (worker) {
        try { worker.terminate(); } catch (_) {}
        worker = null;
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Worker scan timed out'));
    }, hardTimeoutMs);

    try {
      worker = new Worker(new URL('./scan-worker.js', import.meta.url), { type: 'module' });
    } catch (err) {
      cleanup();
      reject(err);
      return;
    }

    worker.onmessage = (evt) => {
      if (settled) return;
      const msg = evt.data || {};
      if (msg.type === 'progress') {
        if (onProgress) onProgress({ pct: msg.pct, elapsedMs: msg.elapsedMs, stage: msg.stage });
      } else if (msg.type === 'done' && msg.report) {
        settled = true;
        cleanup();
        resolve(msg.report);
      } else if (msg.type === 'error') {
        settled = true;
        cleanup();
        reject(new Error(msg.message || 'Worker scan error'));
      }
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err?.message ? new Error(err.message) : new Error('Worker runtime error'));
    };

    const transfer = [ch0.buffer];
    if (ch1) transfer.push(ch1.buffer);
    worker.postMessage(
      {
        type: 'scan',
        ch0,
        ch1,
        sampleRate,
        duration,
        fileName,
        maxDurationBudgetMs,
      },
      transfer
    );
  });
}

/**
 * Scan AudioBuffer using dedicated Web Worker (with graceful main-thread fallback).
 * options: { onProgress?: ({ pct, elapsedMs, stage }) => void, maxDurationBudgetMs?: number }
 */
export async function scanAudioBuffer(audioBuffer, fileName = 'Untitled', options = {}) {
  if (!audioBuffer || audioBuffer.length === 0) {
    return emptyReport(fileName, audioBuffer?.sampleRate || 44100);
  }

  const onProgress = typeof options?.onProgress === 'function' ? options.onProgress : null;
  const maxDurationBudgetMs = Number.isFinite(options?.maxDurationBudgetMs)
    ? Math.min(28000, Math.max(4000, options.maxDurationBudgetMs))
    : 25000;

  const sampleRate = audioBuffer.sampleRate;
  const duration = audioBuffer.duration;
  const src0 = audioBuffer.getChannelData(0);
  const src1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;

  // Clone once for zero-copy transfer to worker (keeps AudioBuffer intact)
  const ch0Copy = src0.slice();
  const ch1Copy = src1 ? src1.slice() : null;

  try {
    return await scanInWorker({
      ch0: ch0Copy,
      ch1: ch1Copy,
      sampleRate,
      duration,
      fileName,
      maxDurationBudgetMs,
      onProgress,
    });
  } catch (err) {
    console.warn('[OfflineScanner] Worker unavailable or failed, falling back to main-thread fast FFT:', err?.message || err);
    return await runFastScan(
      {
        ch0: src0,
        ch1: src1,
        sampleRate,
        duration,
        fileName,
        maxDurationBudgetMs,
        scanMode: 'main',
      },
      onProgress,
      true
    );
  }
}

/**
 * Optional local Python precision analyzer (default port 8799, never 8765!).
 * Returns V2-compatible songReport.
 */
export async function scanViaServer(file, endpoint = 'http://127.0.0.1:8799') {
  const cleanEndpoint = String(endpoint || 'http://127.0.0.1:8799').replace(/\/+$/, '');
  const form = new FormData();
  form.append('file', file, file.name || 'audio');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${cleanEndpoint}/api/analyze`, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`分析服务返回 ${res.status}`);
    }
    const report = await res.json();
    if (!report || !Array.isArray(report.energyPeaks) || typeof report.bpm !== 'number') {
      throw new Error('分析服务返回数据格式不兼容');
    }
    return report;
  } finally {
    clearTimeout(timeout);
  }
}
