import type { AbuseSummaryResponse } from '~/composables/useAnalytics'

/**
 * The Abuse tab's last-24-hours figures, shared by everything that shows
 * them: the Abuse page itself, the badge on the sidebar's "Abuse" link and
 * the card on the Analytics overview. One copy in useState, so a refresh by
 * any of them updates all three.
 *
 * `startPolling()` keeps it fresh from a component that stays mounted (the
 * sidebar). Polls are background requests: they don't count as admin
 * activity, so an idle tab still signs out on time.
 */
export function useAbuseSummary() {
  const summary = useState<AbuseSummaryResponse | null>('abuse-summary', () => null)
  const error = useState<string | null>('abuse-summary-error', () => null)
  const { fetchAbuseSummary } = useAnalytics()

  async function refresh(options: { background?: boolean } = {}): Promise<void> {
    try {
      summary.value = await fetchAbuseSummary(options)
      error.value = null
    } catch (err) {
      // A failed background poll keeps the last figures.
      if (!options.background || !summary.value) {
        error.value = (err as { message?: string })?.message ?? 'Failed to load the last 24 hours'
      }
    }
  }

  /** Refresh now and every `intervalMs`; returns a function that stops it. */
  function startPolling(intervalMs: number): () => void {
    void refresh({ background: true })
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh({ background: true })
    }, intervalMs)
    return () => clearInterval(timer)
  }

  return { summary, error, refresh, startPolling }
}
