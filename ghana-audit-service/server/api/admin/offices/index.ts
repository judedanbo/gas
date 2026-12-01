import type { H3Event } from 'h3'
import { eq, and, or, isNull, sql, asc, like, inArray } from 'drizzle-orm'
import { getDatabase, schema } from '../../../database'
import {
  requirePermission,
  parsePagination,
  buildPaginationMeta
} from '../../../utils/adminHelpers'
import { logAuditAction, sanitizeForAudit } from '../../../utils/auditLogger'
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

  if (method === 'GET') return handleList(event)
  if (method === 'POST') return handleCreate(event)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function handleList(event: H3Event) {
  requirePermission(event, 'read')

  const query = getQuery(event)
  const { page, perPage, offset } = parsePagination(query as Record<string, unknown>)
  const db = getDatabase()

  const conditions = []
  if (query.includeDeleted !== 'true') conditions.push(isNull(schema.offices.deletedAt))

  if (query.typeSlug && typeof query.typeSlug === 'string') {
    const typeResult = await db
      .select({ id: schema.officeTypes.id })
      .from(schema.officeTypes)
      .where(eq(schema.officeTypes.slug, query.typeSlug))
      .limit(1)
    if (typeResult.length > 0) {
      conditions.push(eq(schema.offices.typeId, typeResult[0].id))
    }
  }

  if (query.parentId && typeof query.parentId === 'string') {
    conditions.push(eq(schema.offices.parentId, Number(query.parentId)))
  }

  // Search by English name or address, region, slug, or any of the office's
  // phone numbers and email addresses. It is part of the WHERE clause, so the
  // count below follows the same filter.
  const search = typeof query.search === 'string' ? query.search.trim() : ''
  if (search) {
    // Escape LIKE wildcards (\, %, _) so they match literally
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`
    // `phones` / `emails` are JSON lists; as text they read
    // ["0302 664929", "0302 664928"]. JSON text compares byte for byte, so
    // both sides are lower-cased to match the way the other columns do.
    const listPattern = pattern.toLowerCase()
    const matches = [
      // A subquery rather than a join: one row per office, nothing to group.
      inArray(
        schema.offices.id,
        db
          .select({ officeId: schema.officeTranslations.officeId })
          .from(schema.officeTranslations)
          .where(
            and(
              eq(schema.officeTranslations.locale, 'en'),
              or(
                like(schema.officeTranslations.name, pattern),
                like(schema.officeTranslations.address, pattern)
              )
            )
          )
      ),
      like(schema.offices.region, pattern),
      like(schema.offices.slug, pattern),
      // The single columns hold the first entry of each list, and are all an
      // office has until it is saved with the lists.
      like(schema.offices.phone, pattern),
      like(schema.offices.email, pattern),
      sql`LOWER(CAST(${schema.offices.phones} AS CHAR)) LIKE ${listPattern}`,
      sql`LOWER(CAST(${schema.offices.emails} AS CHAR)) LIKE ${listPattern}`
    ]
    // Phone numbers are stored as they were typed ("0277 435 555" next to
    // "0277435555"), so a search that reads as one is also compared digits to
    // digits, whatever the spacing and punctuation on either side. The list
    // keeps its commas so the digits of two numbers never run together.
    const digits = /^[\d\s+().-]+$/.test(search) ? search.replace(/\D/g, '') : ''
    if (digits) {
      const digitsPattern = `%${digits}%`
      matches.push(
        sql`REGEXP_REPLACE(${schema.offices.phone}, '[^0-9]', '') LIKE ${digitsPattern}`,
        sql`REGEXP_REPLACE(CAST(${schema.offices.phones} AS CHAR), '[^0-9,]', '') LIKE ${digitsPattern}`
      )
    }
    conditions.push(or(...matches))
  }

  const isDropdownMode = !!query.typeSlug || !!query.parentId
  const limit = isDropdownMode ? 1000 : perPage
  const queryOffset = isDropdownMode ? 0 : offset

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(schema.offices)
    .where(whereClause)

  const offices = await db
    .select()
    .from(schema.offices)
    .where(whereClause)
    .orderBy(asc(schema.offices.displayOrder))
    .limit(limit)
    .offset(queryOffset)

  const officeIds = offices.map((o) => o.id)
  const translations =
    officeIds.length > 0
      ? await db
          .select()
          .from(schema.officeTranslations)
          .where(sql`${schema.officeTranslations.officeId} IN (${sql.join(officeIds, sql`, `)})`)
      : []

  const typeIds = [...new Set(offices.map((o) => o.typeId))]
  const types =
    typeIds.length > 0
      ? await db
          .select()
          .from(schema.officeTypes)
          .where(sql`${schema.officeTypes.id} IN (${sql.join(typeIds, sql`, `)})`)
      : []
  const typeMap = Object.fromEntries(types.map((t) => [t.id, t.name]))
  const typeSlugMap = Object.fromEntries(types.map((t) => [t.id, t.slug]))

  const translationsByOffice = groupOfficeTranslations(translations)
  // The office the public site takes its contact details from.
  const headOfficeId = offices.length > 0 ? await findHeadOfficeId() : null

  const data = offices.map((o) => ({
    ...toAdminOffice(o, translationsByOffice.get(o.id) ?? {}),
    typeName: typeMap[o.typeId] || '',
    typeSlug: typeSlugMap[o.typeId] || '',
    isSiteContact: o.id === headOfficeId
  }))

  return {
    data,
    meta: isDropdownMode
      ? buildPaginationMeta(data.length, 1, data.length || 1)
      : buildPaginationMeta(Number(count), page, perPage)
  }
}

async function handleCreate(event: H3Event) {
  requirePermission(event, 'create')

  const body = await readBody(event)
  const input = validateBody(officeSchema, body)
  const db = getDatabase()

  const [existing] = await db
    .select({ id: schema.offices.id })
    .from(schema.offices)
    .where(eq(schema.offices.slug, input.slug))
    .limit(1)

  if (existing) throw createValidationError({ slug: 'Slug already exists' })

  try {
    const officeId = await db.transaction(async (tx) => {
      const [result] = await tx.insert(schema.offices).values({
        slug: input.slug,
        typeId: input.typeId,
        parentId: input.parentId || null,
        region: input.region,
        ...officeContactValues(input),
        // null is "no location"; 0 is a real coordinate (Tema is on the meridian).
        latitude: input.latitude == null ? null : String(input.latitude),
        longitude: input.longitude == null ? null : String(input.longitude),
        displayOrder: input.displayOrder
      })
      await writeOfficeTranslations(tx, result.insertId, input.translations)
      return result.insertId
    })
    invalidateHeadOfficeCache()

    const office = await loadOffice(officeId)
    if (!office) throw new Error(`Office ${officeId} not found after insert`)
    const created = toAdminOffice(office, office.translations)

    await logAuditAction(event, 'create', 'office', officeId, {
      after: sanitizeForAudit(created)
    })

    return { ...created, isSiteContact: officeId === (await findHeadOfficeId()) }
  } catch (error) {
    throw safeError('admin:offices', error)
  }
}
