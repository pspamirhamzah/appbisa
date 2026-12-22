import { normalizeAiText } from './language/normalize'
import type { LocalAiReply } from './index'

export interface DomainKnowledgeRegion {
    id: string
    name: string
}

export interface DomainKnowledgeSector {
    id: string
    name: string
}

export interface DomainKnowledgeTransition {
    id: string
    effective_month: string
    transition_end_month?: string | null
    outgoing_regions?: string[]
    incoming_regions?: string[]
    sectors?: string[]
    products?: string[]
    note?: string
}

export interface DomainKnowledgeInput {
    rawQuestion: string
    intent: {
        isRanking: boolean
        isStock: boolean
        isDist: boolean
        isLini1: boolean
        isHarga: boolean
    }
    matchedRegion: DomainKnowledgeRegion | null | undefined
    matchedRegions: DomainKnowledgeRegion[]
    matchedProducts: Array<{ id: string; name: string }>
    matchedSector: DomainKnowledgeSector | null | undefined
    yearsMentioned: string[]
    qMonths: number[] | null | undefined
    regionTransitions: DomainKnowledgeTransition[]
    withCtx: (reply: LocalAiReply, confidenceScore?: number, override?: Record<string, unknown>, isStatic?: boolean) => LocalAiReply
    withStaticCtx: (reply: LocalAiReply) => LocalAiReply
}

const txt = (v: unknown) => String(v ?? '').trim()

function toTitle(s: string): string {
    return s
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map((w) => {
            if (['dki', 'di', 'ntb', 'ntt', 'npk'].includes(w)) return w.toUpperCase()
            return w.charAt(0).toUpperCase() + w.slice(1)
        })
        .join(' ')
}

export function tryHandleDomainKnowledge(input: DomainKnowledgeInput): LocalAiReply | null {
    const {
        rawQuestion,
        intent,
        matchedRegion,
        matchedRegions,
        matchedProducts,
        matchedSector,
        yearsMentioned,
        qMonths,
        regionTransitions,
        withCtx,
        withStaticCtx,
    } = input

    // Creator / Developer Credit Handler
    const qCreatorNorm = normalizeAiText(rawQuestion)
    const asksCreator =
        /(siapa|siapakah|siapo|sapa|who|pembuat|creator|developer|author|perancang|pengembang)/.test(qCreatorNorm) &&
        /(buat|bikin|bangun|rancang|kembang|develop|create|app bisa|appbisa|aplikasi|sistem|dashboard|web|ini|pembuat|developer|pengembang|creator)/.test(
            qCreatorNorm,
        )
    const asksDirectCreator =
        /\b(created by|made by|pembuatnya|developernya|pengembangnya|siapa yang buat|siapa yang bikin|siapo yang buat|siapo yg buat|sapa yang buat|sapa yg buat|yang buat siapa|yang bikin siapa|yg buat ini sapa|yang buat ini|yg buat ini|amir\s*hamzah|00[\s.]?0034)\b/.test(
            qCreatorNorm,
        )
    if ((asksCreator || asksDirectCreator) && !/(alokasi|rkap|realisasi|stok|distribusi|harga|urea|npk|amonia)/.test(qCreatorNorm)) {
        return withStaticCtx({
            headline:
                'APP Bisa V2 (Administrasi Pemasaran dan Penjualan) dirancang dan dikembangkan oleh Amir Hamzah (Badge 00.0034).',
            bullets: [
                '**Pengembang:** Amir Hamzah',
                '**Badge:** 00.0034',
                '**Unit Kerja:** Adm Penjualan PSO & Ritel',
                '**Departemen:** Administrasi Pemasaran & Penjualan',
                '**Cakupan Sistem:** Dashboard eksekutif interaktif dan *mobile-friendly* yang dapat diakses di mana pun dan kapan pun, manajemen data operasional lintas sektor, sinkronisasi *cloud*, serta asisten analisis **BISAin Aja · Asisten (100% Lokal)** untuk membantu tim dan pimpinan membaca cerita di balik angka.',
            ],
            sources: ['Tentang APP Bisa V2'],
            followUps: ['Ringkasan penjualan tahun ini', 'Cek wilayah stok kritis', 'Tren harga global tahun ini'],
        })
    }

    // Domain Knowledge Handler: Pimpinan & Penanggung Jawab Departemen APP
    const hasLeaderMetricBlock =
        /(alokasi|rkap|realisasi|stok|distribusi|harga|lini 1|ton|tonase|capaian|urea|npk|amonia)/.test(qCreatorNorm)
    const isCreatorVerb =
        /(buat|bikin|bangun|rancang|kembang|develop|create|pembuat|developer|pengembang|creator)/.test(qCreatorNorm)
    const asksLeadershipCue =
        /\b(bos(?:nya|nyo)?|pimpinan(?:nya|nyo)?|kepala(?:nya|nyo)?|pic(?:nya|nyo)?|penanggung jawab(?:nya|nyo)?|atasan(?:nya|ya|nyo)?|manager(?:nya|nyo)?|manajer(?:nya|nyo)?|leader(?:nya|nyo)?)\b/.test(
            qCreatorNorm,
        ) ||
        (/(siapa|siapakah|siapo|sapa|who)/.test(qCreatorNorm) &&
            /\b(korpo|kopro|korporasi|pso|ritel|pelaporan|business support|departemen|adm pemasaran|administrasi pemasaran|app)\b/.test(
                qCreatorNorm,
            ))
    if (asksLeadershipCue && !hasLeaderMetricBlock && !isCreatorVerb) {
        if (/\b(korpo|kopro|korporasi)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Penanggung jawab unit **Penjualan Korporasi** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Dian Kemala Putri** (Badge 080747).',
                bullets: [
                    '**Nama:** Dian Kemala Putri',
                    '**Badge:** 080747',
                    '**Unit Kerja:** Penjualan Korporasi',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Ringkasan penjualan Korporasi tahun ini', 'Siapa pimpinan departemen APP?', 'Siapa yang buat aplikasi ini?'],
            })
        }
        if (/\b(pso|subsidi|ritel|non subsidi)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Penanggung jawab unit **Adm Penjualan PSO & Ritel** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Mukhrizal** (Badge 931338).',
                bullets: [
                    '**Nama:** Mukhrizal',
                    '**Badge:** 931338',
                    '**Unit Kerja:** Adm Penjualan PSO & Ritel',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Ringkasan penjualan Subsidi tahun ini', 'Siapa pimpinan departemen APP?', 'Cek wilayah stok kritis'],
            })
        }
        if (/\b(pelaporan|laporan|business support|support)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Penanggung jawab unit **Business Support & Pelaporan** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Nico Valentino** (Badge 020503).',
                bullets: [
                    '**Nama:** Nico Valentino',
                    '**Badge:** 020503',
                    '**Unit Kerja:** Business Support & Pelaporan',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Siapa pimpinan departemen APP?', 'Ringkasan eksekutif', 'Siapa yang buat aplikasi ini?'],
            })
        }
        return withStaticCtx({
            headline:
                'Pimpinan **Departemen Administrasi Pemasaran & Penjualan (APP)** saat ini adalah **Kriswidiatmoko** (Badge 112235).',
            bullets: [
                '**Pimpinan Departemen:** Kriswidiatmoko (Badge 112235)',
                '**Adm Penjualan PSO & Ritel:** Mukhrizal (Badge 931338)',
                '**Penjualan Korporasi:** Dian Kemala Putri (Badge 080747)',
                '**Business Support & Pelaporan:** Nico Valentino (Badge 020503)',
            ],
            sources: ['Struktur Departemen APP'],
            followUps: ['Siapa bosnya korpo?', 'Siapa bos PSO & Ritel?', 'Siapa yang buat aplikasi ini?'],
        })
    }

    // Direct Name / Badge Lookup untuk Pimpinan & Penanggung Jawab Departemen APP
    if (!hasLeaderMetricBlock && !isCreatorVerb) {
        if (/\b(dian\s*kemala(?:\s*putri)?|080747)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Penanggung jawab unit **Penjualan Korporasi** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Dian Kemala Putri** (Badge 080747).',
                bullets: [
                    '**Nama:** Dian Kemala Putri',
                    '**Badge:** 080747',
                    '**Unit Kerja:** Penjualan Korporasi',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Ringkasan penjualan Korporasi tahun ini', 'Siapa pimpinan departemen APP?', 'Siapa yang buat aplikasi ini?'],
            })
        }
        if (/\b(mukhrizal|931338)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Penanggung jawab unit **Adm Penjualan PSO & Ritel** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Mukhrizal** (Badge 931338).',
                bullets: [
                    '**Nama:** Mukhrizal',
                    '**Badge:** 931338',
                    '**Unit Kerja:** Adm Penjualan PSO & Ritel',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Ringkasan penjualan Subsidi tahun ini', 'Siapa pimpinan departemen APP?', 'Cek wilayah stok kritis'],
            })
        }
        if (/\b(nico\s*valentino|020503)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Penanggung jawab unit **Business Support & Pelaporan** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Nico Valentino** (Badge 020503).',
                bullets: [
                    '**Nama:** Nico Valentino',
                    '**Badge:** 020503',
                    '**Unit Kerja:** Business Support & Pelaporan',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Siapa pimpinan departemen APP?', 'Ringkasan eksekutif', 'Siapa yang buat aplikasi ini?'],
            })
        }
        if (/\b(kriswidiatmoko|112235)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Pimpinan **Departemen Administrasi Pemasaran & Penjualan (APP)** saat ini adalah **Kriswidiatmoko** (Badge 112235).',
                bullets: [
                    '**Nama:** Kriswidiatmoko',
                    '**Badge:** 112235',
                    '**Jabatan:** Pimpinan Departemen',
                    '**Departemen:** Administrasi Pemasaran & Penjualan',
                ],
                sources: ['Struktur Departemen APP'],
                followUps: ['Siapa bosnya korpo?', 'Siapa bos PSO & Ritel?', 'Siapa yang buat aplikasi ini?'],
            })
        }
    }


    // Domain Knowledge Handler: Aturan Alokasi Subsidi (bukan Target)
    const asksSubsidiRule =
        /\b(subsidi|alokasi)\b/.test(qCreatorNorm) &&
        /\b(tidak ada target|tanpa target|bukan target|bedanya|dibayar|melebihi|lebih dari alokasi|aturan|ketentuan|prinsip|kenapa tidak|kenapa alokasi)\b/.test(
            qCreatorNorm,
        ) &&
        !/\b(re rayon|rerayon|realokasi)\b/.test(qCreatorNorm) &&
        !matchedRegion &&
        !intent.isRanking &&
        !intent.isStock &&
        !intent.isDist &&
        !intent.isLini1 &&
        !intent.isHarga
    if (asksSubsidiRule) {
        return withStaticCtx({
            headline:
                'Untuk sektor Subsidi tidak ada istilah Target — yang berlaku adalah Alokasi (pagu batas maksimal dari pemerintah).',
            bullets: [
                '**Batas Maksimal Pemerintah:** Alokasi merupakan kuota/batasan penyaluran yang ditetapkan oleh pemerintah.',
                '**Konsekuensi Kelebihan Penyaluran:** Jika penyaluran melebihi alokasi yang diberikan, kelebihannya **tidak dibayar oleh pemerintah**.',
                '**Peran Produsen:** Produsen pupuk hanya menyalurkan pupuk bersubsidi **sesuai dengan alokasi** yang telah ditetapkan pemerintah (bukan mengejar target di atas pagu).',
            ],
            sources: ['Aturan Penyaluran Pupuk Bersubsidi'],
            followUps: ['Ringkasan eksekutif', 'Cek stok di bawah safety', 'Produk subsidi apa saja di Jambi?'],
        })
    }

    // Domain Knowledge & Rule Lookup: Re-Rayon / Realokasi Wilayah
    const isReRayonDefinitionQuery =
        /\b(apa itu|apa arti|artinya|maksudnya|maksud dari|pengertian|definisi|bedanya|perbedaan|beda antara|apa beda)\b/.test(
            qCreatorNorm,
        ) &&
        matchedRegions.length === 0 &&
        matchedProducts.length === 0 &&
        yearsMentioned.length === 0 &&
        qMonths === null
    const asksReRayonRules =
        /\b(re rayon|rerayon|realokasi)\b/.test(qCreatorNorm) &&
        !isReRayonDefinitionQuery &&
        !intent.isRanking &&
        !intent.isStock &&
        !intent.isDist &&
        !intent.isLini1 &&
        !intent.isHarga
    if (asksReRayonRules) {
        const ymMatch = String(rawQuestion || '').match(/\b(20\d{2})-(0[1-9]|1[0-2])\b/)
        const requestedYm = ymMatch
            ? `${ymMatch[1]}-${ymMatch[2]}`
            : yearsMentioned.length > 0 && qMonths && qMonths.length > 0
                ? `${yearsMentioned[0]}-${String(qMonths[0] + 1).padStart(2, '0')}`
                : null
        const matchingRules = regionTransitions.filter((r) => {
            if (matchedSector && r.sectors && r.sectors.length > 0) {
                const secNorm = normalizeAiText(matchedSector.name)
                const secIdNorm = normalizeAiText(matchedSector.id)
                const secOk = r.sectors.some((rs) => {
                    const n = normalizeAiText(rs)
                    return n === secNorm || n === secIdNorm
                })
                if (!secOk) return false
            }
            if (matchedRegions.length > 0) {
                const ruleRegs = [...(r.outgoing_regions || []), ...(r.incoming_regions || [])].map((x) =>
                    normalizeAiText(x),
                )
                const regOk = matchedRegions.some(
                    (mr) => ruleRegs.includes(normalizeAiText(mr.name)) || ruleRegs.includes(normalizeAiText(mr.id)),
                )
                if (!regOk) return false
            }
            if (requestedYm) {
                const eff = txt(r.effective_month)
                if (eff && eff > requestedYm) return false
            } else if (yearsMentioned.length > 0) {
                const effY = txt(r.effective_month).slice(0, 4)
                const endY = txt(r.transition_end_month).slice(0, 4) || effY
                const yrOk = yearsMentioned.some((y) => y >= effY && (y <= endY || Number(y) >= Number(effY)))
                if (!yrOk) return false
            }
            return true
        })

        if (matchingRules.length > 0) {
            const asksSk = /\b(sk|surat\s+keputusan|file\s+sk|nomor\s+sk|no\.?\s*sk)\b/i.test(rawQuestion)
            const skSuffix = asksSk
                ? ' File / Nomor SK belum di-input di Manajemen Data, yang tercatat baru aturan efektifnya.'
                : ''
            const ruleSummaries = matchingRules.map((r) => {
                const outStr = (r.outgoing_regions || []).map(toTitle).join(', ') || 'Tidak ada'
                const inStr = (r.incoming_regions || []).map(toTitle).join(', ') || 'Tidak ada'
                const secStr = (r.sectors || []).length ? (r.sectors || []).map((s) => String(s).trim().toUpperCase()).join(', ') : 'Semua Sektor'
                const endStr = r.transition_end_month ? `, Sisa Alokasi s.d. ${r.transition_end_month}` : ''
                const noteStr = r.note ? ` Catatan: ${r.note}.` : ''
                return `Aturan Re-Rayon Efektif ${r.effective_month || '-'}, Sektor ${secStr}${endStr}. Provinsi Keluar: ${outStr}. Provinsi Masuk: ${inStr}.${noteStr}${skSuffix}`
            })
            return withCtx(
                {
                    headline:
                        ruleSummaries.length === 1
                            ? ruleSummaries[0]
                            : `Ditemukan ${ruleSummaries.length} aturan Re-Rayon / realokasi wilayah${matchedSector ? ` sektor ${matchedSector.name}` : ''}${requestedYm ? ` yang berlaku per ${requestedYm}` : ''}:`,
                    bullets: ruleSummaries.length === 1 ? [] : ruleSummaries,
                    sources: ['Manajemen Data → Aturan Re-Rayon'],
                    followUps: ['Apa itu Re-Rayon?', 'Ringkasan eksekutif', 'Cek stok di bawah safety'],
                },
                matchingRules.length,
            )
        }

        return withStaticCtx({
            headline: `Belum ada aturan Re-Rayon / realokasi yang tercatat${matchedSector ? ` untuk sektor ${matchedSector.name}` : ''}${requestedYm ? ` pada periode ${requestedYm}` : ''}.`,
            bullets: [
                '**Cara Cek atau Tambah Aturan:** Buka menu **Manajemen Data → Re-Rayon** untuk melihat atau mengatur wilayah keluar/masuk dan tanggal efektif (*TMT*).',
            ],
            sources: ['Manajemen Data → Aturan Re-Rayon'],
            followUps: ['Apa itu Re-Rayon?', 'Ringkasan eksekutif', 'Cek stok di bawah safety'],
        })
    }


    // Domain Knowledge Handler: Keamanan Data & Privasi APP Bisa V2
    const hasOperationalMetricWord = /\b(stok|alokasi|rkap|realisasi|harga|distribusi|produksi|lini 1|ton|tonase|urea|npk|amonia)\b/.test(
        qCreatorNorm,
    )
    const asksSecurity =
        !hasOperationalMetricWord &&
        (/(keamanan|kemanan|privasi|privacy|enkripsi|bocor|server luar|pihak ketiga|security|hack|hacker|bobol|dibobol|jebol|dijebol|usil|iseng|brute force)/.test(
            qCreatorNorm,
        ) ||
            (/\b(aman|amankah|terjaga|dilindungi|proteksi)\b/.test(qCreatorNorm) &&
                /\b(data|app|appbisa|aplikasi|sistem|web|ai|bisain|lokal|chat|password|akun|cloud|ini)\b/.test(qCreatorNorm)))
    if (asksSecurity) {
        return withStaticCtx({
            headline:
                'APP Bisa V2 (Administrasi Pemasaran dan Penjualan) dilindungi pengamanan berlapis dari sisi API, database, maupun browser — dan BISAin Aja · Asisten berjalan 100% lokal tanpa kirim data ke AI luar.',
            bullets: [
                '**Anti Tebak Password (Rate Limit):** Percobaan login gagal berulang kali otomatis diblokir sementara oleh backend, sehingga tidak bisa ditembak paksa (*brute force*).',
                '**Proteksi Password, Sesi & CSRF:** Password di-hash satu arah dengan standar enkripsi modern (bukan teks asli), sesi memakai cookie `HttpOnly`/`Secure` bertanda tangan digital, perubahan data wajib membawa token `X-AppBisa-CSRF`, dan kunci rahasia disimpan terpisah di environment server (bukan di kode).',
                '**Kunci Domain, Header Aman & Anti-Injeksi:** API hanya menerima akses dari domain resmi melalui **HTTPS/TLS**, dilengkapi header keamanan (**HSTS**, **`X-Frame-Options: DENY`**, **`X-Content-Type-Options: nosniff`**, **`Referrer-Policy`**), *parameterized query* + *allowlist* tabel D1 (anti *SQL injection*), render teks aman tanpa `innerHTML` (anti XSS), serta rute sensitif (kelola akun, migrasi database, hapus log) terkunci khusus untuk **Super Admin**.',
                '**Tanpa 2FA untuk Kepraktisan Internal:** Aplikasi ini sengaja tidak menerapkan 2FA agar pelaporan operasional dan akses pimpinan tetap cepat tanpa hambatan OTP, sementara pengamanan tetap dijaga lewat *rate limit*, pembatasan role, dan jejak audit.',
                '**Lokal AI & Jejak Audit:** Analisis **BISAin Aja** diproses 100% di browser tanpa mengirim data ke server AI luar, dan setiap login, ubah data, upload Excel, hingga chat tercatat di **Log Aktivitas**.',
            ],
            sources: ['Arsitektur Keamanan APP Bisa V2'],
            followUps: ['Kamu bisa apa aja?', 'Apa bedanya Alokasi dan RKAP?', 'Ringkasan eksekutif'],
        })
    }


    // Domain Knowledge Handler: Kamus Istilah & Aturan Bisnis (Poin 1)
    const asksDefinition =
        /\b(apa itu|apa arti|artinya|maksudnya|maksud dari|pengertian|definisi|bedanya|perbedaan|beda antara|apa beda)\b/.test(
            qCreatorNorm,
        ) &&
        matchedRegions.length === 0 &&
        matchedProducts.length === 0 &&
        yearsMentioned.length === 0 &&
        qMonths === null
    if (asksDefinition) {
        if (/\b(rkap|alokasi)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Alokasi dipakai untuk sektor Subsidi (kuota pemerintah), sedangkan RKAP dipakai untuk sektor Ritel dan Korporasi (target perusahaan).',
                bullets: [
                    '**Alokasi (Subsidi):** Pagu batas maksimal penyaluran yang ditetapkan oleh pemerintah. Penyaluran tidak boleh melebihi pagu karena kelebihannya tidak dibayar pemerintah.',
                    '**RKAP (Ritel & Korporasi):** Rencana Kerja dan Anggaran Perusahaan — target penjualan komersial yang memang didorong untuk dicapai atau dilampaui.',
                    '**Konsistensi Data:** Di belakang layar keduanya tersimpan rapi untuk menghitung `% Capaian` (Realisasi dibagi Alokasi/RKAP) dan selisih sisa target.',
                ],
                sources: ['Kamus Istilah APP Bisa V2'],
                followUps: ['Ringkasan eksekutif', 'Apa itu Safety Stok?', 'Apa itu Growth YoY dan YTD?'],
            })
        }
        if (/\b(safety|safety stok|stok safety|stok minimum)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Safety Stok adalah batas minimum persediaan yang harus dijaga di wilayah (khususnya sektor Subsidi) agar tidak terjadi kelangkaan.',
                bullets: [
                    '**Fungsi Pengaman:** Menjadi alarm dini jika **Stok Aktual** turun di bawah kebutuhan penyaluran minimum.',
                    '**Indikator Kritis:** Jika rasio `Stok Aktual / Safety Stok < 100%`, wilayah tersebut ditandai **di bawah safety** dan perlu prioritas pasokan.',
                    '**Cakupan Sektor:** Batas Safety Stok aktif dipantau pada sektor **Subsidi**; sektor Ritel dan Korporasi hanya memantau posisi stok aktual.',
                ],
                sources: ['Kamus Istilah APP Bisa V2'],
                followUps: ['Cek stok di bawah safety', 'Apa bedanya Alokasi dan RKAP?', 'Ringkasan distribusi truk dan kapal'],
            })
        }
        if (/\b(yoy|year on year|ytd|year to date|growth)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'YTD adalah akumulasi data sejak Januari hingga bulan terakhir berjalan, sedangkan Growth YoY membandingkan capaian YTD tersebut dengan periode yang sama tahun lalu.',
                bullets: [
                    '**YTD (Year-to-Date):** Menjumlahkan realisasi/target dari **Januari s.d. bulan terakhir yang sudah terisi datanya** di tahun aktif (bukan dibanding 12 bulan penuh tahun lalu) agar perbandingannya seimbang.',
                    '**Growth YoY (Year-on-Year):** Persentase naik atau turunnya angka YTD tahun ini dibandingkan rentang bulan yang sama di tahun sebelumnya.',
                    '**Contoh:** Jika data 2026 baru terisi sampai November, maka `YTD Nov 2026` otomatis dibandingkan dengan `Jan–Nov 2025`.',
                ],
                sources: ['Kamus Istilah APP Bisa V2'],
                followUps: ['Bandingkan penjualan tahun ini vs tahun lalu', 'Apa bedanya Alokasi dan RKAP?', 'Ringkasan eksekutif'],
            })
        }
        if (/\b(inbag|curah|kemasan)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Inbag adalah penyaluran pupuk dalam kemasan karung/zak, sedangkan Curah adalah penyaluran tanpa kemasan karung (bulk).',
                bullets: [
                    '**Inbag:** Pupuk sudah dikemas dalam karung (umumnya untuk distribusi ritel/subsidi melalui truk atau kapal kontainer/gudang lini).',
                    '**Curah:** Pupuk diangkut dalam bentuk curah tanpa karung, umumnya untuk kebutuhan industri/korporasi atau pengapalan volume besar sebelum pengantongan.',
                ],
                sources: ['Kamus Istilah APP Bisa V2'],
                followUps: ['Ringkasan distribusi truk dan kapal', 'Ringkasan Lini 1 tahun ini', 'Kamu bisa apa aja?'],
            })
        }
        if (/\b(re rayon|rerayon|rayon)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline:
                    'Re-rayon adalah pengalihan wilayah tanggung jawab penyaluran pupuk antarpabrikan/produsen sesuai ketentuan resmi.',
                bullets: [
                    '**Dampak ke Data:** Wilayah yang masuk mulai periode tertentu baru mencatat penyaluran sejak tanggal efektif (*TMT*), sedangkan wilayah yang keluar masih bisa mencatat **penyaluran sisa alokasi** selama masa transisi.',
                    '**Pencatatan di Sistem:** Aturan re-rayon wilayah dicatat di menu **Manajemen Data → Re-Rayon** agar analisis BISAin Aja tidak salah menganggap wilayah transisi sebagai keterlambatan.',
                ],
                sources: ['Kamus Istilah APP Bisa V2'],
                followUps: ['Ringkasan eksekutif', 'Cek stok di bawah safety', 'Kamu bisa apa aja?'],
            })
        }
    }


    // Domain Knowledge Handler: Panduan Cara Pakai Aplikasi (Poin 2)
    const asksAppGuide =
        /\b(cara|bagaimana|gimana|kenapa ditolak|gagal upload|panduan|tutorial|langkah)\b/.test(qCreatorNorm) &&
        !hasOperationalMetricWord
    if (asksAppGuide) {
        if (/\b(upload|unggah|import|excel|xlsx|template|ditolak)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline: 'Panduan Upload Excel di Manajemen Data agar file tidak ditolak sistem:',
                bullets: [
                    '**1. Unduh Template Resmi:** Masuk ke menu **Manajemen Data** → pilih tab data (`Penjualan`, `Stok`, `Korporasi`, `Distribusi`, `Lini 1`, atau `Harga Global`) → klik **Unduh Template**.',
                    '**2. Jangan Ubah Nama Sheet & Header:** Biarkan nama sheet asli (`Realisasi`, `Alokasi` / `RKAP`, `Aktual`, `Safety`, `Truk`, `Kapal`) dan baris judul kolom tetap utuh.',
                    '**3. Isi Angka Secara Fleksibel:** Sel kosong tidak menimpa data lama, dan desimal boleh memakai titik (`.`) atau koma (`,`).',
                    '**4. Penyebab Umum Ditolak:** File dari tab data lain tertukar (misalnya file Stok di-upload di tab Penjualan) atau nama kolom wajib (`PROVINSI` / `PASAR` / `WILAYAH_PASAR`) terhapus.',
                ],
                sources: ['Panduan Manajemen Data APP Bisa V2'],
                followUps: ['Cara edit angka langsung di tabel?', 'Cara ganti mode gelap?', 'Kamu bisa apa aja?'],
            })
        }
        if (/\b(edit angka|ubah angka|klik angka|koreksi|inline)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline: 'Untuk akun Admin, angka operasional bisa diedit langsung dari tabel tanpa perlu upload ulang Excel:',
                bullets: [
                    '**1. Buka Halaman Data:** Masuk ke **Penjualan**, **Stok**, **Distribusi**, **Lini 1**, atau **Harga Global**.',
                    '**2. Pilih Tab Angka:** Pastikan bukan di tab rasio/persentase (`%` atau `Capaian`), melainkan tab nilai tonase/harga (`Realisasi`, `Alokasi`/`RKAP`, `Aktual`, `Safety`, `Truk`, `Kapal`, dll.).',
                    '**3. Klik Angka di Tabel:** Klik langsung sel bulan yang ingin dikoreksi, masukkan angka baru, lalu simpan.',
                    '**4. Catat Revisi (Opsional):** Saat mengubah Alokasi/RKAP, Anda bisa mencentang **Revisi Alokasi/RKAP** agar otomatis tercatat ke feed **Informasi**.',
                ],
                sources: ['Panduan Data Operasional APP Bisa V2'],
                followUps: ['Cara upload Excel?', 'Cara ganti mode gelap?', 'Kamu bisa apa aja?'],
            })
        }
        if (/\b(tema|theme|dark mode|mode gelap|mode terang|tampilan|gaya grafik|kapsul|klasik|minimalis)\b/.test(qCreatorNorm)) {
            return withStaticCtx({
                headline: 'Anda dapat mengganti Mode Gelap/Terang dan Gaya Grafik langsung dari menu Pengaturan:',
                bullets: [
                    '**1. Buka Pengaturan:** Klik menu **Pengaturan** di sidebar paling bawah → pilih tab **Tampilan**.',
                    '**2. Pilih Mode Warna:** Pilih **Terang** atau **Gelap** (mode gelap menggunakan palet arang hangat dengan aksen kuning brand).',
                    '**3. Pilih Gaya Grafik:** Tersedia gaya **Default**, **Kapsul**, **Minimalis**, **Klasik**, dan **Dot-Matrix** yang langsung diterapkan ke seluruh grafik Dashboard dan halaman data operasional.',
                ],
                sources: ['Panduan Pengaturan Tampilan APP Bisa V2'],
                followUps: ['Cara upload Excel?', 'Cara edit angka langsung di tabel?', 'Keamanan data APP Bisa V2'],
            })
        }
    }


    // Domain Knowledge Handler: Format Teks Gaya WhatsApp (Diskusi & Feedback)
    const asksTextFormat =
        !hasOperationalMetricWord &&
        /(format teks|format tulisan|format pesan|format chat|huruf tebal|huruf miring|huruf coret|strikethrough|daftar bernomor|kode diskusi|kode feedback|\b(bold|italic)\b|bullet\s*(list|di\s*(diskusi|feedback))|\b(tebal|miring|coret)\b.*(diskusi|feedback)|(diskusi|feedback).*\b(tebal|miring|coret|bullet|format)\b)/.test(
            qCreatorNorm,
        )
    if (asksTextFormat) {
        return withStaticCtx({
            headline: 'Panduan lengkap format teks (gaya WhatsApp) di halaman Diskusi & Feedback:',
            bullets: [
                '**Huruf Tebal:** Apit teks dengan bintang `*tebal*` → **tebal**',
                '**Huruf Miring:** Apit teks dengan garis bawah `_miring_` → *miring*',
                '**Huruf Coret:** Apit teks dengan tilde `~coret~` → ~~coret~~',
                '**Teks Kode / Monospace:** Apit teks dengan backtick `` `kode` ``',
                '**Bullet List:** Awali baris dengan `- teks` atau `• teks`',
                '**Daftar Bernomor:** Awali baris dengan `1. teks` atau `1) teks`',
                '**Link Otomatis:** Tulis URL lengkap `https://...` → otomatis bisa diklik',
            ],
            sources: ['Panduan Diskusi & Feedback APP Bisa V2'],
            followUps: ['Cara upload Excel?', 'Cara ganti mode gelap?', 'Kamu bisa apa aja?'],
        })
    }


    // Domain Knowledge Handler: Fitur & Profil APP Bisa V2
    const asksAppFeatures =
        !hasOperationalMetricWord &&
        /(fitur apa|fitur disini|fitur di sini|fitur app|fitur aplikasi|menu apa|tentang app|apa itu app|fungsi aplikasi|kegunaan aplikasi)/.test(
            qCreatorNorm,
        )
    if (asksAppFeatures) {
        return withStaticCtx({
            headline:
                'APP Bisa V2 (Administrasi Pemasaran dan Penjualan) adalah dashboard interaktif dan *mobile-friendly* yang bisa diakses kapan pun dan di mana pun (desktop, tablet, maupun HP).',
            bullets: [
                '**Overview (KPI Utama):** Ringkasan capaian YTD, progres RKAP, stok aktual, dan tren operasional secara *real-time*.',
                '**Penjualan, Stok, Distribusi, Lini 1 & Harga Global:** Grafik interaktif per sektor/produk/wilayah serta rincian tabel bulanan.',
        '**Arsip Dokumen & Pencarian Berkas:** Simpan arsip dokumen operasional maupun regulasi (surat, Kepmentan/Permentan, lampiran) dengan filter kategori, periode, dan wilayah — lengkap dengan pencarian & pembacaan isi berkas langsung melalui **BISAin Aja**.',
                '**Informasi (Catatan, Diskusi & Feedback):** Catatan kebijakan resmi, ruang koordinasi antar-Admin, serta obrolan Feedback bersama tim terkait.',
                '**Manajemen Data & Edit Cepat:** Unggah Excel massal, edit nilai langsung di tabel (*inline edit*), pengaturan aturan Re-Rayon, serta jejak audit.',
                '**BISAin Aja · Asisten (Lokal):** Tanya jawab data, cari & baca isi file dokumen langsung lewat chat, perbandingan periode/wilayah, serta saran strategi 100% lokal di *browser*.',
            ],
            sources: ['Profil & Fitur APP Bisa V2'],
            followUps: ['Aman gak data di sini?', 'BISAin Aja bisa apa?', 'Apa itu RKAP?'],
        })
    }

    // Domain Knowledge Handler: Ruang Diskusi & Feedback Antar-Admin
    const asksAdminDiscussion =
        !hasOperationalMetricWord &&
        /(diskusi|forum|ngobrol|komunikasi|koordinasi|feedback)/.test(qCreatorNorm) &&
        /(admin|tim|sesama|dimana|di mana|tempat|ruang|menu|fitur|cara)/.test(qCreatorNorm)
    if (asksAdminDiscussion) {
        return withStaticCtx({
            headline:
                'Ruang koordinasi, catatan kebijakan, dan diskusi antar-Admin tersedia di menu **Informasi**.',
            bullets: [
                '**Cara Akses:** Buka menu **Informasi** di sidebar → pilih tab **Diskusi** untuk berkoordinasi dengan sesama Admin atau tab **Feedback** untuk masukan sistem.',
                '**Catatan Kebijakan:** Pembaruan aturan resmi dan revisi Alokasi/RKAP juga tercatat otomatis di halaman **Informasi**.',
            ],
            sources: ['Menu Informasi APP Bisa V2'],
            followUps: ['Fitur apa saja di APP Bisa V2?', 'Cara upload Excel?', 'Ringkasan eksekutif'],
        })
    }


    // Domain Knowledge Handler: Kemampuan & Panduan Asisten (Poin 3)
    const asksCapabilities =
        !hasOperationalMetricWord &&
        /(bisa apa|kemampuan|fitur asisten|fitur ai|fitur chat|contoh pertanyaan|cara tanya|cara pakai|cara menggunakan|cara gunakan|panduan chat|panduan asisten|tutorial|\bbantuan\b|\bhelp\b)/.test(
            qCreatorNorm,
        )
    if (asksCapabilities) {
        return withStaticCtx({
            headline:
                'BISAin Aja · Asisten siap membantu membaca data operasional, membandingkan periode/wilayah, dan memberi saran strategi secara lokal di browser:',
            bullets: [
                '**Cara Pakai & Tanya Lanjutan:** Ketik pertanyaan dengan bahasa sehari-hari (sebutkan metrik, wilayah, produk, atau tahun jika spesifik), lalu lanjutkan percakapan secara alami seperti *"Bagaimana dengan stoknya?"* atau *"Kalau dibandingkan tahun lalu?"*.',
                '**Penjualan & Capaian:** Cek Alokasi/RKAP, Realisasi, sisa target, peringkat provinsi tertinggi/terendah, serta rincian per sektor (Subsidi, Ritel, Korporasi) dan produk.',
                '**Stok & Safety Stok:** Pantau posisi stok aktual per wilayah dan deteksi otomatis wilayah yang berada di bawah batas Safety Stok.',
                '**Distribusi, Lini 1 & Harga Global:** Cek volume truk vs kapal (Inbag/Curah), produksi Lini 1, serta pergerakan harga pasar global.',
                '**Perbandingan & Analisis:** Bandingkan kinerja antarwilayah atau YoY antartahun, lengkap dengan rekomendasi langkah cepat.',
                '**Aturan Bisnis & Panduan:** Tanya istilah (`Alokasi vs RKAP`, `YTD/YoY`, `Safety Stok`), cara upload Excel/edit tabel, hingga keamanan data.',
            ],
            sources: ['BISAin Aja · Asisten'],
            followUps: [
                'Ringkasan eksekutif',
                'Cek stok di bawah safety',
                'Provinsi capaian terendah',
                'Bagaimana keamanan data di APP Bisa V2?',
            ],
        })
    }

    return null
}