/**
 * "The Service" page (/about/the-service), edited at /admin/the-service.
 *
 * The page is a title band, the "Our Story" introduction, five sections of
 * items (milestones, core functions, types of audit, the audit universe,
 * independence) and the strategic direction block. Its text is stored per
 * language in `page_content` (page key THE_SERVICE_PAGE_KEY).
 *
 * Nothing is stored until an admin first saves: until then the page shows
 * defaultTheServiceContent(), the wording it had when it was hard-coded.
 * "Reset to defaults" deletes the rows again.
 *
 * Shared by the server (validation, transforms) and the client (admin form,
 * public page) — keep its runtime imports to helpers that run on both. Item
 * icons come from APP_ICON_OPTIONS (utils/serviceApps.ts).
 */
import { htmlToPlainText } from './htmlToPlainText'
import type { AppSection } from './serviceApps'

/** `page_content.page_key` of this page. */
export const THE_SERVICE_PAGE_KEY = 'the-service'

export const THE_SERVICE_PAGE_PATH = '/about/the-service'

/** Page text exists in English and, where entered, Akan. */
export type TheServiceLocale = 'en' | 'ak'

// ── Content ────────────────────────────────────────────────────────────────

/** An entry on the historical timeline. */
export interface TheServiceMilestone {
  /** A year or a period: "1910", "Present". */
  year: string
  title: string
  description: string
}

/** A core function: a card with a short list of what it covers. */
export interface TheServiceFunction {
  icon: string
  title: string
  description: string
  points: string[]
}

export interface TheServiceAuditType {
  icon: string
  title: string
  description: string
}

/** A group of audited entities ("Central Government": Ministries, …). */
export interface TheServiceEntityGroup {
  title: string
  entities: string[]
}

/** One of the guarantees of independence. */
export interface TheServiceSafeguard {
  icon: string
  title: string
  description: string
}

export interface TheServiceStory {
  title: string
  /** Rich text HTML — sanitize before rendering. */
  body: string
  /** The large figure beside the text ("115+"); empty hides the card. */
  figure: string
  figureLabel: string
}

export interface TheServiceStrategy {
  title: string
  body: string
  goals: string[]
  /** Button under the goals; shown when it has both a text and a link. */
  linkLabel: string
  /** A path on this site (/publications/strategic-plan) or a full URL. */
  linkUrl: string
  /** Picture beside the text; a placeholder is shown without one. */
  imageUrl: string
  imageAlt: string
}

/** The text of one language version of the page. */
export interface TheServiceContent {
  /** Page heading (the green band) and browser title. */
  title: string
  subtitle: string
  /** Summary for search engines; the subtitle is used when empty. */
  metaDescription: string
  story: TheServiceStory
  timeline: AppSection<TheServiceMilestone>
  functions: AppSection<TheServiceFunction>
  auditTypes: AppSection<TheServiceAuditType>
  /** The figures above the groups are site statistics (/admin/site-stats). */
  universe: AppSection<TheServiceEntityGroup>
  independence: AppSection<TheServiceSafeguard>
  strategy: TheServiceStrategy
}

export type TheServiceSectionKey =
  'timeline' | 'functions' | 'auditTypes' | 'universe' | 'independence'

/** Page order. */
export const THE_SERVICE_SECTION_KEYS: readonly TheServiceSectionKey[] = [
  'timeline',
  'functions',
  'auditTypes',
  'universe',
  'independence'
]

/** Most items a section may hold. */
export const THE_SERVICE_SECTION_LIMITS: Record<TheServiceSectionKey, number> = {
  timeline: 20,
  functions: 8,
  auditTypes: 12,
  universe: 8,
  independence: 6
}

/** Most lines in a list inside an item (a function's points, a group's entities) or of goals. */
export const THE_SERVICE_MAX_LINES = 12

/** Section headings, introductions and item titles share the app limits (APP_TEXT_LIMITS). */
export const THE_SERVICE_TEXT_LIMITS = {
  title: 150,
  subtitle: 300,
  metaDescription: 300,
  heading: 255,
  storyBody: 20000,
  figure: 20,
  figureLabel: 100,
  year: 12,
  itemText: 1000,
  line: 300,
  strategyBody: 2000,
  linkLabel: 100,
  url: 500,
  imageAlt: 500
} as const

// ── Built-in text ──────────────────────────────────────────────────────────

/**
 * The page as it reads until an admin saves a version of their own, and the
 * source of each heading an admin leaves empty.
 */
export function defaultTheServiceContent(): TheServiceContent {
  return {
    title: 'The Service',
    subtitle: 'Over a century of excellence in public sector auditing and accountability',
    metaDescription:
      'Learn about the history, core functions, and mandate of the Ghana Audit Service - over 115 years of public sector auditing excellence.',
    story: {
      title: 'Our Story',
      body:
        '<p>The Ghana Audit Service traces its origins to 1910, when the colonial administration ' +
        'established the Audit Department to oversee the accounts of the Gold Coast. Since then, ' +
        'we have evolved into a modern, independent Supreme Audit Institution that plays a ' +
        "critical role in Ghana's governance framework.</p>" +
        '<p>Through periods of colonial rule, various governments, and constitutional changes, ' +
        'the Audit Service has remained steadfast in its commitment to safeguarding public ' +
        'resources and promoting accountability.</p>',
      figure: '115+',
      figureLabel: 'Years of Service to Ghana'
    },
    timeline: {
      title: 'Our Historical Journey',
      intro: 'Key milestones in the evolution of the Ghana Audit Service',
      items: [
        {
          year: '1910',
          title: 'Establishment',
          description:
            'The Audit Department was established under the colonial administration of the Gold Coast.'
        },
        {
          year: '1957',
          title: 'Independence Era',
          description:
            'Ghana gained independence. The Audit Department continued its work under the new nation.'
        },
        {
          year: '1969',
          title: 'Constitutional Recognition',
          description:
            'The 1969 Constitution established the office of the Auditor-General as a constitutional position.'
        },
        {
          year: '1992',
          title: 'Fourth Republic',
          description:
            'The 1992 Constitution strengthened the independence of the Auditor-General under Articles 187-189.'
        },
        {
          year: '2000',
          title: 'Audit Service Act',
          description:
            'The Audit Service Act (Act 584) was enacted, establishing the Ghana Audit Service as a body corporate.'
        },
        {
          year: '2016',
          title: 'PFM Act',
          description:
            'The Public Financial Management Act (Act 921) further strengthened the audit framework.'
        },
        {
          year: '2020',
          title: 'Digital Transformation',
          description:
            'Launch of the Audit Management Information System (AMIS) for modern audit operations.'
        },
        {
          year: 'Present',
          title: 'Continued Excellence',
          description:
            'Continuing to uphold the highest standards of public sector auditing aligned with ISSAI standards.'
        }
      ]
    },
    functions: {
      title: 'Core Functions',
      intro: 'The fundamental activities that define our work',
      items: [
        {
          icon: 'heroicons:chart-bar',
          title: 'Financial Auditing',
          description:
            'Examining financial statements and records to ensure accuracy and compliance.',
          points: [
            'Verification of financial statements',
            'Assessment of internal controls',
            'Evaluation of accounting systems',
            'Testing of transactions'
          ]
        },
        {
          icon: 'heroicons:scale',
          title: 'Compliance Auditing',
          description: 'Ensuring adherence to laws, regulations, and established procedures.',
          points: [
            'Legal compliance review',
            'Regulatory adherence assessment',
            'Policy compliance verification',
            'Procurement process review'
          ]
        },
        {
          icon: 'heroicons:chart-bar',
          title: 'Performance Auditing',
          description: 'Evaluating economy, efficiency, and effectiveness of government programs.',
          points: [
            'Value-for-money assessments',
            'Program effectiveness review',
            'Resource utilization analysis',
            'Outcome measurement'
          ]
        },
        {
          icon: 'heroicons:computer-desktop',
          title: 'IT Auditing',
          description: 'Assessing information technology systems, controls, and cybersecurity.',
          points: [
            'IT systems evaluation',
            'Cybersecurity assessment',
            'Data integrity verification',
            'IT governance review'
          ]
        }
      ]
    },
    auditTypes: {
      title: 'Types of Audits We Conduct',
      intro: 'Comprehensive audit coverage across all aspects of public financial management',
      items: [
        {
          icon: 'heroicons:document-duplicate',
          title: 'Financial Audit',
          description:
            'Examination of financial statements to express an opinion on their fairness and compliance with accounting standards.'
        },
        {
          icon: 'heroicons:check-circle',
          title: 'Compliance Audit',
          description:
            'Assessment of whether activities, financial transactions, and information comply with applicable laws and regulations.'
        },
        {
          icon: 'heroicons:flag',
          title: 'Performance Audit',
          description:
            'Evaluation of whether programs and activities are achieving economy, efficiency, and effectiveness.'
        },
        {
          icon: 'heroicons:computer-desktop',
          title: 'IT Audit',
          description:
            'Review of information technology systems, infrastructure, and controls for security and reliability.'
        },
        {
          icon: 'heroicons:wrench-screwdriver',
          title: 'Technical Audit',
          description:
            'Specialized audit of engineering projects, infrastructure development, and technical systems.'
        },
        {
          icon: 'heroicons:clipboard-document-list',
          title: 'Follow-up Review',
          description:
            'Assessment of actions taken by entities in response to previous audit recommendations.'
        }
      ]
    },
    universe: {
      title: 'Our Audit Universe',
      intro: 'The scope of entities we audit across Ghana',
      items: [
        {
          title: 'Central Government',
          entities: ['Ministries', 'Departments', 'Agencies', 'Commissions', 'Secretariats']
        },
        {
          title: 'Local Government',
          entities: [
            'Metropolitan Assemblies',
            'Municipal Assemblies',
            'District Assemblies',
            'Regional Coordinating Councils'
          ]
        },
        {
          title: 'Public Enterprises',
          entities: [
            'State-Owned Enterprises',
            'Public Boards',
            'Statutory Corporations',
            'Joint Venture Companies'
          ]
        },
        {
          title: 'Special Funds',
          entities: [
            'Consolidated Fund',
            'Contingency Fund',
            'District Assemblies Common Fund',
            'Ghana Education Trust Fund'
          ]
        }
      ]
    },
    independence: {
      title: 'Our Independence',
      intro:
        'The independence of the Auditor-General and the Ghana Audit Service is guaranteed under ' +
        'the 1992 Constitution. This constitutional protection ensures that we can carry out our ' +
        'mandate without fear or favor, reporting objectively on the stewardship of public resources.',
      items: [
        {
          icon: 'heroicons:shield-check',
          title: 'Constitutional Protection',
          description: 'Independence guaranteed under Articles 187-189'
        },
        {
          icon: 'heroicons:chart-bar',
          title: 'Direct Reporting',
          description: 'Reports directly to Parliament, not the Executive'
        },
        {
          icon: 'heroicons:currency-dollar',
          title: 'Financial Autonomy',
          description: 'Budget charged directly to the Consolidated Fund'
        }
      ]
    },
    strategy: {
      title: 'Strategic Direction',
      body:
        'Our Strategic Plan 2026-2030 charts the course towards a modern, technology-enabled and ' +
        'world-class Supreme Audit Institution. It is built on four strategic goals:',
      goals: [
        'Demonstrating value to stakeholders through enhanced audit quality and operational efficiency',
        'Enhanced accountability of audited entities',
        'Improved public awareness of the audit mandate and outcomes',
        'Integrating Environmental, Social and Governance (ESG) principles in our operations'
      ],
      linkLabel: 'View Strategic Plan 2026-2030',
      linkUrl: '/publications/strategic-plan',
      imageUrl: '',
      imageAlt: ''
    }
  }
}

// ── Reading and combining ──────────────────────────────────────────────────

function emptySection<T>(): AppSection<T> {
  return { title: '', intro: '', items: [] }
}

export function emptyTheServiceContent(): TheServiceContent {
  return {
    title: '',
    subtitle: '',
    metaDescription: '',
    story: { title: '', body: '', figure: '', figureLabel: '' },
    timeline: emptySection(),
    functions: emptySection(),
    auditTypes: emptySection(),
    universe: emptySection(),
    independence: emptySection(),
    strategy: {
      title: '',
      body: '',
      goals: [],
      linkLabel: '',
      linkUrl: '',
      imageUrl: '',
      imageAlt: ''
    }
  }
}

/**
 * Whether rich text holds anything to read: the editor leaves "<p></p>" behind
 * when it is emptied. Parsed, not regex-stripped — see htmlToPlainText().
 */
export function hasRichText(html: string): boolean {
  return htmlToPlainText(html).length > 0
}

type Raw = Record<string, unknown>

function record(value: unknown): Raw {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {}
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function lines(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((line): line is string => typeof line === 'string')
    : []
}

function section<T>(value: unknown, item: (raw: Raw) => T): AppSection<T> {
  const raw = record(value)
  const items = Array.isArray(raw.items)
    ? raw.items.filter((entry): entry is Raw => !!entry && typeof entry === 'object')
    : []
  return { title: text(raw.title), intro: text(raw.intro), items: items.map(item) }
}

/**
 * Read stored page text (a JSON column) into the full shape, filling anything
 * missing with empty values, so older or partial rows still render.
 */
export function normaliseTheServiceContent(raw: unknown): TheServiceContent {
  let value = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      value = null
    }
  }
  const content = record(value)
  const story = record(content.story)
  const strategy = record(content.strategy)
  const card = (r: Raw) => ({
    icon: text(r.icon),
    title: text(r.title),
    description: text(r.description)
  })
  return {
    title: text(content.title),
    subtitle: text(content.subtitle),
    metaDescription: text(content.metaDescription),
    story: {
      title: text(story.title),
      body: text(story.body),
      figure: text(story.figure),
      figureLabel: text(story.figureLabel)
    },
    timeline: section(content.timeline, (r) => ({
      year: text(r.year),
      title: text(r.title),
      description: text(r.description)
    })),
    functions: section(content.functions, (r) => ({ ...card(r), points: lines(r.points) })),
    auditTypes: section(content.auditTypes, card),
    universe: section(content.universe, (r) => ({
      title: text(r.title),
      entities: lines(r.entities)
    })),
    independence: section(content.independence, card),
    strategy: {
      title: text(strategy.title),
      body: text(strategy.body),
      goals: lines(strategy.goals),
      linkLabel: text(strategy.linkLabel),
      linkUrl: text(strategy.linkUrl),
      imageUrl: text(strategy.imageUrl),
      imageAlt: text(strategy.imageAlt)
    }
  }
}

/** True when a language version holds no text at all (nothing to store). */
export function isEmptyTheServiceContent(content: TheServiceContent): boolean {
  const { story, strategy } = content
  const flat = [
    content.title,
    content.subtitle,
    content.metaDescription,
    story.title,
    story.figure,
    story.figureLabel,
    strategy.title,
    strategy.body,
    strategy.linkLabel,
    strategy.linkUrl,
    strategy.imageUrl,
    strategy.imageAlt
  ]
  return (
    flat.every((value) => !value.trim()) &&
    !hasRichText(story.body) &&
    strategy.goals.length === 0 &&
    THE_SERVICE_SECTION_KEYS.every((key) => {
      const part = content[key]
      return !part.title.trim() && !part.intro.trim() && part.items.length === 0
    })
  )
}

const pick = (own: string, base: string) => (own.trim() ? own : base)

/**
 * Text for one language, with anything it leaves empty taken from `fallback`:
 * flat fields one by one, and each list as a whole when the language has no
 * items of its own (a section's heading and introduction fall back the same
 * way as flat fields).
 */
export function mergeTheServiceContent(
  primary: TheServiceContent,
  fallback: TheServiceContent
): TheServiceContent {
  const merged = {
    title: pick(primary.title, fallback.title),
    subtitle: pick(primary.subtitle, fallback.subtitle),
    metaDescription: pick(primary.metaDescription, fallback.metaDescription),
    story: {
      title: pick(primary.story.title, fallback.story.title),
      body: hasRichText(primary.story.body) ? primary.story.body : fallback.story.body,
      figure: pick(primary.story.figure, fallback.story.figure),
      figureLabel: pick(primary.story.figureLabel, fallback.story.figureLabel)
    },
    strategy: {
      title: pick(primary.strategy.title, fallback.strategy.title),
      body: pick(primary.strategy.body, fallback.strategy.body),
      goals: primary.strategy.goals.length > 0 ? primary.strategy.goals : fallback.strategy.goals,
      linkLabel: pick(primary.strategy.linkLabel, fallback.strategy.linkLabel),
      linkUrl: pick(primary.strategy.linkUrl, fallback.strategy.linkUrl),
      imageUrl: pick(primary.strategy.imageUrl, fallback.strategy.imageUrl),
      imageAlt: pick(primary.strategy.imageAlt, fallback.strategy.imageAlt)
    }
  } as TheServiceContent
  const sections = merged as unknown as Record<TheServiceSectionKey, AppSection<unknown>>
  for (const key of THE_SERVICE_SECTION_KEYS) {
    const own = primary[key] as AppSection<unknown>
    const base = fallback[key] as AppSection<unknown>
    sections[key] = {
      title: pick(own.title, base.title),
      intro: pick(own.intro, base.intro),
      items: own.items.length > 0 ? own.items : base.items
    }
  }
  return merged
}

/** A heading left empty reads as the built-in one. */
function withDefaultHeadings(content: TheServiceContent): TheServiceContent {
  const defaults = defaultTheServiceContent()
  const result: TheServiceContent = {
    ...content,
    title: pick(content.title, defaults.title),
    story: { ...content.story, title: pick(content.story.title, defaults.story.title) },
    strategy: { ...content.strategy, title: pick(content.strategy.title, defaults.strategy.title) }
  }
  const sections = result as unknown as Record<TheServiceSectionKey, AppSection<unknown>>
  for (const key of THE_SERVICE_SECTION_KEYS) {
    const part = content[key] as AppSection<unknown>
    sections[key] = { ...part, title: pick(part.title, defaults[key].title) }
  }
  return result
}

/**
 * The page as visitors read it in `locale`.
 *
 * Without a saved English version the built-in text is the page. Akan shows
 * the English wherever it is empty, and every other language is English.
 * Apart from headings (see withDefaultHeadings) the saved text is final: an
 * empty field or list means that part of the page is not shown.
 */
export function resolveTheServiceContent(
  translations: { en?: TheServiceContent | null; ak?: TheServiceContent | null },
  locale: TheServiceLocale = 'en'
): TheServiceContent {
  const english = translations.en ?? defaultTheServiceContent()
  const own = locale === 'ak' ? translations.ak : null
  return withDefaultHeadings(own ? mergeTheServiceContent(own, english) : english)
}

/** Whether a link is a page on this site (as opposed to another website). */
export function isSitePath(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//')
}
