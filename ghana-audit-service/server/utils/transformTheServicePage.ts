import type { AdminTheServicePage } from '~/types/admin'
import {
  defaultTheServiceContent,
  normaliseTheServiceContent,
  resolveTheServiceContent,
  type TheServiceContent,
  type TheServiceLocale
} from '../../utils/theServicePage'
import type { StoredPageContent } from './pageContentStore'

/** The language the public site asked for; page text exists in English and Akan. */
export function theServiceLocale(value: unknown): TheServiceLocale {
  return value === 'ak' ? 'ak' : 'en'
}

/** The saved language versions in their full shape; none when nothing is saved. */
function storedTranslations(stored: StoredPageContent) {
  const { en, ak } = stored.translations
  return {
    en: en == null ? null : normaliseTheServiceContent(en),
    ak: ak == null ? null : normaliseTheServiceContent(ak)
  }
}

/** The page as visitors read it in `locale` (GET /api/about/the-service). */
export function transformTheServicePage(
  stored: StoredPageContent,
  locale: TheServiceLocale = 'en'
): TheServiceContent {
  return resolveTheServiceContent(storedTranslations(stored), locale)
}

/**
 * The admin panel's view of the page: both languages as entered. Until the
 * first save the English is the built-in text, so the form starts from what
 * visitors currently read.
 */
export function transformAdminTheServicePage(stored: StoredPageContent): AdminTheServicePage {
  const { en, ak } = storedTranslations(stored)
  return {
    isDefault: !en,
    updatedAt: en && stored.updatedAt ? stored.updatedAt.toISOString() : null,
    translations: {
      en: en ?? defaultTheServiceContent(),
      ...(en && ak ? { ak } : {})
    }
  }
}
