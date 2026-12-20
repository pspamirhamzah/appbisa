# Aturan Local AI - JANGAN DILANGGAR

PASSED: 113
Build: SUKSES

1. Dinamis per tahun/periode. Jangan kunci isi 2026 ke kode. Aturan hanya cara cek, data di database.
2. PSP per tahun = HANYA dari data tahun itu: Penjualan/Stok/Distribusi/Korporasi + MASTER_WILAYAH + Re-Rayon + Re-Alokasi untuk tahun itu. Bukan dari semua MASTER_WILAYAH.
3. Kalau tahun belum ada data sama sekali (contoh 2027): jawab "Data [Tahun] tidak tersedia / belum di-input. Data yang tersedia: [list tahun]. Silakan cek Surat Kepmentan [Tahun] di Arsip Dokumen dan input di Manajemen Data → Penjualan". Confidence = rendah. Jangan tampilkan list MASTER_WILAYAH sebagai PSP tahun itu.
4. Default tahun: kalau pertanyaan tanpa tahun, pakai tahun berjalan = 2026. Jangan nebak 2027. Harus sebut "pada 2026" di jawaban.
5. Kalau "saat ini" tanpa tahun = 2026.
6. Contoh yang PAS:
- Jawa Barat 2026 = tidak tersedia, 11 wilayah PSP 2026. Sumber: MASTER_WILAYAH
- Jawa Barat 2027 = belum di-input, cek Kepmentan 2027 (Surat Penyampaian Kepmentan Alokasi 2027 Selindo.pdf). Sumber: Arsip Dokumen
- NPK Subsidi Jambi 2026 = tidak tersedia, hanya Lampung + Sumsel
- NPK Subsidi Jambi 2027 = belum di-input, cek Kepmentan 2027
7. Jangan jawab nasional untuk pertanyaan wilayah. Jangan jawab wilayah untuk pertanyaan nasional.
8. Hanya dari data yang di-input: Penjualan/Stok/Distribusi/Korporasi, MASTER_WILAYAH + Re-Rayon + Re-Alokasi, Arsip Dokumen. Jangan ngarang, jangan pakai pengetahuan umum.