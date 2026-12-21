import { useEffect, useMemo, useRef, useState } from 'react'
import { ListOrdered, Map as MapIcon, RotateCcw } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface HeatmapRegionRow {
    wilayahId: string
    namaWilayah: string
    alokasi: number
    realisasi: number
    stokAkhir: number | null
}

export interface HeatmapMarketRow {
    pasar: 'DALAM NEGERI' | 'EKSPOR'
    alokasi: number
    realisasi: number
}

interface IndonesiaHeatmapProps {
    isKorporasi: boolean
    sectorLabel: string
    productLabel: string
    year: string
    activeScope: string
    defaultScope: string
    regionRows: HeatmapRegionRow[]
    marketRows: HeatmapMarketRow[]
    onSelectScope: (value: string) => void
    isEditorial?: boolean
    colorMode?: 'light' | 'dark'
    loading?: boolean
}

type ProvinceFeature = GeoJSON.Feature<
    GeoJSON.Geometry,
    {
        PROVINSI?: string
        KODE_PROV?: string
        name?: string
        WADMPR?: string
        state?: string
        [key: string]: unknown
    }
>

type ProvinceCollection = GeoJSON.FeatureCollection<
    GeoJSON.Geometry,
    ProvinceFeature['properties']
>

const GEOJSON_URLS = [
    'https://cdn.jsdelivr.net/gh/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces@main/GeoJSON/indonesia-38-provinces.geojson',
    'https://raw.githubusercontent.com/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces/main/GeoJSON/indonesia-38-provinces.geojson',
]

const INDONESIA_BOUNDS: L.LatLngBoundsExpression = [
    [-11.05, 95.0],
    [5.95, 141.0],
]

const PALEMBANG_COORD: [number, number] = [-2.9761, 104.7754]
// Laut China Selatan (tengah Natuna) — pas terlihat utuh di desktop & HP tanpa kepotong atas
const EKSPOR_COORD: [number, number] = [3.65, 110.2]
const SEA_WAYPOINTS: [number, number][] = [
    PALEMBANG_COORD,
    [-2.15, 105.05],
    [-1.25, 105.6],
    [0.95, 106.75],
    [2.5, 108.4],
    EKSPOR_COORD,
]
const KORP_BOUNDS = L.latLngBounds([
    [-4.9, 102.0],
    [6.0, 114.2],
])

let cachedIndonesiaGeoJson: ProvinceCollection | null = null
let pendingGeoJsonPromise: Promise<ProvinceCollection> | null = null

async function loadIndonesiaGeoJson(): Promise<ProvinceCollection> {
    if (cachedIndonesiaGeoJson) return cachedIndonesiaGeoJson
    if (pendingGeoJsonPromise) return pendingGeoJsonPromise

    pendingGeoJsonPromise = (async () => {
        let lastErr: unknown = null
        for (const url of GEOJSON_URLS) {
            try {
                const res = await fetch(url, { cache: 'force-cache' })
                if (!res.ok) throw new Error(`HTTP ${res.status}`)
                const json = (await res.json()) as ProvinceCollection
                if (json?.type === 'FeatureCollection' && Array.isArray(json.features) && json.features.length > 0) {
                    cachedIndonesiaGeoJson = json
                    return json
                }
            } catch (err) {
                lastErr = err
            }
        }
        throw lastErr || new Error('Gagal memuat batas provinsi Indonesia.')
    })()

    try {
        return await pendingGeoJsonPromise
    } catch (err) {
        pendingGeoJsonPromise = null
        throw err
    }
}

const PROVINCE_ALIASES: Record<string, string[]> = {
    aceh: ['nanggroe aceh darussalam', 'nad', 'di aceh'],
    'sumatera utara': ['sumut', 'north sumatra'],
    'sumatera barat': ['sumbar', 'west sumatra'],
    'sumatera selatan': ['sumsel', 'south sumatra'],
    'kepulauan riau': ['kepri', 'kep riau'],
    'kepulauan bangka belitung': ['babel', 'bangka belitung'],
    'dki jakarta': ['jakarta', 'dki', 'daerah khusus ibukota jakarta'],
    'jakarta raya': ['dki jakarta', 'jakarta', 'dki'],
    'jawa barat': ['jabar', 'west java'],
    'jawa tengah': ['jateng', 'central java'],
    'di yogyakarta': ['yogyakarta', 'diy', 'jogja', 'daerah istimewa yogyakarta'],
    'daerah istimewa yogyakarta': ['di yogyakarta', 'yogyakarta', 'diy', 'jogja'],
    'jawa timur': ['jatim', 'east java'],
    'nusa tenggara barat': ['ntb'],
    'nusa tenggara timur': ['ntt'],
    'kalimantan barat': ['kalbar'],
    'kalimantan tengah': ['kalteng'],
    'kalimantan selatan': ['kalsel'],
    'kalimantan timur': ['kaltim'],
    'kalimantan utara': ['kaltara'],
    'sulawesi utara': ['sulut'],
    'sulawesi tengah': ['sulteng'],
    'sulawesi barat': ['sulbar'],
    'sulawesi selatan': ['sulsel'],
    'sulawesi tenggara': ['sultra'],
    'maluku utara': ['malut'],
    'papua barat': ['pabar'],
}

function normProv(name: string): string {
    return String(name || '')
        .toLowerCase()
        .replace(/\b(provinsi|prov\.?|daerah khusus ibukota|daerah istimewa)\b/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
}

function getFeatureProvinceName(feat?: ProvinceFeature | null): string {
    if (!feat?.properties) return ''
    return String(
        feat.properties.PROVINSI ||
        feat.properties.WADMPR ||
        feat.properties.name ||
        feat.properties.state ||
        '',
    ).trim()
}

function fmtTon(val: number): string {
    return `${Math.round(val).toLocaleString('id-ID')} ton`
}

function fmtPct(val: number): string {
    return `${val.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function escapeHtml(raw: string): string {
    return String(raw || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

type HeatmapPalette = {
    tier100: string
    tier80: string
    tier50: string
    tierLow: string
    empty: string
    border: string
    selectedBorder: string
    korpDn: string
    korpEk: string
    korpLand: string
}

function getThemePalette(isEditorial: boolean, isDark: boolean): HeatmapPalette {
    if (isEditorial) {
        return isDark
            ? {
                tier100: '#fafafa',
                tier80: '#a1a1aa',
                tier50: '#71717a',
                tierLow: '#52525b',
                empty: '#27272a',
                border: '#141416',
                selectedBorder: '#ffffff',
                korpDn: '#fafafa',
                korpEk: '#a1a1aa',
                korpLand: '#323238',
            }
            : {
                tier100: '#111111',
                tier80: '#404040',
                tier50: '#737373',
                tierLow: '#a3a3a3',
                empty: '#e5e5e5',
                border: '#fcfcfb',
                selectedBorder: '#000000',
                korpDn: '#111111',
                korpEk: '#52525b',
                korpLand: '#e2e2e0',
            }
    }
    if (isDark) {
        return {
            tier100: '#F2CE16',
            tier80: '#25A6D9',
            tier50: '#4b6b8f',
            tierLow: '#dc6f6f',
            empty: '#3f3f46',
            border: '#2a2a2a',
            selectedBorder: '#ffffff',
            korpDn: '#F2CE16',
            korpEk: '#25A6D9',
            korpLand: '#334155',
        }
    }
    return {
        tier100: '#204473',
        tier80: '#25A6D9',
        tier50: '#87cce6',
        tierLow: '#dc6f6f',
        empty: '#e2e8f0',
        border: '#ffffff',
        selectedBorder: '#0f172a',
        korpDn: '#204473',
        korpEk: '#25A6D9',
        korpLand: '#d7e5f0',
    }
}

function getHeatColor(pct: number, palette: HeatmapPalette): string {
    if (pct >= 100) return palette.tier100
    if (pct >= 80) return palette.tier80
    if (pct >= 50) return palette.tier50
    return palette.tierLow
}

function buildCurvedArc(
    start: [number, number],
    control: [number, number],
    end: [number, number],
    steps = 20,
): [number, number][] {
    const pts: [number, number][] = []
    for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const inv = 1 - t
        const lat = inv * inv * start[0] + 2 * inv * t * control[0] + t * t * end[0]
        const lng = inv * inv * start[1] + 2 * inv * t * control[1] + t * t * end[1]
        pts.push([lat, lng])
    }
    return pts
}

function buildPopupHtml(
    provName: string,
    dataRow: HeatmapRegionRow | undefined,
    sectorLabel: string,
    productLabel: string,
    year: string,
): string {
    if (!dataRow) {
        return (
            `<div style="font-family:inherit;font-size:12px;line-height:1.45;min-width:168px;">` +
            `<div style="font-weight:700;color:#0f172a;">${escapeHtml(provName)}</div>` +
            `<div style="margin-top:3px;color:#64748b;">Belum ada data untuk filter ini</div>` +
            `</div>`
        )
    }
    const targetLabel = sectorLabel.toLowerCase().includes('subsidi') ? 'Alokasi' : 'RKAP'
    const hasTarget = dataRow.alokasi > 0
    const pctText = hasTarget
        ? fmtPct((dataRow.realisasi / dataRow.alokasi) * 100)
        : `${targetLabel} belum ditetapkan`
    const stokText = dataRow.stokAkhir !== null ? fmtTon(dataRow.stokAkhir) : '—'

    return (
        `<div style="font-family:inherit;font-size:12px;line-height:1.5;min-width:190px;">` +
        `<div style="font-weight:700;color:#0f172a;">${escapeHtml(dataRow.namaWilayah)}</div>` +
        `<div style="font-size:10px;color:#64748b;margin-bottom:5px;">${escapeHtml(sectorLabel)} · ${escapeHtml(productLabel)} · ${escapeHtml(year)}</div>` +
        `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:#475569;">Realisasi</span><strong style="color:#0f172a;">${escapeHtml(pctText)}</strong></div>` +
        `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:#475569;">Stok Akhir</span><strong style="color:#0f172a;">${escapeHtml(stokText)}</strong></div>` +
        `</div>`
    )
}

function buildTooltipHtml(
    provName: string,
    dataRow: HeatmapRegionRow | undefined,
    sectorLabel: string,
): string {
    if (!dataRow) {
        return `<span style="font-size:11px;color:#475569;"><strong>${escapeHtml(provName)}</strong> · Belum ada data</span>`
    }
    const targetLabel = sectorLabel.toLowerCase().includes('subsidi') ? 'Alokasi' : 'RKAP'
    const pctText =
        dataRow.alokasi > 0
            ? fmtPct((dataRow.realisasi / dataRow.alokasi) * 100)
            : `${targetLabel} belum ditetapkan`
    return `<span style="font-size:11px;color:#0f172a;"><strong>${escapeHtml(dataRow.namaWilayah)}</strong> · ${escapeHtml(pctText)}</span>`
}

// Ikon Kapal Kargo Tampak Samping (solid, tegas — tidak mirip gembok)
function cargoShipSvg(color: string): string {
    return (
        `<svg width="18" height="18" viewBox="0 0 24 24" fill="${color}" xmlns="http://www.w3.org/2000/svg">` +
        `<rect x="6" y="7" width="4" height="3.2" rx="0.6" />` +
        `<rect x="11" y="7.8" width="3.6" height="2.4" rx="0.5" />` +
        `<rect x="15.2" y="5.5" width="2.2" height="4.7" rx="0.5" />` +
        `<path d="M2.5 12h19l-2.1 5.2a1.8 1.8 0 0 1-1.7 1.1H6.6a1.8 1.8 0 0 1-1.6-1L2.5 12Z" />` +
        `<path d="M2 20.6c1.5.9 3 .9 4.5 0s3-.9 4.5 0 3 .9 4.5 0 3-.9 4.5 0" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" />` +
        `</svg>`
    )
}

export default function IndonesiaHeatmap({
    isKorporasi,
    sectorLabel,
    productLabel,
    year,
    activeScope,
    defaultScope,
    regionRows,
    marketRows,
    onSelectScope,
    isEditorial = false,
    colorMode = 'light',
    loading = false,
}: IndonesiaHeatmapProps) {
    const isDark = colorMode === 'dark'
    const palette = useMemo(() => getThemePalette(isEditorial, isDark), [isEditorial, isDark])
    const paletteRef = useRef(palette)
    paletteRef.current = palette

    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<L.Map | null>(null)
    const geoLayerRef = useRef<L.GeoJSON | null>(null)
    const korpLayerRef = useRef<L.LayerGroup | null>(null)
    const layerByRegionIdRef = useRef<Map<string, L.Layer>>(new Map())

    const [geoReady, setGeoReady] = useState(Boolean(cachedIndonesiaGeoJson))
    const [geoVersion, setGeoVersion] = useState(0)
    const [geoError, setGeoError] = useState<string | null>(null)
    const [hasInteracted, setHasInteracted] = useState(false)
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
    )
    // State flip khusus mode HP: default false = tampilkan Peta, true = tampilkan Rincian Peringkat
    const [mobileShowDetail, setMobileShowDetail] = useState(false)

    useEffect(() => {
        const mq = window.matchMedia('(max-width: 1023px)')
        const onChange = () => setIsMobile(mq.matches)
        onChange()
        mq.addEventListener('change', onChange)
        return () => mq.removeEventListener('change', onChange)
    }, [])

    const onSelectRef = useRef(onSelectScope)
    onSelectRef.current = onSelectScope

    const rowLookup = useMemo(() => {
        const byNorm = new Map<string, HeatmapRegionRow>()
        for (const r of regionRows) {
            byNorm.set(normProv(r.namaWilayah), r)
        }
        return byNorm
    }, [regionRows])

    const matchRow = useMemo(() => {
        return (feat: ProvinceFeature): HeatmapRegionRow | undefined => {
            const rawName = getFeatureProvinceName(feat)
            if (!rawName) return undefined
            const baseNorm = normProv(rawName)
            const direct = rowLookup.get(baseNorm)
            if (direct) return direct
            const aliases = PROVINCE_ALIASES[rawName.toLowerCase()] || PROVINCE_ALIASES[baseNorm] || []
            for (const alias of aliases) {
                const hit = rowLookup.get(normProv(alias))
                if (hit) return hit
            }
            return undefined
        }
    }, [rowLookup])

    const rowRef = useRef(matchRow)
    rowRef.current = matchRow

    const stateRef = useRef({
        isKorporasi,
        activeScope,
        defaultScope,
        sectorLabel,
        productLabel,
        year,
        isMobile,
    })
    stateRef.current = { isKorporasi, activeScope, defaultScope, sectorLabel, productLabel, year, isMobile }

    const rankedRegions = useMemo(() => {
        return [...regionRows]
            .filter((r) => r.alokasi > 0 || r.realisasi > 0)
            .map((r) => ({
                ...r,
                pct: r.alokasi > 0 ? (r.realisasi / r.alokasi) * 100 : null,
            }))
            .sort((a, b) => {
                if (a.pct === null && b.pct === null) return b.realisasi - a.realisasi
                if (a.pct === null) return 1
                if (b.pct === null) return -1
                return b.pct - a.pct
            })
    }, [regionRows])

    const isFilteredScope = activeScope !== defaultScope

    // Helper: posisi & zoom default seragam di semua sektor (mengikuti framing Korporasi)
    const fitIdealBounds = (map: L.Map, animate: boolean) => {
        const st = stateRef.current
        map.fitBounds(KORP_BOUNDS, {
            paddingTopLeft: [20, 44],
            paddingBottomRight: [20, 20],
            maxZoom: st.isMobile ? 6.2 : 6.6,
            animate,
        })
    }

    // 1. Inisialisasi kanvas peta Leaflet murni SEKALI saja
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return

        const map = L.map(containerRef.current, {
            center: [-2.55, 118.0],
            zoom: 5,
            zoomSnap: 0.1,
            zoomDelta: 0.5,
            minZoom: 3.8,
            maxZoom: 8.5,
            maxBounds: INDONESIA_BOUNDS,
            maxBoundsViscosity: 0.9,
            zoomControl: false,
            scrollWheelZoom: false,
            doubleClickZoom: true,
            attributionControl: false,
            worldCopyJump: false,
        })

        const korpLayer = L.layerGroup().addTo(map)
        map.fitBounds(INDONESIA_BOUNDS, { padding: [4, 4], animate: false })

        const handleUserMove = () => {
            setHasInteracted(true)
        }
        const handleResize = () => {
            map.invalidateSize()
            if (stateRef.current.activeScope === stateRef.current.defaultScope) {
                fitIdealBounds(map, false)
            }
        }
        map.on('dragend', handleUserMove)
        map.on('dblclick', handleUserMove)
        map.on('resize', handleResize)

        mapRef.current = map
        korpLayerRef.current = korpLayer

        let cancelled = false
        loadIndonesiaGeoJson()
            .then((geojson) => {
                if (cancelled || !mapRef.current) return

                const geoLayer = L.geoJSON(geojson, {
                    style: () => ({
                        fillColor: paletteRef.current.empty,
                        fillOpacity: 0.45,
                        color: paletteRef.current.border,
                        weight: 1.1,
                        opacity: 1,
                    }),
                    onEachFeature: (feature, layer) => {
                        const feat = feature as ProvinceFeature
                        layer.on('click', () => {
                            const st = stateRef.current
                            if (st.isKorporasi) return
                            const dataRow = rowRef.current(feat)
                            if (!dataRow) {
                                layer.openPopup()
                                return
                            }
                            onSelectRef.current(dataRow.wilayahId)
                            layer.openPopup()
                        })
                        layer.on('mouseover', () => {
                            const st = stateRef.current
                            if (st.isKorporasi) return
                            const dataRow = rowRef.current(feat)
                            const pathLayer = layer as L.Path
                            if (!dataRow) {
                                pathLayer.setStyle({ fillOpacity: 0.6, weight: 1.4 })
                                return
                            }
                            pathLayer.setStyle({ weight: 2.4, color: paletteRef.current.selectedBorder, fillOpacity: 0.95 })
                            if ('bringToFront' in pathLayer && typeof pathLayer.bringToFront === 'function') {
                                pathLayer.bringToFront()
                            }
                        })
                        layer.on('mouseout', () => {
                            const st = stateRef.current
                            if (st.isKorporasi) return
                            const dataRow = rowRef.current(feat)
                            const pathLayer = layer as L.Path
                            if (!dataRow) {
                                pathLayer.setStyle({
                                    fillColor: paletteRef.current.empty,
                                    fillOpacity: 0.42,
                                    color: paletteRef.current.border,
                                    weight: 1,
                                    opacity: 1,
                                })
                                return
                            }
                            const isSelected = st.activeScope === dataRow.wilayahId
                            const hasSelection = st.activeScope !== st.defaultScope
                            const pct = dataRow.alokasi > 0 ? (dataRow.realisasi / dataRow.alokasi) * 100 : -1
                            pathLayer.setStyle({
                                fillColor: pct >= 0 ? getHeatColor(pct, paletteRef.current) : '#94a3b8',
                                fillOpacity: isSelected ? 1 : hasSelection ? 0.48 : 0.86,
                                color: isSelected ? paletteRef.current.selectedBorder : paletteRef.current.border,
                                weight: isSelected ? 2.2 : hasSelection ? 1 : 1.1,
                                opacity: 1,
                            })
                        })
                    },
                }).addTo(mapRef.current)

                geoLayerRef.current = geoLayer
                setGeoError(null)
                setGeoReady(true)
                setGeoVersion((v) => v + 1)
            })
            .catch(() => {
                if (!cancelled) {
                    setGeoError('Batas provinsi Indonesia gagal dimuat. Periksa koneksi jaringan.')
                }
            })

        return () => {
            cancelled = true
            map.off('dragend', handleUserMove)
            map.off('dblclick', handleUserMove)
            map.off('resize', handleResize)
            map.remove()
            mapRef.current = null
            geoLayerRef.current = null
            korpLayerRef.current = null
            layerByRegionIdRef.current.clear()
        }
    }, [])

    // 2. Perbarui warna, tooltip, popup, kapal kargo Korporasi & auto-bounds mode HP
    useEffect(() => {
        const map = mapRef.current
        const geoLayer = geoLayerRef.current
        const korpLayer = korpLayerRef.current
        if (!map || !geoLayer || !korpLayer) return

        korpLayer.clearLayers()
        layerByRegionIdRef.current.clear()

        geoLayer.eachLayer((layer) => {
            const pathLayer = layer as L.Polygon
            const feat = pathLayer.feature as ProvinceFeature
            const provName = getFeatureProvinceName(feat)
            if (!provName) return

            if (isKorporasi) {
                pathLayer.setStyle({
                    fillColor: palette.korpLand,
                    fillOpacity: 0.68,
                    color: palette.border,
                    weight: 0.9,
                    opacity: 0.95,
                })
                pathLayer.unbindPopup()
                pathLayer.unbindTooltip()
                return
            }

            const dataRow = matchRow(feat)
            if (!dataRow) {
                pathLayer.setStyle({
                    fillColor: palette.empty,
                    fillOpacity: 0.42,
                    color: palette.border,
                    weight: 1,
                    opacity: 1,
                })
                pathLayer.bindPopup(buildPopupHtml(provName, undefined, sectorLabel, productLabel, year))
                pathLayer.bindTooltip(buildTooltipHtml(provName, undefined, sectorLabel), {
                    sticky: true,
                    direction: 'top',
                    opacity: 0.96,
                })
                return
            }

            layerByRegionIdRef.current.set(dataRow.wilayahId, pathLayer)
            const isSelected = activeScope === dataRow.wilayahId
            const hasTarget = dataRow.alokasi > 0
            const pct = hasTarget ? (dataRow.realisasi / dataRow.alokasi) * 100 : -1
            const fillColor = hasTarget ? getHeatColor(pct, palette) : '#94a3b8'

            pathLayer.setStyle({
                fillColor,
                fillOpacity: isSelected ? 1 : isFilteredScope ? 0.48 : 0.86,
                color: isSelected ? palette.selectedBorder : palette.border,
                weight: isSelected ? 2.2 : isFilteredScope ? 1 : 1.1,
                opacity: 1,
            })

            if (isSelected && 'bringToFront' in pathLayer && typeof pathLayer.bringToFront === 'function') {
                pathLayer.bringToFront()
            }

            pathLayer.bindPopup(buildPopupHtml(provName, dataRow, sectorLabel, productLabel, year))
            pathLayer.bindTooltip(buildTooltipHtml(provName, dataRow, sectorLabel), {
                sticky: true,
                direction: 'top',
                opacity: 0.96,
            })
        })

        // Mode Khusus Korporasi: Animated Flow Hub + Jalur Laut + Kapal Kargo Tampak Samping + Titik Ekspor Opsi B
        if (isKorporasi) {
            const dn = marketRows.find((m) => m.pasar === 'DALAM NEGERI')
            const ek = marketRows.find((m) => m.pasar === 'EKSPOR')
            const isDnSelected = activeScope === 'DALAM NEGERI'
            const isEkSelected = activeScope === 'EKSPOR'
            const dnHasData = Boolean(dn && (dn.alokasi > 0 || dn.realisasi > 0))
            const ekHasData = Boolean(ek && (ek.alokasi > 0 || ek.realisasi > 0))
            const dnColor = dnHasData ? palette.korpDn : '#94a3b8'
            const ekColor = ekHasData ? palette.korpEk : '#94a3b8'
            const dnPctText = dn && dn.alokasi > 0 ? ` · ${fmtPct((dn.realisasi / dn.alokasi) * 100)}` : ''
            const ekPctText = ek && ek.alokasi > 0 ? ` · ${fmtPct((ek.realisasi / ek.alokasi) * 100)}` : ''

            korpLayer.addLayer(
                L.marker(PALEMBANG_COORD, {
                    interactive: false,
                    icon: L.divIcon({
                        className: 'appbisa-hub-pulse-wrap',
                        html: `<span class="appbisa-hub-pulse" style="--pulse-color:${dnColor};"></span>`,
                        iconSize: [44, 44],
                        iconAnchor: [22, 22],
                    }),
                }),
            )

            const arcPts: [number, number][] = SEA_WAYPOINTS.flatMap((pt, idx) => {
                if (idx === SEA_WAYPOINTS.length - 1) return [pt]
                const next = SEA_WAYPOINTS[idx + 1]
                const mid: [number, number] = [(pt[0] + next[0]) / 2, (pt[1] + next[1]) / 2]
                return buildCurvedArc(pt, mid, next, 6).slice(0, -1)
            })
            arcPts.push(EKSPOR_COORD)

            L.polyline(arcPts, {
                color: ekColor,
                weight: isEkSelected ? 9 : 6,
                opacity: 0.16,
                interactive: false,
            }).addTo(korpLayer)

            const ekLine = L.polyline(arcPts, {
                color: ekColor,
                weight: isEkSelected ? 3.5 : 2.6,
                dashArray: '7 7',
                opacity: ekHasData ? 0.96 : 0.6,
                className: ekHasData ? 'appbisa-flow-arc' : '',
            }).addTo(korpLayer)

            // Ikon kapal kargo tampak samping di tengah perairan Laut Natuna
            korpLayer.addLayer(
                L.marker([0.95, 106.75], {
                    interactive: false,
                    icon: L.divIcon({
                        className: 'appbisa-ship-icon',
                        html:
                            `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:999px;background:${isDark ? 'rgba(24,24,27,0.94)' : 'rgba(255,255,255,0.97)'};border:1.5px solid ${ekColor};box-shadow:0 3px 10px rgba(15,23,42,0.14);">` +
                            cargoShipSvg(ekColor) +
                            `</div>`,
                        iconSize: [30, 30],
                        iconAnchor: [15, 15],
                    }),
                }),
            )

            const dnMarker = L.circleMarker(PALEMBANG_COORD, {
                radius: isDnSelected ? 12 : 10,
                fillColor: dnColor,
                color: isDnSelected ? palette.selectedBorder : '#ffffff',
                weight: isDnSelected ? 3 : 2.5,
                fillOpacity: 1,
            }).addTo(korpLayer)

            const dnPopupHtml =
                `<div style="font-family:inherit;font-size:12px;line-height:1.5;min-width:195px;">` +
                `<div style="font-weight:700;color:#0f172a;">Dalam Negeri · Palembang</div>` +
                `<div style="font-size:10px;color:#64748b;margin-bottom:5px;">Korporasi · ${escapeHtml(productLabel)} · ${escapeHtml(year)}</div>` +
                (dnHasData && dn
                    ? `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:#475569;">RKAP / Penjualan</span><strong>${escapeHtml(fmtTon(dn.alokasi))}</strong></div>` +
                    `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:#475569;">Realisasi</span><strong>${escapeHtml(fmtTon(dn.realisasi))}</strong></div>`
                    : `<div style="color:#64748b;">Belum ada data untuk filter ini</div>`) +
                `</div>`

            dnMarker.bindPopup(dnPopupHtml)
            dnMarker.on('click', () => {
                onSelectRef.current('DALAM NEGERI')
                dnMarker.openPopup()
            })

            const dnBadge = L.marker([PALEMBANG_COORD[0] - 1.55, PALEMBANG_COORD[1]], {
                icon: L.divIcon({
                    className: 'appbisa-korp-badge',
                    html:
                        `<div style="display:inline-flex;align-items:center;gap:6px;background:${isDark ? 'rgba(24,24,27,0.92)' : 'rgba(255,255,255,0.95)'};backdrop-filter:blur(6px);padding:4px 10px;border-radius:999px;border:1.5px solid ${isDnSelected ? dnColor : 'rgba(148,163,184,0.35)'};box-shadow:0 4px 14px rgba(15,23,42,0.10);white-space:nowrap;cursor:pointer;transform:translate(-50%,-10%);">` +
                        `<span style="width:7px;height:7px;border-radius:999px;background:${dnColor};flex-shrink:0;"></span>` +
                        `<span style="font-size:10px;font-weight:700;color:${isDark ? '#f4f4f5' : '#0f172a'};">DN</span>` +
                        `<span style="font-size:10px;font-weight:600;color:${isDark ? '#a1a1aa' : '#475569'};">${dnHasData && dn ? escapeHtml(fmtTon(dn.realisasi) + dnPctText) : 'Kosong'}</span>` +
                        `</div>`,
                    iconSize: [0, 0],
                }),
            }).addTo(korpLayer)
            dnBadge.on('click', () => {
                onSelectRef.current('DALAM NEGERI')
                dnMarker.openPopup()
            })

            const ekMarker = L.circleMarker(EKSPOR_COORD, {
                radius: isEkSelected ? 12 : 9.5,
                fillColor: ekColor,
                color: isEkSelected ? palette.selectedBorder : '#ffffff',
                weight: isEkSelected ? 3 : 2.5,
                fillOpacity: 1,
            }).addTo(korpLayer)

            const ekPopupHtml =
                `<div style="font-family:inherit;font-size:12px;line-height:1.5;min-width:195px;">` +
                `<div style="font-weight:700;color:#0f172a;">Ekspor</div>` +
                `<div style="font-size:10px;color:#64748b;margin-bottom:5px;">Korporasi · ${escapeHtml(productLabel)} · ${escapeHtml(year)}</div>` +
                (ekHasData && ek
                    ? `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:#475569;">RKAP / Penjualan</span><strong>${escapeHtml(fmtTon(ek.alokasi))}</strong></div>` +
                    `<div style="display:flex;justify-content:space-between;gap:14px;"><span style="color:#475569;">Realisasi</span><strong>${escapeHtml(fmtTon(ek.realisasi))}</strong></div>`
                    : `<div style="color:#64748b;">Belum ada data untuk filter ini</div>`) +
                `</div>`

            ekMarker.bindPopup(ekPopupHtml)
            ekLine.bindPopup(ekPopupHtml)
            const onEkClick = () => {
                onSelectRef.current('EKSPOR')
                ekMarker.openPopup()
            }
            ekMarker.on('click', onEkClick)
            ekLine.on('click', onEkClick)

            const ekBadge = L.marker([EKSPOR_COORD[0], EKSPOR_COORD[1]], {
                icon: L.divIcon({
                    className: 'appbisa-korp-badge',
                    html:
                        `<div style="display:inline-flex;align-items:center;gap:6px;background:${isDark ? 'rgba(24,24,27,0.92)' : 'rgba(255,255,255,0.95)'};backdrop-filter:blur(6px);padding:4px 10px;border-radius:999px;border:1.5px solid ${isEkSelected ? ekColor : 'rgba(148,163,184,0.35)'};box-shadow:0 4px 14px rgba(15,23,42,0.10);white-space:nowrap;cursor:pointer;transform:translate(-50%,-115%);">` +
                        `<span style="width:7px;height:7px;border-radius:999px;background:${ekColor};flex-shrink:0;"></span>` +
                        `<span style="font-size:10px;font-weight:700;color:${isDark ? '#f4f4f5' : '#0f172a'};">Ekspor</span>` +
                        `<span style="font-size:10px;font-weight:600;color:${isDark ? '#a1a1aa' : '#475569'};">${ekHasData && ek ? escapeHtml(fmtTon(ek.realisasi) + ekPctText) : 'Kosong'}</span>` +
                        `</div>`,
                    iconSize: [0, 0],
                }),
            }).addTo(korpLayer)
            ekBadge.on('click', onEkClick)
        }
    }, [geoReady, geoVersion, isKorporasi, matchRow, marketRows, activeScope, sectorLabel, productLabel, year, palette, isDark])

    // 3. Sinkronisasi 2 arah zoom + fokus otomatis data aktif di mode HP
    useEffect(() => {
        const map = mapRef.current
        if (!map || !geoReady) return
        if (isKorporasi || activeScope === defaultScope) {
            fitIdealBounds(map, true)
            return
        }
        const targetLayer = layerByRegionIdRef.current.get(activeScope)
        if (targetLayer && 'getBounds' in targetLayer && typeof (targetLayer as L.Polygon).getBounds === 'function') {
            const bounds = (targetLayer as L.Polygon).getBounds()
            map.fitBounds(bounds, { padding: [36, 36], maxZoom: 7, animate: true })
        }
    }, [activeScope, defaultScope, isKorporasi, geoReady, isMobile, regionRows])

    // Segarkan ukuran peta saat flip balik di mode HP
    useEffect(() => {
        if (!isMobile || mobileShowDetail || !mapRef.current) return
        const timer = window.setTimeout(() => {
            const map = mapRef.current
            if (!map) return
            map.invalidateSize()
            if (activeScope === defaultScope) {
                fitIdealBounds(map, false)
            }
        }, 260)
        return () => window.clearTimeout(timer)
    }, [mobileShowDetail, isMobile, activeScope, defaultScope])

    const handleReset = () => {
        setHasInteracted(false)
        onSelectScope(defaultScope)
        if (mapRef.current) {
            fitIdealBounds(mapRef.current, true)
        }
    }

    const renderPanelContent = () => (
        <>
            <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700">
                    {isKorporasi ? 'Ringkasan Pasar' : 'Peringkat Wilayah'}
                </h3>
                {isFilteredScope && (
                    <button
                        type="button"
                        onClick={handleReset}
                        className="text-[10px] font-semibold text-[#204473] hover:underline"
                    >
                        Lihat semua
                    </button>
                )}
            </div>

            {isKorporasi ? (() => {
                const dnRow = marketRows.find((m) => m.pasar === 'DALAM NEGERI')
                const ekRow = marketRows.find((m) => m.pasar === 'EKSPOR')
                const dnReal = dnRow?.realisasi || 0
                const ekReal = ekRow?.realisasi || 0
                const totalReal = dnReal + ekReal
                const dnShare = totalReal > 0 ? (dnReal / totalReal) * 100 : 0
                const ekShare = totalReal > 0 ? (ekReal / totalReal) * 100 : 0
                return (
                    <div className="flex flex-1 flex-col overflow-y-auto overscroll-contain pr-0.5">
                        {totalReal > 0 && (
                            <div className="border-b border-slate-100 pb-3">
                                <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold text-slate-500">
                                    <span>Porsi DN {Math.round(dnShare)}%</span>
                                    <span>Ekspor {Math.round(ekShare)}%</span>
                                </div>
                                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div className="h-full transition-all duration-300" style={{ width: `${dnShare}%`, backgroundColor: palette.korpDn }} />
                                    <div className="h-full transition-all duration-300" style={{ width: `${ekShare}%`, backgroundColor: palette.korpEk }} />
                                </div>
                            </div>
                        )}
                        <div className="divide-y divide-slate-100">
                            {(['DALAM NEGERI', 'EKSPOR'] as const).map((mkt) => {
                                const row = mkt === 'DALAM NEGERI' ? dnRow : ekRow
                                const hasData = Boolean(row && (row.alokasi > 0 || row.realisasi > 0))
                                const pct = row && row.alokasi > 0 ? (row.realisasi / row.alokasi) * 100 : null
                                const selected = activeScope === mkt
                                const accent = mkt === 'DALAM NEGERI' ? palette.korpDn : palette.korpEk
                                return (
                                    <button
                                        key={mkt}
                                        type="button"
                                        onClick={() => onSelectScope(mkt)}
                                        className={`w-full border-l-2 py-3 pr-1.5 text-left transition ${selected
                                            ? 'border-l-[#204473] bg-slate-50/90 pl-2.5'
                                            : 'border-l-transparent pl-1.5 hover:bg-slate-50/60'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="flex items-center gap-2">
                                                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: hasData ? accent : '#94a3b8' }} />
                                                <span className="text-xs font-bold text-slate-800">
                                                    {mkt === 'DALAM NEGERI' ? 'Dalam Negeri' : 'Ekspor'}
                                                </span>
                                            </span>
                                            {pct !== null && (
                                                <span className="text-[11px] font-bold tabular-nums text-slate-900">{fmtPct(pct)}</span>
                                            )}
                                        </div>
                                        {hasData && row ? (
                                            <div className="mt-2 space-y-1.5 text-[11px]">
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        className="h-full rounded-full transition-all duration-300"
                                                        style={{
                                                            width: `${pct !== null ? Math.min(Math.max(pct, 4), 100) : 0}%`,
                                                            backgroundColor: accent,
                                                        }}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between text-slate-500">
                                                    <span>RKAP / Penjualan</span>
                                                    <span className="font-semibold tabular-nums text-slate-700">{fmtTon(row.alokasi)}</span>
                                                </div>
                                                <div className="flex items-center justify-between text-slate-500">
                                                    <span>Realisasi</span>
                                                    <span className="font-bold tabular-nums text-slate-900">{fmtTon(row.realisasi)}</span>
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="mt-1.5 text-[11px] text-slate-400">Belum ada data untuk filter ini</p>
                                        )}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                )
            })() : rankedRegions.length === 0 ? (
                <div className="flex flex-1 items-center justify-center border border-dashed border-slate-200 bg-slate-50/40 p-4 text-center text-xs text-slate-400 rounded-lg">
                    Belum ada data wilayah untuk filter ini
                </div>
            ) : (
                <div className="flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain pr-1">
                    {rankedRegions.map((r) => {
                        const selected = activeScope === r.wilayahId
                        const barColor = r.pct !== null ? getHeatColor(r.pct, palette) : '#94a3b8'
                        return (
                            <button
                                key={r.wilayahId}
                                type="button"
                                onClick={() => onSelectScope(r.wilayahId)}
                                className={`w-full border-l-2 py-2.5 pr-1.5 text-left transition ${selected
                                    ? 'border-l-[#204473] bg-slate-50/90 pl-2.5'
                                    : 'border-l-transparent pl-1.5 hover:bg-slate-50/60'
                                    }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: barColor }} />
                                        <span className="truncate text-[11.5px] font-semibold text-slate-700">{r.namaWilayah}</span>
                                    </span>
                                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-slate-900">
                                        {r.pct !== null ? fmtPct(r.pct) : '—'}
                                    </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                        className="h-full rounded-full transition-all duration-300"
                                        style={{
                                            width: `${r.pct !== null ? Math.min(Math.max(r.pct, 4), 100) : 0}%`,
                                            backgroundColor: barColor,
                                        }}
                                    />
                                </div>
                            </button>
                        )
                    })}
                </div>
            )}
        </>
    )

    return (
        <section
            className={`mb-4 rounded-2xl border p-3 shadow-sm sm:p-4 ${isEditorial ? 'border-black/[0.07] bg-[#fcfcfb]' : 'border-slate-200/90 bg-white'
                }`}
        >
            <style>{`
        @keyframes appbisaHubPulse {
          0% { transform: scale(0.45); opacity: 0.7; }
          70% { transform: scale(1.15); opacity: 0; }
          100% { transform: scale(1.15); opacity: 0; }
        }
        @keyframes appbisaFlowDash {
          from { stroke-dashoffset: 28; }
          to { stroke-dashoffset: 0; }
        }
        .appbisa-hub-pulse {
          display: block;
          width: 44px;
          height: 44px;
          border-radius: 9999px;
          background: var(--pulse-color, #204473);
          opacity: 0.35;
          animation: appbisaHubPulse 2.4s ease-out infinite;
          pointer-events: none;
        }
        .appbisa-flow-arc {
          animation: appbisaFlowDash 1.4s linear infinite;
        }
        .appbisa-heatmap-wrap .leaflet-interactive:focus {
          outline: none;
        }
        .appbisa-heatmap-wrap .leaflet-interactive:focus-visible {
          outline: 1.5px dashed rgba(32, 68, 115, 0.55);
          outline-offset: 2px;
        }
      `}</style>

            {/* Header + Legend Pill + Tombol Flip Khusus HP */}
            <div className="mb-2.5 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-nowrap items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-bold text-slate-800">
                            {isKorporasi ? 'Peta Sebaran Pasar Korporasi' : 'Peta Realisasi per Provinsi'}
                        </h2>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                            {sectorLabel} · {productLabel || 'Produk'} · {year}
                            {isKorporasi
                                ? ' — Jalur laut Palembang ke Ekspor'
                                : ` — ${rankedRegions.length} wilayah aktif`}
                        </p>
                    </div>

                    {/* Toggle Flip Khusus Mode HP (selalu sejajar sebaris, tidak turun) */}
                    <button
                        type="button"
                        onClick={() => setMobileShowDetail((v) => !v)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#204473]/25 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-[#204473] transition hover:bg-sky-50/70 active:scale-95 lg:hidden"
                    >
                        {mobileShowDetail ? <MapIcon size={13} /> : <ListOrdered size={13} />}
                        <span>{mobileShowDetail ? 'Peta' : 'Rincian'}</span>
                    </button>
                </div>

                {/* Baris Legend Polos (tanpa kapsul) + Tombol Reset berlabel di semua mode */}
                <div
                    className={`flex w-full flex-nowrap items-center justify-between gap-2 lg:w-auto lg:justify-end ${mobileShowDetail ? 'hidden lg:flex' : ''
                        }`}
                >
                    <div className="inline-flex min-w-0 flex-nowrap items-center gap-2.5 overflow-x-auto py-1 text-[10.5px] font-medium text-slate-600 sm:gap-3 sm:text-[11px]">
                        {isKorporasi ? (
                            <>
                                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.korpDn }} />
                                    Dalam Negeri
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.korpEk }} />
                                    Ekspor
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-1.5">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.tier100 }} />
                                    ≥100%
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-1.5">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.tier80 }} />
                                    80–99%
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-1.5">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.tier50 }} />
                                    50–79%
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-1.5">
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.tierLow }} />
                                    &lt;50%
                                </span>
                            </>
                        )}
                    </div>

                </div>
            </div>

            {/* Konten Utama: HP (Flip Kartu h-[280px]) | Desktop (Side-by-Side h-[310px]) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Sisi Peta */}
                <div
                    className={`appbisa-heatmap-wrap relative isolate z-0 h-[280px] w-full overflow-hidden rounded-xl bg-transparent transition-all duration-300 lg:col-span-8 lg:h-[310px] xl:col-span-9 ${mobileShowDetail ? 'hidden lg:block' : 'block'
                        }`}
                >
                    <div ref={containerRef} className="z-0 h-full w-full" style={{ background: 'transparent' }} />

                    {(hasInteracted || isFilteredScope) && (
                        <button
                            type="button"
                            onClick={handleReset}
                            title="Reset tampilan peta"
                            aria-label="Reset tampilan peta"
                            className="absolute bottom-2.5 left-2.5 z-[401] inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#204473] shadow-sm backdrop-blur-xs transition hover:bg-white active:scale-95"
                        >
                            <RotateCcw size={12} />
                            <span>Reset</span>
                        </button>
                    )}

                    {(loading || !geoReady) && !geoError && (
                        <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center bg-white/60 text-xs font-medium text-slate-500 backdrop-blur-[1px]">
                            {!geoReady ? 'Memuat peta Indonesia...' : 'Memperbarui data...'}
                        </div>
                    )}
                    {geoError && (
                        <div className="absolute inset-0 z-[400] flex items-center justify-center bg-white/90 px-4 text-center text-xs font-medium text-rose-600">
                            {geoError}
                        </div>
                    )}
                </div>

                {/* Sisi Panel Peringkat / Ringkasan Pasar (Daftar datar bergaris tipis, tanpa kotak bertumpuk) */}
                <aside
                    className={`h-[280px] flex-col pt-1 transition-all duration-300 lg:col-span-4 lg:flex lg:h-[310px] lg:border-l lg:border-slate-100 lg:pl-4 lg:pt-0 xl:col-span-3 ${mobileShowDetail ? 'flex' : 'hidden lg:flex'
                        }`}
                >
                    {renderPanelContent()}
                </aside>
            </div>
        </section>
    )
}