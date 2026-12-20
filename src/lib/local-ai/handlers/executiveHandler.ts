import type { DataRecord } from '../../api'
import type { LocalAiReply } from '../index'

const txt = (v: unknown) => String(v ?? '').trim()
const num = (v: unknown): number => {
    const n = Number(v ?? 0)
    return Number.isFinite(n) ? n : 0
}
const fmt = (n: number, dec = 0): string =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: dec }).format(n)
const fmtPct = (n: number, dec = 1): string =>
    `${n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`
const yearOf = (p: unknown): string => {
    const s = txt(p)
    return s.length >= 4 ? s.slice(0, 4) : ''
}
const toTitle = (s: string): string =>
    s
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map((w) => (['dki', 'di', 'ntb', 'ntt', 'npk'].includes(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(' ')

export interface ExecutiveHandlerInput {
    isExecutive: boolean
    salesData: DataRecord[]
    korporasiData: DataRecord[]
    stockData: DataRecord[]
    distribusiData: DataRecord[]
    lini1Data: DataRecord[]
    infoAiData: DataRecord[]
    period: { matchesPeriod: (p: unknown) => boolean; label?: string }
    qYear: string
    qMonths: number[] | null
    sectorName: (id: unknown) => string
    productName: (id: unknown) => string
    regionName: (id: unknown) => string
    isSubsidiSec: (secId: string, secNameStr?: string) => boolean
    isAudit: boolean
    isRegionMasterInactive: (regId: string, regName?: string, yr?: string, months?: number[] | null, secName?: string) => boolean
    isRegionAllowedForSubsidiProduct: (regId: string, regName: string, prodId: string, yr: string, months: number[] | null) => boolean
    getRegionTransitionStatus: (...args: any[]) => any
    formatTransitionBullets: (...args: any[]) => string[]
    getHargaMarket: (r: DataRecord) => string
    ymOf: (p: unknown) => string
    fmtPeriod: (p: unknown) => string
    getHargaSummary: (opts: { year?: string; monthFilter?: boolean; rawQ?: string }) => any
    withCtx: (reply: LocalAiReply, dataRowCount: number) => LocalAiReply
}

export function tryHandleExecutive(input: ExecutiveHandlerInput): LocalAiReply | null {
    const {
        isExecutive,
        salesData,
        korporasiData,
        stockData,
        distribusiData,
        lini1Data,
        infoAiData,
        period,
        qYear,
        qMonths,
        sectorName,
        productName,
        regionName,
        isSubsidiSec,
        isAudit,
        isRegionMasterInactive,
        isRegionAllowedForSubsidiProduct,
        getRegionTransitionStatus,
        formatTransitionBullets,
        getHargaMarket,
        ymOf,
        fmtPeriod,
        getHargaSummary,
        withCtx,
    } = input

    if (isExecutive) {
        const salesYear = salesData.filter((r) => period.matchesPeriod(r.PERIODE))
        const korpYear = korporasiData.filter((r) => period.matchesPeriod(r.PERIODE))
        const byProv = new Map<string, { name: string; alok: number; real: number; secId: string }>()
        const bySectorProdExec = new Map<string, { sectorName: string; prodName: string; alok: number; real: number }>()


        for (const r of [...salesYear, ...korpYear]) {
            const j = txt(r.JENIS_DATA).toUpperCase()
            const v = num(r.TONASE)
            const a = j === 'ALOKASI' ? v : 0
            const rl = j === 'REALISASI' ? v : 0
            const wid = txt(r.WILAYAH_ID)
            const isKorpRow = !wid && Boolean(txt(r.PASAR))
            const secId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID) || 'KORPORASI'
            const secName = isKorpRow || secId === 'KORPORASI' ? 'Korporasi' : sectorName(secId)
            if (wid) {
                const cur = byProv.get(`${secId}|${wid}`) || { name: regionName(wid), alok: 0, real: 0, secId }
                cur.alok += a
                cur.real += rl
                byProv.set(`${secId}|${wid}`, cur)
            }
            const pid = txt(r.PRODUK_ID)
            const spKey = `${secId}|${pid}`
            const spCur = bySectorProdExec.get(spKey) || { sectorName: secName, prodName: productName(pid), alok: 0, real: 0 }
            spCur.alok += a
            spCur.real += rl
            bySectorProdExec.set(spKey, spCur)
        }


        const SECTOR_ORDER = ['subsidi', 'ritel', 'korporasi']
        const sectorRank = (name: string) => {
            const idx = SECTOR_ORDER.indexOf(name.trim().toLowerCase())
            return idx >= 0 ? idx : 99
        }


        const execPairs = [...bySectorProdExec.values()].filter((sp) => sp.alok > 0 || sp.real > 0)
        const sectorMapExec = new Map<string, typeof execPairs>()
        for (const sp of execPairs) {
            const label = toTitle(sp.sectorName)
            const arr = sectorMapExec.get(label) || []
            arr.push(sp)
            sectorMapExec.set(label, arr)
        }


        const sectorCards = [...sectorMapExec.entries()]
            .sort(([a], [b]) => sectorRank(a) - sectorRank(b) || a.localeCompare(b))
            .map(([secLabel, items]) => ({
                sector: secLabel,
                products: items
                    .sort((a, b) => b.alok - a.alok || b.real - a.real)
                    .map((sp) => {
                        const pSisa = sp.alok - sp.real
                        const pPct = sp.alok > 0 ? (sp.real / sp.alok) * 100 : 0
                        const pSisaAlok = sp.alok === 0 && sp.real > 0
                        return {
                            name: toTitle(sp.prodName),
                            metrics: [
                                { label: isSubsidiSec('', secLabel) ? 'Alokasi' : 'RKAP', value: `${fmt(sp.alok)} ton` },
                                { label: 'Realisasi', value: `${fmt(sp.real)} ton` },
                                pSisa < 0
                                    ? { label: 'Kelebihan', value: `+${fmt(Math.abs(pSisa))} ton` }
                                    : { label: isSubsidiSec('', secLabel) ? 'Sisa Alokasi' : 'Sisa RKAP', value: `${fmt(pSisa)} ton` },
                                { label: 'Capaian', value: pSisaAlok ? (isSubsidiSec('', secLabel) ? 'Tanpa Alokasi' : 'Tanpa RKAP') : fmtPct(pPct) },
                            ],
                        }
                    }),
            }))


        const byProvProdExec = new Map<string, { wid: string; name: string; alok: number; real: number; secId: string; pid: string }>()
        for (const r of salesYear) {
            const wid = txt(r.WILAYAH_ID)
            if (!wid) continue
            const secId = txt(r.SEKTOR_ID)
            const pid = txt(r.PRODUK_ID)
            const j = txt(r.JENIS_DATA).toUpperCase()
            const v = num(r.TONASE)
            const k = `${secId}|${pid}|${wid}`
            const cur = byProvProdExec.get(k) || { wid, name: regionName(wid), alok: 0, real: 0, secId, pid }
            if (j === 'ALOKASI') cur.alok += v
            else if (j === 'REALISASI') cur.real += v
            byProvProdExec.set(k, cur)
        }
        const lagProvCandidates = [...byProvProdExec.values()].filter((w) => {
            if (w.alok <= 0 || w.real >= w.alok) return false
            const isSubRow = isSubsidiSec(w.secId, sectorName(w.secId))
            if (isSubRow && isRegionMasterInactive(w.wid)) return false
            if (isSubRow && !isRegionAllowedForSubsidiProduct(w.wid, w.name, w.pid, qYear, qMonths)) return false
            const st = getRegionTransitionStatus(w.wid, w.name, qYear, qMonths, w.secId, w.pid, true)
            return st.status === 'normal'
        })
        const lagProv = lagProvCandidates.sort((a, b) => {
            const subA = isSubsidiSec(a.secId, sectorName(a.secId)) ? 0 : 1
            const subB = isSubsidiSec(b.secId, sectorName(b.secId)) ? 0 : 1
            return subA - subB || a.real / a.alok - b.real / b.alok
        })[0]


        // Stok Kritis: cek posisi BULAN TERAKHIR per (SEKTOR_ID, WILAYAH_ID, PRODUK_ID), agar defisit satu produk tidak tertutup surplus produk lain
        const stockYear = stockData.filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
        let maxGlobalStockYm = ''
        const stockBySecWilMonth = new Map<string, { wid: string; secId: string; pid: string; name: string; ym: string; aktual: number; safety: number }>()
        for (const r of stockYear) {
            const wid = txt(r.WILAYAH_ID)
            const secId = txt(r.SEKTOR_ID) || 'SEC001'
            const pid = txt(r.PRODUK_ID) || 'PRD001'
            const ym = ymOf(r.PERIODE)
            if (!wid || !ym) continue
            if (ym > maxGlobalStockYm) maxGlobalStockYm = ym
            const k = `${secId}|${wid}|${pid}|${ym}`
            const cur = stockBySecWilMonth.get(k) || { wid, secId, pid, name: regionName(wid), ym, aktual: 0, safety: 0 }
            if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') cur.safety += num(r.TONASE)
            else cur.aktual += num(r.TONASE)
            stockBySecWilMonth.set(k, cur)
        }


        const latestStockPerSecWil = new Map<string, { wid: string; secId: string; pid: string; name: string; ym: string; aktual: number; safety: number }>()
        for (const entry of stockBySecWilMonth.values()) {
            const k = `${entry.secId}|${entry.wid}|${entry.pid}`
            const prev = latestStockPerSecWil.get(k)
            if (!prev || entry.ym > prev.ym) latestStockPerSecWil.set(k, entry)
        }


        let stAktualLatest = 0
        let stSafetyLatest = 0
        const critProvs: Array<{ name: string; sector: string; pct: number; isSevere: boolean }> = []
        const globalMonthIdx = maxGlobalStockYm ? Number(maxGlobalStockYm.slice(5, 7)) - 1 : -1


        for (const v of latestStockPerSecWil.values()) {
            const checkMonthIdx = globalMonthIdx >= 0 ? globalMonthIdx : Number(v.ym.slice(5, 7)) - 1
            const isSubStock = isSubsidiSec(v.secId, sectorName(v.secId))
            if (isSubStock && isRegionMasterInactive(v.wid, v.name, qYear, [checkMonthIdx], 'Subsidi')) continue
            if (isSubStock && !isRegionAllowedForSubsidiProduct(v.wid, v.name, v.pid, qYear, [checkMonthIdx])) continue
            const st = getRegionTransitionStatus(v.wid, v.name, qYear, [checkMonthIdx], v.secId, v.pid, true)
            if (st.status === 'exited' || st.status === 'not_started') continue
            if (maxGlobalStockYm && v.ym < maxGlobalStockYm && st.status === 'transition') continue
            stAktualLatest += v.aktual
            stSafetyLatest += v.safety
            if (v.safety > 0 && v.aktual < v.safety) {
                const prodLbl = v.pid ? ` ${toTitle(productName(v.pid))}` : ''
                const ratioPct = (v.aktual / v.safety) * 100
                critProvs.push({ name: toTitle(v.name), sector: `${toTitle(sectorName(v.secId))}${prodLbl}`, pct: ratioPct, isSevere: ratioPct < 80 })
            }
        }
        critProvs.sort((a, b) => a.pct - b.pct)


        let lini1Prod = 0
        for (const r of lini1Data) {
            if (!qYear || yearOf(r.PERIODE) === qYear) lini1Prod += num(r.PRODUKSI)
        }
        let distTruk = 0
        let distKapal = 0
        for (const r of distribusiData) {
            if (!qYear || yearOf(r.PERIODE) === qYear) {
                const v = num(r.TONASE)
                if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') distKapal += v
                else distTruk += v
            }
        }


        const execHarga = getHargaSummary({ year: qYear })
        const hLatest = execHarga.latest
        const hDelta = execHarga.deltaPct


        const seenExecNotes = new Set<string>()
        const latestNotes = [...infoAiData]
            .filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
            .sort((a, b) => txt(b.PERIODE).localeCompare(txt(a.PERIODE)))
            .filter((r) => {
                const key = `${fmtPeriod(r.PERIODE)}|${txt(r.KATEGORI).toLowerCase()}|${txt(r.INFORMASI).toLowerCase()}`
                if (!txt(r.INFORMASI) || seenExecNotes.has(key)) return false
                seenExecNotes.add(key)
                return true
            })
            .slice(0, 3)
            .map((r) => ({
                kategori: txt(r.KATEGORI) || 'Catatan',
                periode: fmtPeriod(r.PERIODE),
                text: txt(r.INFORMASI),
                meta: txt(r.WILAYAH_ID) ? regionName(r.WILAYAH_ID) : 'Umum',
            }))


        const totalDistExec = distTruk + distKapal
        const bullets: string[] = []
        if (lagProv) {
            const prodTag = lagProv.pid ? ` ${toTitle(productName(lagProv.pid))}` : ''
            bullets.push(`**Wilayah Tertinggal (${toTitle(sectorName(lagProv.secId))}${prodTag}):** ${toTitle(lagProv.name)} (${fmtPct((lagProv.real / lagProv.alok) * 100)}).`)
        }
        const hasSevereCrit = critProvs.some((c) => c.isSevere)
        const hasWatchCrit = critProvs.some((c) => !c.isSevere)
        const critTitle = hasSevereCrit && hasWatchCrit ? 'Stok Kritis & Waspada' : hasSevereCrit ? 'Stok Kritis' : 'Stok di Bawah Safety'
        const critSub = hasSevereCrit ? `${critProvs.length} titik di bawah safety` : `${critProvs.length} titik di bawah safety (waspada 80–99%)`
        const critList = critProvs
            .slice(0, 3)
            .map((c) => `${c.name} (${c.sector} · ${fmtPct(c.pct)}${hasSevereCrit && hasWatchCrit ? ` · ${c.isSevere ? 'Kritis <80%' : 'Waspada'}` : ''})`)
            .join(', ')
        bullets.push(
            critProvs.length > 0
                ? `**${critTitle} (${maxGlobalStockYm || qYear}):** ${critSub} (${critList}).`
                : `**Stok Nasional Aman (${maxGlobalStockYm || qYear}):** Aktual ${fmt(stAktualLatest)} ton vs safety ${fmt(stSafetyLatest)} ton.`,
            totalDistExec > 0
                ? `**Produksi & Distribusi:** Lini 1 produksi ${fmt(lini1Prod)} ton; Distribusi ${fmt(totalDistExec)} ton (Truk ${fmt(distTruk)} · Kapal ${fmt(distKapal)}).`
                : `**Produksi Lini 1:** Tercatat ${fmt(lini1Prod)} ton.`,
            hLatest
                ? `**Harga Global (${fmtPeriod(hLatest.PERIODE)}):** USD ${fmt(num(hLatest.HARGA))}/ton di ${getHargaMarket(hLatest)}${hDelta !== null ? ` (${hDelta >= 0 ? '+' : ''}${fmtPct(hDelta)} MoM)` : ''}.`
                : `**Harga Global:** Belum ada pembaruan untuk ${qYear}.`,
        )


        bullets.push(...formatTransitionBullets([qYear], isAudit || isExecutive))


        return withCtx({
            headline: `Ringkasan Eksekutif APP Bisa ${qYear} (Subsidi, Ritel & Korporasi) · ${critProvs.length} titik stok di bawah safety.`,
            sectorCards: sectorCards.length > 0 ? sectorCards : undefined,
            bullets,
            notes: latestNotes,
            sources: [`Penjualan ${qYear}`, `Stok ${qYear}`, `Lini 1 & Distribusi ${qYear}`, ...(hLatest ? [`Harga Global ${qYear}`] : [])],
            followUps: ['Saran agar realisasi tercapai', 'Provinsi capaian terendah', 'Cek stok di bawah safety'],
        }, salesYear.length + korpYear.length + stockYear.length +
        lini1Data.filter((r) => (!qYear || yearOf(r.PERIODE) === qYear)).length +
        distribusiData.filter((r) => (!qYear || yearOf(r.PERIODE) === qYear)).length +
        execHarga.rows.length)
    }

    return null
}