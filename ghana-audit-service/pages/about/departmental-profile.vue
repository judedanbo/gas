<template>
  <div>
    <CommonBreadcrumb :crumbs="breadcrumbs" />

    <!-- Page Header -->
    <section class="page-header">
      <div class="container">
        <h1>Departmental Profile</h1>
        <p class="max-w-[600px] mx-auto text-lg text-white/90">
          Our specialized departments driving audit excellence across Ghana
        </p>
      </div>
    </section>

    <!-- Overview -->
    <section class="section">
      <div class="container">
        <div class="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-10 items-center">
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              Our Organizational Structure
            </h2>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
              The Audit Service is made up of {{ departmentCountText }}. A Deputy Auditor-General
              (DAG) heads each department, supported by Assistant Auditors-General who serve as
              sector or regional heads. Most departments deliver audits across different parts of
              the public sector, while the Finance, Administration and Human Resource Department
              manages the Service's people, training, finances, budget and assets.
            </p>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed">
              In addition, operational support units work with the Auditor-General and the
              departments: Legal, Quality Assurance, Internal Audit, Public Relations, Parliamentary
              Affairs, and Planning, Research, Monitoring and Evaluation.
            </p>
          </div>
          <UiStatGrid :stats="overviewStats" :columns="3" variant="card" />
        </div>
      </div>
    </section>

    <!-- Departments — managed at /admin/departments -->
    <section class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          title="Our Departments"
          description="The departments of the Audit Service, each headed by a Deputy Auditor-General"
        />
        <div v-if="departmentCards.length > 0" class="flex flex-col gap-4">
          <UiAccordionItem
            v-for="dept in departmentCards"
            :key="dept.id"
            :title="dept.name"
            :icon="dept.icon"
            :subtitle="dept.subtitle"
          >
            <!-- eslint-disable vue/no-v-html -- content sanitized via sanitizeHtml() (DOMPurify) -->
            <div
              v-if="dept.descriptionHtml"
              class="prose dark:prose-invert max-w-none text-gray-600 dark:text-gray-400 leading-relaxed"
              v-html="dept.descriptionHtml"
            />
            <!-- eslint-enable vue/no-v-html -->
            <div
              v-if="dept.functions.length > 0 || dept.entities.length > 0"
              class="grid grid-cols-1 md:grid-cols-2 gap-6"
              :class="{ 'mt-6': dept.descriptionHtml }"
            >
              <div v-if="dept.functions.length > 0">
                <h4 class="text-sm text-primary dark:text-primary-200 font-semibold mb-2">
                  Key Functions
                </h4>
                <UiCheckList :items="dept.functions" icon="bullet" spacing="sm" />
              </div>
              <div v-if="dept.entities.length > 0">
                <h4 class="text-sm text-primary dark:text-primary-200 font-semibold mb-2">
                  Entities Audited
                </h4>
                <div class="flex flex-wrap gap-2">
                  <UiBadge
                    v-for="entity in dept.entities"
                    :key="entity"
                    variant="gray"
                    size="sm"
                    :uppercase="false"
                  >
                    {{ entity }}
                  </UiBadge>
                </div>
              </div>
            </div>
            <p
              v-if="
                !dept.descriptionHtml && dept.functions.length === 0 && dept.entities.length === 0
              "
              class="text-gray-600 dark:text-gray-400 m-0"
            >
              More information about this department will be published soon.
            </p>
          </UiAccordionItem>
        </div>
        <p v-else class="text-center text-gray-600 dark:text-gray-400" role="status">
          Department information is not available right now. Please check back shortly.
        </p>
      </div>
    </section>

    <!-- Finance, Administration and Human Resource Department -->
    <section class="section">
      <div class="container">
        <UiSectionHeader
          title="Finance, Administration and Human Resource Department"
          description="Manages the Service's human resources, training, finances, budget and assets through six units, each headed by a Director"
        />
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <UiInfoCard
            v-for="unit in financeAdminUnits"
            :key="unit.name"
            :icon="unit.icon"
            :title="unit.name"
            :description="unit.description"
            variant="horizontal"
            :bordered="true"
          />
        </div>
      </div>
    </section>

    <!-- Specialized Units -->
    <section class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          title="Operational Support Units"
          description="Units that support the Auditor-General and the departments"
        />
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <UiInfoCard
            v-for="unit in supportUnits"
            :key="unit.name"
            :icon="unit.icon"
            :title="unit.name"
            :description="unit.description"
            variant="horizontal"
            :bordered="true"
          />
        </div>
      </div>
    </section>

    <!-- Audit Methodology -->
    <section class="section">
      <div class="container">
        <div class="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-10">
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              Our Audit Methodology
            </h2>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-8">
              All departments follow standardized audit methodologies aligned with the International
              Standards of Supreme Audit Institutions (ISSAIs): the Financial (FAM), Compliance
              (CAM), Performance (PAM) and Information Systems (ISAM) audit methodologies. The Audit
              Management Information System (AMIS) supports the planning, execution, supervision,
              review, reporting and follow-up of audit work.
            </p>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div v-for="step in methodologySteps" :key="step.number" class="text-center">
                <div
                  class="w-[50px] h-[50px] flex items-center justify-center bg-primary text-white rounded-full text-xl font-bold mx-auto mb-3"
                >
                  {{ step.number }}
                </div>
                <h4 class="text-base mb-1 font-semibold text-gray-900 dark:text-white">
                  {{ step.title }}
                </h4>
                <p class="text-sm text-gray-600 dark:text-gray-400 m-0">{{ step.description }}</p>
              </div>
            </div>
          </div>
          <div v-if="isAuthenticated()" class="bg-gray-100 dark:bg-gray-800 rounded-lg p-6">
            <h3 class="mb-2 font-semibold text-gray-900 dark:text-white">AMIS Audit Manuals</h3>
            <p class="text-gray-600 dark:text-gray-400 text-sm mb-4">
              Our audit methodology is documented in comprehensive manuals:
            </p>
            <div class="flex flex-col gap-3">
              <NuxtLink
                v-for="manual in auditManuals"
                :key="manual.name"
                to="/publications/amis-manuals"
                class="flex items-center gap-3 p-3 bg-white dark:bg-gray-700 rounded-md no-underline text-gray-900 dark:text-white transition-all hover:bg-primary hover:text-white"
              >
                <Icon :name="manual.icon" class="w-5 h-5" aria-hidden="true" />
                <span>{{ manual.name }}</span>
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Staff Statistics -->
    <section class="section bg-gradient-to-br from-primary to-primary-dark">
      <div class="container">
        <div class="text-center">
          <h2 class="text-2xl md:text-3xl font-heading font-bold text-white mb-4">Our Workforce</h2>
          <p class="text-white/90 max-w-[600px] mx-auto mb-10">
            The Ghana Audit Service employs qualified professionals across various disciplines to
            deliver high-quality audit services. Our Strategic Plan 2026-2030 sets a target of at
            least 800 professional staff by 2030.
          </p>
          <!-- Figures set at /admin/site-stats -->
          <UiStatGrid
            v-if="workforceStats.length > 0"
            :stats="workforceStats"
            :columns="4"
            variant="transparent"
            class="max-w-[800px] mx-auto"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { sanitizeHtml } from '~/utils/sanitizeHtml'

  const { isAuthenticated } = useAdminAuth()

  useHead({ title: 'Departmental Profile' })

  useSeoMeta({
    title: 'Departmental Profile - Ghana Audit Service',
    description:
      'Explore the specialized departments of the Ghana Audit Service - our organizational structure, functions, and areas of expertise.',
    ogTitle: 'Departmental Profile - Ghana Audit Service',
    ogDescription: 'Our specialized departments driving audit excellence across Ghana.'
  })

  const breadcrumbs = [
    { label: 'About Us', path: '/about' },
    { label: 'Departmental Profile', path: '/about/departmental-profile' }
  ]

  // Departments come from the admin panel (/admin/departments): name,
  // description, functions, head and order.
  const { data: departments } = await useDepartments()

  // What the admin form does not hold yet, matched to a department by its
  // slug: the card icon and the "Entities Audited" list. A department without
  // an entry gets the default icon and no list. The lists follow the Strategic
  // Plan 2026-2030 (section 7, "The Six Pillars"), which has a Local Government
  // and an Educational Institutions Audit Department where the two EIDA zones
  // were: both sets are listed, so the page is right whichever the admin has.
  // Local Government's follows the department's own profile (Coverage of
  // Entities Audited, Partnership with Donors). Counts stay out of the badges:
  // they change, and belong in the description the admin edits.
  const DEFAULT_DEPARTMENT_ICON = 'heroicons:building-office'
  const DEPARTMENT_EXTRAS: Record<string, { icon: string; entities?: string[] }> = {
    'central-government-audit': {
      icon: 'heroicons:building-library',
      entities: ['Ministries', 'Departments', 'Agencies', 'Ghana Missions Abroad']
    },
    'commercial-audit': {
      icon: 'heroicons:briefcase',
      entities: [
        'Statutory Boards',
        'Public Corporations',
        'State Enterprises',
        'Petroleum Revenue'
      ]
    },
    'local-government-audit': {
      icon: 'heroicons:map',
      entities: [
        'Metropolitan Assemblies',
        'Municipal Assemblies',
        'District Assemblies',
        'National and Regional Houses of Chiefs',
        'Traditional Councils',
        'Donor-funded MMDA Projects'
      ]
    },
    'educational-institutions-audit': {
      icon: 'heroicons:academic-cap',
      entities: [
        'Pre-Tertiary Institutions',
        'Colleges of Education',
        'Public Universities',
        'Technical Universities'
      ]
    },
    'eida-southern-zone': {
      icon: 'heroicons:academic-cap',
      entities: [
        'Pre-Tertiary Institutions',
        'Tertiary Institutions',
        'MMDAs (Southern Zone)',
        'Traditional Councils'
      ]
    },
    'eida-northern-zone': {
      icon: 'heroicons:academic-cap',
      entities: [
        'Pre-Tertiary Institutions',
        'Tertiary Institutions',
        'MMDAs (Northern Zone)',
        'Traditional Councils'
      ]
    },
    'performance-special-audit': {
      icon: 'heroicons:chart-bar',
      entities: [
        'Government Programmes',
        'Infrastructure Projects',
        'Information Systems',
        'Environmental Management'
      ]
    },
    'finance-admin-hr': { icon: 'heroicons:building-office-2' }
  }

  /** A slug entered with or without "-department" on the end finds the same entry. */
  function departmentExtras(slug: string) {
    return DEPARTMENT_EXTRAS[slug] ?? DEPARTMENT_EXTRAS[slug.replace(/-department$/, '')]
  }

  const departmentCards = computed(() =>
    departments.value.map((dept) => {
      const extras = departmentExtras(dept.slug)
      const head = dept.head
        ? [dept.head.name, dept.head.position].filter(Boolean).join(', ')
        : 'Deputy Auditor-General'
      return {
        ...dept,
        descriptionHtml: sanitizeHtml(dept.description),
        icon: extras?.icon ?? DEFAULT_DEPARTMENT_ICON,
        entities: extras?.entities ?? [],
        subtitle: `Under: ${head}`
      }
    })
  )

  // The intro and the first tile count the departments the admin has
  // published. The fallback only shows if the list could not be loaded.
  const NUMBER_WORDS = [
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve'
  ]
  const departmentCount = computed(() => departments.value.length || 6)
  const departmentCountText = computed(() => {
    const count = departmentCount.value
    const word = NUMBER_WORDS[count - 1]
    const noun = count === 1 ? 'department' : 'departments'
    return word ? `${word} (${count}) ${noun}` : `${count} ${noun}`
  })

  // The units of the Finance, Administration and Human Resource Department and
  // the support units, as in the Plan's organogram (Figure 4.0) and section 7.
  const financeAdminUnits = [
    {
      name: 'Finance',
      icon: 'heroicons:calculator',
      description: 'Manages financial accounting and reporting for the Service.'
    },
    {
      name: 'Budget',
      icon: 'heroicons:chart-pie',
      description: 'Handles budget preparation, monitoring and expenditure control.'
    },
    {
      name: 'Administration & Human Resource',
      icon: 'heroicons:user-group',
      description: "Manages recruitment, placement and staff welfare, and the Service's assets."
    },
    {
      name: 'Procurement',
      icon: 'heroicons:shopping-cart',
      description: 'Handles purchasing and supply chain operations.'
    },
    {
      name: 'IPPD',
      icon: 'heroicons:banknotes',
      description:
        'Processes staff compensation through the Integrated Personnel and Payroll Database.'
    },
    {
      name: 'Training',
      icon: 'heroicons:academic-cap',
      description: 'Coordinates professional development and capacity building.'
    }
  ]

  const supportUnits = [
    {
      name: 'Legal',
      icon: 'heroicons:scale',
      description: 'Handles legal matters, prosecutions, surcharges and assets declarations.'
    },
    {
      name: 'Quality Assurance',
      icon: 'heroicons:clipboard-document-check',
      description:
        'Monitors audit quality and promotes compliance with standards and methodologies.'
    },
    {
      name: 'Internal Audit',
      icon: 'heroicons:magnifying-glass',
      description: 'Ensures internal risk management and governance within the Service.'
    },
    {
      name: 'Public Relations',
      icon: 'heroicons:megaphone',
      description: 'Links the Service to the media, civil society organisations and the public.'
    },
    {
      name: 'Parliamentary Affairs',
      icon: 'heroicons:building-library',
      description: 'Links the Service to Parliament, including the Public Accounts Committee.'
    },
    {
      name: 'Planning, Research, Monitoring & Evaluation',
      icon: 'heroicons:presentation-chart-line',
      description:
        'Coordinates the development of plans, conducts research, and monitors and evaluates performance.'
    }
  ]

  // The overview tiles. The first and last count what this page itself lists —
  // the published departments and the units above — so they cannot disagree
  // with it; the figures between them are set at /admin/site-stats.
  const { stats: structureStats } = useSiteStats('about_departments')
  const overviewStats = computed(() => [
    { icon: 'heroicons:building-office', value: departmentCount.value, label: 'Departments' },
    ...structureStats.value,
    {
      icon: 'heroicons:clipboard-document-list',
      value: supportUnits.length,
      label: 'Support Units'
    }
  ])

  const methodologySteps = [
    { number: 1, title: 'Planning', description: 'Risk assessment and audit planning' },
    { number: 2, title: 'Execution', description: 'Fieldwork and evidence gathering' },
    { number: 3, title: 'Reporting', description: 'Findings and recommendations' },
    { number: 4, title: 'Follow-up', description: 'Implementation monitoring' }
  ]

  const auditManuals = [
    { icon: 'heroicons:document-duplicate', name: 'Financial Audit Manual' },
    { icon: 'heroicons:document-duplicate', name: 'Compliance Audit Manual' },
    { icon: 'heroicons:document-duplicate', name: 'Performance Audit Manual' },
    { icon: 'heroicons:document-duplicate', name: 'IT Audit Manual' }
  ]

  // "Our Workforce" figures, set at /admin/site-stats
  const { stats: workforceStats } = useSiteStats('about_workforce')
</script>
