/**
 * What the Strategic Plan 2026-2030 says about the Service: the statements
 * that more than one page quotes — mission, vision, philosophy, the four
 * strategic goals, the core values and the guiding principles (sections 8 and
 * 9 of the Plan).
 *
 * They are kept here so that the home page, /about, /about/the-service and
 * /publications/strategic-plan cannot drift apart. The wording is the Plan's;
 * change it only when the Plan itself changes, and replace the document the
 * site offers (utils/siteDocuments.ts) at the same time.
 *
 * Shared by the server (the built-in text of "The Service" page) and the
 * client — keep it free of imports.
 */

/** A value or principle: a card with an icon. */
export interface PlanStatement {
  icon: string
  title: string
  description: string
}

export const STRATEGIC_PLAN_TITLE = 'Strategic Plan 2026-2030'

export const STRATEGIC_PLAN_PATH = '/publications/strategic-plan'

/** The line on the Plan's cover and in its page footers. */
export const STRATEGIC_PLAN_THEME = 'Promoting Good Governance & Accountability'

export const MISSION_STATEMENT =
  "We promote good governance, transparency, accountability, and probity in Ghana's public " +
  'financial management system by auditing to recognised international standards and ' +
  'reporting our audit results and recommendations to Parliament.'

export const VISION_STATEMENT =
  'To become a world-class Supreme Audit Institution delivering professional, excellent and ' +
  'cost-effective auditing services.'

export const PHILOSOPHY = {
  title: 'Leading by Example to Guard the National Purse',
  paragraphs: [
    "The Service's philosophy is rooted in the belief that a transparent and accountable " +
      'public financial management system is the bedrock of national development. We do not ' +
      'merely find fault; we act as a catalyst for institutional improvement.',
    'By modernising our techniques through technology and upholding the highest ethical ' +
      'standards, we strive to inspire public trust and ensure that every cedi spent by the ' +
      'state delivers maximum value to the Ghanaian citizenry.'
  ]
} as const

/** The four strategic goals, in the Plan's order. */
export const STRATEGIC_GOALS: readonly string[] = [
  'Demonstrating value to stakeholders through enhanced audit quality and operational efficiency',
  'Enhanced accountability of audited entities',
  'Improved public awareness of the audit mandate and outcomes',
  'Integrating Environmental, Social and Governance (ESG) principles in our operations'
]

export const CORE_VALUES_INTRO =
  'Our core values define the character of the Service and guide the behaviour of every ' +
  'staff member. They are the standards by which we conduct ourselves and our work.'

export const CORE_VALUES: readonly PlanStatement[] = [
  {
    icon: 'heroicons:scale',
    title: 'Integrity',
    description:
      'We act with honesty, reliability, and in good faith. We adhere to the highest standards ' +
      'of behaviour, ensuring that our decisions are made solely in the public interest and ' +
      'are beyond suspicion.'
  },
  {
    icon: 'heroicons:building-library',
    title: 'Independence and Objectivity',
    description:
      'We remain free from external influence, political pressure, or personal interests that ' +
      'could compromise our professional judgment. Our findings are based strictly on ' +
      'evidence and impartial analysis.'
  },
  {
    icon: 'heroicons:trophy',
    title: 'Professionalism and Excellence',
    description:
      'We are committed to high-quality work, maintaining the technical competence and skills ' +
      'required to deliver world-class audit services. We pursue continuous learning and ' +
      'apply due care in every assignment.'
  },
  {
    icon: 'heroicons:lock-closed',
    title: 'Confidentiality',
    description:
      'We protect the information obtained during our audits, ensuring it is used only for ' +
      'official purposes and is not disclosed without authorisation, while balancing this ' +
      'with our duty of transparency.'
  },
  {
    icon: 'heroicons:eye',
    title: 'Accountability and Transparency',
    description:
      'We lead by example. Just as we hold auditees accountable, we are transparent about our ' +
      'own performance, use of resources, and the results we achieve.'
  },
  {
    icon: 'heroicons:user-group',
    title: 'Inclusivity and Respect',
    description:
      'We value the diversity of our workforce and stakeholders. We are committed to gender ' +
      'mainstreaming and providing an environment where all staff can contribute to their ' +
      'full potential.'
  }
]

export const GUIDING_PRINCIPLES_INTRO =
  'These principles underpin our operational approach and ensure we meet the International ' +
  'Standards of Supreme Audit Institutions (ISSAIs).'

export const GUIDING_PRINCIPLES: readonly PlanStatement[] = [
  {
    icon: 'heroicons:shield-check',
    title: 'Constitutional Independence',
    description:
      'We uphold the principle that the Auditor-General shall not be subject to the direction ' +
      'or control of any other person or authority in the performance of his or her functions.'
  },
  {
    icon: 'heroicons:heart',
    title: 'Public Interest and Stewardship',
    description:
      'Our primary duty is to the citizens of Ghana. We ensure that public resources are ' +
      'managed with economy, efficiency, and effectiveness.'
  },
  {
    icon: 'heroicons:clock',
    title: 'Timeliness and Relevance',
    description:
      'We recognise that for audit findings to be impactful, they must be delivered to ' +
      'Parliament and the public while they are still relevant for decision-making.'
  },
  {
    icon: 'heroicons:arrow-path',
    title: 'Effective Follow-up',
    description:
      'An audit is only complete when the implementation of its recommendations is concluded. ' +
      'We prioritise following up on the implementation of audit findings by auditees.'
  },
  {
    icon: 'heroicons:chat-bubble-left-right',
    title: 'Stakeholder Engagement',
    description:
      'We believe in active communication with Parliament, civil society, and the public to ' +
      'ensure our work is understood and utilised to demand accountability.'
  }
]
