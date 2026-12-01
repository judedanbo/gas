import type { SiteContactResponse } from '~/utils/officeContact'
import { getHeadOffice } from '../utils/offices'
import { transformSiteContact } from '../utils/transformOffice'
import { safeError } from '../utils/errors'

/**
 * The organisation's public contact details — the head office managed at
 * /admin/offices — for the "Get In Touch" section of /contact and the footer
 * (useSiteContact()). `?locale=ak` returns Akan text where it has been
 * entered; everything else is English.
 *
 * `contact` is null when there is no head office (none of that type, or it
 * was deleted); the site then shows its built-in details.
 *
 * Not route-rule cached: the lookup has its own 30 s per-pod cache that admin
 * saves invalidate, and the pages that read it are page-cached on top.
 */
export default defineEventHandler(async (event): Promise<SiteContactResponse> => {
  const locale = getQuery(event).locale === 'ak' ? 'ak' : 'en'

  try {
    const office = await getHeadOffice()
    return { contact: office ? transformSiteContact(office, locale) : null }
  } catch (error) {
    throw safeError('api:site-contact', error)
  }
})
