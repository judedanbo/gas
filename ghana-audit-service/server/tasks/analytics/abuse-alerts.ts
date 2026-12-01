import { getPool } from '../../database'
import { isEmailConfigured, sendPlainEmail } from '../../utils/email'
import { parseRecipients, runAbuseAlerts } from '../../utils/analytics/abuseAlerts'

/**
 * Email a digest of new critical abuse incidents (admin account lockouts,
 * SQL-injection and path-traversal payloads) to ANALYTICS_ALERT_EMAILS.
 * Does nothing until that and SMTP are configured. See abuseAlerts.ts.
 */
export default defineTask({
  meta: {
    name: 'analytics:abuse-alerts',
    description: 'Email new critical abuse incidents to ANALYTICS_ALERT_EMAILS'
  },
  async run() {
    const config = useRuntimeConfig()
    const result = await runAbuseAlerts(getPool(), {
      recipients: parseRecipients(process.env.ANALYTICS_ALERT_EMAILS),
      emailConfigured: isEmailConfigured(),
      send: sendPlainEmail,
      siteName: String(config.public.siteName || 'Ghana Audit Service'),
      siteUrl: String(config.public.siteUrl || '')
    })
    if ('failed' in result) {
      console.warn('[analytics/abuse-alerts] sending failed:', result.failed)
    }
    return { result }
  }
})
