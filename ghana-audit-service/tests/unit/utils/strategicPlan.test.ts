import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CORE_VALUES,
  GUIDING_PRINCIPLES,
  MISSION_STATEMENT,
  PHILOSOPHY,
  STRATEGIC_GOALS,
  STRATEGIC_PLAN_PATH,
  VISION_STATEMENT
} from '~/utils/strategicPlan'
import { defaultTheServiceContent } from '~/utils/theServicePage'

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), 'utf8')
}

describe('Strategic Plan 2026-2030 statements', () => {
  it('holds what sections 8 and 9 of the Plan set out', () => {
    expect(STRATEGIC_GOALS).toHaveLength(4)
    expect(CORE_VALUES.map((value) => value.title)).toEqual([
      'Integrity',
      'Independence and Objectivity',
      'Professionalism and Excellence',
      'Confidentiality',
      'Accountability and Transparency',
      'Inclusivity and Respect'
    ])
    expect(GUIDING_PRINCIPLES.map((principle) => principle.title)).toEqual([
      'Constitutional Independence',
      'Public Interest and Stewardship',
      'Timeliness and Relevance',
      'Effective Follow-up',
      'Stakeholder Engagement'
    ])
    expect(MISSION_STATEMENT).toContain('reporting our audit results and recommendations')
    expect(VISION_STATEMENT).toContain('world-class Supreme Audit Institution')
    expect(PHILOSOPHY.title).toBe('Leading by Example to Guard the National Purse')
  })

  it('gives every statement an icon, a title and a description', () => {
    for (const statement of [...CORE_VALUES, ...GUIDING_PRINCIPLES]) {
      expect(statement.icon).toMatch(/^heroicons:[a-z0-9-]+$/)
      expect(statement.title.trim()).not.toBe('')
      expect(statement.description.trim()).not.toBe('')
    }
  })

  // One wording, quoted everywhere: a page that types its own copy drifts.
  it.each([
    'pages/about/index.vue',
    'pages/publications/strategic-plan.vue',
    'components/home/AboutCards.vue'
  ])('%s quotes the mission and vision instead of restating them', (path) => {
    const page = source(path)
    expect(page).toContain('MISSION_STATEMENT')
    expect(page).toContain('VISION_STATEMENT')
    expect(page).not.toContain('world-class')
    expect(page).not.toMatch(/good governance, (transparency|accountability)/i)
  })

  it.each(['pages/about/index.vue', 'pages/publications/strategic-plan.vue'])(
    '%s lists the core values, guiding principles and goals from the Plan',
    (path) => {
      const page = source(path)
      expect(page).toContain('CORE_VALUES')
      expect(page).toContain('GUIDING_PRINCIPLES')
      expect(page).toContain('STRATEGIC_GOALS')
    }
  )

  it('is where the built-in "The Service" page takes its strategic direction from', () => {
    const { strategy } = defaultTheServiceContent()
    expect(strategy.goals).toEqual([...STRATEGIC_GOALS])
    expect(strategy.linkUrl).toBe(STRATEGIC_PLAN_PATH)
  })
})
