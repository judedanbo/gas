import type { AuditorGeneralMessage } from '~/types'

type SupportedLocale = 'en' | 'ak'

interface DbAuditorGeneralMessage {
  id: number
  photo: string | null
  tenureStart?: string | null
  isActive: boolean
  createdAt: Date | string
  updatedAt: Date | string
}

interface AuditorGeneralMessageWithTranslations extends DbAuditorGeneralMessage {
  translations: Record<
    string,
    { name: string; title: string; excerpt: string; fullMessage: string }
  >
}

/**
 * Transform the serving Auditor-General singleton to public API format.
 * Falls back to English when the requested locale has no translation.
 * Returns null when the record is inactive (e.g. after the holder was moved to
 * the past list and before the successor is entered) or has no English
 * translation.
 */
export function transformAuditorGeneralMessage(
  message: AuditorGeneralMessageWithTranslations,
  locale: SupportedLocale = 'en'
): AuditorGeneralMessage | null {
  if (!message.isActive) return null

  const translation = message.translations[locale] || message.translations.en
  if (!translation) return null

  return {
    id: message.id,
    photo: message.photo || undefined,
    tenureStart: message.tenureStart || undefined,
    name: translation.name,
    title: translation.title,
    excerpt: translation.excerpt,
    fullMessage: translation.fullMessage
  }
}
