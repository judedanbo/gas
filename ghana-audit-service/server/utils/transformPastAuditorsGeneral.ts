import type { PastAuditorGeneral } from '~/types'
import type { SupportedLocale } from './locale'

interface PastAGWithTranslations {
  id: number
  tenureStart: string
  tenureEnd: string
  photo: string | null
  translations: Record<string, { name: string; description: string | null }>
}

/**
 * Transform one past Auditor-General to the public API format. Each text field
 * falls back to English on its own, so an Akan entry with only a name still
 * shows the English description. Returns null without an English translation.
 */
export function transformPastAuditorGeneral(
  entry: PastAGWithTranslations,
  locale: SupportedLocale = 'en'
): PastAuditorGeneral | null {
  const en = entry.translations.en
  if (!en) return null

  const localized = entry.translations[locale]
  const description = localized?.description || en.description

  return {
    id: entry.id,
    name: localized?.name || en.name,
    tenureStart: entry.tenureStart,
    tenureEnd: entry.tenureEnd,
    photo: entry.photo || undefined,
    description: description || undefined
  }
}

export function transformPastAuditorsGeneral(
  entries: PastAGWithTranslations[],
  locale: SupportedLocale = 'en'
): PastAuditorGeneral[] {
  return entries
    .map((entry) => transformPastAuditorGeneral(entry, locale))
    .filter((entry): entry is PastAuditorGeneral => entry !== null)
}
