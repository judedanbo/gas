import { describe, it, expect } from 'vitest'
import { seasonalThemeSchema } from '../../../../server/utils/validation'

const valid = {
  isEnabled: true,
  theme: 'christmas',
  startsAt: '2026-12-15T00:00:00.000Z',
  endsAt: '2027-01-07T00:00:00.000Z',
  effects: {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: "Season's Greetings from the Ghana Audit Service",
  greetingAk: '',
  greetingLinkUrl: ''
}

/** The fields a body is refused for, as dotted paths. */
function problems(body: unknown): string[] {
  const result = seasonalThemeSchema.safeParse(body)
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'))
}

describe('seasonalThemeSchema', () => {
  it('accepts a Christmas set-up and stores empty optional fields as null', () => {
    const parsed = seasonalThemeSchema.parse(valid)
    expect(parsed.greetingAk).toBeNull()
    expect(parsed.greetingLinkUrl).toBeNull()
  })

  it('refuses an end that is not after the start', () => {
    expect(problems({ ...valid, endsAt: valid.startsAt })).toContain('endsAt')
  })

  it('needs the English greeting while the greeting is on, not while it is off', () => {
    expect(problems({ ...valid, greetingEn: '   ' })).toContain('greetingEn')
    const greetingOff = { ...valid.effects, greeting: { enabled: false } }
    expect(problems({ ...valid, greetingEn: '', effects: greetingOff })).toEqual([])
  })

  it('keeps each greeting to one line of the top bar (80 characters)', () => {
    expect(problems({ ...valid, greetingEn: 'x'.repeat(80) })).toEqual([])
    expect(problems({ ...valid, greetingEn: 'x'.repeat(81) })).toContain('greetingEn')
    expect(problems({ ...valid, greetingAk: 'x'.repeat(81) })).toContain('greetingAk')
  })

  it('needs at least one effect while switched on, but not while off', () => {
    const none = {
      snow: { enabled: false, pages: 'home' },
      lights: { enabled: false },
      greeting: { enabled: false }
    }
    expect(problems({ ...valid, effects: none })).toContain('effects')
    expect(problems({ ...valid, isEnabled: false, effects: none })).toEqual([])
  })

  it('takes a path on this site or an http(s) address as the link, nothing else', () => {
    expect(problems({ ...valid, greetingLinkUrl: '/media/news/christmas-message' })).toEqual([])
    expect(problems({ ...valid, greetingLinkUrl: 'https://www.audit.gov.gh/x' })).toEqual([])
    expect(problems({ ...valid, greetingLinkUrl: 'javascript:alert(1)' })).toContain(
      'greetingLinkUrl'
    )
    expect(problems({ ...valid, greetingLinkUrl: '//elsewhere.example' })).toContain(
      'greetingLinkUrl'
    )
  })

  it('refuses themes and snow settings this build does not know', () => {
    expect(problems({ ...valid, theme: 'halloween' })).toContain('theme')
    const everywhere = { ...valid.effects, snow: { enabled: true, pages: 'everywhere' } }
    expect(problems({ ...valid, effects: everywhere })).toContain('effects.snow.pages')
  })
})
