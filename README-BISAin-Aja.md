# README — BISAin Aja (Asisten Lokal APP Bisa V2)

Panduan singkat dan santai buat merawat **BISAin Aja**, asisten 100% lokal di APP Bisa V2 (jalan langsung di browser tanpa kirim pertanyaan ke API AI luar).

---

## 1. Struktur File Utama

| File | Peran |
| --- | --- |
| `src/App.tsx` | Tampilan utama & drawer chatbox BISAin Aja. Memuat `localAi.ts` secara **lazy-load** (baru diunduh saat user buka chatbox atau berinteraksi dengan fitur chat). Juga menyimpan tombol **Hapus Riwayat Log Chat** (`localStorage` key `appbisa_ai_chat_drawer_v1`). |
| `src/lib/localAi.ts` | Otak utama BISAin Aja: parsing pertanyaan, pencocokan sektor/produk/wilayah/pulau/pasar Korporasi, analisis YoY, fallback Arsip Dokumen, dan sanitasi bahasa korporat. |
| `src/lib/local-ai/typoNormalizer.ts` | Lapisan **Typo Tolerance** mandiri. Menangani frasa typo, slang/singkatan chat, alias provinsi, dan *fuzzy matching* Levenshtein sebelum pertanyaan diproses `localAi.ts`. |
| `src/lib/local-ai/baseline.test.ts` | Kumpulan test otomatis (total **79 test** termasuk 20 test baru untuk typo, alias, pulau vs provinsi, dan bahasa korporat). |

---

## 2. Cara Nambah Typo Baru

Buka `src/lib/local-ai/typoNormalizer.ts`, lalu sesuaikan salah satu dari tiga bagian ini:

- **Typo 1 kata (paling sering):** tambahkan di `TYPO_TOKEN_MAP`.
  ```ts
  urera: 'urea',
  kalimantann: 'kalimantan',
  ```
- **Typo 2 kata atau lebih (frasa):** tambahkan di `TYPO_PHRASE_MAP` supaya diproses lebih dulu sebelum per kata.
  ```ts
  [/\bsulawesi\s+utarra\b/g, 'sulawesi utara'],
  [/\bdalm\s+negeri\b/g, 'dalam negeri'],
  ```
- **Kalau kata baku malah ikut keubah (*false positive*):** masukkan kata tersebut ke `TYPO_EXACT_SAFE_WORDS` (contoh: `'serapan'`, `'maret'`, `'bawah'`).
- **Catatan fuzzy matching:** `TYPO_FUZZY_TARGETS` sengaja hanya berisi nama entitas/istilah panjang yang khas supaya tidak bertabrakan dengan kata pendek sehari-hari. Kalau nambah nama baru di sana, jalankan baseline test untuk memastikan tidak ada efek samping.

---

## 3. Cara Nambah Alias Wilayah Baru

Masih di `src/lib/local-ai/typoNormalizer.ts`:

- **Singkatan 1 kata** (contoh: `sumsel`, `jatim`, `kaltim`, `sulsel`) → taruh di `TYPO_TOKEN_MAP`:
  ```ts
  sumsel: 'sumatera selatan',
  kaltim: 'kalimantan timur',
  ```
- **Penting soal Pulau vs Provinsi:**
  Di `src/lib/localAi.ts`, objek `ISLAND_PROVS` memetakan 4 pulau besar (**Kalimantan, Sumatera, Jawa, Sulawesi**) ke daftar provinsinya. Regex pulau otomatis mengecualikan nama provinsi berarah (`utara`, `tengah`, `selatan`, `tenggara`, `barat`, `timur`), jadi:
  - `Kalimantan` → dianggap **pulau**.
  - `Kalimantan Timur` atau `Sulawesi Utara` → tetap dianggap **provinsi** (tidak nyangkut ke handler pulau).

---

## 4. Cara Nambah Aturan Bahasa Korporat

Supaya nada jawaban BISAin Aja tetap sopan, rapi, dan konsisten:

- **Istilah wajib:**
  - **Subsidi** → pakai istilah **Alokasi** (sumber Kepmentan).
  - **Ritel & Korporasi** → pakai istilah **RKAP** (bukan Alokasi).
- **Frasa yang dihindari vs yang dipakai:**
  - Hindari `"Belum ada data"` / `"Belum ada angka"` → pakai `"Belum terdapat data"` / `"Belum terdapat angka"` atau `"belum tercatat"`.
  - Hindari `"belum diinput"` / `"memori dashboard"` → pakai `"belum tercatat pada periode tersebut"` atau `"berada di luar cakupan penugasan Subsidi untuk periode ini"`.
  - Kalau **RKAP = 0 / belum ditetapkan** → jangan tampilkan `0,0%`; tulis `"RKAP belum ditetapkan"`.
  - Kalau **tahun pembanding YoY kosong** → jangan tampilkan `Selisih YoY` atau `+0,0%`; tulis perbandingan YoY belum dapat dihitung dengan `confidence.level = 'rendah'`.
- **Tempat nambah filter kalimat otomatis:**
  Buka fungsi `sanitizeCorporateText` di dalam `withCtx` di `src/lib/localAi.ts`, lalu tambahkan baris `.replace(...)` baru kalau ada frasa yang perlu dirapikan otomatis di seluruh jawaban.

---

## 5. Cara Jalanin Test & Build

Jalankan dari root folder frontend (`appbisa/`):

```bash
# 1. Jalankan seluruh baseline test (target: PASSED: 79)
npx tsx -e "import { runBaselineTests } from './src/lib/local-ai/baseline.test'; const res = runBaselineTests(); console.log('PASSED:', res.passed)"

# 2. Type-check + build produksi
npm run build
```

Kalau dua perintah di atas lolos tanpa error, perubahan siap di-push dan deploy.

---

## 6. Cara Lazy-Load BISAin Aja Bekerja

Supaya halaman awal tetap ringan (terutama di HP):

1. `src/App.tsx` **hanya mengimpor tipe TypeScript** (`import type { LocalAiMessage } from './lib/local-ai'`), sehingga mesin `localAi.ts` tidak ikut masuk ke bundel awal `index-*.js`.
2. Di build Vite 8 terbaru, `localAi.ts` otomatis dipisah ke chunk sendiri:
   - `index-*.js` → **~185,75 kB (42,77 kB gzip)**
   - `localAi-*.js` → **~177,55 kB (54,43 kB gzip)**
3. Saat user **membuka drawer chatbox BISAin Aja** (`aiDrawerOpen`), `loadLocalAi()` memanggil `import('./lib/localAi')` sekali lalu menyimpannya di *ref* + *state*. Setelah termuat pertama kali, semua balasan berikutnya tetap **instan di memori browser**.
4. Tombol kirim pesan, salin WhatsApp, feedback 👍/👎, dan input suara juga memakai `loadLocalAi()` yang sama sebagai pengaman.

---

**Tips singkat:** setiap kali selesai mengubah kamus typo, aturan bahasa, atau handler di `localAi.ts`, selalu jalankan `baseline.test.ts` dulu sebelum `npm run build` supaya perubahan baru tidak mematahkan jawaban lama yang sudah benar.
