import { describe, it, expect } from 'vitest'
import { contactFaqs } from '~/utils/contactFaqs'
import { defaultSiteContact, type SiteContact } from '~/utils/officeContact'

/**
 * Two answers on /contact quote the head office (/admin/offices): the email
 * to report to and the working hours. They must follow it, and say nothing
 * about a detail it does not have.
 */
function contact(overrides: Partial<SiteContact> = {}): SiteContact {
  return {
    phones: [{ display: '0302 000 111', href: 'tel:0302000111' }],
    emails: [
      { display: 'head@audit.gov.gh', href: 'mailto:head@audit.gov.gh' },
      { display: 'pr@audit.gov.gh', href: 'mailto:pr@audit.gov.gh' }
    ],
    addressLines: ['1 New Road', 'Accra'],
    digitalAddress: '',
    postalLines: [],
    workingHours: ['Monday - Thursday: 9:00 AM - 4:00 PM', 'Friday: 9:00 AM - 1:00 PM'],
    workingHoursNote: 'Closed on public holidays',
    ...overrides
  }
}

const answerTo = (faqs: ReturnType<typeof contactFaqs>, question: RegExp) =>
  faqs.find((faq) => question.test(faq.question))?.answer

describe('contactFaqs', () => {
  it('quotes the first email address of the head office', () => {
    const answer = answerTo(contactFaqs(contact()), /report financial irregularities/)
    expect(answer).toContain('through this page, emailing head@audit.gov.gh, or visiting any of')
    expect(answer).not.toContain('pr@audit.gov.gh')
  })

  it('does not mention emailing when the head office has no email address', () => {
    const faqs = contactFaqs(contact({ emails: [] }))
    const answer = answerTo(faqs, /report financial irregularities/)
    expect(answer).toContain('contacting us through this page or visiting any of our regional')
    expect(answer).not.toMatch(/email/i)
    // …and the working-hours answer points at the form instead.
    expect(answerTo(faqs, /working hours/)).toContain(
      'please send us a message through this page and we will respond'
    )
  })

  it('gives the working hours and the note as entered', () => {
    expect(answerTo(contactFaqs(contact()), /working hours/)).toBe(
      'Our offices are open Monday - Thursday: 9:00 AM - 4:00 PM; Friday: 9:00 AM - 1:00 PM. ' +
        'Closed on public holidays. ' +
        'For urgent matters outside working hours, please send an email and we will respond on the next business day.'
    )
  })

  it('does not double the full stop of a note that already ends in one', () => {
    const answer = answerTo(
      contactFaqs(contact({ workingHours: [], workingHoursNote: 'Open by appointment only.' })),
      /working hours/
    )
    expect(answer).toMatch(/^Open by appointment only\. For urgent matters/)
  })

  it('leaves the working-hours question out when the head office has no hours', () => {
    const faqs = contactFaqs(contact({ workingHours: [], workingHoursNote: '' }))
    expect(answerTo(faqs, /working hours/)).toBeUndefined()
    expect(faqs).toHaveLength(5)
    expect(contactFaqs(contact())).toHaveLength(6)
  })

  it('reads as it always did with the built-in details', () => {
    const faqs = contactFaqs(defaultSiteContact())
    expect(answerTo(faqs, /report financial irregularities/)).toBe(
      'You can report financial irregularities or suspected fraud by contacting us through this page, emailing info@audit.gov.gh, or visiting any of our regional offices. We treat all reports confidentially and investigate thoroughly.'
    )
    expect(answerTo(faqs, /working hours/)).toMatch(
      /^Our offices are open Monday - Friday: 8:00 AM - 5:00 PM\. Closed on weekends and public holidays\. /
    )
  })
})
