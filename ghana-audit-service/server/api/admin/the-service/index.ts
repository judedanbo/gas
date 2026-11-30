/**
 * Admin API for the "The Service" page (/about/the-service).
 *
 *   GET    — the page text in both languages
 *   PUT    — replace the page text
 *   DELETE — discard the saved text and return to the built-in page
 *
 * Until the first PUT nothing is stored and the built-in text applies
 * (utils/theServicePage.ts).
 */
import type { H3Event } from 'h3'
import { requirePermission, getCurrentUser } from '../../../utils/adminHelpers'
import { logAuditAction } from '../../../utils/auditLogger'
import { theServicePageSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import { loadPageContent, resetPageContent, savePageContent } from '../../../utils/pageContentStore'
import { transformAdminTheServicePage } from '../../../utils/transformTheServicePage'
import { THE_SERVICE_PAGE_KEY } from '../../../../utils/theServicePage'

const AUDIT_ENTITY = 'the_service_page'

export default defineEventHandler(async (event) => {
  const method = event.method

  if (method === 'GET') return handleGet(event)
  if (method === 'PUT') return handleUpdate(event)
  if (method === 'DELETE') return handleReset(event)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function currentPage() {
  return transformAdminTheServicePage(await loadPageContent(THE_SERVICE_PAGE_KEY))
}

async function handleGet(event: H3Event) {
  requirePermission(event, 'read')

  try {
    return await currentPage()
  } catch (error) {
    throw safeError('admin:the-service', error)
  }
}

async function handleUpdate(event: H3Event) {
  requirePermission(event, 'update')

  const user = getCurrentUser(event)
  const input = validateBody(theServicePageSchema, await readBody(event))

  try {
    const before = await currentPage()
    await savePageContent(THE_SERVICE_PAGE_KEY, input.translations, user.id)
    const after = await currentPage()

    await logAuditAction(event, 'update', AUDIT_ENTITY, null, {
      // The built-in text is not something an admin entered.
      ...(before.isDefault ? {} : { before: { translations: before.translations } }),
      after: { translations: after.translations }
    })

    return after
  } catch (error) {
    throw safeError('admin:the-service', error)
  }
}

async function handleReset(event: H3Event) {
  requirePermission(event, 'update')

  try {
    const before = await currentPage()
    if (!before.isDefault) {
      await resetPageContent(THE_SERVICE_PAGE_KEY)
      await logAuditAction(event, 'delete', AUDIT_ENTITY, null, {
        before: { translations: before.translations }
      })
    }

    return await currentPage()
  } catch (error) {
    throw safeError('admin:the-service', error)
  }
}
