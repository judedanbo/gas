import type { TheServiceContent } from '~/utils/theServicePage'

/**
 * The text of /about/the-service, managed at /admin/the-service. Page text
 * exists in English and, where entered, Akan; every other language shows the
 * English.
 *
 * Await it in the page so a client-side visit waits for the text instead of
 * flashing the built-in page first. When the request fails `data` stays empty:
 * fall back to defaultTheServiceContent() rather than showing nothing.
 */
export function useTheServicePage() {
  const { locale } = useI18n()
  return useFetch<TheServiceContent>('/api/about/the-service', {
    query: computed(() => (locale.value === 'ak' ? { locale: 'ak' } : {}))
  })
}
