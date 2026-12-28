// IbnuTranskrip — Whisper di browser (transformers.js + ONNX Runtime Web).
// Model diunduh dari Hugging Face sekali, lalu dipakai dari cache browser.
// Beberapa worker bisa berjalan bersamaan; tiap worker mengerjakan potongan audio yang diberikan.
import { MODELS } from './models.js';
import { pipeline, env } from '../lib/transformers.min.js';

env.allowRemoteModels = true;
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('../lib/ort/', self.location.href).href;
// Multi-thread hanya bisa bila halaman "cross-origin isolated" (lihat coi-serviceworker.js).
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated
  ? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1)) : 1;

let asr = null, asrModel = '';

async function load(model) {
  if (asr && asrModel === model) return asr;
  if (asr) { await asr.dispose?.().catch(() => {}); asr = null; }
  const M = MODELS[model];
  if (M.device === 'webgpu') {
    if (!self.navigator?.gpu) throw new Error('Browser ini tidak menyediakan WebGPU.');
    const ad = await navigator.gpu.requestAdapter();
    if (!ad) throw new Error('Kartu grafis tidak bisa dipakai oleh browser ini.');
  }
  const files = {};
  asr = await pipeline('automatic-speech-recognition', M.id, {
    dtype: M.dtype,
    device: M.device,
    progress_callback: p => {
      if (p.status === 'progress' && p.file) {
        files[p.file] = { l: p.loaded || 0, t: p.total || 0 };
        let l = 0, t = 0;
        for (const f of Object.values(files)) { l += f.l; t += f.t; }
        postMessage({ type: 'load', loaded: l, total: t });
      }
    }
  });
  asrModel = model;
  return asr;
}

async function job({ i, audio, off, wEnd, language }) {
  const out = await asr(audio, {
    language: language || null, task: 'transcribe', return_timestamps: true,
    no_repeat_ngram_size: 5
  });
  const segs = (out.chunks || [{ text: out.text, timestamp: [0, null] }])
    .map(c => ({
      s: +(off + (c.timestamp?.[0] ?? 0)).toFixed(2),
      e: +Math.min(wEnd, off + (c.timestamp?.[1] ?? (wEnd - off))).toFixed(2),
      t: (c.text || '').trim()
    }))
    .filter(x => x.t && !/^[\[(].*[\])]$/.test(x.t));
  postMessage({ type: 'res', i, segs });
}

self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'init') { await load(m.model); postMessage({ type: 'ready', threads: env.backends.onnx.wasm.numThreads }); }
    else if (m.type === 'job') await job(m);
  } catch (err) {
    postMessage({ type: 'error', i: m.i, message: String(err && err.message || err) });
  }
};
