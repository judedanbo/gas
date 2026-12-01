import { SITE_CONTACT_KEY } from '~/composables/useSiteContact'

/**
 * Keeps the contact details in the footer (and on any page showing them)
 * current on pages that were prerendered when the image was built — /about,
 * /search and the legal pages (nitro.prerender.routes).
 *
 * Their HTML and payload are static files, so the head office they carry is
 * whatever the build could read: normally nothing, since the build runs
 * without a database, which leaves the built-in details. Pages rendered at
 * runtime read the head office on the server and need no second request;
 * `prerenderedAt` is only set on build-time renders, so those are the only
 * ones refreshed here, once, after hydration.
 */
export default defineNuxtPlugin({
  name: 'site-contact',
  setup(nuxtApp) {
    if (!nuxtApp.payload.prerenderedAt) return

    nuxtApp.hook('app:mounted', () => {
      void refreshNuxtData(SITE_CONTACT_KEY)
    })
  }
})
