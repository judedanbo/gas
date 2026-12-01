/**
 * Single source of truth for the organisation's public contact details and
 * social-media links. The footer, the contact page and the Media Centre all
 * read from here so they can never disagree with each other.
 *
 * The contact details are the **head office** managed at /admin/offices: its
 * phone numbers, email addresses, physical / postal / digital address and
 * working hours (GET /api/site-contact; Akan text where it has been entered).
 * Every public page that prints one of them reads it here — the header bar,
 * the mobile menu, the legal pages, the structured data, the error page —
 * and tests/unit/utils/siteContactSources.test.ts fails if a page or
 * component writes one out instead.
 * Whatever the office leaves empty is simply not shown. Only when there is no
 * head office to read — none of that type, or the request failed — does the
 * site show the built-in details it used to hard-code, so the contact block is
 * never empty. Public pages are page-cached, so an edit shows up after about
 * one cache lifetime (an hour on /contact); pages prerendered at build time
 * are refreshed in the browser instead (plugins/site-contact.client.ts).
 *
 * Social links come from runtime config (`NUXT_PUBLIC_SOCIAL_*_URL`) and are
 * only rendered when a URL is configured — no more `href="#"` placeholders.
 */
import {
  defaultSiteContact,
  type ContactEmail,
  type ContactPhone,
  type SiteContact,
  type SiteContactResponse
} from '~/utils/officeContact'

export interface SocialLink {
  name: string
  icon: string
  url: string
}

/** Key of the contact details in Nuxt's data cache (see plugins/site-contact.client.ts). */
export const SITE_CONTACT_KEY = 'site-contact'

export function useSiteContact() {
  const config = useRuntimeConfig().public
  const { locale } = useI18n()

  // One request per render however many components ask (the footer is on
  // every page): same key, and a second caller waits for the first.
  const { data } = useFetch<SiteContactResponse>('/api/site-contact', {
    key: SITE_CONTACT_KEY,
    query: computed(() => (locale.value === 'ak' ? { locale: 'ak' } : {})),
    default: () => ({ contact: null }),
    dedupe: 'defer'
  })

  const contact = computed<SiteContact>(() => {
    if (data.value?.contact) return data.value.contact
    const fallback = defaultSiteContact()
    // The built-in email follows NUXT_PUBLIC_CONTACT_EMAIL, as it always has.
    const email = config.contactEmail as string
    return email ? { ...fallback, emails: [{ display: email, href: `mailto:${email}` }] } : fallback
  })

  // Where there is room for one number and one address (the bar above the
  // header, the mobile menu, the error page): the first of each, which is
  // also what the admin form lists first. Null when the office has none.
  const primaryPhone = computed<ContactPhone | null>(() => contact.value.phones[0] ?? null)
  const primaryEmail = computed<ContactEmail | null>(() => contact.value.emails[0] ?? null)

  const socialLinks = computed<SocialLink[]>(() =>
    [
      { name: 'Facebook', icon: 'simple-icons:facebook', url: config.socialFacebookUrl as string },
      { name: 'X (Twitter)', icon: 'simple-icons:x', url: config.socialTwitterUrl as string },
      { name: 'LinkedIn', icon: 'simple-icons:linkedin', url: config.socialLinkedinUrl as string },
      { name: 'YouTube', icon: 'simple-icons:youtube', url: config.socialYoutubeUrl as string }
    ].filter((link) => Boolean(link.url))
  )

  return { contact, primaryPhone, primaryEmail, socialLinks }
}
