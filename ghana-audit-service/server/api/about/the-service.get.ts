import type { TheServiceContent } from '../../../utils/theServicePage'
import { THE_SERVICE_PAGE_KEY } from '../../../utils/theServicePage'
import { getPageContent } from '../../utils/pageContentStore'
import { theServiceLocale, transformTheServicePage } from '../../utils/transformTheServicePage'
import { safeError } from '../../utils/errors'

/**
 * The text of /about/the-service, managed at /admin/the-service: the saved
 * version, or the built-in text until an admin saves one. `?locale=ak` gives
 * the Akan text, with English wherever Akan is empty.
 */
export default defineEventHandler(async (event): Promise<TheServiceContent> => {
  let stored
  try {
    stored = await getPageContent(THE_SERVICE_PAGE_KEY)
  } catch (error) {
    throw safeError('api:the-service', error)
  }
  return transformTheServicePage(stored, theServiceLocale(getQuery(event).locale))
})
