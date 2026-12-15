import type { DataRecord } from '../../api'
import { REGION_ALIASES } from '../constants'
import { editDistanceAtMostOne } from '../language/fuzzyMatch'
import { normalizeAiText } from '../language/normalize'
import type { EntityRef, ResolvedEntities, TokenizationResult } from '../types'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

/**
 * Mengenali seluruh entitas wilayah (multi-wilayah), produk (multi-produk), dan sektor dari pertanyaan.
 */
export function resolveEntities(
  lang: TokenizationResult,
  master: { regions: DataRecord[]; products: DataRecord[]; sectors: DataRecord[] },
): ResolvedEntities {
  const norm = lang.correctedTokens.join(' ')
  const tokens = lang.contentTokens

  // 1. Wilayah (urutkan dari nama terpanjang agar "Sumatera Selatan" menang sebelum match parsial)
  const matchedRegions: EntityRef[] = []
  let normForReg = ` ${norm} `
  const sortedRegions = [...master.regions].sort(
    (a, b) => normalizeAiText(txt(b.NAMA_WILAYAH)).length - normalizeAiText(txt(a.NAMA_WILAYAH)).length,
  )

  for (const r of sortedRegions) {
    const rId = txt(r.WILAYAH_ID)
    const rName = txt(r.NAMA_WILAYAH)
    const rLow = normalizeAiText(rName)
    if (!rLow || rLow === 'nasional' || rLow === 'all') continue

    let found = normForReg.includes(` ${rLow} `)
    if (found) {
      normForReg = normForReg.replace(` ${rLow} `, ' ')
    }

    if (!found) {
      for (const aliasList of Object.values(REGION_ALIASES)) {
        const regionMatchesAlias = aliasList.some((al) => rLow === al || ` ${rLow} `.includes(` ${al} `))
        const queryMatchesAlias = aliasList.some((al) => normForReg.includes(` ${al} `))
        if (regionMatchesAlias && queryMatchesAlias) {
          found = true
          for (const al of aliasList) normForReg = normForReg.replace(` ${al} `, ' ')
          break
        }
      }
    }

    if (!found) {
      const rWords = rLow.split(' ').filter((w) => w.length >= 4)
      if (rWords.length >= 2 && rWords.every((rw) => tokens.some((tk) => editDistanceAtMostOne(tk, rw)))) {
        found = true
      }
    }

    if (found && !matchedRegions.some((m) => m.id === rId)) {
      matchedRegions.push({ id: rId, name: rName })
    }
  }

  // 2. Produk (multi-produk)
  const matchedProducts: EntityRef[] = []
  let normForProd = ` ${norm} `
  const sortedProducts = [...master.products].sort(
    (a, b) => normalizeAiText(txt(b.NAMA_PRODUK)).length - normalizeAiText(txt(a.NAMA_PRODUK)).length,
  )

  for (const p of sortedProducts) {
    const pId = txt(p.PRODUK_ID)
    const pName = txt(p.NAMA_PRODUK)
    const pLow = normalizeAiText(pName)
    if (!pLow) continue

    const exactMatch = normForProd.includes(` ${pLow} `)
    const prodTokens = normForProd.trim().split(' ').filter(Boolean)
    const stripNya = (tk: string) => (tk.length > 4 && tk.endsWith('nya') ? tk.slice(0, -3) : tk)
    const singleWordTokenMatch =
      !pLow.includes(' ') &&
      prodTokens.some((rawTk) => {
        const tk = stripNya(rawTk)
        return (
          tk === pLow ||
          (tk.length >= 4 && editDistanceAtMostOne(tk, pLow)) ||
          (pLow === 'ammonia' && (tk === 'amonia' || tk === 'amoniak')) ||
          (pLow === 'amonia' && (tk === 'ammonia' || tk === 'amoniak'))
        )
      })

    if ((exactMatch || singleWordTokenMatch) && !matchedProducts.some((m) => m.id === pId)) {
      matchedProducts.push({ id: pId, name: pName })
      normForProd = normForProd.replace(` ${pLow} `, ' ')
    }
  }

  // 3. Sektor (abaikan penyebutan sektor yang dinegasikan, mis. "jangan sertakan Subsidi")
  let matchedSector: EntityRef | null = null
  let matchedSectors: EntityRef[] = []
  let isNonSubsidiGroup = false

  const normForSector = norm
    .replace(
      /\b(jangan\s+(?:sertakan|masukkan|ikutkan|tampilkan|pakai)|tanpa|kecuali|selain|bukan)\s+(?:sektor\s+)?(non\s+subsidi|nonsubsidi|subsidi|pso|ritel|retail|korporasi|ekspor)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()

  const mentionsRitel = /\b(ritel|retail)\b/.test(normForSector)
  const mentionsKorporasi = /\b(korporasi|ekspor)\b/.test(normForSector)
  const mentionsNonSubsidi = /\b(non\s+subsidi|nonsubsidi|komersil|komersial)\b/.test(normForSector)
  const mentionsSubsidi = /\b(subsidi|pso)\b/.test(normForSector.replace(/\b(non\s+subsidi|nonsubsidi)\b/g, ' '))

  if (mentionsNonSubsidi && !mentionsRitel && !mentionsKorporasi) {
    const nonSubRefs = master.sectors
      .filter((s) => {
        const nm = normalizeAiText(txt(s.NAMA_SEKTOR))
        return nm.includes('ritel') || nm.includes('retail') || nm.includes('korporasi') || (nm.includes('non') && nm.includes('subsidi'))
      })
      .map((s) => ({ id: txt(s.SEKTOR_ID), name: txt(s.NAMA_SEKTOR) }))
    matchedSector = { id: 'NON_SUBSIDI', name: 'Non Subsidi' }
    matchedSectors = nonSubRefs
    isNonSubsidiGroup = true
  } else {
    const sortedSectors = [...master.sectors].sort(
      (a, b) => normalizeAiText(txt(b.NAMA_SEKTOR)).length - normalizeAiText(txt(a.NAMA_SEKTOR)).length,
    )
    let bestPos = Infinity
    for (const s of sortedSectors) {
      const sId = txt(s.SEKTOR_ID)
      const sName = txt(s.NAMA_SEKTOR)
      const sLow = normalizeAiText(sName)
      if (!sLow) continue
      const pos = ` ${normForSector} `.indexOf(` ${sLow} `)
      if (pos >= 0 && pos < bestPos) {
        bestPos = pos
        matchedSector = { id: sId, name: sName }
        matchedSectors = [matchedSector]
      }
    }

    if (!matchedSector && mentionsRitel) {
      const found = master.sectors.find((s) => {
        const nm = normalizeAiText(txt(s.NAMA_SEKTOR))
        return nm.includes('ritel') || nm.includes('retail') || nm.includes('non')
      })
      if (found) {
        matchedSector = { id: txt(found.SEKTOR_ID), name: txt(found.NAMA_SEKTOR) }
        matchedSectors = [matchedSector]
      }
    } else if (!matchedSector && mentionsSubsidi && !mentionsNonSubsidi) {
      const found = master.sectors.find((s) => {
        const nm = normalizeAiText(txt(s.NAMA_SEKTOR))
        return nm.includes('subsidi') && !nm.includes('non')
      })
      if (found) {
        matchedSector = { id: txt(found.SEKTOR_ID), name: txt(found.NAMA_SEKTOR) }
        matchedSectors = [matchedSector]
      }
    } else if (!matchedSector && mentionsKorporasi) {
      const found = master.sectors.find((s) => normalizeAiText(txt(s.NAMA_SEKTOR)).includes('korporasi'))
      if (found) {
        matchedSector = { id: txt(found.SEKTOR_ID), name: txt(found.NAMA_SEKTOR) }
        matchedSectors = [matchedSector]
      }
    }
  }

  return {
    regions: matchedRegions,
    primaryRegion: matchedRegions[0] || null,
    products: matchedProducts,
    primaryProduct: matchedProducts[0] || null,
    sector: matchedSector,
    sectors: matchedSectors,
    isNonSubsidiGroup,
  }
}