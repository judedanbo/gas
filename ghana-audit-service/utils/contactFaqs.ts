/**
 * The "Frequently Asked Questions" on /contact.
 *
 * Two answers quote the organisation's contact details — the email address
 * to report to, and the working hours. Those are the head office's
 * (/admin/offices, through useSiteContact()), like the "Get In Touch" section
 * above them on the page, so an answer can never disagree with it. An answer
 * leaves out what the office has not entered, and the working-hours question
 * is only asked when there is something to answer it with.
 */
import type { SiteContact } from '~/utils/officeContact'

export interface ContactFaq {
  icon: string
  question: string
  answer: string
}

/** A phrase as a sentence: a full stop is added unless it already ends one. */
function asSentence(text: string): string {
  const phrase = text.trim()
  return /[.!?]$/.test(phrase) ? phrase : `${phrase}.`
}

export function contactFaqs(contact: SiteContact): ContactFaq[] {
  const email = contact.emails[0]?.display
  const hours = [
    contact.workingHours.length ? `Our offices are open ${contact.workingHours.join('; ')}` : '',
    contact.workingHoursNote
  ]
    .filter(Boolean)
    .map(asSentence)

  return [
    {
      icon: '?',
      question: 'What does the Ghana Audit Service do?',
      answer:
        'The Ghana Audit Service is the Supreme Audit Institution of Ghana, responsible for auditing the public accounts of Ghana and all public offices including the courts, central and local government administrations, universities and public institutions of like nature, any public corporation or other body or organization established by an Act of Parliament.'
    },
    {
      icon: '?',
      question: 'How can I report financial irregularities or fraud?',
      answer: `You can report financial irregularities or suspected fraud by contacting us through this page${email ? `, emailing ${email},` : ''} or visiting any of our regional offices. We treat all reports confidentially and investigate thoroughly.`
    },
    {
      icon: '?',
      question: 'Where can I find audit reports?',
      answer:
        'All published audit reports are available on our Reports page. You can browse by category, year, or search for specific reports. Reports include financial audits, performance audits, compliance audits, and special investigations.'
    },
    {
      icon: '?',
      question: 'How can I apply for a job at the Ghana Audit Service?',
      answer:
        'Current job vacancies are posted on our Careers page. You can view job requirements and application deadlines there. We also post procurement opportunities for those interested in providing services to the GAS.'
    },
    {
      icon: '?',
      question: 'How can I participate in GAS procurement processes?',
      answer:
        'Active tenders and procurement opportunities are listed on our Tenders page. Each listing includes submission deadlines, requirements, and tender documents that you can download to prepare your bid.'
    },
    ...(hours.length
      ? [
          {
            icon: '?',
            question: 'What are the working hours of the Ghana Audit Service?',
            answer: `${hours.join(' ')} For urgent matters outside working hours, please ${email ? 'send an email' : 'send us a message through this page'} and we will respond on the next business day.`
          }
        ]
      : [])
  ]
}
