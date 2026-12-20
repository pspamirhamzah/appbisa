export interface StyleReplyInput {
    opener: string
    coreNumbers?: string[]
    story?: string
    conclusion: string
    suggestion: string
    sourceLine?: string
}

const FORBIDDEN_TERMS_RE = /\b(ocr|ekstrak|ekstraksi|server|gemini|llm|ai model)\b/gi

function cleanTone(text: string): string {
    return text
        .replace(FORBIDDEN_TERMS_RE, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
}

/**
 * Ubah jawaban mentah menjadi gaya asisten yang santai, jelas, ramah layar HP:
 * pembuka singkat + angka inti + cerita di balik angka + kesimpulan 1 kalimat + 1 saran tindak lanjut + sumber.
 */
export function formatAssistantStyle(input: StyleReplyInput): {
    headline: string
    bullets: string[]
} {
    const opener = cleanTone(input.opener)
    const conclusion = cleanTone(input.conclusion)
    const suggestion = cleanTone(input.suggestion)
    const bullets: string[] = []

    if (Array.isArray(input.coreNumbers)) {
        for (const line of input.coreNumbers) {
            const cleaned = cleanTone(line)
            if (cleaned) bullets.push(cleaned)
        }
    }

    if (input.story) {
        bullets.push(cleanTone(input.story))
    }

    if (conclusion) {
        bullets.push(`Kesimpulan: ${conclusion}`)
    }

    if (suggestion) {
        bullets.push(`Saran: ${suggestion}`)
    }

    if (input.sourceLine && input.sourceLine.trim()) {
        // Pertahankan baris sumber apa adanya (tanpa bold berlebih)
        bullets.push(input.sourceLine.trim())
    }

    return {
        headline: opener,
        bullets,
    }
}

/**
 * Rapikan balasan yang sudah ada agar tetap punya pembuka, kesimpulan, saran, dan sumber,
 * tanpa kata teknis terlarang.
 */
export function polishReplyTone(
    headline: string,
    bullets: string[],
    fallbackConclusion?: string,
    fallbackSuggestion?: string,
): { headline: string; bullets: string[] } {
    const cleanHead = cleanTone(headline)
    const sourceLines = bullets.filter((b) => /^\s*sumber\s*:/i.test(b))
    const bodyLines = bullets
        .filter((b) => !/^\s*sumber\s*:/i.test(b))
        .map(cleanTone)
        .filter(Boolean)

    const hasConclusion = bodyLines.some((b) => /^kesimpulan\s*:/i.test(b))
    const hasSuggestion = bodyLines.some((b) => /^saran\s*:/i.test(b))

    if (!hasConclusion && fallbackConclusion) {
        bodyLines.push(`Kesimpulan: ${cleanTone(fallbackConclusion)}`)
    }
    if (!hasSuggestion && fallbackSuggestion) {
        bodyLines.push(`Saran: ${cleanTone(fallbackSuggestion)}`)
    }

    return {
        headline: cleanHead,
        bullets: [...bodyLines, ...sourceLines],
    }
}