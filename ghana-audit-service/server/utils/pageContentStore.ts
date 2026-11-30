/**
 * Admin-edited page text (the `page_content` table): one JSON document per
 * page and language, read here as stored — each page gives it its shape (see
 * utils/theServicePage.ts).
 *
 * The public site asks for a page's text on every render and client-side
 * visit, so public reads are answered from a short per-process cache. A change
 * made in the admin panel is immediate on the pod that handled it and reaches
 * the others within PAGE_CONTENT_CACHE_TTL_MS.
 */
import { and, eq } from 'drizzle-orm'
import { getDatabase, schema } from '../database'

export const PAGE_CONTENT_CACHE_TTL_MS = 30_000

export type PageContentLocale = 'en' | 'ak'

/** A page's text as stored: nothing at all until an admin first saves it. */
export interface StoredPageContent {
  /** The stored JSON per language; a language without a row is absent. */
  translations: Partial<Record<PageContentLocale, unknown>>
  /** When the page was last saved, or null when nothing is stored. */
  updatedAt: Date | null
}

/** A page's text straight from the database. */
export async function loadPageContent(pageKey: string): Promise<StoredPageContent> {
  const rows = await getDatabase()
    .select()
    .from(schema.pageContent)
    .where(eq(schema.pageContent.pageKey, pageKey))

  const stored: StoredPageContent = { translations: {}, updatedAt: null }
  for (const row of rows) {
    stored.translations[row.locale] = row.content
    const updatedAt = row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt)
    if (!stored.updatedAt || updatedAt > stored.updatedAt) stored.updatedAt = updatedAt
  }
  return stored
}

// ── Cached public lookups ────────────────────────────────────────────────

const cache = new Map<string, { value: StoredPageContent; expires: number }>()
const pending = new Map<string, Promise<StoredPageContent>>()
// Bumped by every admin write, so a load that started before it isn't cached.
let generation = 0

export function invalidatePageContentCache() {
  generation++
  cache.clear()
  pending.clear()
}

/**
 * A page's text for the public site.
 *
 * Throws when the database can't be read and nothing is cached yet, so a
 * cached page never stores the built-in text in place of the saved one.
 */
export async function getPageContent(pageKey: string): Promise<StoredPageContent> {
  const cached = cache.get(pageKey)
  if (cached && cached.expires > Date.now()) return cached.value
  const inFlight = pending.get(pageKey)
  if (inFlight) return inFlight

  const started = generation
  const load = (async () => {
    try {
      const value = await loadPageContent(pageKey)
      // Only keep the answer if nothing invalidated the cache meanwhile.
      if (generation === started) {
        cache.set(pageKey, { value, expires: Date.now() + PAGE_CONTENT_CACHE_TTL_MS })
      }
      return value
    } catch (error) {
      // Keep serving the last good copy rather than failing every visit.
      const last = cache.get(pageKey)
      if (last) return last.value
      throw error
    } finally {
      if (generation === started) pending.delete(pageKey)
    }
  })()
  pending.set(pageKey, load)
  return load
}

// ── Admin writes ─────────────────────────────────────────────────────────

/**
 * Replace a page's text: English is always written, Akan is written when
 * given and removed when not.
 */
export async function savePageContent(
  pageKey: string,
  translations: { en: unknown; ak?: unknown },
  userId: number | null
): Promise<void> {
  await getDatabase().transaction(async (tx) => {
    for (const locale of ['en', 'ak'] as const) {
      const content = translations[locale]
      if (content == null) {
        await tx
          .delete(schema.pageContent)
          .where(
            and(eq(schema.pageContent.pageKey, pageKey), eq(schema.pageContent.locale, locale))
          )
        continue
      }
      await tx
        .insert(schema.pageContent)
        .values({ pageKey, locale, content, updatedBy: userId })
        .onDuplicateKeyUpdate({ set: { content, updatedBy: userId } })
    }
  })
  invalidatePageContentCache()
}

/** Forget a page's saved text, so it shows its built-in text again. */
export async function resetPageContent(pageKey: string): Promise<void> {
  await getDatabase().delete(schema.pageContent).where(eq(schema.pageContent.pageKey, pageKey))
  invalidatePageContentCache()
}
