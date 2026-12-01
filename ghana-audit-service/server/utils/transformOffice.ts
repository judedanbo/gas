import type { Office } from '~/types'
import { joinLines, splitLines, toSiteContact, type SiteContact } from '../../utils/officeContact'
import { officeEmails, officePhones, type OfficeLocale, type StoredOffice } from './offices'

export interface OfficeWithType extends StoredOffice {
  typeName?: string
  typeSlug?: string
}

/**
 * An office's text in `locale`. English is required; anything another
 * language leaves empty shows the English.
 */
function officeText(office: StoredOffice, locale: OfficeLocale) {
  const en = office.translations.en
  const local = locale === 'en' ? undefined : office.translations[locale]
  const pick = (
    key: 'name' | 'address' | 'postalAddress' | 'workingHours' | 'workingHoursNote'
  ): string => local?.[key]?.trim() || en?.[key]?.trim() || ''

  return {
    name: pick('name') || 'Unknown Office',
    address: pick('address'),
    postalAddress: pick('postalAddress'),
    workingHours: pick('workingHours'),
    workingHoursNote: pick('workingHoursNote')
  }
}

export function transformOffice(office: OfficeWithType, locale: OfficeLocale = 'en'): Office {
  const text = officeText(office, locale)
  const phones = officePhones(office)
  const emails = officeEmails(office)

  let coordinates: { lat: number; lng: number } | undefined
  if (office.latitude && office.longitude) {
    const lat = parseFloat(office.latitude)
    const lng = parseFloat(office.longitude)
    if (!isNaN(lat) && !isNaN(lng)) {
      coordinates = { lat, lng }
    }
  }

  return {
    id: String(office.id),
    name: text.name,
    type: office.typeName || '',
    typeSlug: office.typeSlug || '',
    region: office.region,
    address: joinLines(text.address),
    addressLines: splitLines(text.address),
    digitalAddress: office.digitalAddress?.trim() || undefined,
    postalLines: splitLines(text.postalAddress),
    workingHours: splitLines(text.workingHours),
    workingHoursNote: text.workingHoursNote || undefined,
    phones,
    emails,
    phone: phones[0],
    email: emails[0],
    coordinates
  }
}

export function transformOffices(offices: OfficeWithType[], locale: OfficeLocale = 'en'): Office[] {
  return offices.map((office) => transformOffice(office, locale))
}

/**
 * The head office as the organisation's public contact details — the "Get In
 * Touch" section of /contact and the footer.
 */
export function transformSiteContact(
  office: StoredOffice,
  locale: OfficeLocale = 'en'
): SiteContact {
  const text = officeText(office, locale)
  return toSiteContact({
    phones: officePhones(office),
    emails: officeEmails(office),
    digitalAddress: office.digitalAddress ?? '',
    address: text.address,
    postalAddress: text.postalAddress,
    workingHours: text.workingHours,
    workingHoursNote: text.workingHoursNote
  })
}
