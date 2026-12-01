import type { H3Event } from 'h3'
import { eq, and, isNull } from 'drizzle-orm'
import { getDatabase, schema } from '../../../database'
import { requirePermission, isAdmin } from '../../../utils/adminHelpers'
import { logAuditAction, createChangesObject, sanitizeForAudit } from '../../../utils/auditLogger'
import { officeSchema, validateBody, createValidationError } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import {
  findHeadOfficeId,
  groupOfficeTranslations,
  invalidateHeadOfficeCache,
  loadOffice,
  officeContactValues,
  toAdminOffice,
  writeOfficeTranslations
} from '../../../utils/offices'

export default defineEventHandler(async (event) => {
  const method = event.method
  const id = Number(getRouterParam(event, 'id'))

  if (isNaN(id)) throw createError({ statusCode: 400, statusMessage: 'Invalid ID' })

  if (method === 'GET') return handleGet(event, id)
  if (method === 'PUT') return handleUpdate(event, id)
  if (method === 'DELETE') return handleDelete(event, id)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function handleGet(event: H3Event, id: number) {
  requirePermission(event, 'read')
  const db = getDatabase()

  const conditions = [eq(schema.offices.id, id)]
  if (!isAdmin(event)) conditions.push(isNull(schema.offices.deletedAt))

  const [office] = await db
    .select()
    .from(schema.offices)
    .where(and(...conditions))
    .limit(1)

  if (!office)
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Office not found' })

  const translations = await db
    .select()
    .from(schema.officeTranslations)
    .where(eq(schema.officeTranslations.officeId, id))

  return {
    ...toAdminOffice(office, groupOfficeTranslations(translations).get(id) ?? {}),
    // Whether the public Contact page and footer take their details from here.
    isSiteContact: id === (await findHeadOfficeId())
  }
}

async function handleUpdate(event: H3Event, id: number) {
  requirePermission(event, 'update')

  const body = await readBody(event)
  const db = getDatabase()

  const [existing] = await db
    .select()
    .from(schema.offices)
    .where(and(eq(schema.offices.id, id), isNull(schema.offices.deletedAt)))
    .limit(1)

  if (!existing)
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Office not found' })

  const existingTranslations = await db
    .select()
    .from(schema.officeTranslations)
    .where(eq(schema.officeTranslations.officeId, id))

  const existingTranslationsMap = groupOfficeTranslations(existingTranslations).get(id) ?? {}

  const input = validateBody(officeSchema, body)

  if (input.slug !== existing.slug) {
    const [duplicate] = await db
      .select({ id: schema.offices.id })
      .from(schema.offices)
      .where(eq(schema.offices.slug, input.slug))
      .limit(1)
    if (duplicate) throw createValidationError({ slug: 'Slug already exists' })
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(schema.offices)
        .set({
          slug: input.slug,
          typeId: input.typeId,
          parentId: input.parentId || null,
          region: input.region,
          ...officeContactValues(input, existing),
          // null is "no location"; 0 is a real coordinate (Tema is on the meridian).
          latitude: input.latitude == null ? null : String(input.latitude),
          longitude: input.longitude == null ? null : String(input.longitude),
          displayOrder: input.displayOrder
        })
        .where(eq(schema.offices.id, id))
      await writeOfficeTranslations(tx, id, input.translations, existingTranslationsMap)
    })
    invalidateHeadOfficeCache()

    const office = await loadOffice(id)
    if (!office) throw new Error(`Office ${id} not found after update`)
    const updated = toAdminOffice(office, office.translations)

    const before = sanitizeForAudit(toAdminOffice(existing, existingTranslationsMap))
    const after = sanitizeForAudit(updated)
    await logAuditAction(
      event,
      'update',
      'office',
      id,
      createChangesObject(before as Record<string, unknown>, after as Record<string, unknown>)
    )

    return { ...updated, isSiteContact: id === (await findHeadOfficeId()) }
  } catch (error) {
    throw safeError('admin:offices', error)
  }
}

async function handleDelete(event: H3Event, id: number) {
  requirePermission(event, 'delete')
  const db = getDatabase()

  const [existing] = await db
    .select()
    .from(schema.offices)
    .where(and(eq(schema.offices.id, id), isNull(schema.offices.deletedAt)))
    .limit(1)

  if (!existing)
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Office not found' })

  await db.update(schema.offices).set({ deletedAt: new Date() }).where(eq(schema.offices.id, id))
  invalidateHeadOfficeCache()

  await logAuditAction(event, 'delete', 'office', id, {
    before: sanitizeForAudit(existing as Record<string, unknown>)
  })

  return { success: true, message: 'Office deleted successfully' }
}
