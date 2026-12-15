import { FILLER_WORDS, STOPWORDS } from '../constants'
import type { TokenizationResult } from '../types'
import { correctDomainTypos, editDistanceAtMostOne, NON_TYPO_COMMON_WORDS } from './fuzzyMatch'
import { normalizeInformalText } from './normalize'
import { expandSynonyms } from './synonyms'

/**
 * Memangkas akhiran posesif ringan (-nya, -ku, -mu) untuk pencocokan kata dasar,
 * sambil tetap mempertahankan token asli di correctedTokens.
 */
function stemPossessiveSuffix(token: string): string | null {
  if (token.length < 6) return null
  for (const suffix of ['nya', 'ku', 'mu']) {
    if (token.endsWith(suffix)) {
      const root = token.slice(0, -suffix.length)
      if (root.length >= 3) return root
    }
  }
  return null
}

/**
 * Memecah pertanyaan pengguna menjadi token bersih, token bermakna, koreksi typo, dan sinonim kanonis.
 */
export function tokenizeQuery(rawQuestion: string, extraVocabulary: string[] = []): TokenizationResult {
  const normalized = normalizeInformalText(rawQuestion)
  const rawTokens = normalized.split(' ').filter(Boolean)

  const { correctedTokens, corrections } = correctDomainTypos(rawTokens, extraVocabulary)
  const correctedText = correctedTokens.join(' ')

  const meaningfulTokens = correctedTokens.filter((w) => w && !STOPWORDS.has(w))
  const contentTokens = correctedTokens.filter((w) => w && !FILLER_WORDS.has(w))

  const stemmedRoots = meaningfulTokens
    .map(stemPossessiveSuffix)
    .filter((w): w is string => Boolean(w))

  const baseForSynonyms = [...new Set([...meaningfulTokens, ...stemmedRoots])]
  const baseTextForSynonyms = [correctedText, ...stemmedRoots].filter(Boolean).join(' ')

  const { canonicalText, canonicalTokens, synonymMatches } = expandSynonyms(baseTextForSynonyms, baseForSynonyms)

  const hasAny = (keywords: string[]) =>
    keywords.some((kw) => {
      const k = kw.trim().toLowerCase()
      if (!k) return false
      if (k.includes(' ')) {
        return ` ${correctedText} `.includes(` ${k} `) || ` ${canonicalText} `.includes(` ${k} `)
      }
      return (
        canonicalTokens.some(
          (tk) => tk === k || (!NON_TYPO_COMMON_WORDS.has(tk) && editDistanceAtMostOne(tk, k)),
        ) ||
        ` ${canonicalText} `.includes(` ${k} `)
      )
    })

  return {
    raw: rawQuestion,
    normalized,
    canonicalText,
    rawTokens,
    correctedTokens,
    meaningfulTokens,
    contentTokens,
    canonicalTokens,
    typoCorrections: corrections,
    synonymMatches,
    hasAny,
  }
}