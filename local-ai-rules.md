# Aturan BISAin Aja Local AI (Baseline PASSED: 113)

Catatan ringkas aturan arsitektur dan perilaku **BISAin Aja (`src/lib/localAi.ts`)** agar konsisten di pengembangan berikutnya.

## 1. Sumber Data & Prinsip Dinamis

* **100% lokal di browser:** Tidak memanggil API AI eksternal. Semua perhitungan berasal dari data D1 yang dikirim `App.tsx` melalui `ctx.salesData`, `ctx.stockData`, `ctx.distribusiData`, `ctx.korporasiData`, `ctx.regions`, `ctx.products`, `ctx.sectors`, `ctx.regionTransitions`, dan `ctx.documents`.

* **Tidak mengunci isi data tahunan:** Daftar wilayah PSP, kombinasi produk+sektor, dan aturan Re-Rayon **selalu** dievaluasi ulang dari `ctx` sesuai tahun/periode yang ditanyakan (`qYear`). Data tahun sebelumnya (mis. 2026) tidak boleh dipakai sebagai aturan tetap untuk tahun berikutnya (mis. 2027).

* **Zero fallback ke Nasional:** `WIL018` / `NASIONAL` dikecualikan dari ranking wilayah dan tidak boleh dipakai sebagai pengganti jawaban untuk wilayah yang tidak tersedia.

## 2. Urutan Guard & Respons Formal Korporat

1. **Out-of-Scope (`isOutOfScopeQuestion`)** — berjalan paling awal sebelum Guard PSP dan handler data. Komoditas/topik di luar pupuk (mis. `emas`, `beras`, `sawit`, `presiden`, dll.) langsung mereset `resolvedContext: {}` dan mengembalikan template baku:

   > Pertanyaan tersebut tidak tersedia dalam data maupun dokumen yang tersedia di aplikasi ini. Data yang tersedia saat ini: Alokasi, Realisasi, Stok, Distribusi, dan Dokumen Arsip. Silakan pilih topik yang ingin ditampilkan.

2. **Guard Tahun Kosong** — jika tahun yang ditanya belum memiliki data Penjualan/Korporasi sama sekali (`activeRegionIds.size === 0`), **jangan** menampilkan daftar `MASTER_WILAYAH`. Set `confidence.level = 'rendah'`, arahkan ke `Surat Kepmentan [Tahun]` di Arsip Dokumen + `Manajemen Data → Penjualan`, dan lampirkan file PDF-nya di `documents` bila tersedia di `ctx.documents`.

3. **Guard PSP (`detectUnknownProvinceMention`)** — menolak wilayah di luar `MASTER_WILAYAH` aktif (termasuk nama tempat fiktif/asing setelah preposisi `di`, `untuk`, `wilayah`, `provinsi`, `daerah`) pada seluruh intent:

   > \[Wilayah\] tidak tersedia dalam daftar wilayah PSP saat ini pada \[Tahun\]. Wilayah yang tersedia saat ini untuk \[Tahun\]: \[...\]. Silakan pilih wilayah yang ingin ditampilkan.

4. **Kombinasi Produk/Sektor Kosong (`buildMissingComboMessage`)** — jika wilayah **ada** di `MASTER_WILAYAH` aktif tetapi kombinasi produk+sektor atau sektor tidak memiliki data pada tahun tersebut, tampilkan daftar wilayah/pasar efektif yang benar-benar memiliki data. Tanpa template generik `Catatan Data:`.

5. **Gaya bahasa formal korporat** — tidak menggunakan kata santai (`lur`, `bor`, `gini`, `dong`, `nih`, `yaa`). Mode penjelasan (`jelasin`, `bahasa yang gampang`, `mudah dipahami`) memakai format kalimat (`Berikut penjelasan...`) tanpa kartu `sectorCards` dan tanpa label template `Kesimpulan:` / `Saran:` / `Persempit Jawaban`.

## 3. Ranking, Konteks & Re-Rayon

* **Ranking alokasi (`asksAlokRank`)** — mencocokkan `alokasi`/`alokasinya`/`rkap`/`pagu`, mengurutkan dari `SUM TONASE ALOKASI` menurun tanpa `WIL018` / `NASIONAL`, headline `Peringkat Alokasi Terbesar [Tahun]:`, tanpa `metrics` nasional dan tanpa `sectorCards`.

* **Reset konteks (`getEffectiveLastContext`)** — follow-up tanpa intent baru (mis. `"Kalau Lampung?"` setelah cek stok) tetap mempertahankan `lastIntent`. Wilayah berbeda dengan intent eksplisit baru me-reset `regionId`, `lastIntent`, dan menyaring `recentTurns`.

* **Aturan Re-Rayon (`domainKnowledge.ts`)** — membaca `regionTransitions` yang sama dengan `Manajemen Data → Re-Rayon`. Format `YYYY-MM` (mis. `2026-04`) adalah **TMT / Tanggal Efektif** (bukan No. SK) dengan indeks bulan 1-based (`qMonths[0] + 1`). Jika user menanyakan SK dan file/nomor SK belum tercatat di Manajemen Data, tambahkan keterangan `File / Nomor SK belum di-input di Manajemen Data, yang tercatat baru aturan efektifnya.`

## 4. Perintah Verifikasi Lokal

```
npx tsx -e "import { runBaselineTests } from './src/lib/local-ai/baseline.test'; const res = runBaselineTests(); console.log('PASSED:', res.passed)"
npm run build

```

## 5. Larangan Nebak Re-Alokasi dari Fluktuasi Angka
- **Jangan pernah** menyimpulkan re-alokasi dari selisih angka atau rata-rata bulanan (`detectAllocationShiftBullets`). Naik-turun angka adalah fluktuasi biasa, bukan re-alokasi resmi.
- Bullet re-alokasi/perubahan alokasi **hanya boleh muncul** bila ada bukti eksplisit:
  - Catatan di menu **Informasi** dengan kategori mengandung `revisi`, **atau**
  - Kolom **`REALOKASI === 'YA'`** pada baris data (ditambahkan sebagai `REALOKASI?: 'YA' | '' | 'TIDAK'` di `PenjualanInput`; `DataRecord` sudah generik lewat index signature).
- Bila tidak ada bukti eksplisit di atas, **sembunyikan** bullet tersebut sepenuhnya. Jangan campur produk (mis. Urea saat user menanyakan NPK).
- **Re-Alokasi (`REALOKASI` & Revisi Alokasi) hanya berlaku untuk sektor Subsidi (`SEC001`).** Ritel & Korporasi tidak pakai re-alokasi.
