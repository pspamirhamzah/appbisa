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
const toTitle = (s: string): string =>
    s
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map((w) => (['dki', 'di', 'ntb', 'ntt', 'npk'].includes(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(' ')

export interface DistHandlerInput {
    asksDistAdvice: boolean
    isDist: boolean
    distribusiData: DataRecord[]
    period: { matchesPeriod: (p: unknown) => boolean; label?: string }
    matchedSector: { id: string; name: string } | null | undefined
    matchedProduct: { id: string; name: string } | null | undefined
    matchedProductIds: Set<string>
    matchedRegion: { id: string; name: string } | null | undefined
    matchesSelectedSector: (row: DataRecord, isKorpRow?: boolean) => boolean
    productName: (id: unknown) => string
    regionName: (id: unknown) => string
    sectorName: (id: unknown) => string
    sectorRankMid: (name: string) => number
    fmtPeriod: (p: unknown) => string
    qYear: string
    scopeLabel: string
    scoredNotes: NonNullable<LocalAiReply['notes']>
    withCtx: (reply: LocalAiReply, dataRowCount: number) => LocalAiReply
}

export function tryHandleDist(input: DistHandlerInput): LocalAiReply | null {
    const {
        asksDistAdvice,
        isDist,
        distribusiData,
        period,
        matchedSector,
        matchedProduct,
        matchedProductIds,
        matchedRegion,
        matchesSelectedSector,
        productName,
        regionName,
        sectorName,
        sectorRankMid,
        fmtPeriod,
        qYear,
        scopeLabel,
        scoredNotes,
        withCtx,
    } = input

    if (asksDistAdvice && distribusiData.length > 0) {
        const rows = distribusiData.filter((r) => {
            if (!period.matchesPeriod(r.PERIODE)) return false
            if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
            if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
            if (matchedSector && !matchesSelectedSector(r, false)) return false
            return true
        })
        let truk = 0
        let kapal = 0
        let inbag = 0
        let curah = 0
        const byMonth = new Map<string, number>()
        const byRegion = new Map<string, { name: string; total: number }>()
        for (const r of rows) {
            const v = num(r.TONASE)
            if (v <= 0) continue
            if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') kapal += v
            else truk += v
            if (txt(r.KEMASAN).toUpperCase() === 'CURAH') curah += v
            else inbag += v
            const p = txt(r.PERIODE)
            if (/^\d{4}-\d{2}$/.test(p)) byMonth.set(p, (byMonth.get(p) || 0) + v)
            const rid = txt(r.WILAYAH_ID)
            if (rid) {
                const cur = byRegion.get(rid) || { name: regionName(rid), total: 0 }
                cur.total += v
                byRegion.set(rid, cur)
            }
        }
        const total = truk + kapal
        const sortedMonths = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b))
        const bullets: string[] = []
        if (total > 0) {
            const trukShare = (truk / total) * 100
            const kapalShare = (kapal / total) * 100
            const dominantMode = truk >= kapal ? 'Truk' : 'Kapal'
            const dominantShare = Math.max(trukShare, kapalShare)
            bullets.push(
                `**Komposisi moda transportasi:** **${dominantMode}** mendominasi distribusi sebesar **${dominantShare.toFixed(1).replace('.', ',')}%** (Truk ${fmt(truk)} ton vs Kapal ${fmt(kapal)} ton). Pastikan ketersediaan armada dan jadwal muat pada moda utama tetap terjaga.`,
            )
            const curahShare = (curah / total) * 100
            bullets.push(
                `**Komposisi kemasan:** Distribusi **Inbag** tercatat **${fmt(inbag)} ton** (${(100 - curahShare).toFixed(1).replace('.', ',')}%) dan **Curah** **${fmt(curah)} ton** (${curahShare.toFixed(1).replace('.', ',')}%).`,
            )
            const topReg = [...byRegion.values()].sort((a, b) => b.total - a.total)[0]
            if (topReg) {
                bullets.push(
                    `**Konsentrasi wilayah terbesar:** **${toTitle(topReg.name)}** menyerap **${fmt(topReg.total)} ton** (**${fmtPct((topReg.total / total) * 100)}** dari total distribusi).`,
                )
            }
            if (sortedMonths.length >= 2) {
                const [lastP, lastV] = sortedMonths[sortedMonths.length - 1]
                const [prevP, prevV] = sortedMonths[sortedMonths.length - 2]
                if (prevV > 0) {
                    const momPct = ((lastV - prevV) / prevV) * 100
                    const sign = momPct >= 0 ? '+' : ''
                    const lastLbl = fmtPeriod(lastP)
                    const prevLbl = fmtPeriod(prevP)
                    if (Math.abs(momPct) >= 25) {
                        bullets.push(
                            `**Deteksi perubahan tajam antar-bulan:** Volume **${lastLbl}** (${fmt(lastV)} ton) berubah **${sign}${momPct.toFixed(1).replace('.', ',')}%** dibanding **${prevLbl}** (${fmt(prevV)} ton). Disarankan meninjau faktor jadwal pengiriman, ketersediaan armada, atau permintaan wilayah pada periode tersebut.`,
                        )
                    } else {
                        bullets.push(
                            `**Stabilitas arus distribusi:** Volume **${lastLbl}** (${fmt(lastV)} ton) relatif stabil (**${sign}${momPct.toFixed(1).replace('.', ',')}%**) dibandingkan **${prevLbl}** (${fmt(prevV)} ton).`,
                        )
                    }
                }
            }
        } else {
            bullets.push('Belum terdapat data distribusi pada periode dan filter yang dipilih.')
        }
        return withCtx({
            headline: `Evaluasi & Rekomendasi Distribusi ${scopeLabel || qYear}: Total penyaluran tercatat **${fmt(total)} ton**.`,
            metrics: [
                { label: 'Total Distribusi', value: `${fmt(total)} ton` },
                { label: 'Truk', value: `${fmt(truk)} ton` },
                { label: 'Kapal', value: `${fmt(kapal)} ton` },
                { label: 'Inbag / Curah', value: `${fmt(inbag)} / ${fmt(curah)}` },
            ],
            bullets,
            notes: scoredNotes,
            sources: [`Data Distribusi ${qYear}`],
            followUps: ['Saran lini 1?', 'Saran stok?', 'Proyeksi akhir tahun subsidi'],
        }, rows.length)
    }

    if (isDist) {
        const rows = distribusiData.filter((r) => {
            if (!period.matchesPeriod(r.PERIODE)) return false
            if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
            if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
            if (matchedSector && !matchesSelectedSector(r, false)) return false
            return true
        })
        if (!matchedSector || !matchedProduct) {
            const spMap = new Map<string, { secName: string; prodName: string; truk: number; kapal: number; inbag: number; curah: number }>()
            for (const r of rows) {
                const secId = txt(r.SEKTOR_ID) || 'LAINNYA'
                const secLabel = secId === 'LAINNYA' ? 'Lainnya' : sectorName(secId)
                const pid = txt(r.PRODUK_ID)
                const spKey = `${secId}|${pid}`
                const cur = spMap.get(spKey) || { secName: secLabel, prodName: productName(pid), truk: 0, kapal: 0, inbag: 0, curah: 0 }
                const v = num(r.TONASE)
                if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') cur.kapal += v
                else cur.truk += v
                if (txt(r.KEMASAN).toUpperCase() === 'CURAH') cur.curah += v
                else cur.inbag += v
                spMap.set(spKey, cur)
            }
            const secGroups = new Map<string, Array<{ secName: string; prodName: string; truk: number; kapal: number; inbag: number; curah: number }>>()
            for (const item of spMap.values()) {
                if (item.truk + item.kapal <= 0) continue
                const sLabel = toTitle(item.secName)
                const arr = secGroups.get(sLabel) || []
                arr.push(item)
                secGroups.set(sLabel, arr)
            }
            const sortedSecs = [...secGroups.entries()].sort(
                ([a], [b]) => sectorRankMid(a) - sectorRankMid(b) || a.localeCompare(b),
            )
            const bullets: string[] = []
            const sectorCards = sortedSecs.map(([secLabel, items]) => ({
                sector: secLabel,
                products: items
                    .sort((a, b) => b.truk + b.kapal - (a.truk + a.kapal))
                    .map((item) => {
                        const tot = item.truk + item.kapal
                        bullets.push(
                            `**${secLabel} — ${toTitle(item.prodName)}:** Total ${fmt(tot)} ton (Truk ${fmt(item.truk)} · Kapal ${fmt(item.kapal)} · Inbag ${fmt(item.inbag)} · Curah ${fmt(item.curah)}).`,
                        )
                        return {
                            name: toTitle(item.prodName),
                            metrics: [
                                { label: 'Total Distribusi', value: `${fmt(tot)} ton` },
                                { label: 'Truk / Kapal', value: `${fmt(item.truk)} / ${fmt(item.kapal)}` },
                                { label: 'Inbag', value: `${fmt(item.inbag)} ton` },
                                { label: 'Curah', value: `${fmt(item.curah)} ton` },
                            ],
                        }
                    }),
            }))
            return withCtx({
                headline: `Rincian Distribusi ${scopeLabel || qYear} per sektor & produk:`,
                sectorCards: sectorCards.length > 0 ? sectorCards : undefined,
                bullets: bullets.length > 0 ? bullets : ['Belum terdapat data distribusi pada filter ini.'],
                notes: scoredNotes,
                sources: [`Data Distribusi ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
                followUps: [
                    matchedRegion ? `Cek stok ${matchedRegion.name}` : 'Cek stok di bawah safety',
                    'Provinsi capaian terendah',
                ],
            }, rows.length)
        }


        let truk = 0
        let kapal = 0
        let inbag = 0
        let curah = 0
        for (const r of rows) {
            const v = num(r.TONASE)
            if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') kapal += v
            else truk += v
            if (txt(r.KEMASAN).toUpperCase() === 'CURAH') curah += v
            else inbag += v
        }
        const total = truk + kapal
        return withCtx({
            headline: `Total Distribusi ${scopeLabel || qYear} tercatat ${fmt(total)} ton.`,
            metrics: [
                { label: 'Total Distribusi', value: `${fmt(total)} ton` },
                { label: 'Truk / Kapal', value: `${fmt(truk)} / ${fmt(kapal)}` },
                { label: 'Inbag', value: `${fmt(inbag)} ton` },
                { label: 'Curah', value: `${fmt(curah)} ton` },
            ],
            notes: scoredNotes,
            sources: [`Data Distribusi ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
            followUps: [
                matchedRegion ? `Cek stok ${matchedRegion.name}` : 'Cek stok di bawah safety',
                'Provinsi capaian terendah',
            ],
        }, rows.length)
    }

    return null
}