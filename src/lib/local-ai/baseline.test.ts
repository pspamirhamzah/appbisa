import {
  answerLocalAi,
  formatReplyForWhatsApp,
  getQuickPromptsForPage,
  isVoiceSupported,
  type LocalAiContext,
} from '../localAi'
import { analyzeSalesTrendAndCauses, buildClarificationFollowUps, buildQueryPlan, evaluateConfidence, finalizeReply, tokenizeQuery } from './index'
import { normalizeTypos } from './typoNormalizer'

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
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB Middle East', HARGA: 340 },
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB Middle East', HARGA: 357 },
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

  test('Harga Global: filter produk, pasar, dan pembanding MoM lintas tahun', () => {
    const hargaCtx = {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
        { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 80 },
        { PERIODE: '2025-12', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 500 },
      ],
    }

    const urea = answerLocalAi('Harga global Urea 2026', hargaCtx)
    assert(urea.headline.includes('USD 100/ton'), 'Urea latest price')
    assert(urea.headline.includes('Urea'), 'Urea headline includes product')
    assert(urea.headline.includes('+25,0% MoM'), 'Urea cross-year MoM')
    assert(!urea.headline.includes('900') && !urea.headline.includes('500'), 'Urea response excludes NPK')
    assert(!urea.bullets?.some((b) => b.includes('900') || b.includes('500')), 'Urea bullets exclude NPK')
    assert(urea.bullets?.some((b) => b.includes('Urea') && b.includes('FOB ASEAN')), 'Urea bullet includes product and market')

    const differentMarket = answerLocalAi('Harga global Urea 2026', {
      ...hargaCtx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB EROPA', HARGA: 80 },
      ],
    })
    assert(differentMarket.headline.includes('USD 100/ton'), 'Different-market latest price')
    assert(!differentMarket.headline.includes('MoM'), 'Different-market comparison omitted')

    const noComparison = answerLocalAi('Harga global Urea 2026', {
      ...hargaCtx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
      ],
    })
    assert(noComparison.headline.includes('USD 100/ton'), 'No-comparison latest price')
    assert(!noComparison.headline.includes('MoM'), 'Missing comparison omitted')

    const unavailableProduct = answerLocalAi('Harga global Urea 2026', {
      ...hargaCtx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
      ],
    })
    assert(unavailableProduct.headline.includes('Belum terdapat data Harga Global'), 'Unavailable product has empty response')
    assert(!unavailableProduct.headline.includes('900'), 'Unavailable product excludes NPK')

    const invalidComparison = answerLocalAi('Harga global Urea 2026', {
      ...hargaCtx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 'bukan angka' },
      ],
    })
    assert(invalidComparison.headline.includes('USD 100/ton'), 'Invalid-comparison latest price')
    assert(!invalidComparison.headline.includes('MoM'), 'Invalid comparison omitted')

    const zeroComparison = answerLocalAi('Harga global Urea 2026', {
      ...hargaCtx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 0 },
      ],
    })
    assert(zeroComparison.headline.includes('USD 100/ton'), 'Zero-comparison latest price')
    assert(!zeroComparison.headline.includes('MoM'), 'Zero comparison omitted')
  })

  test('Harga Global: tanpa produk menampilkan semua, produk tidak dikenali tidak menampilkan produk lain', () => {
    const noProduct = answerLocalAi('Harga global 2026', {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-02', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
      ],
    })
    assert(noProduct.headline.includes('USD 900/ton'), 'No-product query uses latest available data')
    assert(noProduct.bullets?.some((b) => b.includes('100')), 'No-product query keeps Urea')
    assert(noProduct.bullets?.some((b) => b.includes('900')), 'No-product query keeps NPK')
    assert(noProduct.bullets?.some((b) => b.includes('Urea') && b.includes('FOB ASEAN')), 'No-product query labels Urea')
    assert(noProduct.bullets?.some((b) => b.includes('NPK') && b.includes('FOB ASEAN')), 'No-product query labels NPK')

    const knownUrea = answerLocalAi('Harga global Urea 2026', ctx)
    const unknownProduct = answerLocalAi('Harga Amonia 2026', {
      ...ctx,
      lastContext: knownUrea.resolvedContext,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
      ],
    })
    assert(unknownProduct.headline.includes('Belum terdapat data Harga Global'), 'Unknown product has empty response')
    assert(!unknownProduct.headline.includes('100') && !unknownProduct.headline.includes('900'), 'Unknown product excludes other products')

    const genericProduct = answerLocalAi('Harga pupuk global 2026', {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-02', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
      ],
    })
    assert(genericProduct.headline.includes('USD 900/ton'), 'Generic product query uses latest available data')
    assert(genericProduct.bullets?.some((b) => b.includes('100')), 'Generic product query keeps Urea')
    assert(genericProduct.bullets?.some((b) => b.includes('900')), 'Generic product query keeps NPK')

    const amoniaCtx = {
      ...ctx,
      products: [
        ...ctx.products,
        { PRODUK_ID: 'PRD003', NAMA_PRODUK: 'Amonia' },
      ],
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
        { PERIODE: '2026-01', PRODUK: 'AMONIA', WILAYAH_PASAR: 'CARRIBEAN', HARGA: 514 },
      ],
    }
    const amonia = answerLocalAi('Harga global Amonia 2026', amoniaCtx)
    assert(amonia.headline.includes('Amonia'), 'Amonia headline includes product')
    assert(amonia.headline.includes('USD 514/ton'), 'Amonia only latest price')
    assert(!amonia.headline.includes('100') && !amonia.headline.includes('900'), 'Amonia excludes Urea and NPK')

    const aliasAmonia = answerLocalAi('Harga global Ammonia 2026', amoniaCtx)
    assert(aliasAmonia.headline.includes('Amonia'), 'Fuzzy alias resolves Amonia master name')
    assert(aliasAmonia.headline.includes('USD 514/ton'), 'Fuzzy alias uses Amonia price')
    assert(!aliasAmonia.headline.includes('100') && !aliasAmonia.headline.includes('900'), 'Fuzzy alias excludes other products')

    const genericUrea = answerLocalAi('Harga pupuk Urea global 2026', amoniaCtx)
    assert(genericUrea.headline.includes('Urea'), 'Generic Urea phrase resolves Urea')
    assert(genericUrea.headline.includes('USD 100/ton'), 'Generic Urea phrase uses Urea price')
    assert(!genericUrea.headline.includes('514') && !genericUrea.headline.includes('900'), 'Generic Urea phrase excludes other products')

    const genericAmonia = answerLocalAi('Harga produk Amonia global 2026', amoniaCtx)
    assert(genericAmonia.headline.includes('Amonia'), 'Generic Amonia phrase resolves Amonia')
    assert(genericAmonia.headline.includes('USD 514/ton'), 'Generic Amonia phrase uses Amonia price')
    assert(!genericAmonia.headline.includes('100') && !genericAmonia.headline.includes('900'), 'Generic Amonia phrase excludes other products')

    const allAfterAmonia = answerLocalAi('Harga global 2026', {
      ...amoniaCtx,
      lastContext: amonia.resolvedContext,
    })
    assert(allAfterAmonia.bullets?.length === 3, 'No-product follow-up keeps all available products')
    assert(allAfterAmonia.bullets?.some((b) => b.includes('Urea')), 'No-product follow-up keeps Urea')
    assert(allAfterAmonia.bullets?.some((b) => b.includes('NPK')), 'No-product follow-up keeps NPK')
    assert(allAfterAmonia.bullets?.some((b) => b.includes('Amonia')), 'No-product follow-up keeps Amonia')

    const contextFollowUp = answerLocalAi('Harga globalnya 2026', {
      ...amoniaCtx,
      lastContext: amonia.resolvedContext,
    })
    assert(contextFollowUp.headline.includes('Amonia'), 'Clear product follow-up keeps Amonia')
    assert(contextFollowUp.headline.includes('USD 514/ton'), 'Clear product follow-up uses Amonia price')
    assert(!contextFollowUp.headline.includes('100') && !contextFollowUp.headline.includes('900'), 'Clear product follow-up excludes other products')
  })

  test('Harga Global: tahun saja mengambil periode terbaru dan bulan eksplisit tetap tepat', () => {
    const hargaCtx = {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
        { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 120 },
        { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 80 },
        { PERIODE: '2026-02', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
      ],
    }

    const yearOnly = answerLocalAi('Harga global Urea 2026', hargaCtx)
    assert(yearOnly.headline.includes('Feb 2026'), 'Year-only uses latest available month')
    assert(yearOnly.headline.includes('USD 120/ton'), 'Year-only latest Urea price')
    assert(yearOnly.headline.includes('+20,0% MoM'), 'Year-only compares previous Urea month')
    assert(!yearOnly.headline.includes('900'), 'Year-only excludes NPK')

    const explicitMonth = answerLocalAi('Harga global Urea Januari 2026', hargaCtx)
    assert(explicitMonth.headline.includes('Jan 2026'), 'Explicit month uses requested month')
    assert(explicitMonth.headline.includes('USD 100/ton'), 'Explicit month latest Urea price')
    assert(explicitMonth.headline.includes('+25,0% MoM'), 'Explicit month compares previous calendar month')
    assert(!explicitMonth.headline.includes('120') && !explicitMonth.headline.includes('900'), 'Explicit month excludes later and NPK rows')

    const genericJanuary = answerLocalAi('Harga global bulan Januari 2026', hargaCtx)
    assert(genericJanuary.headline.includes('Jan 2026'), 'Generic January query uses requested month')
    assert(genericJanuary.headline.includes('USD 100/ton'), 'Generic January query keeps Urea')
    assert(genericJanuary.bullets?.some((b) => b.includes('Urea')), 'Generic January query keeps Urea product')
    assert(genericJanuary.bullets?.some((b) => b.includes('NPK')), 'Generic January query keeps NPK product')

    const genericFebruary = answerLocalAi('Harga global Februari 2026', hargaCtx)
    assert(genericFebruary.headline.includes('Feb 2026'), 'Generic February query uses requested month')
    assert(genericFebruary.headline.includes('USD 120/ton'), 'Generic February query keeps Urea')
    assert(genericFebruary.bullets?.some((b) => b.includes('Urea')), 'Generic February query keeps Urea product')
    assert(genericFebruary.bullets?.some((b) => b.includes('NPK')), 'Generic February query keeps NPK product')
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

  test('T1: isSubsidiSec — Subsidi memakai Alokasi, Non Subsidi/Ritel/Korporasi memakai RKAP', () => {
    const ctxSector = {
      ...ctx,
      sectors: [...ctx.sectors, { SEKTOR_ID: 'SEC004', NAMA_SEKTOR: 'Non Subsidi' }],
      salesData: [
        ...ctx.salesData,
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC004', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC004', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 400 },
      ],
    }
    const res = answerLocalAi('Ringkasan eksekutif 2026', ctxSector)
    const labels = (sector: string) => {
      const card = res.sectorCards?.find((c) => c.sector === sector)
      return card ? card.products.flatMap((p) => p.metrics.map((m) => m.label)) : []
    }
    assert(labels('Subsidi').includes('Alokasi'), 'Subsidi tetap memakai Alokasi')
    assert(!labels('Subsidi').includes('RKAP'), 'Subsidi bukan RKAP')
    for (const sector of ['Ritel', 'Korporasi', 'Non Subsidi']) {
      assert(labels(sector).includes('RKAP'), `${sector} memakai RKAP`)
      assert(!labels(sector).includes('Alokasi'), `${sector} tidak memakai Alokasi`)
    }
  })

  test('T2: produksi curah Lini 1 vs distribusi curah/inbag', () => {
    const prod = buildQueryPlan('Produksi curah Lini 1 2026', ctx)
    assert(prod.intent.isLini1 && !prod.intent.isDist, 'Produksi curah -> Lini 1')
    assert(prod.intent.primary === 'lini1', `Primary intent Lini 1, got ${prod.intent.primary}`)

    const distCurah = buildQueryPlan('Distribusi pupuk curah 2026', ctx)
    assert(distCurah.intent.isDist && !distCurah.intent.isLini1, 'Distribusi curah tetap distribusi')

    const distInbag = buildQueryPlan('Pengiriman inbag 2026', ctx)
    assert(distInbag.intent.isDist && !distInbag.intent.isLini1, 'Pengiriman inbag tetap distribusi')

    const res = answerLocalAi('Produksi curah Lini 1 2026', ctx)
    assert(res.headline.includes('Lini 1'), `Jawaban Lini 1, got: ${res.headline}`)
  })

  test('T3: audit kelengkapan eksplisit vs pertanyaan penjualan/cara input', () => {
    const target = buildQueryPlan('Produk apa yang belum mencapai target 2026', ctx)
    assert(!target.intent.isAudit, 'Pertanyaan target bukan audit')
    assert(target.intent.primary === 'sales', `Target -> sales, got ${target.intent.primary}`)

    const howTo = buildQueryPlan('Bagaimana cara input data penjualan?', ctx)
    assert(!howTo.intent.isAudit && howTo.intent.primary !== 'audit', 'Cara input bukan audit')

    const explicit = buildQueryPlan('Audit kelengkapan data 2026', ctx)
    assert(explicit.intent.isAudit && explicit.intent.primary === 'audit', 'Audit eksplisit tetap audit')

    const missing = buildQueryPlan('Data apa yang belum diisi 2026', ctx)
    assert(missing.intent.isAudit && missing.intent.primary === 'audit', 'Data belum diisi -> audit')
  })

  test('T4: Harga Global umum, Urea, NPK Phonska, dan produk tak dikenal', () => {
    const hargaCtx = {
      ...ctx,
      products: [...ctx.products, { PRODUK_ID: 'PRD003', NAMA_PRODUK: 'NPK Phonska' }],
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-01', PRODUK: 'NPK PHONSKA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 200 },
      ],
    }

    const general = answerLocalAi('Bagaimana harga global 2026?', hargaCtx)
    assert(!general.headline.includes('Belum ada data'), `Pertanyaan umum tampil, got: ${general.headline}`)
    assert(general.bullets?.some((b) => b.includes('Urea')), 'Umum memuat Urea')
    assert(general.bullets?.some((b) => b.toLowerCase().includes('phonska')), 'Umum memuat NPK Phonska')

    const urea = answerLocalAi('Harga global Urea 2026', hargaCtx)
    assert(urea.headline.includes('USD 100/ton'), 'Filter Urea')
    assert(!urea.headline.includes('200'), 'Urea tidak memuat Phonska')

    const phonska = answerLocalAi('Harga global NPK Phonska 2026', hargaCtx)
    assert(phonska.headline.includes('USD 200/ton'), `Filter NPK Phonska multi-kata, got: ${phonska.headline}`)
    assert(!phonska.headline.includes('USD 100/ton'), 'Phonska tidak memuat Urea')

    const unknown = answerLocalAi('Harga global Zeta 2026', hargaCtx)
    assert(unknown.headline.includes('Belum terdapat data Harga Global'), 'Produk tak dikenal kosong')
    assert(!unknown.headline.includes('100') && !unknown.headline.includes('200'), 'Tak dikenal tidak menampilkan produk lain')
  })

  test('T5: MoM Harga Global memakai pasangan PRODUK + WILAYAH_PASAR yang sama', () => {
    const execCtx = {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 120 },
        { PERIODE: '2026-02', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
        { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 800 },
      ],
    }
    const exec = answerLocalAi('Ringkasan eksekutif 2026', execCtx)
    const hargaBullet = exec.bullets?.find((b) => b.includes('Harga Global'))
    assert(Boolean(hargaBullet), 'Executive memuat bullet Harga Global')
    assert(hargaBullet!.includes('+20,0% MoM'), `MoM Urea vs Urea, got: ${hargaBullet}`)
    assert(hargaBullet!.includes('FOB ASEAN'), `Label memakai WILAYAH_PASAR, got: ${hargaBullet}`)
    assert(!hargaBullet!.includes('di Global'), 'Label bukan Global generik')

    const advice = answerLocalAi('Saran agar realisasi tercapai 2026', execCtx)
    const adviceText = [advice.headline, ...(advice.bullets ?? [])].join(' ')
    assert(adviceText.includes('FOB ASEAN'), `Saran memakai WILAYAH_PASAR, got: ${adviceText}`)
    assert(adviceText.includes('+20,0%'), `Saran membandingkan produk & pasar yang sama, got: ${adviceText}`)
    assert(!adviceText.includes('Pasar Global'), 'Saran tidak memakai label Global generik')
  })

  test('T5 lanjutan: Januari 2026 dibandingkan dengan Desember 2025', () => {
    const rows = [
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 120 },
      { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
    ]
    const exec = answerLocalAi('Ringkasan eksekutif 2026', { ...ctx, hargaGlobalData: rows })
    const execBullet = exec.bullets?.find((b) => b.includes('Harga Global'))
    assert(Boolean(execBullet) && execBullet!.includes('+20,0% MoM'), `Eksekutif Jan vs Des, got: ${execBullet}`)

    const handler = answerLocalAi('Harga global Urea Januari 2026', { ...ctx, hargaGlobalData: rows })
    assert(handler.headline.includes('+20,0% MoM'), `Handler Jan vs Des, got: ${handler.headline}`)

    const advice = answerLocalAi('Saran agar realisasi tercapai 2026', { ...ctx, hargaGlobalData: rows })
    const adviceText = [advice.headline, ...(advice.bullets ?? [])].join(' ')
    assert(adviceText.includes('+20,0%') && adviceText.includes('FOB ASEAN'), `Saran Jan vs Des, got: ${adviceText}`)
  })

  test('T5 lanjutan: Februari tanpa Januari tidak menampilkan MoM meski Desember tersedia', () => {
    const rows = [
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 120 },
      { PERIODE: '2025-12', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
    ]
    const exec = answerLocalAi('Ringkasan eksekutif 2026', { ...ctx, hargaGlobalData: rows })
    const execBullet = exec.bullets?.find((b) => b.includes('Harga Global'))
    assert(Boolean(execBullet) && !execBullet!.includes('MoM'), `Eksekutif tidak boleh lompat ke Des, got: ${execBullet}`)

    const handler = answerLocalAi('Harga global Urea Februari 2026', { ...ctx, hargaGlobalData: rows })
    assert(!handler.headline.includes('MoM'), `Handler tidak boleh lompat ke Des, got: ${handler.headline}`)

    const advice = answerLocalAi('Saran agar realisasi tercapai 2026', { ...ctx, hargaGlobalData: rows })
    const adviceText = [advice.headline, ...(advice.bullets ?? [])].join(' ')
    assert(!adviceText.includes('Tren Harga Global (+'), `Saran tidak boleh lompat ke Des, got: ${adviceText}`)
  })

  test('T5 lanjutan: produk atau pasar berbeda tidak dibandingkan', () => {
    const rows = [
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 120 },
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB EROPA', HARGA: 80 },
      { PERIODE: '2026-01', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 900 },
    ]
    const exec = answerLocalAi('Ringkasan eksekutif 2026', { ...ctx, hargaGlobalData: rows })
    const execBullet = exec.bullets?.find((b) => b.includes('Harga Global'))
    assert(Boolean(execBullet) && !execBullet!.includes('MoM'), `Eksekutif tidak boleh lintas produk/pasar, got: ${execBullet}`)

    const handler = answerLocalAi('Harga global Urea Februari 2026', { ...ctx, hargaGlobalData: rows })
    assert(!handler.headline.includes('MoM'), `Handler tidak boleh lintas produk/pasar, got: ${handler.headline}`)

    const advice = answerLocalAi('Saran agar realisasi tercapai 2026', { ...ctx, hargaGlobalData: rows })
    const adviceText = [advice.headline, ...(advice.bullets ?? [])].join(' ')
    assert(!adviceText.includes('Tren Harga Global (+'), `Saran tidak boleh lintas produk/pasar, got: ${adviceText}`)
  })

  test('T5 lanjutan: harga terbaru 0 tidak menghasilkan MoM', () => {
    const rows = [
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 0 },
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
    ]
    const exec = answerLocalAi('Ringkasan eksekutif 2026', { ...ctx, hargaGlobalData: rows })
    const execBullet = exec.bullets?.find((b) => b.includes('Harga Global'))
    assert(Boolean(execBullet) && !execBullet!.includes('MoM'), `Harga terbaru 0 tanpa MoM, got: ${execBullet}`)

    const advice = answerLocalAi('Saran agar realisasi tercapai 2026', { ...ctx, hargaGlobalData: rows })
    const adviceText = [advice.headline, ...(advice.bullets ?? [])].join(' ')
    assert(!adviceText.includes('Tren Harga Global (+'), `Saran tanpa MoM saat harga 0, got: ${adviceText}`)
  })

  test('T5 lanjutan: PRODUK dan WILAYAH_PASAR dicocokkan tanpa membedakan kapitalisasi', () => {
    const rows = [
      { PERIODE: '2026-02', PRODUK: 'Urea', WILAYAH_PASAR: 'fob asean', HARGA: 120 },
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 100 },
    ]
    const exec = answerLocalAi('Ringkasan eksekutif 2026', { ...ctx, hargaGlobalData: rows })
    const execBullet = exec.bullets?.find((b) => b.includes('Harga Global'))
    assert(Boolean(execBullet) && execBullet!.includes('+20,0% MoM'), `Eksekutif case-insensitive, got: ${execBullet}`)

    const handler = answerLocalAi('Harga global Urea Februari 2026', { ...ctx, hargaGlobalData: rows })
    assert(handler.headline.includes('+20,0% MoM'), `Handler case-insensitive, got: ${handler.headline}`)

    const advice = answerLocalAi('Saran agar realisasi tercapai 2026', { ...ctx, hargaGlobalData: rows })
    const adviceText = [advice.headline, ...(advice.bullets ?? [])].join(' ')
    assert(adviceText.includes('+20,0%'), `Saran case-insensitive, got: ${adviceText}`)
  })

  test('T6: Lini 1 menghormati filter wilayah dan menjelaskan data nasional', () => {
    const liniCtx = {
      ...ctx,
      lini1Data: [
        { PERIODE: '2026-01', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', PRODUKSI: 1000, CURAH: 100, SUBSIDI: 600, NON_SUBSIDI: 400 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', PRODUKSI: 5000, CURAH: 500, SUBSIDI: 3000, NON_SUBSIDI: 2000 },
      ],
    }
    const scoped = answerLocalAi('Lini 1 Sumatera Selatan 2026', liniCtx)
    const prodValue = scoped.sectorCards?.[0]?.products[0]?.metrics.find((m) => m.label === 'Produksi')?.value
    assert(prodValue === '1.000 ton', `Lini 1 harus terfilter wilayah, got: ${prodValue}`)

    const national = answerLocalAi('Lini 1 Sumatera Selatan 2026', ctx)
    assert(
      national.bullets?.some((b) => b.includes('tidak memiliki dimensi wilayah')),
      `Lini 1 tanpa dimensi wilayah harus menjelaskan cakupan nasional, got: ${national.bullets?.join(' | ')}`,
    )
  })

  test('T6: metrik audit mengikuti wilayah yang diminta', () => {
    const metric = (reply: ReturnType<typeof answerLocalAi>, label: string) =>
      reply.metrics?.find((m) => m.label === label)?.value
    const all = answerLocalAi('Audit kelengkapan data 2026', ctx)
    const sumsel = answerLocalAi('Audit kelengkapan data Sumatera Selatan 2026', ctx)
    assert(metric(all, 'Baris Penjualan') === '8', `Audit semua wilayah penjualan 8, got: ${metric(all, 'Baris Penjualan')}`)
    assert(metric(sumsel, 'Baris Penjualan') === '6', `Audit Sumsel penjualan 6, got: ${metric(sumsel, 'Baris Penjualan')}`)
    assert(metric(all, 'Baris Stok') === '6', `Audit semua wilayah stok 6, got: ${metric(all, 'Baris Stok')}`)
    assert(metric(sumsel, 'Baris Stok') === '4', `Audit Sumsel stok 4, got: ${metric(sumsel, 'Baris Stok')}`)
  })

  test('T6: perbandingan tahun ini vs tahun lalu memakai dua tahun kalender', () => {
    const plan = buildQueryPlan('Bandingkan realisasi tahun ini vs tahun lalu', ctx)
    assert(plan.comparisonPlan?.mode === 'years', `Comparison plan years, got: ${plan.comparisonPlan?.mode}`)
    assert(
      plan.comparisonPlan?.yearA === '2025' && plan.comparisonPlan?.yearB === '2026',
      `Comparison years 2025 vs 2026, got: ${plan.comparisonPlan?.yearA} vs ${plan.comparisonPlan?.yearB}`,
    )
    const res = answerLocalAi('Bandingkan realisasi tahun ini vs tahun lalu', ctx)
    assert(
      res.headline.includes('2025') && res.headline.includes('2026'),
      `Headline memuat kedua tahun, got: ${res.headline}`,
    )
  })

  test('T6: penyebab penurunan stok dijelaskan dari data stok, penyaluran, dan distribusi', () => {
    const causeCtx = {
      ...ctx,
      stockData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'AKTUAL', TONASE: 2000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'SAFETY', TONASE: 1500 },
        { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'AKTUAL', TONASE: 800 },
        { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_STOK: 'SAFETY', TONASE: 1500 },
      ],
      salesData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 1000 },
        { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
        { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 3000 },
      ],
      distribusiData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', TRANSPORTASI: 'TRUK', KEMASAN: 'INBAG', TONASE: 2000 },
        { PERIODE: '2026-02', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', TRANSPORTASI: 'TRUK', KEMASAN: 'INBAG', TONASE: 500 },
      ],
    }
    const res = answerLocalAi('Kenapa stok urea Sumsel menurun 2026?', causeCtx)
    const text = [res.headline, ...(res.bullets ?? [])].join(' ')
    assert(text.includes('Analisis Penyebab Penurunan Stok'), `Harus ada analisis penyebab, got: ${text}`)
    assert(text.includes('stok terkuras'), `Harus menjelaskan penyaluran vs pasokan, got: ${text}`)
    assert(text.includes('Realisasi penyaluran naik'), `Harus memakai data penyaluran, got: ${text}`)
  })

  test('T6: ranking terbesar memakai tonase, bukan persentase capaian', () => {
    const rankCtx = {
      ...ctx,
      salesData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 2000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_DATA: 'REALISASI', TONASE: 900 },
      ],
    }
    const res = answerLocalAi('Wilayah dengan realisasi terbesar Subsidi 2026', rankCtx)
    assert(res.headline.includes('volume terbesar'), `Headline ranking volume, got: ${res.headline}`)
    assert(
      Boolean(res.bullets?.[0]?.includes('Sumatera Selatan')),
      `Tonase terbesar harus Sumatera Selatan, got: ${res.bullets?.join(' | ')}`,
    )
  })

  test('T6: confidence tidak tinggi saat baris metrik tidak valid', () => {
    const zeroCtx = { ...ctx, salesData: ctx.salesData.map((r) => ({ ...r, TONASE: 0 })) }
    const res = answerLocalAi('Cek realisasi urea Sumsel 2026', zeroCtx)
    assert(res.confidence?.level !== 'tinggi', `Confidence tidak boleh tinggi, got: ${res.confidence?.level}`)
    assert(
      res.confidence?.reasons.some((reason) => reason.includes('tidak valid')),
      `Alasan metrik tidak valid, got: ${res.confidence?.reasons.join(' | ')}`,
    )
    const direct = evaluateConfidence(buildQueryPlan('Realisasi 2026 Lampung Urea', ctx), {
      matchedRows: 3,
      validRows: 0,
    })
    assert(direct.level !== 'tinggi', `Direct confidence tidak boleh tinggi, got: ${direct.level}`)
  })

  test('T6: status Re-Rayon bercampur dalam rentang periode dilaporkan', () => {
    const res = answerLocalAi('Penjualan Sumatera Barat Januari sampai Maret 2026', ctx)
    const text = [res.headline, ...(res.bullets ?? [])].join(' ')
    assert(text.includes('berubah di dalam rentang periode'), `Status campuran harus dilaporkan, got: ${text}`)
  })

  test('T6: klarifikasi memakai istilah sesuai konteks', () => {
    const available = {
      years: ['2025', '2026'],
      sectorNames: ctx.sectors.map((s) => String(s.NAMA_SEKTOR)),
      productNames: ctx.products.map((p) => String(p.NAMA_PRODUK)),
    }
    const stockPlan = buildQueryPlan('Hubungan stok dan realisasi bagaimana? 2026', ctx)
    const stockClar = buildClarificationFollowUps(stockPlan, available)
    assert(
      stockClar.followUps.some((f) => f.includes('Stok & Realisasi')),
      `Klarifikasi stok memakai istilah Stok & Realisasi, got: ${stockClar.followUps.join(' | ')}`,
    )
    const salesPlan = buildQueryPlan('Cek penjualan', ctx)
    const salesClar = buildClarificationFollowUps(salesPlan, available)
    assert(
      salesClar.followUps.some((f) => f.startsWith('Alokasi')),
      `Konteks penjualan tetap Alokasi, got: ${salesClar.followUps.join(' | ')}`,
    )
  })

  test('Audit #1 Harga Global: frasa umum tampil dan filter pasar konsisten di seluruh detail', () => {
    const marketCtx = {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 320 },
        { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 352 },
        { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'FOB Black Sea', HARGA: 310 },
        { PERIODE: '2026-02', PRODUK: 'NPK', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 450 },
      ],
    }

    for (const q of ['Info harga global 2026', 'Harga global saat ini 2026', 'Gmn harga global 2026?']) {
      const res = answerLocalAi(q, marketCtx)
      assert(!res.headline.includes('Belum ada data'), `${q} harus menampilkan data, got: ${res.headline}`)
      assert((res.bullets?.length ?? 0) >= 2, `${q} harus menampilkan daftar produk/pasar`)
    }

    const aseanOnly = answerLocalAi('Harga global FOB ASEAN 2026', marketCtx)
    assert(!aseanOnly.headline.includes('Belum ada data'), `FOB ASEAN harus tampil, got: ${aseanOnly.headline}`)
    assert(
      aseanOnly.bullets?.every((b) => b.includes('FOB ASEAN')) && !aseanOnly.bullets?.some((b) => b.includes('Black Sea')),
      `Filter pasar FOB ASEAN harus konsisten di semua bullet, got: ${aseanOnly.bullets?.join(' | ')}`,
    )

    const blackSeaUrea = answerLocalAi('Harga global Urea FOB Black Sea 2026', marketCtx)
    assert(blackSeaUrea.headline.includes('FOB Black Sea') && blackSeaUrea.headline.includes('USD 310/ton'), `Filter pasar + produk harus memilih Black Sea, got: ${blackSeaUrea.headline}`)
    assert(!blackSeaUrea.headline.includes('MoM'), 'Black Sea tanpa bulan sebelumnya tidak boleh membandingkan dengan FOB ASEAN')
    assert(
      blackSeaUrea.bullets?.every((b) => b.includes('FOB Black Sea') && b.includes('Urea')),
      `Semua detail harus tetap pada Urea + FOB Black Sea, got: ${blackSeaUrea.bullets?.join(' | ')}`,
    )
  })

  test('Audit #2 Context bleed: quick prompt global bersih, pertanyaan non-data menjaga konteks, follow-up bawa intent', () => {
    const first = answerLocalAi('Cek realisasi urea sumsel 2026', ctx)
    const safetyChip = answerLocalAi('Cek stok di bawah safety', { ...ctx, lastContext: first.resolvedContext })
    assert(!safetyChip.resolvedContext?.regionId, `Quick prompt safety tidak boleh membawa regionId lama, got: ${safetyChip.resolvedContext?.regionId}`)
    assert(safetyChip.bullets?.some((b) => b.includes('Lampung')), `Quick prompt safety harus tetap mendeteksi Lampung kritis, got: ${safetyChip.bullets?.join(' | ')}`)

    const rankChip = answerLocalAi('Provinsi capaian terendah', { ...ctx, lastContext: first.resolvedContext })
    assert(!rankChip.resolvedContext?.regionId, `Quick prompt ranking tidak boleh membawa regionId lama, got: ${rankChip.resolvedContext?.regionId}`)
    assert(rankChip.headline.toLowerCase().includes('terendah'), `Quick prompt ranking harus tetap menjawab peringkat, got: ${rankChip.headline}`)

    const helpTurn = answerLocalAi('Kamu bisa apa aja?', { ...ctx, lastContext: first.resolvedContext })
    assert(helpTurn.resolvedContext?.regionId === 'WIL001', `Pertanyaan non-data harus mempertahankan konteks lama, got: ${helpTurn.resolvedContext?.regionId}`)

    const stockPrev = answerLocalAi('Cek stok Sumsel 2026', ctx)
    const stockNext = answerLocalAi('Kalau Lampung?', { ...ctx, lastContext: stockPrev.resolvedContext })
    assert(stockNext.debug?.intent === 'stock', `Follow-up entitas setelah stok harus tetap stok, got: ${stockNext.debug?.intent}`)
    assert(stockNext.headline.toLowerCase().includes('stok') && stockNext.headline.includes('Lampung'), `Follow-up harus membahas stok Lampung, got: ${stockNext.headline}`)
  })

  test('Audit #3 Confidence Advice tanpa data relevan tidak terangkat data nasional', () => {
    const emptyAdv = answerLocalAi('Saran agar realisasi Bengkulu tercapai 2026', ctx)
    assert(emptyAdv.headline.includes('Belum terdapat data penjualan'), `Expected empty advice headline, got: ${emptyAdv.headline}`)
    assert(emptyAdv.confidence?.level === 'rendah', `Confidence harus rendah saat data wilayah kosong, got: ${emptyAdv.confidence?.level} (${emptyAdv.confidence?.score})`)
    assert((emptyAdv.confidence?.score ?? 1) <= 0.25, `Score maksimal 0.25 saat data relevan kosong, got: ${emptyAdv.confidence?.score}`)
    assert(emptyAdv.bullets?.some((b) => b.includes('Catatan Data')), 'Harus menyertakan Catatan Data saat data kosong')
  })

  test('Audit #4 Compare: stok, distribusi, harga global, beda wilayah, dan bulan lintas tahun', () => {
    const cmpStock = answerLocalAi('Bandingkan stok Sumsel dan Lampung 2026', ctx)
    assert(cmpStock.sources.some((s) => s.includes('Stok')), `Compare stok harus bersumber Stok, got: ${cmpStock.sources.join(', ')}`)
    assert(cmpStock.headline.includes('2.200') && cmpStock.headline.includes('900'), `Compare stok harus memakai angka stok, got: ${cmpStock.headline}`)

    const cmpDist = answerLocalAi('Bandingkan distribusi Sumsel dan Lampung 2026', ctx)
    assert(cmpDist.sources.some((s) => s.includes('Distribusi')), `Compare distribusi harus bersumber Distribusi, got: ${cmpDist.sources.join(', ')}`)
    assert(cmpDist.headline.includes('4.000') && cmpDist.headline.includes('3.500'), `Compare distribusi harus memakai tonase distribusi, got: ${cmpDist.headline}`)

    const cmpHarga = answerLocalAi('Bandingkan harga global Urea Januari dan Februari 2026', ctx)
    assert(cmpHarga.sources.some((s) => s.includes('Harga Global')), `Compare harga global harus bersumber Harga Global, got: ${cmpHarga.sources.join(', ')}`)
    assert(cmpHarga.headline.includes('340') && cmpHarga.headline.includes('357'), `Compare harga harus memakai harga Jan vs Feb, got: ${cmpHarga.headline}`)

    const cmpDiff = answerLocalAi('Apa bedanya alokasi Sumsel dan Lampung 2026?', ctx)
    assert(cmpDiff.headline.includes('Perbandingan') && cmpDiff.headline.includes('Sumatera Selatan') && cmpDiff.headline.includes('Lampung'), `Pertanyaan beda dua wilayah harus masuk perbandingan data, got: ${cmpDiff.headline}`)

    const cmpCrossMonth = answerLocalAi('Bandingkan Januari 2025 dan Februari 2026 Sumsel', ctx)
    assert(cmpCrossMonth.headline.includes('Jan 2025') && cmpCrossMonth.headline.includes('Feb 2026'), `Compare 2 bulan lintas tahun harus membandingkan Jan 2025 vs Feb 2026, got: ${cmpCrossMonth.headline}`)
  })

  test('Audit #5 Rentang periode lintas tahun di Distribusi, Lini 1, Stok+Realisasi, dash, dan period_summary', () => {
    const crossCtx = {
      ...ctx,
      distribusiData: [
        { PERIODE: '2025-11', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', TRANSPORTASI: 'TRUK', KEMASAN: 'INBAG', TONASE: 1000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', TRANSPORTASI: 'TRUK', KEMASAN: 'INBAG', TONASE: 4000 },
      ],
      lini1Data: [
        { PERIODE: '2025-11', PRODUK_ID: 'PRD001', PRODUKSI: 10000, CURAH: 2000, SUBSIDI: 6000, NON_SUBSIDI: 4000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD001', PRODUKSI: 50000, CURAH: 20000, SUBSIDI: 30000, NON_SUBSIDI: 20000 },
      ],
      salesData: [
        ...ctx.salesData,
        { PERIODE: '2025-11', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 2000 },
        { PERIODE: '2025-11', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 1500 },
      ],
    }

    const distRes = answerLocalAi('Distribusi Sumsel November 2025 sampai Februari 2026', crossCtx)
    const distVal = distRes.sectorCards?.[0]?.products[0]?.metrics.find((m) => m.label === 'Total Distribusi')?.value
    assert(distVal === '5.000 ton', `Distribusi lintas tahun harus menjumlahkan 2025+2026 (5.000 ton), got: ${distVal}`)

    const liniRes = answerLocalAi('Produksi Lini 1 November 2025 sampai Februari 2026', crossCtx)
    const liniVal = liniRes.sectorCards?.[0]?.products[0]?.metrics.find((m) => m.label === 'Produksi')?.value
    assert(liniVal === '60.000 ton', `Lini 1 lintas tahun harus menjumlahkan 2025+2026 (60.000 ton), got: ${liniVal}`)
    assert(!liniRes.headline.includes('2026 2025'), `Headline Lini 1 tidak boleh menggandakan tahun, got: ${liniRes.headline}`)

    const bothRes = answerLocalAi('Stok dan realisasi Sumsel November 2025 sampai Februari 2026', crossCtx)
    const bothReal = bothRes.sectorCards?.[0]?.products[0]?.metrics.find((m) => m.label === 'Realisasi')?.value
    assert(Boolean(bothReal) && bothReal!.includes('10.500'), `Stok+Realisasi lintas tahun harus menjumlahkan Nov 2025 + Jan-Feb 2026 (10.500 ton), got: ${bothReal}`)

    const dashPlan = buildQueryPlan('Penjualan Sumsel Januari - Maret 2026', ctx)
    assert(dashPlan.period.months?.length === 3, `Rentang tanda hubung Januari - Maret harus 3 bulan, got: ${dashPlan.period.months?.join(',')}`)

    const sumRes = answerLocalAi('November 2025 sampai Februari 2026', crossCtx)
    assert(!sumRes.headline.includes('2026 2025'), `Ringkasan periode lintas tahun tidak boleh menggandakan tahun, got: ${sumRes.headline}`)
  })

  test('Audit #6 Fuzzy matching tidak salah mengenali kata umum 4-5 huruf', () => {
    const baliCtx = { ...ctx, regions: [...ctx.regions, { WILAYAH_ID: 'WIL005', NAMA_WILAYAH: 'Bali' }] }

    const siniRes = answerLocalAi('Cek stok di sini 2026', ctx)
    assert(siniRes.debug?.intent === 'stock' && siniRes.headline.toLowerCase().includes('stok') && !siniRes.headline.includes('Lini 1'), `Kata "sini" tidak boleh berubah menjadi "lini", got: ${siniRes.headline}`)

    const areaPlan = buildQueryPlan('Bagaimana kinerja area sumsel 2026?', ctx)
    assert(areaPlan.entities.products.length === 0, `Kata "area" tidak boleh berubah menjadi Urea, got: ${areaPlan.entities.products.map((p) => p.name).join(',')}`)

    const beliPlan = buildQueryPlan('Cara beli pupuk 2026?', baliCtx)
    assert(beliPlan.entities.regions.length === 0, `Kata "beli" tidak boleh berubah menjadi Bali, got: ${beliPlan.entities.regions.map((r) => r.name).join(',')}`)

    const laluPlan = buildQueryPlan('Penjualan bulan lalu 2026', ctx)
    assert(!laluPlan.intent.isFollowUpCue, 'Kata "lalu" tidak boleh memicu isFollowUpCue dari "kalau"')
  })

  test('Audit #7 Ranking: 0-alokasi tidak #1 terendah, alokasi terbesar pakai alokasi, exited dikecualikan', () => {
    const rankCtx = {
      ...ctx,
      salesData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 20000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 500 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL002', JENIS_DATA: 'REALISASI', TONASE: 900 },
        { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL003', JENIS_DATA: 'ALOKASI', TONASE: 0 },
        { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL003', JENIS_DATA: 'REALISASI', TONASE: 500 },
      ],
    }

    const lowest = answerLocalAi('Provinsi capaian terendah subsidi urea 2026', rankCtx)
    assert(Boolean(lowest.bullets?.[0]?.includes('Sumatera Selatan')), `Terendah harus Sumatera Selatan (2,5%), bukan 0-alokasi Sumbar, got: ${lowest.bullets?.join(' | ')}`)
    assert(!lowest.bullets?.some((b) => b.includes('Sumatera Barat')), `Wilayah 0-alokasi/exited tidak boleh masuk ranking capaian, got: ${lowest.bullets?.join(' | ')}`)

    const largestAlok = answerLocalAi('Provinsi alokasi terbesar subsidi urea 2026', rankCtx)
    assert(Boolean(largestAlok.bullets?.[0]?.includes('Sumatera Selatan')), `Alokasi terbesar harus Sumatera Selatan (20.000 ton), got: ${largestAlok.bullets?.join(' | ')}`)
  })

  test('Audit #8 Advice Korporasi: rincian MoM/YoY tanpa SEKTOR_ID dan ritme saat realisasi 0', () => {
    const korpCtx = {
      ...ctx,
      korporasiData: [
        { PERIODE: '2025-01', PRODUK_ID: 'PRD001', PASAR: 'Ekspor ASEAN', JENIS_DATA: 'REALISASI', TONASE: 8000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD001', PASAR: 'Ekspor ASEAN', JENIS_DATA: 'ALOKASI', TONASE: 12000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD001', PASAR: 'Ekspor ASEAN', JENIS_DATA: 'REALISASI', TONASE: 9600 },
        { PERIODE: '2026-02', PRODUK_ID: 'PRD001', PASAR: 'Ekspor ASEAN', JENIS_DATA: 'REALISASI', TONASE: 5000 },
      ],
    }
    const adv = answerLocalAi('Saran agar realisasi tercapai 2026', korpCtx)
    const korpMom = adv.bullets?.find((b) => b.includes('Korporasi') && b.includes('-4.600'))
    assert(Boolean(korpMom) && korpMom!.includes('Urea'), `MoM Korporasi harus memuat rincian produk Urea, got: ${korpMom}`)
    const korpYoy = adv.bullets?.find((b) => b.includes('Korporasi') && b.includes('+6.600'))
    assert(Boolean(korpYoy) && korpYoy!.includes('Urea'), `YoY Korporasi harus memuat rincian produk Urea, got: ${korpYoy}`)

    const zeroRealCtx = {
      ...ctx,
      salesData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 12000 },
      ],
      korporasiData: [],
    }
    const advZero = answerLocalAi('Saran agar realisasi subsidi urea sumsel tercapai 2026', zeroRealCtx)
    const targetMetric = advZero.metrics?.find((m) => m.label === 'Pagu / Bulan')?.value
    assert(targetMetric === '±1.000 ton', `Realisasi 0 harus membagi alokasi oleh 12 bulan (1.000 ton/bln), got: ${targetMetric}`)
  })

  test('Audit #9 Lini 1 menghormati filter sektor dan Executive Summary menghormati filter bulan', () => {
    const liniSub = answerLocalAi('Produksi Lini 1 Subsidi 2026', ctx)
    const subMetric = liniSub.sectorCards?.[0]?.products[0]?.metrics.find((m) => m.label === 'Subsidi')?.value
    assert(subMetric === '30.000 ton', `Lini 1 Subsidi harus menampilkan metrik Subsidi 30.000 ton, got: ${subMetric}`)
    assert(liniSub.sectorCards?.[0]?.sector.includes('Subsidi'), `Kartu Lini 1 harus menandai sektor Subsidi, got: ${liniSub.sectorCards?.[0]?.sector}`)

    const execJan = answerLocalAi('Ringkasan eksekutif Januari 2026', ctx)
    const janAlok = execJan.sectorCards?.find((s) => s.sector === 'Subsidi')?.products[0]?.metrics.find((m) => m.label === 'Alokasi')?.value
    assert(janAlok === '18.000 ton', `Executive Januari 2026 hanya menghitung Jan (18.000 ton), bukan setahun penuh (23.000 ton), got: ${janAlok}`)
  })

  test('Audit #10 INFO_AI tidak mencampurkan catatan wilayah/produk yang tidak relevan', () => {
    const bengkulu = answerLocalAi('Cek penjualan Bengkulu 2026', ctx)
    assert((bengkulu.notes?.length ?? 0) === 0, `Catatan khusus Sumsel/Lampung tidak boleh muncul di kueri Bengkulu, got: ${JSON.stringify(bengkulu.notes)}`)

    const npkRitel = answerLocalAi('Cek penjualan NPK Ritel 2026', ctx)
    assert((npkRitel.notes?.length ?? 0) === 0, `Catatan khusus Urea tidak boleh muncul di kueri NPK, got: ${JSON.stringify(npkRitel.notes)}`)
  })

  test('Harga Global SEA acuan utama (Urea & Ammonia), pasar sekunder tambahan, eksplisit, MoM ketat, & acak baris', () => {
    const shuffledRows = [
      // Sengaja diacak: bulan lama & Black Sea/Mid East/China ditaruh sebelum SEA terbaru
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'SEA', HARGA: 320 },
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'BLACK SEA', HARGA: 300 },
      { PERIODE: '2026-01', PRODUK: 'UREA', WILAYAH_PASAR: 'BLACK SEA', HARGA: 250 },
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'MID EAST', HARGA: 335 },
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'CHINA', HARGA: 330 },
      { PERIODE: '2026-02', PRODUK: 'UREA', WILAYAH_PASAR: 'SEA', HARGA: 352 },
      { PERIODE: '2026-01', PRODUK: 'AMONIA', WILAYAH_PASAR: 'BLACK SEA', HARGA: 400 },
      { PERIODE: '2026-02', PRODUK: 'AMONIA', WILAYAH_PASAR: 'BLACK SEA', HARGA: 440 },
      { PERIODE: '2026-02', PRODUK: 'AMONIA', WILAYAH_PASAR: 'SEA', HARGA: 480 },
      { PERIODE: '2026-02', PRODUK: 'AMONIA', WILAYAH_PASAR: 'MID EAST', HARGA: 460 },
      { PERIODE: '2026-02', PRODUK: 'AMONIA', WILAYAH_PASAR: 'CHINA', HARGA: 455 },
    ]
    const seaCtx = {
      ...ctx,
      hargaGlobalData: shuffledRows,
    }

    // 1. Pertanyaan umum Urea -> acuan utama SEA + MoM SEA (+10,0% dari 320->352), bukan Black Sea (+20,0%)
    const genUrea = answerLocalAi('Harga global Urea 2026', seaCtx)
    assert(genUrea.headline.includes('SEA') && genUrea.headline.includes('USD 352/ton') && genUrea.headline.includes('Feb 2026'), `Urea umum harus memakai SEA Feb 2026, got: ${genUrea.headline}`)
    assert(genUrea.headline.includes('+10,0% MoM'), `MoM Urea harus dari SEA (+10,0%), bukan Black Sea, got: ${genUrea.headline}`)
    assert(genUrea.bullets?.[0]?.includes('SEA'), `Bullet pertama harus SEA, got: ${genUrea.bullets?.[0]}`)
    assert(genUrea.bullets?.some((b) => b.includes('BLACK SEA') && b.includes('300')), 'Black Sea tampil sebagai informasi tambahan')
    assert(genUrea.bullets?.some((b) => b.includes('MID EAST') && b.includes('335')), 'Mid East tampil sebagai informasi tambahan')
    assert(genUrea.bullets?.some((b) => b.includes('CHINA') && b.includes('330')), 'China tampil sebagai informasi tambahan')

    // 2. Pertanyaan umum tanpa produk -> SEA Feb 2026 menjadi acuan utama di headline, Executive, dan Advice
    const genAll = answerLocalAi('Update harga global terbaru 2026', seaCtx)
    assert(genAll.headline.includes('SEA') && genAll.headline.includes('Feb 2026'), `Pertanyaan umum harus mengacu SEA terbaru, got: ${genAll.headline}`)
    const execSea = answerLocalAi('Ringkasan eksekutif 2026', seaCtx)
    const execHargaBullet = execSea.bullets?.find((b) => b.includes('Harga Global')) || ''
    assert(execHargaBullet.includes('SEA') && execHargaBullet.includes('+10,0% MoM'), `Executive harus memakai SEA & MoM SEA, got: ${execHargaBullet}`)
    const advSea = answerLocalAi('Saran agar realisasi tercapai 2026', seaCtx)
    const advHargaBullet = advSea.bullets?.find((b) => b.includes('Tren Harga Global')) || ''
    assert(advHargaBullet.includes('SEA') && advHargaBullet.includes('+10,0%'), `Advice harus memakai SEA & MoM SEA, got: ${advHargaBullet}`)

    // 3. Ammonia tanpa MoM SEA tidak boleh mengambil MoM Black Sea (+10,0% 400->440)
    const genAmmonia = answerLocalAi('Harga global Ammonia 2026', seaCtx)
    assert(genAmmonia.headline.includes('SEA') && genAmmonia.headline.includes('USD 480/ton'), `Ammonia umum harus memakai SEA, got: ${genAmmonia.headline}`)
    assert(!genAmmonia.headline.includes('MoM'), `Ammonia tanpa bulan lalu SEA tidak boleh mengambil MoM Black Sea, got: ${genAmmonia.headline}`)
    assert(genAmmonia.bullets?.[0]?.includes('SEA'), `Bullet pertama Ammonia harus SEA, got: ${genAmmonia.bullets?.[0]}`)

    // 4. Ammonia dengan MoM SEA tersedia -> hitung MoM SEA dengan benar
    const ammoniaWithSeaPrev = {
      ...seaCtx,
      hargaGlobalData: [
        ...shuffledRows,
        { PERIODE: '2026-01', PRODUK: 'AMONIA', WILAYAH_PASAR: 'SEA', HARGA: 400 },
      ],
    }
    const genAmmoniaMom = answerLocalAi('Harga global Ammonia 2026', ammoniaWithSeaPrev)
    assert(genAmmoniaMom.headline.includes('SEA') && genAmmoniaMom.headline.includes('+20,0% MoM'), `Ammonia dengan MoM SEA harus +20,0%, got: ${genAmmoniaMom.headline}`)

    // 5. Pasar eksplisit (Black Sea, Mid East, China, SEA) -> fokus ke pasar yang diminta saja
    const blackSeaExp = answerLocalAi('Harga global Urea Black Sea 2026', seaCtx)
    assert(blackSeaExp.headline.includes('BLACK SEA') && blackSeaExp.headline.includes('USD 300/ton') && blackSeaExp.headline.includes('+20,0% MoM'), `Black Sea eksplisit harus pakai Black Sea + MoM Black Sea, got: ${blackSeaExp.headline}`)
    assert(blackSeaExp.bullets?.every((b) => b.includes('BLACK SEA')), `Black Sea eksplisit tidak boleh mencampur pasar lain, got: ${blackSeaExp.bullets?.join(' | ')}`)

    const midEastExp = answerLocalAi('Harga global Urea Middle East 2026', seaCtx)
    assert(midEastExp.headline.includes('MID EAST') && midEastExp.headline.includes('USD 335/ton'), `Middle East eksplisit harus cocok MID EAST, got: ${midEastExp.headline}`)
    assert(midEastExp.bullets?.every((b) => b.includes('MID EAST')), `Mid East eksplisit hanya tampilkan Mid East, got: ${midEastExp.bullets?.join(' | ')}`)

    const chinaExp = answerLocalAi('Harga global Ammonia China 2026', seaCtx)
    assert(chinaExp.headline.includes('CHINA') && chinaExp.headline.includes('USD 455/ton'), `China eksplisit harus pakai CHINA, got: ${chinaExp.headline}`)
    assert(chinaExp.bullets?.every((b) => b.includes('CHINA')), `China eksplisit hanya tampilkan China, got: ${chinaExp.bullets?.join(' | ')}`)

    // 6. Urutan dataset yang dibalik/diacak total tetap menghasilkan periode terbaru & nilai SEA yang identik
    const reversedCtx = {
      ...ctx,
      hargaGlobalData: [...shuffledRows].reverse(),
    }
    const revUrea = answerLocalAi('Harga global Urea 2026', reversedCtx)
    assert(revUrea.headline === genUrea.headline, `Urutan dataset acak/terbalik harus menghasilkan headline identik: ${revUrea.headline} vs ${genUrea.headline}`)
  })

  test('Masalah 1: Terminologi per sektor — terserap hanya Subsidi, Ritel & Korporasi memakai Realisasi melampaui RKAP', () => {
    const termCtx = {
      ...ctx,
      salesData: [
        // Subsidi Urea 100%, NPK 105%
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 10000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 5250 },
        // Ritel NPK 228%
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 2280 },
      ],
      korporasiData: [
        // Korporasi NPK 367,1%
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'DALAM NEGERI', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'DALAM NEGERI', JENIS_DATA: 'REALISASI', TONASE: 3671 },
      ],
    }

    const advAll = answerLocalAi('Saran agar realisasi tercapai 2026', termCtx)
    const ritelBullet = advAll.bullets?.find((b) => b.includes('**Ritel:**')) || ''
    const korpBullet = advAll.bullets?.find((b) => b.includes('**Korporasi:**')) || ''
    const subsidiBullet = advAll.bullets?.find((b) => b.includes('**Subsidi:**') && b.includes('Urea')) || ''
    assert(ritelBullet.includes('Realisasi melampaui RKAP (228,0%)'), `Ritel NPK 228% harus disebut Realisasi melampaui RKAP, got: ${ritelBullet}`)
    assert(!ritelBullet.toLowerCase().includes('terserap'), `Ritel tidak boleh memakai kata terserap, got: ${ritelBullet}`)
    assert(korpBullet.includes('Realisasi melampaui RKAP (367,1%)'), `Korporasi NPK 367,1% harus disebut Realisasi melampaui RKAP, got: ${korpBullet}`)
    assert(!korpBullet.toLowerCase().includes('terserap'), `Korporasi tidak boleh memakai kata terserap, got: ${korpBullet}`)
    assert(subsidiBullet.includes('terserap penuh'), `Subsidi tetap memakai istilah terserap penuh, got: ${subsidiBullet}`)

    const advRitel = answerLocalAi('Saran strategi Ritel NPK 2026', termCtx)
    const ritelSingleText = [advRitel.headline, ...(advRitel.bullets ?? [])].join(' ')
    assert(ritelSingleText.includes('Realisasi melampaui RKAP') && !ritelSingleText.toLowerCase().includes('terserap'), `Advice Ritel tunggal harus pakai RKAP, got: ${ritelSingleText}`)

    const execRes = answerLocalAi('Ringkasan eksekutif 2026', termCtx)
    const ritelCardLabels = execRes.sectorCards?.find((s) => s.sector === 'Ritel')?.products[0]?.metrics.map((m) => m.label) || []
    assert(ritelCardLabels.includes('RKAP') && !ritelCardLabels.includes('Alokasi'), `Executive Ritel harus memakai RKAP, got: ${ritelCardLabels.join(', ')}`)
  })

  test('Masalah 2: Wilayah re-rayon & master nonaktif keluar dari rekomendasi, wilayah pengganti aktif tampil', () => {
    const rerayonCtx = {
      ...ctx,
      regions: [
        { WILAYAH_ID: 'WIL_BALI', NAMA_WILAYAH: 'Bali', STATUS: 'NONAKTIF' },
        { WILAYAH_ID: 'WIL_JATIM', NAMA_WILAYAH: 'Jawa Timur', STATUS: 'NONAKTIF' },
        { WILAYAH_ID: 'WIL_SUMBAR', NAMA_WILAYAH: 'Sumatera Barat', STATUS: 'AKTIF' },
        { WILAYAH_ID: 'WIL_RIAU', NAMA_WILAYAH: 'Riau', STATUS: 'AKTIF' },
      ],
      salesData: [
        // Bali & Jatim sempat ada transaksi awal tahun sebelum keluar
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_BALI', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_BALI', JENIS_DATA: 'REALISASI', TONASE: 500 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_JATIM', JENIS_DATA: 'ALOKASI', TONASE: 8000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_JATIM', JENIS_DATA: 'REALISASI', TONASE: 800 },
        // Sumbar & Riau aktif sebagai wilayah pengganti
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMBAR', JENIS_DATA: 'ALOKASI', TONASE: 6000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMBAR', JENIS_DATA: 'REALISASI', TONASE: 2400 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'ALOKASI', TONASE: 4000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'REALISASI', TONASE: 2000 },
      ],
      stockData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_BALI', JENIS_STOK: 'AKTUAL', TONASE: 100 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_BALI', JENIS_STOK: 'SAFETY', TONASE: 1000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMBAR', JENIS_STOK: 'AKTUAL', TONASE: 500 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMBAR', JENIS_STOK: 'SAFETY', TONASE: 1200 },
      ],
      regionTransitions: [
        {
          id: 'tr-rerayon',
          effective_month: '2026-04',
          transition_end_month: '2026-04',
          outgoing_regions: ['Bali', 'Jawa Timur'],
          incoming_regions: ['Sumatera Barat', 'Riau'],
          sectors: ['Subsidi'],
          note: 'Pengalihan wilayah kerja Subsidi',
          created_at: '2026-03-20T00:00:00Z',
        },
      ],
    }

    const advSub = answerLocalAi('Rekomendasi strategi Subsidi 2026', rerayonCtx)
    const advText = [advSub.headline, ...(advSub.bullets ?? [])].join(' ')
    assert(!advText.includes('Bali') && !advText.includes('Jawa Timur'), `Wilayah nonaktif/exited Bali & Jawa Timur tidak boleh muncul di rekomendasi, got: ${advText}`)
    assert(advText.includes('Sumatera Barat'), `Wilayah pengganti aktif Sumatera Barat harus muncul di prioritas, got: ${advText}`)

    const execSub = answerLocalAi('Ringkasan eksekutif 2026', rerayonCtx)
    const execBullets = (execSub.bullets ?? []).filter((b) => !b.includes('Re-Rayon')).join(' ')
    assert(!execBullets.includes('Bali') && !execBullets.includes('Jawa Timur'), `Executive tidak boleh menandai Bali/Jawa Timur sebagai wilayah tertinggal/kritis aktif, got: ${execBullets}`)
    assert(execBullets.includes('Sumatera Barat'), `Executive harus mengenali Sumatera Barat sebagai wilayah aktif, got: ${execBullets}`)

    const rankLow = answerLocalAi('Provinsi capaian terendah subsidi 2026', rerayonCtx)
    const rankText = (rankLow.bullets ?? []).join(' ')
    assert(!rankText.includes('Bali') && !rankText.includes('Jawa Timur'), `Ranking tidak boleh memuat wilayah keluar, got: ${rankText}`)
    assert(rankText.includes('Sumatera Barat') && rankText.includes('Riau'), `Ranking harus menampilkan wilayah aktif Sumbar & Riau, got: ${rankText}`)

    // Sinkronisasi dinamis dari aturan Manajemen Data -> Informasi:
    // Meski MASTER_WILAYAH belum dinonaktifkan & data transaksi hanya s.d. 2026-03, aturan efektif 2026-04 tetap mengeluarkan Bali/Jatim pada tahun berjalan.
    const ruleOnlyCtx = {
      ...rerayonCtx,
      regions: rerayonCtx.regions.map((r) => ({ ...r, STATUS: 'AKTIF' })),
      salesData: rerayonCtx.salesData.filter((r) => String(r.PERIODE) < '2026-04'),
      stockData: rerayonCtx.stockData.filter((r) => String(r.PERIODE) < '2026-04'),
    }
    const ruleOnlyAdv = answerLocalAi('Rekomendasi strategi Subsidi 2026', ruleOnlyCtx)
    const ruleOnlyText = [ruleOnlyAdv.headline, ...(ruleOnlyAdv.bullets ?? [])].join(' ')
    assert(!ruleOnlyText.includes('Bali') && !ruleOnlyText.includes('Jawa Timur'), `Aturan re-rayon efektif 2026-04 harus otomatis menonaktifkan Bali/Jatim meski data hanya s.d. Mar 2026, got: ${ruleOnlyText}`)

    // Sektor Ritel tidak terdampak oleh aturan Re-Rayon khusus Subsidi
    const ritelCtx = {
      ...rerayonCtx,
      regions: rerayonCtx.regions.map((r) => ({ ...r, STATUS: 'AKTIF' })),
      salesData: [
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_BALI', JENIS_DATA: 'ALOKASI', TONASE: 2000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_BALI', JENIS_DATA: 'REALISASI', TONASE: 400 },
      ],
    }
    const ritelAdv = answerLocalAi('Rekomendasi strategi Ritel 2026', ritelCtx)
    assert(ritelAdv.bullets?.some((b) => b.includes('Bali')), `Aturan Re-Rayon khusus Subsidi tidak boleh mengeluarkan Bali di sektor Ritel, got: ${ritelAdv.bullets?.join(' | ')}`)
  })

  test('Masalah 3: Perubahan alokasi dipisah per sektor & produk bila tersedia, dan berlabel total Subsidi bila agregat', () => {
    const splitAllocCtx = {
      ...ctx,
      korporasiData: [],
      infoAiData: [],
      salesData: [
        // Urea Jan-Oct 100.000/bln -> Nov 180.000 (+80.000 / +80,0%)
        ...Array.from({ length: 10 }, (_, i) => ({
          PERIODE: `2026-${String(i + 1).padStart(2, '0')}`,
          SEKTOR_ID: 'SEC001',
          PRODUK_ID: 'PRD001',
          WILAYAH_ID: 'WIL001',
          JENIS_DATA: 'ALOKASI',
          TONASE: 100000,
        })),
        { PERIODE: '2026-11', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 180000 },
        // NPK Jan-Oct 99.000/bln -> Nov 149.324 (+50.324 / +50,8%)
        ...Array.from({ length: 10 }, (_, i) => ({
          PERIODE: `2026-${String(i + 1).padStart(2, '0')}`,
          SEKTOR_ID: 'SEC001',
          PRODUK_ID: 'PRD002',
          WILAYAH_ID: 'WIL001',
          JENIS_DATA: 'ALOKASI',
          TONASE: 99000,
        })),
        { PERIODE: '2026-11', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 149324 },
        { PERIODE: '2026-11', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 900000 },
      ],
    }
    const splitAdv = answerLocalAi('Saran agar realisasi tercapai 2026', splitAllocCtx)
    const ureaShift = splitAdv.bullets?.find((b) => b.includes('Alokasi Subsidi') && b.includes('Urea') && b.includes('Nov 2026')) || ''
    const npkShift = splitAdv.bullets?.find((b) => b.includes('Alokasi Subsidi') && b.includes('NPK') && b.includes('Nov 2026')) || ''
    assert(ureaShift.includes('+80.000 ton'), `Perubahan alokasi Urea harus terpisah (+80.000 ton), got: ${splitAdv.bullets?.join(' | ')}`)
    assert(npkShift.includes('+50.324 ton'), `Perubahan alokasi NPK harus terpisah (+50.324 ton), got: ${splitAdv.bullets?.join(' | ')}`)
    assert(!splitAdv.bullets?.some((b) => b.includes('130.324')), 'Tidak boleh menggabungkan Urea + NPK menjadi satu angka 130.324 ton tanpa pemisahan produk')

    const aggAllocCtx = {
      ...ctx,
      korporasiData: [],
      infoAiData: [],
      salesData: [
        { PERIODE: '2026-08', SEKTOR_ID: 'SEC001', PRODUK_ID: '', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 100000 },
        { PERIODE: '2026-09', SEKTOR_ID: 'SEC001', PRODUK_ID: '', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 100000 },
        { PERIODE: '2026-11', SEKTOR_ID: 'SEC001', PRODUK_ID: '', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 165500 },
        { PERIODE: '2026-11', SEKTOR_ID: 'SEC001', PRODUK_ID: '', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 200000 },
      ],
    }
    const aggAdv = answerLocalAi('Saran agar realisasi tercapai 2026', aggAllocCtx)
    const aggShift = aggAdv.bullets?.find((b) => b.includes('Total Alokasi Subsidi') && b.includes('Nov 2026')) || ''
    assert(aggShift.includes('+65.500 ton') && aggShift.includes('+65,5%'), `Data agregat tanpa produk harus dilabeli Total Alokasi Subsidi, got: ${aggAdv.bullets?.join(' | ')}`)
    assert(!aggShift.includes('Urea') && !aggShift.includes('NPK'), `Data agregat tidak boleh menebak nama produk Urea/NPK, got: ${aggShift}`)
  })

  test('Aturan Bisnis Subsidi: cakupan Urea vs NPK dinamis dari Master + Re-Rayon, historis & provinsi baru', () => {
    const subScopeCtx = {
      ...ctx,
      regions: [
        { WILAYAH_ID: 'WIL_SUMSEL', NAMA_WILAYAH: 'Sumatera Selatan', STATUS: 'AKTIF', SUBSIDI_PRODUK: 'PRD001,PRD002' },
        { WILAYAH_ID: 'WIL_LAMPUNG', NAMA_WILAYAH: 'Lampung', STATUS: 'AKTIF', SUBSIDI_PRODUK: 'PRD001,PRD002' },
        { WILAYAH_ID: 'WIL_SUMBAR', NAMA_WILAYAH: 'Sumatera Barat', STATUS: 'AKTIF', SUBSIDI_PRODUK: 'PRD001' },
        { WILAYAH_ID: 'WIL_RIAU', NAMA_WILAYAH: 'Riau', STATUS: 'AKTIF', SUBSIDI_PRODUK: 'PRD001' },
        { WILAYAH_ID: 'WIL_BALI', NAMA_WILAYAH: 'Bali', STATUS: 'NONAKTIF', SUBSIDI_PRODUK: 'PRD001' },
        { WILAYAH_ID: 'WIL_JATIM', NAMA_WILAYAH: 'Jawa Timur', STATUS: 'NONAKTIF', SUBSIDI_PRODUK: 'PRD001' },
      ],
      salesData: [
        // Bali & Jatim historis sebelum 2026-04
        { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_BALI', JENIS_DATA: 'ALOKASI', TONASE: 4000 },
        { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_BALI', JENIS_DATA: 'REALISASI', TONASE: 400 },
        { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
        { PERIODE: '2026-03', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'REALISASI', TONASE: 4000 },
        // April 2026: Urea Subsidi
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'ALOKASI', TONASE: 5000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'REALISASI', TONASE: 3035 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMBAR', JENIS_DATA: 'ALOKASI', TONASE: 4000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMBAR', JENIS_DATA: 'REALISASI', TONASE: 3400 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'REALISASI', TONASE: 8500 },
        // April 2026: NPK Subsidi sah hanya Sumsel & Lampung + baris nyasar 0% di Riau yang harus diabaikan dari cakupan NPK
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'ALOKASI', TONASE: 3000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'REALISASI', TONASE: 2400 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_LAMPUNG', JENIS_DATA: 'ALOKASI', TONASE: 2000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_LAMPUNG', JENIS_DATA: 'REALISASI', TONASE: 1800 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'REALISASI', TONASE: 0 },
        // Ritel 0% di Riau pada April 2026 tidak boleh menutupi Urea Subsidi Riau
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL_RIAU', JENIS_DATA: 'REALISASI', TONASE: 0 },
      ],
      regionTransitions: [
        {
          id: 'tr-apr-2026',
          effective_month: '2026-04',
          transition_end_month: '2026-04',
          outgoing_regions: ['Bali', 'Jawa Timur'],
          incoming_regions: ['Riau', 'Sumatera Barat'],
          sectors: ['Subsidi'],
          products: ['Urea'],
          note: 'Re-rayon Subsidi efektif April 2026',
          created_at: '2026-03-25T00:00:00Z',
        },
      ],
    }

    const execApr = answerLocalAi('Ringkasan eksekutif April 2026', subScopeCtx)
    const lagBullet = execApr.bullets?.find((b) => b.includes('Wilayah Tertinggal')) || ''
    assert(
      lagBullet.includes('Riau') && lagBullet.includes('Urea') && lagBullet.includes('60,7%'),
      `Executive April 2026 harus menampilkan Riau sebagai wilayah tertinggal Urea Subsidi 60,7% bukan 0,0%, got: ${lagBullet}`,
    )

    // NPK Subsidi hanya boleh memeringkat Sumatera Selatan & Lampung (tidak boleh tercampur Riau/Sumbar/Bali)
    const npkRank = answerLocalAi('Provinsi capaian terendah NPK Subsidi April 2026', subScopeCtx)
    const npkRankText = (npkRank.bullets ?? []).join(' ')
    assert(
      npkRankText.includes('Sumatera Selatan') && npkRankText.includes('Lampung'),
      `Ranking NPK Subsidi harus memuat Sumsel & Lampung, got: ${npkRankText}`,
    )
    assert(
      !npkRankText.includes('Riau') && !npkRankText.includes('Sumatera Barat') && !npkRankText.includes('Bali'),
      `NPK Subsidi tidak boleh memakai cakupan wilayah Urea (Riau/Sumbar/Bali), got: ${npkRankText}`,
    )

    // Urea Subsidi mengikuti master + Re-Rayon (Riau & Sumbar masuk, Bali & Jatim keluar)
    const ureaRank = answerLocalAi('Provinsi capaian terendah Urea Subsidi April 2026', subScopeCtx)
    const ureaRankText = (ureaRank.bullets ?? []).join(' ')
    assert(
      ureaRankText.includes('Riau') && ureaRankText.includes('60,7%'),
      `Ranking Urea Subsidi April 2026 harus menampilkan Riau (60,7%), got: ${ureaRankText}`,
    )
    assert(
      !ureaRankText.includes('Bali') && !ureaRankText.includes('Jawa Timur'),
      `Ranking Urea Subsidi April 2026 tidak boleh menampilkan Bali/Jawa Timur, got: ${ureaRankText}`,
    )

    // Data historis Maret 2026 tetap mengikuti cakupan pada periode tersebut (Bali masih aktif, Riau belum masuk)
    const ureaMarRank = answerLocalAi('Provinsi capaian terendah Urea Subsidi Maret 2026', subScopeCtx)
    const ureaMarText = (ureaMarRank.bullets ?? []).join(' ')
    assert(
      ureaMarText.includes('Bali'),
      `Historis Maret 2026 Urea Subsidi harus tetap menyertakan Bali sesuai cakupan periode tsb, got: ${ureaMarText}`,
    )
    assert(
      !ureaMarText.includes('Riau'),
      `Historis Maret 2026 tidak boleh menyertakan Riau yang baru efektif 2026-04, got: ${ureaMarText}`,
    )

    // Simulasi penambahan provinsi baru pada NPK Subsidi melalui master & Re-Rayon tanpa mengubah kode aturan
    const expandedNpkCtx = {
      ...subScopeCtx,
      regions: [
        ...subScopeCtx.regions,
        { WILAYAH_ID: 'WIL_JAMBI', NAMA_WILAYAH: 'Jambi', STATUS: 'AKTIF', SUBSIDI_PRODUK: 'PRD001,PRD002' },
      ],
      salesData: [
        ...subScopeCtx.salesData,
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_JAMBI', JENIS_DATA: 'ALOKASI', TONASE: 1000 },
        { PERIODE: '2026-04', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_JAMBI', JENIS_DATA: 'REALISASI', TONASE: 200 },
        { PERIODE: '2026-07', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'ALOKASI', TONASE: 3000 },
        { PERIODE: '2026-07', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_SUMSEL', JENIS_DATA: 'REALISASI', TONASE: 2700 },
        { PERIODE: '2026-07', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_LAMPUNG', JENIS_DATA: 'ALOKASI', TONASE: 2000 },
        { PERIODE: '2026-07', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_LAMPUNG', JENIS_DATA: 'REALISASI', TONASE: 1900 },
        { PERIODE: '2026-07', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_JAMBI', JENIS_DATA: 'ALOKASI', TONASE: 1500 },
        { PERIODE: '2026-07', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD002', WILAYAH_ID: 'WIL_JAMBI', JENIS_DATA: 'REALISASI', TONASE: 600 },
      ],
      regionTransitions: [
        ...subScopeCtx.regionTransitions,
        {
          id: 'tr-jul-2026-npk',
          effective_month: '2026-07',
          outgoing_regions: [],
          incoming_regions: ['Jambi'],
          sectors: ['Subsidi'],
          products: ['NPK'],
          note: 'Ekspansi wilayah NPK Subsidi ke Jambi efektif Juli 2026',
          created_at: '2026-06-25T00:00:00Z',
        },
      ],
    }

    const npkAprExpanded = answerLocalAi('Provinsi capaian terendah NPK Subsidi April 2026', expandedNpkCtx)
    const npkAprExpandedText = (npkAprExpanded.bullets ?? []).join(' ')
    assert(
      !npkAprExpandedText.includes('Jambi'),
      `NPK Subsidi April 2026 belum boleh memasukkan Jambi yang baru efektif Juli 2026, got: ${npkAprExpandedText}`,
    )

    const npkJulExpanded = answerLocalAi('Provinsi capaian terendah NPK Subsidi Juli 2026', expandedNpkCtx)
    const npkJulExpandedText = (npkJulExpanded.bullets ?? []).join(' ')
    assert(
      npkJulExpandedText.includes('Jambi') && npkJulExpandedText.includes('Sumatera Selatan') && npkJulExpandedText.includes('Lampung'),
      `NPK Subsidi Juli 2026 harus otomatis memasukkan Jambi dari master + Re-Rayon tanpa ubah kode, got: ${npkJulExpandedText}`,
    )
  })

  test('22. Aturan sektor Non Subsidi (Ritel + Korporasi), Ritel, Korporasi, Subsidi & banding sektor', () => {
    const nonSubProd = answerLocalAi('Produk Non Subsidi 2026', ctx)
    assert(
      nonSubProd.debug?.matchedSector === 'Non Subsidi',
      `Produk Non Subsidi harus resolve ke Non Subsidi, got: ${nonSubProd.debug?.matchedSector}`,
    )
    const nonSubSecNames = (nonSubProd.sectorCards ?? []).map((c) => c.sector.toLowerCase())
    assert(
      nonSubSecNames.includes('ritel') && nonSubSecNames.includes('korporasi') && !nonSubSecNames.includes('subsidi'),
      `Produk Non Subsidi harus menggabungkan Ritel + Korporasi tanpa Subsidi, got: ${nonSubSecNames.join(', ')}`,
    )

    const ritelOnly = answerLocalAi('Realisasi Ritel 2026', ctx)
    assert(
      ritelOnly.debug?.matchedSector?.toLowerCase().includes('ritel'),
      `Realisasi Ritel harus ke Ritel saja, got: ${ritelOnly.debug?.matchedSector}`,
    )

    const korpOnly = answerLocalAi('Realisasi Korporasi 2026', ctx)
    assert(
      korpOnly.debug?.matchedSector?.toLowerCase().includes('korporasi'),
      `Realisasi Korporasi harus ke Korporasi saja, got: ${korpOnly.debug?.matchedSector}`,
    )

    const subOnly = answerLocalAi('Produk Subsidi 2026', ctx)
    assert(
      subOnly.debug?.matchedSector?.toLowerCase() === 'subsidi',
      `Produk Subsidi harus ke Subsidi saja, got: ${subOnly.debug?.matchedSector}`,
    )

    const cmpSec = answerLocalAi('Realisasi Ritel 2026 vs Korporasi 2026', ctx)
    assert(
      cmpSec.headline.toLowerCase().includes('ritel') && cmpSec.headline.toLowerCase().includes('korporasi'),
      `Banding Ritel vs Korporasi harus menampilkan perbandingan kedua sektor, got: ${cmpSec.headline}`,
    )
  })

  test('Typo Tolerance: Sulawesi Utarra & bpr/kalimantann', () => {
    const sulutBase = answerLocalAi('Berapa Alokasi Subsidi Urea Sulawesi Utara tahun 2027?', ctx)
    const sulutTypo = answerLocalAi('Berapa Alokasi Subsidi Urea Sulawesi Utarra tahun 2027?', ctx)
    assert(
      sulutTypo.headline === sulutBase.headline,
      `Typo Sulawesi Utarra harus menghasilkan headline sama dengan Sulawesi Utara. Base: ${sulutBase.headline} | Typo: ${sulutTypo.headline}`,
    )

    const kalBase = answerLocalAi('berapa realisasi urea ritel kalimantan?', ctx)
    const kalTypo = answerLocalAi('bpr, berapa realisasi urea ritel kalimantann?', ctx)
    assert(
      kalTypo.headline === kalBase.headline,
      `Typo bpr/kalimantann harus menghasilkan headline sama dengan Kalimantan. Base: ${kalBase.headline} | Typo: ${kalTypo.headline}`,
    )
  })


  // --- 20 Test Case Baru: Typo, Alias, Pulau vs Provinsi, Bahasa Korporat ---
  const docCtx: LocalAiContext = {
    ...ctx,
    documents: [
      {
        id: 'doc-kepmentan-2027',
        title: 'Surat Penyampaian Kepmentan Alokasi 2027',
        category: 'SK Alokasi',
        doc_number: '5',
        periode: '2027',
        file_name: 'Surat Penyampaian Kepmentan Alokasi 2027 Selindo.pdf',
        mime_type: 'application/pdf',
        extracted_text:
          'SULAWESI UTARA | UREA 26.054 | NPK 29.296 | NPK FORMULA KHUSUS 844 | ORGANIK 2.473 | ZA - | TOTAL 58.667\n' +
          'SUMATERA SELATAN | UREA 200.000 | NPK 250.000 | NPK FORMULA KHUSUS 5.000 | ORGANIK 10.000 | ZA - | TOTAL 465.000\n' +
          'LAMPUNG | UREA 320.597 | NPK 448.512 | NPK FORMULA KHUSUS 7.189 | ORGANIK 8.405 | ZA 484 | TOTAL 785.187\n' +
          'JUMLAH | UREA 4.149.213 | NPK 4.743.814 | NPK FORMULA KHUSUS 81.179 | ORGANIK 558.273 | ZA 17.521 | TOTAL 9.550.000',
      },
    ],
  }

  // 5 Test Typo: bpr, kalimantann, utarra, relisasi, amonia
  test('Typo #1: bpr dinormalisasi menjadi bor', () => {
    const r = normalizeTypos('bpr, berapa realisasi urea ritel kalimantan?')
    assert(r.text.includes('bor') && !r.text.includes('bpr'), `Expected bpr->bor, got: ${r.text}`)
  })

  test('Typo #2: kalimantann dinormalisasi menjadi kalimantan', () => {
    const r = normalizeTypos('berapa realisasi urea ritel kalimantann')
    assert(r.text.includes('kalimantan') && !r.text.includes('kalimantann'), `Expected kalimantann->kalimantan, got: ${r.text}`)
  })

  test('Typo #3: utarra dinormalisasi menjadi utara', () => {
    const r = normalizeTypos('berapa alokasi subsidi urea sulawesi utarra tahun 2027?')
    assert(r.text.includes('sulawesi utara') && !r.text.includes('utarra'), `Expected utarra->utara, got: ${r.text}`)
  })

  test('Typo #4: relisasi dinormalisasi menjadi realisasi', () => {
    const r = normalizeTypos('cek relisasi urea sumsel 2026')
    assert(r.text.includes('realisasi') && !r.text.includes('relisasi'), `Expected relisasi->realisasi, got: ${r.text}`)
  })

  test('Typo #5: amonia dinormalisasi menjadi ammonia', () => {
    const r = normalizeTypos('berapa realisasi amonia korporasi 2026')
    assert(r.text.includes('ammonia'), `Expected amonia->ammonia, got: ${r.text}`)
  })

  // 5 Test Alias: sumsel, sulsel, kaltim, jatim, jateng
  test('Alias #1: sumsel -> sumatera selatan', () => {
    const r = normalizeTypos('realisasi urea sumsel 2026')
    assert(r.text.includes('sumatera selatan'), `Expected sumsel->sumatera selatan, got: ${r.text}`)
  })

  test('Alias #2: sulsel -> sulawesi selatan', () => {
    const r = normalizeTypos('alokasi subsidi sulsel 2026')
    assert(r.text.includes('sulawesi selatan'), `Expected sulsel->sulawesi selatan, got: ${r.text}`)
  })

  test('Alias #3: kaltim -> kalimantan timur', () => {
    const r = normalizeTypos('realisasi ritel kaltim 2026')
    assert(r.text.includes('kalimantan timur'), `Expected kaltim->kalimantan timur, got: ${r.text}`)
  })

  test('Alias #4: jatim -> jawa timur', () => {
    const r = normalizeTypos('realisasi ritel jatim 2026')
    assert(r.text.includes('jawa timur'), `Expected jatim->jawa timur, got: ${r.text}`)
  })

  test('Alias #5: jateng -> jawa tengah', () => {
    const r = normalizeTypos('rkap ritel jateng 2026')
    assert(r.text.includes('jawa tengah'), `Expected jateng->jawa tengah, got: ${r.text}`)
  })

  // 5 Test Pulau vs Provinsi: Kalimantan vs Kalimantan Timur, Sulawesi vs Sulawesi Utara, Sumatera vs Sumatera Selatan
  test('Pulau vs Provinsi #1: Kalimantan dikenali sebagai cakupan pulau Ritel', () => {
    const res = answerLocalAi('Berapa Realisasi Penjualan Urea Ritel Kalimantan 2026', ctx)
    assert(res.headline.includes('Kalimantan masih termasuk dalam cakupan Ritel'), `Got: ${res.headline}`)
  })

  test('Pulau vs Provinsi #2: Kalimantan Timur tidak diperlakukan sebagai pulau', () => {
    const res = answerLocalAi('Berapa Realisasi Penjualan Urea Ritel Kalimantan Timur 2026', ctx)
    assert(!res.headline.includes('Kalimantan masih termasuk dalam cakupan Ritel'), `Should not match island Kalimantan: ${res.headline}`)
  })

  test('Pulau vs Provinsi #3: Sulawesi dikenali sebagai wilayah pulau', () => {
    const res = answerLocalAi('Berapa Realisasi Penjualan Urea Ritel Sulawesi 2026', ctx)
    assert(res.headline.includes('wilayah Sulawesi'), `Expected island Sulawesi message, got: ${res.headline}`)
  })

  test('Pulau vs Provinsi #4: Sulawesi Utara jatuh ke Arsip Dokumen Kepmentan 2027 (58.667 ton)', () => {
    const res = answerLocalAi('Berapa Alokasi Subsidi Urea Sulawesi Utara tahun 2027?', docCtx)
    assert(res.headline.includes('berada di luar cakupan penugasan Subsidi'), `Expected Sulut outside scope headline, got: ${res.headline}`)
    assert(res.headline.includes('58.667'), `Expected 58.667 ton from Kepmentan, got: ${res.headline}`)
  })

  test('Pulau vs Provinsi #5: Sumatera Selatan mengembalikan data provinsi, bukan pesan pulau kosong', () => {
    const res = answerLocalAi('Berapa Realisasi Penjualan Urea Subsidi Sumatera Selatan 2026', ctx)
    assert(res.resolvedContext?.regionId === 'WIL001', `Expected WIL001 Sumsel, got: ${res.resolvedContext?.regionId}`)
    assert(!res.headline.includes('Sumatera masih termasuk dalam cakupan Ritel'), `Should resolve Sumsel province: ${res.headline}`)
  })

  // 5 Test Bahasa Korporat: bebas "Belum ada data", "Tidak ditemukan", "+0,0%" ngaco
  test('Bahasa Korporat #1: Advice kosong memakai "Belum terdapat data penjualan"', () => {
    const res = answerLocalAi('Saran agar realisasi Bengkulu tercapai 2026', ctx)
    assert(!res.headline.includes('Belum ada data'), `Should not use "Belum ada data": ${res.headline}`)
    assert(res.headline.includes('Belum terdapat data penjualan'), `Got: ${res.headline}`)
  })

  test('Bahasa Korporat #2: YoY 2027 kosong tanpa +0,0% / +0.0% dan confidence rendah', () => {
    const res = answerLocalAi('Bagaimana perbandingan Alokasi 2027 dengan 2026', ctx)
    const joined = [res.headline, ...(res.bullets || [])].join(' ')
    assert(!joined.includes('+0,0%') && !joined.includes('+0.0%'), `Should not show +0.0% YoY: ${joined}`)
    assert(res.confidence?.level === 'rendah', `Expected low confidence, got: ${res.confidence?.level}`)
  })

  test('Bahasa Korporat #3: Ritel Kalimantan kosong bebas "memori dashboard" dan "belum diinput"', () => {
    const res = answerLocalAi('Berapa Realisasi Penjualan Urea Ritel Kalimantan 2026', ctx)
    const joined = [res.headline, ...(res.bullets || [])].join(' ').toLowerCase()
    assert(!joined.includes('memori dashboard') && !joined.includes('belum diinput'), `Found forbidden wording: ${joined}`)
  })

  test('Bahasa Korporat #4: Korporasi NPK Ekspor kosong memakai narasi Dalam Negeri vs Ekspor', () => {
    const korpCtx: LocalAiContext = {
      ...ctx,
      korporasiData: [
        ...ctx.korporasiData,
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Dalam Negeri', JENIS_DATA: 'REALISASI', TONASE: 18355 },
      ],
    }
    const res = answerLocalAi('Berapa Korporasi NPK untuk pasar Ekspor 2026?', korpCtx)
    assert(res.headline.includes('baru untuk pasar Dalam Negeri'), `Got: ${res.headline}`)
    assert(!res.headline.includes('Belum ada data') && !res.headline.includes('Tidak ditemukan'), `Bad wording: ${res.headline}`)
  })

  test('Bahasa Korporat #5: Sulawesi Utara 2027 bebas "belum diinput" dan tanpa Total Nasional', () => {
    const res = answerLocalAi('Berapa Alokasi Subsidi Urea Sulawesi Utara tahun 2027?', docCtx)
    const joined = [res.headline, ...(res.bullets || [])].join(' ')
    assert(!/belum diinput/i.test(joined), `Should not contain "belum diinput": ${joined}`)
    assert(!joined.includes('Total Nasional'), `Should not show Total Nasional: ${joined}`)
  })


  // 6 Test Baru: Arsip Dokumen & Pencarian Regulasi (Batch 1)
  const arsipCtx: LocalAiContext = {
    ...ctx,
    documents: [
      {
        id: 'doc-permentan-15-2025',
        title: 'Permentan 15-2025 Tata Kelola Pupuk Bersubsidi',
        category: 'Peraturan',
        doc_number: '15',
        periode: '2025',
        file_name: 'Permentan 15-2025.pdf',
        mime_type: 'application/pdf',
        extracted_chars: 640,
        extracted_text:
          'BAB I KETENTUAN UMUM\n' +
          'Pasal 4\n' +
          '(1) Pupuk bersubsidi hanya diperuntukkan bagi petani yang terdaftar dalam e-RDKK.\n' +
          '(2) Ketentuan distribusi sebagaimana dimaksud dalam Pasal 4 ayat (1) dilaksanakan oleh PIHC.\n' +
          'Pasal 12\n' +
          '(1) Penyaluran pupuk bersubsidi dilakukan melalui penyalur resmi yang ditunjuk.\n' +
          '(2) Laporan realisasi penyaluran disampaikan setiap bulan paling lambat tanggal 10.',
      },
      {
        id: 'doc-kepmentan-2027',
        title: 'Surat Penyampaian Kepmentan Alokasi 2027',
        category: 'SK Alokasi',
        doc_number: '5',
        periode: '2027',
        file_name: 'Surat Penyampaian Kepmentan Alokasi 2027 Selindo.pdf',
        mime_type: 'application/pdf',
        extracted_chars: 380,
        extracted_text:
          'SULAWESI UTARA | UREA 26.054 | NPK 29.296 | NPK FORMULA KHUSUS 844 | ORGANIK 2.473 | ZA - | TOTAL 58.667\n' +
          'SUMATERA SELATAN | UREA 200.000 | NPK 250.000 | NPK FORMULA KHUSUS 5.000 | ORGANIK 10.000 | ZA - | TOTAL 465.000\n' +
          'LAMPUNG | UREA 320.597 | NPK 448.512 | NPK FORMULA KHUSUS 7.189 | ORGANIK 8.405 | ZA 484 | TOTAL 785.187\n' +
          'JUMLAH | UREA 4.149.213 | NPK 4.743.814 | NPK FORMULA KHUSUS 81.179 | ORGANIK 558.273 | ZA 17.521 | TOTAL 9.550.000',
      },
      {
        id: 'doc-presentasi-2026',
        title: 'Presentasi Kinerja Pemasaran Q1 2026',
        category: 'Presentasi',
        doc_number: 'Q1',
        periode: '2026',
        file_name: 'Presentasi Kinerja Q1 2026.pptx',
        mime_type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        extracted_chars: 120,
        extracted_text: 'Capaian kinerja pemasaran triwulan pertama berjalan sesuai target perusahaan.',
      },
      {
        id: 'doc-belum-terbaca',
        title: 'Lampiran Scan Surat Pengiriman 2026',
        category: 'Lainnya',
        doc_number: '99',
        periode: '2026',
        file_name: 'Scan Surat Pengiriman 2026.pdf',
        mime_type: 'application/pdf',
        extract_status: 'empty_text',
        extracted_chars: 0,
        extracted_text: '',
      },
    ],
  }

  test('Arsip Dokumen #1: Follow-up "pasal 4" dan "cek pasal 12" tetap mengunci lastDocId Permentan 15-2025', () => {
    const first = answerLocalAi('carikan Permentan 15-2025', arsipCtx)
    assert(first.resolvedContext?.lastDocId === 'doc-permentan-15-2025', `Expected lastDocId doc-permentan-15-2025, got: ${first.resolvedContext?.lastDocId}`)

    const ctxAfterFirst: LocalAiContext = { ...arsipCtx, lastContext: first.resolvedContext }
    const p4 = answerLocalAi('pasal 4', ctxAfterFirst)
    assert(p4.resolvedContext?.lastDocId === 'doc-permentan-15-2025', `Pasal 4 drifted lastDocId to: ${p4.resolvedContext?.lastDocId}`)
    const p4Text = [p4.headline, ...(p4.bullets || [])].join(' ')
    assert(p4Text.includes('e-RDKK') && p4Text.includes('PIHC'), `Pasal 4 content incomplete/truncated: ${p4Text}`)

    const ctxAfterP4: LocalAiContext = { ...arsipCtx, lastContext: p4.resolvedContext }
    const p12 = answerLocalAi('cek pasal 12', ctxAfterP4)
    assert(p12.resolvedContext?.lastDocId === 'doc-permentan-15-2025', `Pasal 12 drifted lastDocId to: ${p12.resolvedContext?.lastDocId}`)
    const p12Text = [p12.headline, ...(p12.bullets || [])].join(' ')
    assert(p12Text.includes('penyalur resmi') && p12Text.includes('tanggal 10'), `Pasal 12 content incomplete: ${p12Text}`)
  })

  test('Arsip Dokumen #2: "aturan subsidi" hanya regulasi relevan vs "tampilkan semua dokumen" semua arsip', () => {
    const aturan = answerLocalAi('aturan subsidi', arsipCtx)
    const aturanText = [aturan.headline, ...(aturan.bullets || [])].join(' ')
    assert(aturanText.includes('Permentan 15-2025'), `Expected Permentan 15-2025 for aturan subsidi, got: ${aturanText}`)
    assert(!aturanText.includes('Presentasi Kinerja Q1 2026'), `Should not leak Presentasi doc: ${aturanText}`)
    assert(!aturanText.includes('Scan Surat Pengiriman 2026'), `Should not leak unrelated scan doc: ${aturanText}`)

    const semua = answerLocalAi('tampilkan semua dokumen', arsipCtx)
    const semuaText = [semua.headline, ...(semua.bullets || [])].join(' ')
    assert(semuaText.includes('Permentan 15-2025'), `Expected Permentan in list: ${semuaText}`)
    assert(semuaText.includes('Kepmentan Alokasi 2027'), `Expected Kepmentan in list: ${semuaText}`)
    assert(semuaText.includes('Presentasi Kinerja Q1 2026'), `Expected Presentasi in list: ${semuaText}`)
    assert(semuaText.includes('Scan Surat Pengiriman 2026'), `Expected Scan Surat in list: ${semuaText}`)
  })

  test('Arsip Dokumen #3: Alokasi 1 provinsi tidak menampilkan Total Nasional 9.550.000 kecuali diminta', () => {
    const satuProv = answerLocalAi('detail alokasi lampung di surat kepmentan 2027', arsipCtx)
    const satuMetrics = (satuProv.metrics || []).map((m) => `${m.label}: ${m.value}`).join(' ')
    const satuText = [satuProv.headline, satuMetrics, ...(satuProv.bullets || [])].join(' ')
    assert(satuText.includes('785.187') || satuText.includes('320.597'), `Expected Lampung allocation figures: ${satuText}`)
    assert(!satuText.includes('Total Nasional') && !satuText.includes('9.550.000'), `Should suppress Total Nasional for single province: ${satuText}`)

    const nasional = answerLocalAi('berapa total nasional alokasi di surat kepmentan 2027', arsipCtx)
    const nasMetrics = (nasional.metrics || []).map((m) => `${m.label}: ${m.value}`).join(' ')
    const nasText = [nasional.headline, nasMetrics, ...(nasional.bullets || [])].join(' ')
    assert(nasText.includes('9.550.000'), `Expected Total Nasional 9.550.000 when explicitly requested: ${nasText}`)
  })

  test('Arsip Dokumen #4: Baris baru (\n) tetap terjaga agar poin pasal tidak menumpuk satu paragraf', () => {
    const res = answerLocalAi('rincikan pasal 4 permentan 15-2025', arsipCtx)
    const bullets = res.bullets || []
    const joined = bullets.join('\n')
    assert(bullets.length >= 2, `Expected multiple structured bullets, got ${bullets.length}: ${joined}`)
    assert(joined.includes('e-RDKK') && joined.includes('PIHC'), `Expected Pasal 4 lines preserved: ${joined}`)
  })

  test('Arsip Dokumen #5: Dokumen belum terbaca tidak mengarang angka dan bebas kata OCR/ekstrak/server', () => {
    const res = answerLocalAi('cek dokumen Scan Surat Pengiriman 2026', arsipCtx)
    const joined = [res.headline, ...(res.bullets || [])].join(' ')
    assert(joined.includes('tidak mengandung teks terbaca'), `Expected readable empty-text note, got: ${joined}`)
    assert(!/\b(ocr|ekstrak|ekstraksi|server|gemini|drive)\b/i.test(joined), `Forbidden technical wording in user output: ${joined}`)
    assert(!/\d{2,3}\.\d{3}/.test(joined), `Should not fabricate numeric figures: ${joined}`)
  })

  test('Arsip Dokumen #6: Typo "atasanya" & sapaan pembuat "yang buat ini" tetap masuk jalur rapi', () => {
    const bossRes = answerLocalAi('siapa atasanya korporasi?', arsipCtx)
    const bossText = [bossRes.headline, ...(bossRes.bullets || [])].join(' ')
    assert(bossText.includes('Dian Kemala Putri'), `Expected leadership reply for typo "atasanya", got: ${bossText}`)

    const creatorRes = answerLocalAi('yang buat ini siapa?', arsipCtx)
    const creatorText = [creatorRes.headline, ...(creatorRes.bullets || [])].join(' ')
    assert(creatorText.trim().length > 0, 'Creator query returned empty response')
    assert(!/belum diinput|memori dashboard|\b(ocr|ekstrak|server)\b/i.test(creatorText), `Unexpected wording in creator reply: ${creatorText}`)
  })


  // 4 Test Baru: Edge Case Database (Batch 2)
  test('Edge Database #1: RKAP <= 0 pada Ritel/Korporasi menampilkan "RKAP belum ditetapkan", bukan 0,0%', () => {
    const rkapZeroCtx: LocalAiContext = {
      ...ctx,
      salesData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 0 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC002', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 4200 },
      ],
      korporasiData: [
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Ekspor', JENIS_DATA: 'ALOKASI', TONASE: 0 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Ekspor', JENIS_DATA: 'REALISASI', TONASE: 5500 },
      ],
    }

    const ritelAdv = answerLocalAi('Saran agar realisasi Urea Ritel Sumsel tercapai 2026', rkapZeroCtx)
    const ritelText = [ritelAdv.headline, ...(ritelAdv.bullets || [])].join(' ')
    assert(ritelText.includes('RKAP belum ditetapkan'), `Expected "RKAP belum ditetapkan" for Ritel RKAP 0, got: ${ritelText}`)
    assert(!ritelText.includes('0,0%'), `Should not display 0,0% when RKAP is 0: ${ritelText}`)

    const korpRes = answerLocalAi('Berapa Korporasi NPK untuk pasar Ekspor 2026?', rkapZeroCtx)
    const korpText = [korpRes.headline, ...(korpRes.bullets || [])].join(' ')
    assert(korpText.includes('RKAP belum ditetapkan'), `Expected "RKAP belum ditetapkan" for Korporasi RKAP 0, got: ${korpText}`)
    assert(!korpText.includes('0,0%'), `Should not display 0,0% when Korporasi RKAP is 0: ${korpText}`)
  })

  test('Edge Database #2: Filter PASAR Korporasi memisahkan Ekspor dan Dalam Negeri tanpa mencampur angka', () => {
    const pasarCtx: LocalAiContext = {
      ...ctx,
      korporasiData: [
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Dalam Negeri', JENIS_DATA: 'ALOKASI', TONASE: 20000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Dalam Negeri', JENIS_DATA: 'REALISASI', TONASE: 15000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Ekspor', JENIS_DATA: 'ALOKASI', TONASE: 8000 },
        { PERIODE: '2026-01', PRODUK_ID: 'PRD002', PASAR: 'Ekspor', JENIS_DATA: 'REALISASI', TONASE: 6000 },
      ],
    }

    const ekspor = answerLocalAi('Berapa Korporasi NPK untuk pasar Ekspor 2026?', pasarCtx)
    const eksporText = [ekspor.headline, ...(ekspor.metrics || []).map((m) => `${m.label}: ${m.value}`), ...(ekspor.bullets || [])].join(' ')
    assert(eksporText.includes('6.000') && eksporText.includes('8.000'), `Expected Ekspor figures 6.000/8.000, got: ${eksporText}`)
    assert(!eksporText.includes('15.000') && !eksporText.includes('20.000') && !eksporText.includes('21.000'), `Ekspor should not mix Dalam Negeri figures: ${eksporText}`)

    const dn = answerLocalAi('Berapa Korporasi NPK untuk pasar Dalam Negeri 2026?', pasarCtx)
    const dnText = [dn.headline, ...(dn.metrics || []).map((m) => `${m.label}: ${m.value}`), ...(dn.bullets || [])].join(' ')
    assert(dnText.includes('15.000') && dnText.includes('20.000'), `Expected Dalam Negeri figures 15.000/20.000, got: ${dnText}`)
    assert(!dnText.includes('6.000') && !dnText.includes('8.000') && !dnText.includes('21.000'), `Dalam Negeri should not mix Ekspor figures: ${dnText}`)
  })

  test('Edge Database #3: Stabilitas Harga Global (|delta| <= 2%) tidak disebut di analisis penyebab', () => {
    const stableHargaCtx: LocalAiContext = {
      ...ctx,
      hargaGlobalData: [
        { PERIODE: '2026-01', PRODUK: 'Urea', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 400 },
        { PERIODE: '2026-02', PRODUK: 'Urea', WILAYAH_PASAR: 'FOB ASEAN', HARGA: 406 }, // +1.5% <= 2%
      ],
    }

    const res = answerLocalAi('Kenapa capaian Sumsel menurun 2026?', stableHargaCtx)
    const joined = [res.headline, ...(res.bullets || [])].join(' ')
    assert(!joined.includes('Tren Harga Global'), `Stable global price (+1.5%) should not be cited in cause analysis: ${joined}`)
  })

  test('Edge Database #4: Catatan Re-Rayon di detailBullets hanya menyebut wilayah yang muncul di byProv', () => {
    const rerayonCtx: LocalAiContext = {
      ...ctx,
      salesData: [
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'ALOKASI', TONASE: 10000 },
        { PERIODE: '2026-01', SEKTOR_ID: 'SEC001', PRODUK_ID: 'PRD001', WILAYAH_ID: 'WIL001', JENIS_DATA: 'REALISASI', TONASE: 8000 },
      ],
      regionTransitions: [
        {
          id: 'tr-other-region',
          effective_month: '2026-01',
          transition_end_month: '2026-01',
          outgoing_regions: ['Jawa Timur'],
          incoming_regions: ['Bali'],
          sectors: ['Subsidi'],
          note: 'Pengalihan rayon wilayah lain',
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    }

    const res = answerLocalAi('Wilayah mana saja penyaluran Urea Subsidi 2026?', rerayonCtx)
    const joined = [res.headline, ...(res.bullets || [])].join(' ')
    assert(joined.includes('Sumatera Selatan'), `Expected Sumsel in output: ${joined}`)
    assert(!joined.includes('Jawa Timur') && !joined.includes('Bali'), `Unrelated Re-Rayon regions should not appear in detailBullets: ${joined}`)
  })

  return { passed: results.length, results }
}