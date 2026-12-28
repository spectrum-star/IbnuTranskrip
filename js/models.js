// IbnuTranskrip — daftar model Whisper. File model diunduh otomatis dari Hugging Face
// oleh transformers.js dan disimpan di Cache Storage browser ('transformers-cache').
export const MODELS = {
  small: {
    id: 'onnx-community/whisper-small', nama: 'Akurat (Whisper small)', mb: 249, device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    files: ['encoder_model_quantized.onnx', 'decoder_model_merged_quantized.onnx']
  },
  base: {
    id: 'onnx-community/whisper-base', nama: 'Cepat (Whisper base)', mb: 77, device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    files: ['encoder_model_quantized.onnx', 'decoder_model_merged_quantized.onnx']
  },
  // Kartu grafis (WebGPU): format q8 tidak didukung, jadi encoder fp16/fp32 + decoder q4.
  gpu16: {
    id: 'onnx-community/whisper-small', nama: 'Kartu grafis (WebGPU)', mb: 410, device: 'webgpu',
    dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' },
    files: ['encoder_model_fp16.onnx', 'decoder_model_merged_q4.onnx']
  },
  gpu32: {
    id: 'onnx-community/whisper-small', nama: 'Kartu grafis (WebGPU)', mb: 586, device: 'webgpu',
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
    files: ['encoder_model.onnx', 'decoder_model_merged_q4.onnx']
  }
};
const CACHE = 'transformers-cache';
const url = (m, f) => 'https://huggingface.co/' + MODELS[m].id + '/resolve/main/onnx/' + f;

// Apakah semua file besar model ini sudah ada di cache browser?
export async function cached(m) {
  try {
    const c = await caches.open(CACHE);
    for (const f of MODELS[m].files) if (!(await c.match(url(m, f)))) return false;
    return true;
  } catch (e) { return false; }
}
// Hapus file besar model ini dari cache (file konfigurasi kecil dibiarkan).
export async function clear(m) {
  const c = await caches.open(CACHE);
  for (const f of MODELS[m].files) await c.delete(url(m, f));
}
