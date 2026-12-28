<p align="center">
  <img src="assets/logo.png" alt="Logo IbnuTranskrip" width="140">
</p>

<h1 align="center">IbnuTranskrip</h1>

<p align="center"><i>Verba volant, scripta manent</i> (ucapan berlalu, tulisan tetap tinggal).</p>

<p align="center">
Aplikasi web <b>open source</b> untuk mentranskrip rekaman wawancara berbahasa Indonesia menjadi teks.<br>
Whisper berjalan <b>langsung di browser Anda</b>, jadi rekaman tidak pernah dikirim ke server.
</p>

---

## Fitur

- **Transkrip file audio**: MP3, M4A, WAV, OGG, WebM. Hasilnya diberi cap waktu per kalimat; klik kalimat mana pun untuk memutar bagian rekamannya.
- **Tiga pilihan model Whisper**
  - **Akurat** (Whisper small, ±249 MB), disarankan untuk bahasa Indonesia.
  - **Cepat** (Whisper base, ±77 MB).
  - **Kartu grafis** (WebGPU, percobaan, ±410–586 MB), bisa jauh lebih cepat di laptop yang mendukung.
  - Model diunduh otomatis dari Hugging Face **sekali saja**, lalu tersimpan di browser.
- **Multi-thread**: memakai beberapa inti prosesor sekaligus (lewat `coi-serviceworker.js`).
- **Transkrip langsung** untuk wawancara tatap muka: teks muncul saat itu juga. Tekan angka **1, 2, 3…** untuk berganti pembicara. Suara bisa ikut direkam sehingga cap waktu bisa diputar ulang.
- **Editor transkrip**: edit langsung, ganti pembicara per kalimat atau per paragraf, cari & ganti, batalkan (undo).
- **Tombol AI (Google Gemini)** dengan kunci API milik pengguna sendiri:
  - **Rapikan**: tanda baca, ejaan, kata yang salah dengar (bisa diberi daftar nama & istilah khusus).
  - **Pisahkan tanya-jawab**: memecah blok panjang menjadi giliran Pewawancara dan Narasumber.
  - **Kenali pembicara**: memberi label 1–5 pembicara.
  - **Ringkasan**: ringkasan umum, notulen rapat, ringkasan pengaduan/kasus, atau ringkasan wawancara penelitian.
- **Ekspor**: Word (.docx), teks (.txt, dengan atau tanpa cap waktu), subtitle (.srt, .vtt), atau salin.
- **Riwayat transkrip**: setiap rekaman tersimpan sebagai proyek di browser, lengkap dengan audionya.
- Tampilan bergaya klasik Romawi/Yunani, bisa dipakai di laptop maupun HP.

## Privasi

| Bagian | Ke mana datanya pergi |
|---|---|
| Transkripsi file audio (Whisper) | **Tidak ke mana-mana.** Diproses di perangkat Anda. |
| Model Whisper | Diunduh sekali dari Hugging Face, lalu disimpan di browser. |
| Transkrip langsung | Suara diubah jadi teks oleh pengenal suara bawaan browser (Chrome: layanan Google; Edge: Microsoft). |
| Tombol AI | Teks transkrip dikirim ke Google Gemini memakai kunci API Anda sendiri. |
| Transkrip, audio, kunci API | Disimpan hanya di browser Anda (localStorage & IndexedDB). |

Data pengaduan atau wawancara bersifat pribadi. Hapus transkrip dari browser setelah dipindahkan ke laporan.

## Memasang di GitHub Pages (gratis)

1. **Buat repositori baru** di GitHub, misalnya `ibnutranskrip`, dengan visibilitas *Public*.
2. **Unggah semua file** dari folder ini: di halaman repositori, klik **Add file → Upload files**, seret seluruh isi folder (termasuk folder `assets`, `css`, `js`, `lib`, serta file `.nojekyll`), lalu klik **Commit changes**.
   > File terbesar (`lib/ort/ort-wasm-simd-threaded.jsep.wasm`, ±21 MB) masih di bawah batas unggah lewat browser GitHub (25 MB).
3. Buka **Settings → Pages**. Di bagian *Build and deployment*, pilih **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`**, lalu **Save**.
4. Tunggu 1–2 menit. Situs Anda akan aktif di `https://NAMA-ANDA.github.io/ibnutranskrip/`.

Saat pertama dibuka, halaman akan memuat ulang sekali secara otomatis. Itu normal: `coi-serviceworker.js` sedang mengaktifkan mode multi-thread.

## Menjalankan di komputer sendiri

Halaman ini harus dibuka lewat server lokal, tidak bisa dengan klik dua kali file `index.html`.

```bash
cd ibnutranskrip
python -m http.server 8000
```

Lalu buka `http://localhost:8000` di Chrome atau Edge.

## Memakai tombol AI

1. Buka [aistudio.google.com/apikey](https://aistudio.google.com/apikey) dan buat kunci API (ada kuota gratis).
2. Di IbnuTranskrip, klik **Pengaturan AI (Gemini)** di kiri bawah, tempel kuncinya, tekan **Uji kunci**, lalu **Simpan**.
3. Model bawaan adalah `gemini-flash-latest`, yang otomatis mengikuti versi Flash terbaru. Anda bisa menggantinya, misalnya ke `gemini-3.5-flash-lite` agar lebih hemat kuota.

## Struktur proyek

```
ibnutranskrip/
├── index.html              Halaman utama
├── coi-serviceworker.js    Mengaktifkan multi-thread (cross-origin isolation)
├── css/style.css           Tampilan
├── js/app.js               Logika aplikasi (editor, pemutar, AI, ekspor, transkrip langsung)
├── js/worker.js            Whisper di Web Worker
├── js/models.js            Daftar model Whisper & cache
├── lib/transformers.min.js transformers.js 3.7.5
├── lib/ort/                ONNX Runtime Web (WASM + WebGPU)
├── lib/docx.iife.js        Pembuat file Word
└── assets/logo.png         Logo
```

## Browser yang didukung

- **Disarankan:** Chrome atau Edge terbaru di laptop/PC.
- Transkrip langsung butuh Web Speech API (Chrome/Edge). Firefox dan Safari belum mendukungnya.
- Mode kartu grafis butuh WebGPU (Chrome/Edge versi baru; cek `chrome://gpu`).

## Batasan

- Kecepatan bergantung pada laptop. Dengan model Akurat di CPU, durasi proses kira-kira sama dengan durasi rekaman.
- Whisper kadang salah mendengar nama orang dan nama tempat. Isi kolom **Nama & istilah khusus**, lalu tekan **Rapikan**.
- Pemisahan pembicara memakai AI (menebak dari isi percakapan), bukan dari suara.

## Kontribusi

Laporan bug, saran, dan pull request sangat diterima. Buka *Issue* untuk mendiskusikan perubahan besar terlebih dahulu.

## Kredit & lisensi pihak ketiga

- [Whisper](https://github.com/openai/whisper) oleh OpenAI (MIT); model ONNX dari [onnx-community](https://huggingface.co/onnx-community) di Hugging Face.
- [transformers.js](https://github.com/huggingface/transformers.js) oleh Hugging Face (Apache-2.0).
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) oleh Microsoft (MIT).
- [docx](https://github.com/dolanmiu/docx) oleh Dolan Miu (MIT).
- [coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) oleh Guido Zuidhof (MIT).
- Huruf [Cinzel](https://fonts.google.com/specimen/Cinzel) dan [EB Garamond](https://fonts.google.com/specimen/EB+Garamond) (SIL Open Font License), dimuat dari Google Fonts.

## Lisensi

IbnuTranskrip dirilis dengan lisensi **MIT**. Lihat file [LICENSE](LICENSE).
