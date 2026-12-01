/**
 * Offices (offices + office_translations), managed at /admin/offices.
 *
 * The **head office** — the first live office of type "head-office" by
 * display order, then id — is the organisation's public contact: its phone
 * numbers, emails, addresses and working hours are the "Get In Touch" section
 * of /contact and the contact block in the footer of every page
 * (GET /api/site-contact → useSiteContact()).
 *
 * The footer is on every page, so that lookup is answered from a short
 * per-process cache. A change made in the admin panel is immediate on the pod
 * that handled it and reaches the others within HEAD_OFFICE_CACHE_TTL_MS.
 */
import { and, asc, eq, isNull } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import type { Office as OfficeRow, OfficeTranslation } from '../database/schema'
import { cleanEntries, HEAD_OFFICE_TYPE_SLUG } from '../../utils/officeContact'
import { decimalToNumber } from './decimal'

export const HEAD_OFFICE_CACHE_TTL_MS = 30_000

export type OfficeLocale = 'en' | 'ak'

/** One language version of an office, as stored. */
export interface OfficeText {
  name: string
  address: string
  postalAddress: string | null
  workingHours: string | null
  workingHoursNote: string | null
}

export type OfficeTranslations = Partial<Record<OfficeLocale, OfficeText>>

/** An office with its language versions, as stored. */
export interface StoredOffice extends OfficeRow {
  translations: OfficeTranslations
}

/**
 * The office's phone numbers. An office saved before the list existed (or by
 * something that only writes the single `phone` column) has no list yet and
 * shows that one number; an empty list means "none", deliberately.
 */
export function officePhones(office: Pick<OfficeRow, 'phones' | 'phone'>): string[] {
  if (Array.isArray(office.phones)) return cleanEntries(office.phones)
  return cleanEntries([office.phone])
}

/** The office's email addresses; same fallback as officePhones(). */
export function officeEmails(office: Pick<OfficeRow, 'emails' | 'email'>): string[] {
  if (Array.isArray(office.emails)) return cleanEntries(office.emails)
  return cleanEntries([office.email])
}

export function toOfficeText(row: OfficeTranslation): OfficeText {
  return {
    name: row.name,
    address: row.address,
    postalAddress: row.postalAddress,
    workingHours: row.workingHours,
    workingHoursNote: row.workingHoursNote
  }
}

/** Translation rows grouped by office, then language. */
export function groupOfficeTranslations(
  rows: OfficeTranslation[]
): Map<number, OfficeTranslations> {
  const byOffice = new Map<number, OfficeTranslations>()
  for (const row of rows) {
    const entry = byOffice.get(row.officeId) ?? {}
    entry[row.locale] = toOfficeText(row)
    byOffice.set(row.officeId, entry)
  }
  return byOffice
}

/** An office as the admin API returns it (see AdminOffice in types/admin.ts). */
export function toAdminOffice(office: OfficeRow, translations: OfficeTranslations) {
  return {
    ...office,
    phones: officePhones(office),
    emails: officeEmails(office),
    latitude: decimalToNumber(office.latitude),
    longitude: decimalToNumber(office.longitude),
    translations
  }
}

// ── The head office ──────────────────────────────────────────────────────

/** Id of the office the public site takes its contact details from, if any. */
export async function findHeadOfficeId(): Promise<number | null> {
  const [row] = await getDatabase()
    .select({ id: schema.offices.id })
    .from(schema.offices)
    .innerJoin(schema.officeTypes, eq(schema.officeTypes.id, schema.offices.typeId))
    .where(
      and(eq(schema.officeTypes.slug, HEAD_OFFICE_TYPE_SLUG), isNull(schema.offices.deletedAt))
    )
    .orderBy(asc(schema.offices.displayOrder), asc(schema.offices.id))
    .limit(1)
  return row?.id ?? null
}

/** The head office straight from the database, or null when there is none. */
export async function loadHeadOffice(): Promise<StoredOffice | null> {
  const id = await findHeadOfficeId()
  return id === null ? null : loadOffice(id)
}

let headOfficeCache: { value: StoredOffice | null; expires: number } | null = null
let headOfficePending: Promise<StoredOffice | null> | null = null
// Bumped by every admin write, so a load that started before it isn't cached.
let generation = 0

/** Call after any change to an office (which one is the head office can change). */
export function invalidateHeadOfficeCache() {
  generation++
  headOfficeCache = null
  headOfficePending = null
}

/**
 * The head office, cached per process for HEAD_OFFICE_CACHE_TTL_MS.
 *
 * Throws when the database can't be read and nothing is cached yet, so the
 * caller can tell "no head office" (null) from "couldn't find out".
 */
export async function getHeadOffice(): Promise<StoredOffice | null> {
  // `nuxt build` prerenders a few pages and has no database. They take the
  // built-in details and are refreshed in the browser
  // (plugins/site-contact.client.ts).
  if (import.meta.prerender) return null

  const now = Date.now()
  if (headOfficeCache && headOfficeCache.expires > now) return headOfficeCache.value
  if (headOfficePending) return headOfficePending

  const started = generation
  headOfficePending = (async () => {
    try {
      const office = await loadHeadOffice()
      // Only keep the answer if nothing invalidated the cache meanwhile.
      if (generation === started) {
        headOfficeCache = { value: office, expires: Date.now() + HEAD_OFFICE_CACHE_TTL_MS }
      }
      return office
    } catch (error) {
      // Keep serving the last good answer rather than failing every page.
      if (headOfficeCache) return headOfficeCache.value
      throw error
    } finally {
      if (generation === started) headOfficePending = null
    }
  })()
  return headOfficePending
}

// ── Admin writes ─────────────────────────────────────────────────────────

type Transaction = Parameters<Parameters<ReturnType<typeof getDatabase>['transaction']>[0]>[0]

/** The contact part of an office save, as validated by officeSchema. */
export interface OfficeContactInput {
  phones?: string[]
  emails?: string[]
  digitalAddress?: string | null
}

type OfficeTextInput = {
  name?: string
  address?: string | null
  postalAddress?: string | null
  workingHours?: string | null
  workingHoursNote?: string | null
}

/**
 * The contact columns for a save. A field the request leaves out keeps what
 * is stored (a form loaded before the field existed must not clear it); the
 * single-value `phone` / `email` columns follow the first entry of each list.
 */
export function officeContactValues(input: OfficeContactInput, existing?: OfficeRow) {
  const phones = input.phones ? cleanEntries(input.phones) : existing ? officePhones(existing) : []
  const emails = input.emails ? cleanEntries(input.emails) : existing ? officeEmails(existing) : []
  const digitalAddress =
    input.digitalAddress === undefined
      ? (existing?.digitalAddress ?? null)
      : input.digitalAddress?.trim() || null

  return { phones, emails, phone: phones[0] ?? null, email: emails[0] ?? null, digitalAddress }
}

/** Multi-line text as stored: Unix line ends, no surrounding blank space. */
function storedText(value: string | null | undefined): string {
  return (value ?? '').replace(/\r\n?/g, '\n').trim()
}

/**
 * Replace an office's language versions. English is always written — a field
 * the request leaves out keeps what is stored. Akan is written when given
 * (anything it leaves empty shows the English) and removed when not.
 */
export async function writeOfficeTranslations(
  tx: Transaction,
  officeId: number,
  translations: { en: OfficeTextInput & { name: string }; ak?: OfficeTextInput },
  existing: OfficeTranslations = {}
): Promise<void> {
  const orNull = (value: string | null | undefined) => storedText(value) || null

  const en = translations.en
  const stored = existing.en
  const english = {
    officeId,
    locale: 'en' as const,
    name: en.name,
    address: en.address === undefined ? (stored?.address ?? '') : storedText(en.address),
    postalAddress:
      en.postalAddress === undefined ? (stored?.postalAddress ?? null) : orNull(en.postalAddress),
    workingHours:
      en.workingHours === undefined ? (stored?.workingHours ?? null) : orNull(en.workingHours),
    workingHoursNote:
      en.workingHoursNote === undefined
        ? (stored?.workingHoursNote ?? null)
        : orNull(en.workingHoursNote)
  }
  await tx
    .insert(schema.officeTranslations)
    .values(english)
    .onDuplicateKeyUpdate({ set: { ...english } })

  const ak = translations.ak
  if (!ak) {
    await tx
      .delete(schema.officeTranslations)
      .where(
        and(
          eq(schema.officeTranslations.officeId, officeId),
          eq(schema.officeTranslations.locale, 'ak')
        )
      )
    return
  }
  const akan = {
    officeId,
    locale: 'ak' as const,
    name: ak.name?.trim() ?? '',
    address: storedText(ak.address),
    postalAddress: orNull(ak.postalAddress),
    workingHours: orNull(ak.workingHours),
    workingHoursNote: orNull(ak.workingHoursNote)
  }
  await tx
    .insert(schema.officeTranslations)
    .values(akan)
    .onDuplicateKeyUpdate({ set: { ...akan } })
}

/** An office with its language versions, re-read after a write. */
export async function loadOffice(id: number): Promise<StoredOffice | null> {
  const db = getDatabase()
  const [office] = await db.select().from(schema.offices).where(eq(schema.offices.id, id)).limit(1)
  if (!office) return null
  const translations = await db
    .select()
    .from(schema.officeTranslations)
    .where(eq(schema.officeTranslations.officeId, id))
  return { ...office, translations: groupOfficeTranslations(translations).get(id) ?? {} }
}
