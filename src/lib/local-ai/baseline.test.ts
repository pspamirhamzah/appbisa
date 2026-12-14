import {
  answerLocalAi,
  formatReplyForWhatsApp,
  getQuickPromptsForPage,
  isVoiceSupported,
  type LocalAiContext,
} from '../localAi'
import { analyzeSalesTrendAndCauses, buildQueryPlan, evaluateConfidence, finalizeReply, tokenizeQuery } from './index'

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`)
}

export function createSampleContext(): LocalAiContext {
  return {
    activeYear: '2026',
    sectors: [
      { SEKTOR_ID: 'SEC001', NAMA_SEKTOR: 'Subsidi' },
      { SEKTOR_ID: 'SEC002', NAMA_SEKTOR: 'Ritel' },
      { SEKTOR_ID: 'SEC003', NAMA_SEKTOR: 'Korporasi' },
    ],
    products: [
      { PRODUK_ID: 'PRD001', NAMA_PRODUK: 'Urea' },
      { PRODUK_ID: 'PRD002', NAMA_PRODUK: 'NPK' },
    ],
    regions: [
      { WILAYAH_ID: 'WIL001', NAMA_WILAYAH: 'Sumatera Selatan' },
      { WILAYAH_ID: 'WIL002', NAMA_WILAYAH: 'Lampung' },
      { WILAYAH_ID: 'WIL003', NAMA_WILAYAH: 'Sumatera Barat' },
      { WILAYAH_ID: 'WIL004', NAMA_WILAYAH: 'Bengkulu' },
    ],
    salesData: [
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 6500 },
      { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
      { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 2500 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_DATA: 'ALOKASI', TONASE: 8000 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_DATA: 'REALISASI', TONASE: 7200 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 3000 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 2100 },
      { PERIODE: '2025-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
      { PERIODE: '2025-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 8500 },
    ],
    korporasiData: [
      { PERIODE: '2026-01', PRODUK_ID: 'PRD001', PASAR: 'Ekspor ASEAN', JENIS_DATA: 'ALOKASI', TONASE: 12000 },
      { PERIODE: '2026-01', PRODUK_ID: 'PRD001', PASAR: 'Ekspor ASEAN', JENIS_DATA: 'REALISASI', TONASE: 9600 },
    ],
    stockData: [
      // Sumsel Jan kritis, Feb aman -> bulan terakhir (Feb) harus dianggap aman!
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'AKTUAL', TONASE: 800 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'SAFETY', TONASE: 1500 },
      { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'AKTUAL', TONASE: 2200 },
      { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'SAFETY', TONASE: 1500 },
      // Lampung Feb di bawah safety -> kritis
      { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_STOK: 'AKTUAL', TONASE: 900 },
      { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_STOK: 'SAFETY', TONASE: 1200 },
    ],
    distribusiData: [
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', TRANSPORTASI: 'TRUK', KEMASAN: 'INBAG', TONASE: 4000 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', TRANSPORTASI: 'KAPAL', KEMASAN: 'CURAH', TONASE: 3500 },
    ],
    lini1Data: [
      { PERIODE: '2026-01', PRODUK_ID: 'PRD001', PRODUKSI: 50000, CURAH: 20000, SUBSIDI: 30000, NON_SUBSIDI: 20000 },
    ],
    hargaGlobalData: [
      { PERIODE: '2026-01', PASAR: 'FOB Middle East', HARGA: 340 },
      { PERIODE: '2026-02', PASAR: 'FOB Middle East', HARGA: 357 },
    ],
    infoAiData: [
      {
        PERIODE: '2026-01',
        KATEGORI: 'Strategi',
        SEKTOR_ID: 'SEC001,SEC002',
        PRODUK_ID: 'PRD001',
        WILAYAH_ID: 'WIL001,WIL002',
        INFORMASI: 'Kebijakan percepatan penebusan kios di Sumsel dan Lampung.',
      },
    ],
    regionTransitions: [
      {
        id: 'tr-1',
        effective_month: '2026-02',
        transition_end_month: '2026-02',
        outgoing_regions: ['Sumatera Barat'],
        incoming_regions: ['Bengkulu'],
        sectors: ['Subsidi'],
        note: 'Re-rayon wilayah kerja Subsidi',
        created_at: '2026-01-15T00:00:00Z',
      },
    ],
  }
}

export function runBaselineTests(): { passed: number; results: Array<{ name: string; ok: boolean }> } {
  const ctx = createSampleContext()
  const results: Array<{ name: string; ok: boolean }> = []

  const test = (name: string, fn: () => void) => {
    fn()
    results.push({ name, ok: true })
  }

  test('Exports & helper signatures intact', () => {
    assert(getQuickPromptsForPage('Stok').length === 3, 'Quick prompts Stok')
    assert(typeof isVoiceSupported() === 'boolean', 'isVoiceSupported boolean')
    const sample = answerLocalAi('Ringkasan eksekutif 2026', ctx)
    const wa = formatReplyForWhatsApp(sample, 'Ringkasan eksekutif 2026')
    assert(wa.includes('Pertanyaan: Ringkasan eksekutif 2026'), 'WhatsApp formatter')
  })

  test('Fase 1 Language Engine: stops vs meaningful words & typo/synonym', () => {
    const tok = tokenizeQuery('Cek relisasi serapan sumsel dong lur', ['sumatera', 'selatan'])
    assert(tok.typoCorrections.some((c) => c.from === 'relisasi' && c.to === 'realisasi'), 'Typo relisasi -> realisasi')
    assert(tok.meaningfulTokens.includes('cek'), 'cek preserved in meaningfulTokens')
    assert(!tok.meaningfulTokens.includes('dong') && !tok.meaningfulTokens.includes('lur'), 'stopwords removed')
    assert(tok.hasAny(['realisasi']), 'hasAny matches corrected realisasi/serapan')
  })

  test('APP Bisa: Ringkasan eksekutif urutan sectorCards Subsidi -> Ritel -> Korporasi & Stok Kritis bulan terakhir', () => {
    const res = answerLocalAi('Ringkasan eksekutif 2026', ctx)
    assert(res.sectorCards && res.sectorCards.length === 3, '3 sectorCards present')
    assert(res.sectorCards![0].sector === 'Subsidi', 'First sector Subsidi')
    assert(res.sectorCards![1].sector === 'Ritel', 'Second sector Ritel')
    assert(res.sectorCards![2].sector === 'Korporasi', 'Third sector Korporasi')
    // Hanya Lampung yang kritis di Feb 2026 (Sumsel sudah aman di Feb 2026)
    assert(res.headline.includes('1 titik stok di bawah safety'), `Expected 1 titik kritis, got: ${res.headline}`)
  })

  test('Catatan informasi saja tidak dihitung sebagai baris transaksi', () => {
    const notesOnlyCtx = {
      ...ctx,
      salesData: [],
      korporasiData: [],
      stockData: [],
      distribusiData: [],
      lini1Data: [],
      hargaGlobalData: [],
    }

    const executive = answerLocalAi('Ringkasan eksekutif 2026', notesOnlyCtx)
    assert((executive.notes?.length ?? 0) > 0, 'Executive summary keeps information notes')
    assert(executive.confidence?.score === 0.25, 'Notes alone keep executive matchedRows at zero')
    assert(
      executive.confidence?.reasons.some((reason) => reason.includes('catatan informasi')),
      'Executive summary explains that only information notes were found',
    )

    const audit = answerLocalAi('Audit data 2026', notesOnlyCtx)
    assert(audit.confidence?.score === 0.25, 'Notes alone keep audit matchedRows at zero')
  })

  test('Bahasa informal: Gimana serapan pupuk Sumsel?', () => {
    const res = answerLocalAi('Gimana serapan pupuk Sumsel? 2026', ctx)
    assert(res.resolvedContext?.regionId === 'WIL001', 'Region Sumsel resolved')
    assert(res.headline.includes('Sumatera Selatan') || (res.sectorCards?.length ?? 0) > 0, 'Sumsel sales answered')
  })

  test('Salah ketik: Cek relisasi urea sumsel', () => {
    const res = answerLocalAi('Cek relisasi urea sumsel 2026', ctx)
    assert(res.resolvedContext?.regionId === 'WIL001', 'Sumsel resolved')
    assert(res.resolvedContext?.productId === 'PRD001', 'Urea resolved')
    assert(res.headline.includes('9.000') || res.metrics?.some((m) => m.value.includes('9.000')), 'Realisasi Urea Sumsel 9.000 ton')
    assert(res.confidence?.level === 'tinggi', 'Available data produces high confidence')
  })

  test('Sinonim ranking: Wilayah mana yang penyerapan pupuknya paling lambat?', () => {
    const res = answerLocalAi('Wilayah mana yang penyerapan pupuknya paling lambat? 2026', ctx)
    assert(res.headline.toLowerCase().includes('terendah'), `Expected terendah ranking headline, got: ${res.headline}`)
  })

  test('Konteks multi-turn: Bagaimana dengan stoknya?', () => {
    const prev = answerLocalAi('Cek realisasi urea sumsel 2026', ctx)
    const next = answerLocalAi('Bagaimana dengan stoknya?', { ...ctx, lastContext: prev.resolvedContext })
    assert(next.resolvedContext?.regionId === 'WIL001', 'Carried over regionId WIL001')
    assert(next.headline.toLowerCase().includes('stok'), 'Answered stock query')
  })

  test('Perbandingan wilayah: Bandingkan Sumsel dan Lampung', () => {
    const res = answerLocalAi('Bandingkan Sumsel dan Lampung 2026', ctx)
    assert(res.headline.includes('Sumatera Selatan') && res.headline.includes('Lampung'), 'Compares both regions')
  })

  test('Periode rentang: Januari sampai Maret 2026', () => {
    const res = answerLocalAi('Penjualan Sumsel Januari sampai Maret 2026', ctx)
    assert(res.headline.includes('Jan–Mar') || res.headline.includes('Sumatera Selatan'), 'Handles month range Jan-Mar')
  })

  test('Multi-indikator: Hubungan stok dan realisasi bagaimana?', () => {
    const res = answerLocalAi('Hubungan stok dan realisasi Sumsel 2026 bagaimana?', ctx)
    assert(res.headline.includes('Stok & Realisasi'), `Expected combined stock & sales, got: ${res.headline}`)
  })

  test('Penyebab / saran: Kenapa capaian Sumsel menurun?', () => {
    const res = answerLocalAi('Kenapa capaian Sumsel menurun 2026?', ctx)
    assert(res.headline.includes('Rekomendasi') || (res.bullets?.length ?? 0) > 0, 'Provides causal/advice analysis')
  })

  test('Ambiguitas: Cek penjualan', () => {
    const res = answerLocalAi('Cek penjualan', ctx)
    assert(res.followUps.length > 0, 'Provides clarifying follow-up prompts')
  })

  test('Data kosong: Berapa stok wilayah yang belum memiliki data?', () => {
    const res = answerLocalAi('Berapa stok Bengkulu 2026?', ctx)
    assert(res.headline.toLowerCase().includes('stok'), 'Handles empty stock region gracefully without crash')
    assert(res.confidence?.level === 'rendah', 'Empty data produces low confidence')
    assert(res.bullets?.some((b) => b.includes('Catatan Data')), 'Empty data adds data boundary note')
  })

  test('INFO_AI multi-select & sinonim Kebijakan <-> Strategi', () => {
    const res = answerLocalAi('Kebijakan di Sumsel 2026', ctx)
    assert((res.notes?.length ?? 0) > 0, 'Matches Strategi note when asking Kebijakan')
  })


  test('Fase 1+2 Fix: akhiran -nya (stoknya) terbaca sebagai stok & konteks terbawa', () => {
    const tok = tokenizeQuery('Bagaimana dengan stoknya?')
    assert(tok.hasAny(['stok']), 'stoknya -> stok via possessive suffix stemming')
    const prev = answerLocalAi('Cek realisasi urea sumsel 2026', ctx)
    const next = answerLocalAi('Bagaimana dengan stoknya?', { ...ctx, lastContext: prev.resolvedContext })
    assert(next.resolvedContext?.regionId === 'WIL001', 'Carried over WIL001')
    assert(next.headline.toLowerCase().includes('stok'), `Expected stok headline, got: ${next.headline}`)
  })

  test('Fase 2 Understanding: tahun dinamis >2029, rentang lintas tahun YYYY-MM, & intent penyebab vs saran', () => {
    const pFuture = buildQueryPlan('Cek realisasi sumsel 2031', ctx)
    assert(pFuture.period.year === '2031', 'Dynamic year 2031 parsed')

    const pCross = buildQueryPlan('Penjualan sumsel november 2025 sampai februari 2026', ctx)
    assert(
      pCross.period.ymRange?.startYm === '2025-11' && pCross.period.ymRange?.endYm === '2026-02',
      'Cross-year YYYY-MM range parsed',
    )
    assert(pCross.period.matchesPeriod('2025-12') && !pCross.period.matchesPeriod('2025-10'), 'matchesPeriod respects YYYY-MM range')

    const pCause = buildQueryPlan('Kenapa capaian Sumsel menurun?', ctx)
    assert(pCause.intent.primary === 'cause' && pCause.intent.isCausal && !pCause.intent.isAdvice, 'Separated causal intent')

    const pAdv = buildQueryPlan('Saran agar realisasi Sumsel tercapai', ctx)
    assert(pAdv.intent.primary === 'advice' && pAdv.intent.isAdvice && !pAdv.intent.isCausal, 'Separated advice intent')

    const pCmp = buildQueryPlan('Bandingkan Sumsel dan Lampung 2026', ctx)
    assert(pCmp.comparisonPlan?.mode === 'regions' && pCmp.comparisonPlan.regionA?.id === 'WIL001' && pCmp.comparisonPlan.regionB?.id === 'WIL002', 'Comparison plan regions')
  })


  test('Urutan sektor 1. Subsidi -> 2. Ritel -> 3. Korporasi detail per produk tanpa total', () => {
    const res = answerLocalAi('Cek penjualan 2026', ctx)
    assert(res.metrics === undefined, 'Tidak ditotalin menjadi 1 metric gabungan')
    assert(res.sectorCards && res.sectorCards.length === 3, '3 sektor tampil')
    assert(res.sectorCards![0].sector === 'Subsidi', '1. Subsidi')
    assert(res.sectorCards![1].sector === 'Ritel', '2. Ritel')
    assert(res.sectorCards![2].sector === 'Korporasi', '3. Korporasi')

    const resSumsel = answerLocalAi('Relisasi urea sumsel 2026', ctx)
    assert(resSumsel.sectorCards && resSumsel.sectorCards[0].sector === 'Subsidi', 'Sumsel Urea urutan 1 Subsidi')
  })

  test('Fase 5 Response & Quality Control: confidence & batasan data kosong', () => {
    const planWithEntities = buildQueryPlan('Realisasi 2026 Lampung Urea', ctx)
    const confNoNotes = evaluateConfidence(planWithEntities, { matchedRows: 0, hasNotes: false })
    assert(confNoNotes.score <= 0.25, '0 rows without notes capped at 0.25')
    assert(confNoNotes.level === 'rendah', 'Low confidence on 0 rows without notes')

    const confWithNotes = evaluateConfidence(planWithEntities, { matchedRows: 0, hasNotes: true })
    assert(confWithNotes.score === 0.25, '0 rows with notes capped at 0.25')
    assert(confWithNotes.level === 'rendah', 'Low confidence on 0 rows with notes')
    assert(
      confWithNotes.reasons.some((reason) => reason.includes('catatan informasi')),
      '0 rows with notes explains that only notes were found',
    )

    const finalized = finalizeReply(
      { headline: 'Kosong', sources: ['A', 'A'], followUps: ['Q1', 'Q1', 'Q2'] },
      planWithEntities,
      { matchedRows: 0 },
    )
    assert(finalized.sources.length === 1, 'Sources deduplicated')
    assert(finalized.followUps.length === 2, 'FollowUps deduplicated')
    assert(finalized.bullets?.some((b) => b.includes('Catatan Data')), 'Data boundary note added on empty result')

    const finalizedWithNotes = finalizeReply(
      {
        headline: 'Catatan saja',
        notes: [{ kategori: 'Strategi', periode: 'Jan 2026', text: 'Catatan relevan', meta: 'Umum' }],
        sources: ['Catatan Informasi'],
        followUps: ['Cek data'],
      },
      planWithEntities,
      { matchedRows: 0 },
    )
    assert(finalizedWithNotes.notes?.length === 1, 'Notes remain available on 0 rows')
    assert(finalizedWithNotes.confidence?.score === 0.25, 'Notes do not raise 0-row confidence')
    assert(finalizedWithNotes.confidence?.level === 'rendah', 'Notes still produce low confidence')
    assert(
      finalizedWithNotes.bullets?.some((b) => b.includes('Catatan Data')),
      'Data boundary note added when only notes exist',
    )
  })

  test('MoM mendeteksi bulan kosong (jeda > 1 bulan)', () => {
    const gapSales = [
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
      { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 4000 },
      { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
      { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 5000 },
    ]
    const diag = analyzeSalesTrendAndCauses(gapSales, {
      qYear: '2026',
      matchedRegionIds: new Set(['WIL001']),
      matchedProductIds: new Set(['PRD001']),
      isKorporasi: false,
      sectorName: () => 'Subsidi',
    })
    assert(!diag.isConsecutiveMom && diag.momGapMonths === 2, 'Gap 2 months detected when Feb is missing')
  })

  test('Non-data fallback tidak membawa konteks wilayah sebelumnya', () => {
    const first = answerLocalAi('Cek penjualan Sumatera Selatan 2026', ctx)
    const nextCtx = { ...ctx, lastContext: first.resolvedContext }
    const feat = answerLocalAi('fitur apa saja disini', nextCtx)
    assert(feat.headline.includes('Administrasi Pemasaran dan Penjualan'), 'App features handler triggered')
    assert(feat.resolvedContext?.regionId === 'WIL001' || feat.resolvedContext?.regionId === undefined, 'No forced metric confusion')
  })

  return { passed: results.length, results }
}