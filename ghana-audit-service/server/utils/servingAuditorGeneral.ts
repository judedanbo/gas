/**
 * The serving Auditor-General — the `auditor_general_message` singleton — and
 * the handover that moves its holder to the Past Auditors-General list when
 * they leave office.
 */
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import { insertPastAuditorGeneral, type PastAGWrite } from './pastAuditorsGeneral'

type TranslationFields = { name: string; title: string; excerpt: string; fullMessage: string }

export type ServingAuditorGeneral = typeof schema.auditorGeneralMessage.$inferSelect & {
  translations: Record<string, TranslationFields & { id: number }>
}

export interface HandoverInput {
  tenureStart: string
  tenureEnd: string
  description?: string | null
  hideManagementProfile: boolean
}

export interface HandoverOutcome {
  pastAuditorGeneralId: number
  /** management_team rows (role auditor-general) that were switched off. */
  hiddenProfileIds: number[]
}

/** Thrown when the record was switched off before the handover could claim it. */
export class NoServingAuditorGeneralError extends Error {
  constructor() {
    super('There is no serving Auditor-General to move')
    this.name = 'NoServingAuditorGeneralError'
  }
}

/** The singleton with its translations, or null before it has been seeded. */
export async function fetchServingAuditorGeneral(): Promise<ServingAuditorGeneral | null> {
  const db = getDatabase()

  const [record] = await db
    .select()
    .from(schema.auditorGeneralMessage)
    .orderBy(schema.auditorGeneralMessage.id)
    .limit(1)

  if (!record) return null

  const translations = await db
    .select()
    .from(schema.auditorGeneralMessageTranslations)
    .where(eq(schema.auditorGeneralMessageTranslations.messageId, record.id))

  const translationsMap: ServingAuditorGeneral['translations'] = {}
  for (const t of translations) {
    translationsMap[t.locale] = {
      id: t.id,
      name: t.name,
      title: t.title,
      excerpt: t.excerpt,
      fullMessage: t.fullMessage
    }
  }

  return { ...record, translations: translationsMap }
}

/**
 * The Past Auditors-General entry for the holder leaving office: their stored
 * name and photo with the years and description the admin confirmed. The Akan
 * name is carried over only when it differs from the English one (the public
 * list falls back to English anyway).
 */
export function pastEntryFromServing(
  serving: Pick<ServingAuditorGeneral, 'photo'> & {
    translations: Record<string, { name: string }>
  },
  input: Pick<HandoverInput, 'tenureStart' | 'tenureEnd' | 'description'>
): PastAGWrite {
  const en = serving.translations.en
  const ak = serving.translations.ak

  return {
    tenureStart: input.tenureStart,
    tenureEnd: input.tenureEnd,
    photo: serving.photo,
    translations: {
      en: { name: en.name, description: input.description },
      ...(ak && ak.name !== en.name ? { ak: { name: ak.name } } : {})
    }
  }
}

/**
 * Move the serving Auditor-General to the past list, in one transaction:
 *
 *  1. switch the singleton off, so the home page section, the
 *     /about/auditor-general message and the "Current Auditor-General" card
 *     stop presenting them as the holder — and clear its start year, which now
 *     belongs to the past entry;
 *  2. add the past entry;
 *  3. optionally switch off the Auditor-General profile(s) in the management
 *     team.
 *
 * Step 1 is a conditional update, so two simultaneous requests cannot both
 * succeed and list the same person twice: the second finds the record already
 * off and throws NoServingAuditorGeneralError. Nothing is deleted — the record
 * keeps the former holder's text as the starting point for the successor's.
 */
export async function moveServingAuditorGeneralToPast(
  serving: ServingAuditorGeneral,
  input: HandoverInput
): Promise<HandoverOutcome> {
  return getDatabase().transaction(async (tx) => {
    const [claimed] = await tx
      .update(schema.auditorGeneralMessage)
      .set({ isActive: false, tenureStart: null })
      .where(
        and(
          eq(schema.auditorGeneralMessage.id, serving.id),
          eq(schema.auditorGeneralMessage.isActive, true)
        )
      )
    if (claimed.affectedRows !== 1) throw new NoServingAuditorGeneralError()

    const pastAuditorGeneralId = await insertPastAuditorGeneral(
      tx,
      pastEntryFromServing(serving, input)
    )

    let hiddenProfileIds: number[] = []
    if (input.hideManagementProfile) {
      const profiles = await tx
        .select({ id: schema.managementTeam.id })
        .from(schema.managementTeam)
        .where(
          and(
            eq(schema.managementTeam.role, 'auditor-general'),
            eq(schema.managementTeam.isActive, true),
            isNull(schema.managementTeam.deletedAt)
          )
        )
      hiddenProfileIds = profiles.map((profile) => profile.id)

      if (hiddenProfileIds.length > 0) {
        await tx
          .update(schema.managementTeam)
          .set({ isActive: false })
          .where(inArray(schema.managementTeam.id, hiddenProfileIds))
      }
    }

    return { pastAuditorGeneralId, hiddenProfileIds }
  })
}
