import { saveAiChatLog } from '../api'
import type { LocalAiAuditEntry, LocalAiMessage, LocalAiReply } from './index'
import { formatReplyForWhatsApp } from '../localAi'

export function isVoiceSupported(): boolean {
    if (typeof window === 'undefined') return false
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}


export function startVoiceRecognition(handlers: {
    onTranscript: (text: string, isFinal: boolean) => void
    onEnd: () => void
    onError: (msg: string) => void
}): (() => void) | null {
    if (typeof window === 'undefined') return null
    const w = window as unknown as {
        SpeechRecognition?: new () => {
            lang: string
            interimResults: boolean
            maxAlternatives: number
            onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
            onerror: ((ev: { error?: string }) => void) | null
            onend: (() => void) | null
            start: () => void
            stop: () => void
        }
        webkitSpeechRecognition?: new () => {
            lang: string
            interimResults: boolean
            maxAlternatives: number
            onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
            onerror: ((ev: { error?: string }) => void) | null
            onend: (() => void) | null
            start: () => void
            stop: () => void
        }
    }
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Ctor) {
        handlers.onError('Browser ini belum mendukung input suara.')
        return null
    }
    const rec = new Ctor()
    rec.lang = 'id-ID'
    rec.interimResults = true
    rec.maxAlternatives = 1


    rec.onresult = (ev) => {
        let text = ''
        let isFinal = false
        for (let i = 0; i < ev.results.length; i++) {
            const res = ev.results[i]
            if (res && res[0]) text += res[0].transcript
            if (res?.isFinal) isFinal = true
        }
        handlers.onTranscript(text.trim(), isFinal)
    }


    rec.onerror = (ev) => {
        const code = ev?.error || ''
        if (code === 'not-allowed' || code === 'service-not-allowed') {
            handlers.onError('Izin mikrofon ditolak oleh browser.')
        } else if (code !== 'aborted' && code !== 'no-speech') {
            handlers.onError('Gagal menangkap suara, coba lagi.')
        }
    }


    rec.onend = () => {
        handlers.onEnd()
    }


    try {
        rec.start()
    } catch {
        handlers.onError('Mikrofon sedang sibuk, coba lagi.')
        return null
    }
    return () => {
        try {
            rec.stop()
        } catch {
            // ignore
        }
    }
}


export function formatChatLogAsText(
    messages: LocalAiMessage[],
    meta?: { page?: string; activeYear?: string },
): string {
    const exportedAt = new Date().toISOString()
    const lines: string[] = [
        '=== APP BISA INTELLIGENCE — LOG PERCAKAPAN ===',
        `Diekspor : ${exportedAt}`,
        ...(meta?.page ? [`Halaman  : ${meta.page}`] : []),
        ...(meta?.activeYear ? [`Tahun    : ${meta.activeYear}`] : []),
        `Jumlah   : ${messages.length} pesan`,
        '==============================================',
        '',
    ]


    messages.forEach((msg, idx) => {
        const timeStr = msg.timestamp ? ` [${msg.timestamp}]` : ''
        if (msg.role === 'user') {
            lines.push(`[#${idx + 1}] USER${timeStr}:`)
            lines.push(msg.text)
            lines.push('')
            return
        }
        lines.push(`[#${idx + 1}] APP BISA INTELLIGENCE${timeStr}:`)
        if (msg.reply) {
            lines.push(formatReplyForWhatsApp(msg.reply))
            if (msg.reply.debug) {
                const d = msg.reply.debug
                const parts = [
                    `intent=${d.intent}`,
                    d.isRanking ? `ranking=${d.isLowest ? 'terendah' : 'tertinggi'}` : '',
                    `tahun=${d.year}`,
                    d.monthLabel ? `bulan=${d.monthLabel}` : '',
                    d.matchedSector ? `sektor=${d.matchedSector}` : '',
                    d.matchedProducts?.length ? `produk=${d.matchedProducts.join(',')}` : '',
                    d.matchedRegions?.length ? `wilayah=${d.matchedRegions.join(',')}` : '',
                ].filter(Boolean)
                lines.push(`[Debug: ${parts.join(' | ')}]`)
            }
        } else {
            lines.push(msg.text)
        }
        lines.push('')
        lines.push('----------------------------------------------')
        lines.push('')
    })


    return lines.join('\n')
}


export function formatChatLogAsJson(
    messages: LocalAiMessage[],
    meta?: { page?: string; activeYear?: string },
): string {
    const payload = {
        app: 'BISAin Aja · Asisten',
        exportedAt: new Date().toISOString(),
        page: meta?.page ?? null,
        activeYear: meta?.activeYear ?? null,
        totalMessages: messages.length,
        messages: messages.map((m, idx) => ({
            index: idx + 1,
            id: m.id,
            role: m.role,
            timestamp: m.timestamp ?? null,
            text: m.text,
            formattedReply: m.reply ? formatReplyForWhatsApp(m.reply) : undefined,
            reply: m.reply
                ? {
                    headline: m.reply.headline,
                    metrics: m.reply.metrics,
                    sectorCards: m.reply.sectorCards,
                    bullets: m.reply.bullets,
                    notes: m.reply.notes,
                    sources: m.reply.sources,
                    followUps: m.reply.followUps,
                    resolvedContext: m.reply.resolvedContext,
                    debug: m.reply.debug,
                }
                : undefined,
        })),
    }
    return JSON.stringify(payload, null, 2)
}


export function downloadChatLog(
    messages: LocalAiMessage[],
    format: 'txt' | 'json',
    meta?: { page?: string; activeYear?: string },
): void {
    if (messages.length === 0 || typeof window === 'undefined') return
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const content =
        format === 'json' ? formatChatLogAsJson(messages, meta) : formatChatLogAsText(messages, meta)
    const mime = format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `appbisa-ai-log-${stamp}.${format}`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
}


const AI_AUDIT_STORAGE_KEY = 'appbisa_ai_chat_audit_log_v1'


export function getChatAuditLog(): LocalAiAuditEntry[] {
    if (typeof window === 'undefined') return []
    try {
        const raw = localStorage.getItem(AI_AUDIT_STORAGE_KEY)
        const parsed = raw ? JSON.parse(raw) : []
        return Array.isArray(parsed) ? (parsed as LocalAiAuditEntry[]) : []
    } catch {
        return []
    }
}


export function appendChatAuditEntry(
    entry: Omit<LocalAiAuditEntry, 'id' | 'timestamp'>,
): string {
    const newId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    if (typeof window === 'undefined') return newId
    try {
        const existing = getChatAuditLog()
        const next: LocalAiAuditEntry = {
            id: newId,
            timestamp: new Date().toISOString(),
            ...entry,
        }
        const merged = [...existing, next].slice(-500)
        localStorage.setItem(AI_AUDIT_STORAGE_KEY, JSON.stringify(merged))
    } catch {
        // ignore storage quota errors
    }

    void saveAiChatLog({
        page: entry.page,
        active_year: entry.activeYear,
        question: entry.question,
        reply: entry.reply,
    }).catch(() => { })
    return newId
}

export function updateChatAuditFeedback(auditId: string, feedback?: 'up' | 'down'): void {
    if (typeof window === 'undefined' || !auditId) return
    try {
        const existing = getChatAuditLog()
        const next = existing.map((item) =>
            item.id === auditId ? { ...item, feedback } : item,
        )
        localStorage.setItem(AI_AUDIT_STORAGE_KEY, JSON.stringify(next))
    } catch {
        // ignore
    }
}


export function clearChatAuditLog(): void {
    if (typeof window === 'undefined') return
    try {
        localStorage.removeItem(AI_AUDIT_STORAGE_KEY)
    } catch {
        // ignore
    }
}


export interface DeduplicatedAuditGroup {
    normalizedQuestion: string
    question: string
    count: number
    firstSeen: string
    lastSeen: string
    users: string[]
    pages: string[]
    activeYears: string[]
    formattedReply: string
    reply: LocalAiReply
}


export function deduplicateAndSortAuditLogs(entries: LocalAiAuditEntry[]): DeduplicatedAuditGroup[] {
    const groups = new Map<string, DeduplicatedAuditGroup>()
    const questionTotalCount = new Map<string, number>()


    for (const entry of entries) {
        const normQ = entry.question.trim().toLowerCase().replace(/\s+/g, ' ')
        const formatted = formatReplyForWhatsApp(entry.reply)
        const replyKey = `${entry.reply.headline}||${entry.reply.debug?.intent || ''}||${entry.reply.debug?.year || ''}||${formatted}`
        const compositeKey = `${normQ}||${replyKey}`


        questionTotalCount.set(normQ, (questionTotalCount.get(normQ) || 0) + 1)


        const existing = groups.get(compositeKey)
        if (!existing) {
            groups.set(compositeKey, {
                normalizedQuestion: normQ,
                question: entry.question.trim(),
                count: 1,
                firstSeen: entry.timestamp,
                lastSeen: entry.timestamp,
                users: entry.username ? [entry.username] : [],
                pages: entry.page ? [entry.page] : [],
                activeYears: entry.activeYear ? [entry.activeYear] : [],
                formattedReply: formatted,
                reply: entry.reply,
            })
        } else {
            existing.count += 1
            if (entry.timestamp < existing.firstSeen) existing.firstSeen = entry.timestamp
            if (entry.timestamp > existing.lastSeen) existing.lastSeen = entry.timestamp
            if (entry.username && !existing.users.includes(entry.username)) existing.users.push(entry.username)
            if (entry.page && !existing.pages.includes(entry.page)) existing.pages.push(entry.page)
            if (entry.activeYear && !existing.activeYears.includes(entry.activeYear)) existing.activeYears.push(entry.activeYear)
        }
    }


    return [...groups.values()].sort((a, b) => {
        const totA = questionTotalCount.get(a.normalizedQuestion) || a.count
        const totB = questionTotalCount.get(b.normalizedQuestion) || b.count
        if (totB !== totA) return totB - totA
        const qCmp = a.normalizedQuestion.localeCompare(b.normalizedQuestion)
        if (qCmp !== 0) return qCmp
        if (b.count !== a.count) return b.count - a.count
        return b.lastSeen.localeCompare(a.lastSeen)
    })
}


export function formatAuditLogAsText(entries: LocalAiAuditEntry[]): string {
    const exportedAt = new Date().toISOString()
    const grouped = deduplicateAndSortAuditLogs(entries)
    const lines: string[] = [
        '=== APP BISA INTELLIGENCE — AUDIT LOG PERCAKAPAN (TERDEDUPLIKASI) ===',
        `Diekspor          : ${exportedAt}`,
        `Total Percakapan  : ${entries.length} kali`,
        `Pola Unik         : ${grouped.length} pasang tanya-jawab`,
        '=====================================================================',
        '',
    ]
    grouped.forEach((g, idx) => {
        lines.push(
            `[#${idx + 1}] Ditanyakan ${g.count}x | User: ${g.users.join(', ') || '-'} | Halaman: ${g.pages.join(', ') || '-'}${g.activeYears.length ? ` | Tahun: ${g.activeYears.join(', ')}` : ''} | Terakhir: ${g.lastSeen}`,
        )
        lines.push(`PERTANYAAN: ${g.question}`)
        lines.push('JAWABAN:')
        lines.push(g.formattedReply)
        if (g.reply.debug) {
            const d = g.reply.debug
            const parts = [
                `intent=${d.intent}`,
                d.isRanking ? `ranking=${d.isLowest ? 'terendah' : 'tertinggi'}` : '',
                `tahun=${d.year}`,
                d.monthLabel ? `bulan=${d.monthLabel}` : '',
                d.matchedSector ? `sektor=${d.matchedSector}` : '',
                d.matchedProducts?.length ? `produk=${d.matchedProducts.join(',')}` : '',
                d.matchedRegions?.length ? `wilayah=${d.matchedRegions.join(',')}` : '',
            ].filter(Boolean)
            lines.push(`[Debug: ${parts.join(' | ')}]`)
        }
        lines.push('')
        lines.push('---------------------------------------------------------------------')
        lines.push('')
    })
    return lines.join('\n')
}


export function formatAuditLogAsJson(entries: LocalAiAuditEntry[]): string {
    const grouped = deduplicateAndSortAuditLogs(entries)
    return JSON.stringify(
        {
            app: 'BISAin Aja · Asisten',
            type: 'chat_audit_log_deduplicated',
            exportedAt: new Date().toISOString(),
            totalRawEntries: entries.length,
            totalUniqueGroups: grouped.length,
            entries: grouped.map((g, idx) => ({
                index: idx + 1,
                count: g.count,
                firstSeen: g.firstSeen,
                lastSeen: g.lastSeen,
                users: g.users,
                pages: g.pages,
                activeYears: g.activeYears,
                question: g.question,
                formattedReply: g.formattedReply,
                reply: g.reply,
            })),
        },
        null,
        2,
    )
}


export function downloadChatAuditLog(format: 'txt' | 'json', externalEntries?: LocalAiAuditEntry[]): void {
    const entries = externalEntries ?? getChatAuditLog()
    if (entries.length === 0 || typeof window === 'undefined') return
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const content = format === 'json' ? formatAuditLogAsJson(entries) : formatAuditLogAsText(entries)
    const mime = format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `appbisa-ai-audit-log-${stamp}.${format}`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
}