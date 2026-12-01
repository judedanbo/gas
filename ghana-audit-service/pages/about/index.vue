<template>
  <div>
    <CommonBreadcrumb :crumbs="breadcrumbs" />

    <!-- Page Header -->
    <section class="page-header">
      <div class="container">
        <h1 class="text-4xl md:text-5xl font-heading font-bold mb-4">About Ghana Audit Service</h1>
        <p class="max-w-[700px] mx-auto text-lg text-white/90 leading-relaxed">
          Ghana's Supreme Audit Institution, established by the Constitution to ensure
          accountability and transparency in the management of public resources.
        </p>
      </div>
    </section>

    <!-- Overview Section -->
    <section class="section">
      <div class="container">
        <div class="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-10 items-center">
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              Who We Are
            </h2>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
              The Ghana Audit Service (GAS) is the Supreme Audit Institution (SAI) of the Republic
              of Ghana and one of the monitoring and accountability organs of the state. It is the
              Public Service institution through which the Auditor-General carries out the mandate
              given by the 1992 Constitution. For over {{ serviceSpan }}, we have been guardians of
              the public purse, ensuring that public funds are used efficiently, effectively, and in
              accordance with the law.
            </p>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
              With a constitutionally guaranteed mandate, the Service audits public offices across
              central and local government administrations, public educational institutions, public
              corporations, and all entities created by the Constitution or an Act of Parliament.
            </p>
            <!-- The home page figures (/admin/site-stats) -->
            <div
              v-if="overviewStats.length > 0"
              class="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700"
            >
              <UiStatGrid :stats="overviewStats" :columns="4" />
            </div>
          </div>
          <div class="flex justify-center">
            <div
              class="w-full max-w-[400px] aspect-[4/3] bg-gray-100 dark:bg-gray-800 rounded-lg flex flex-col items-center justify-center gap-4"
            >
              <Icon
                name="heroicons:building-library"
                class="w-16 h-16 text-primary dark:text-primary-200"
                aria-hidden="true"
              />
              <span class="text-gray-400 dark:text-gray-500 text-sm">GAS Headquarters</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Mission, Vision, Philosophy -->
    <section class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          title="Our Purpose"
          description="Guided by our commitment to public accountability"
        />
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <UiInfoCard
            icon="heroicons:flag"
            title="Our Mission"
            :description="MISSION_STATEMENT"
            variant="centered"
          />
          <UiInfoCard
            icon="heroicons:eye"
            title="Our Vision"
            :description="VISION_STATEMENT"
            variant="centered"
          />
        </div>
        <div
          class="mt-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 border-l-4 border-l-primary dark:border-l-primary-200 rounded-lg p-6 md:p-8"
        >
          <h3
            class="text-sm font-semibold uppercase tracking-wider text-primary dark:text-primary-200 mb-2"
          >
            Our Philosophy
          </h3>
          <p class="text-xl font-heading font-bold text-gray-900 dark:text-white m-0">
            {{ PHILOSOPHY.title }}
          </p>
          <p
            v-for="paragraph in PHILOSOPHY.paragraphs"
            :key="paragraph"
            class="text-gray-600 dark:text-gray-400 leading-relaxed mt-3 mb-0"
          >
            {{ paragraph }}
          </p>
        </div>
      </div>
    </section>

    <!-- Core Values -->
    <section class="section">
      <div class="container">
        <UiSectionHeader title="Our Core Values" :description="CORE_VALUES_INTRO" />
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <UiInfoCard
            v-for="value in CORE_VALUES"
            :key="value.title"
            :icon="value.icon"
            :title="value.title"
            :description="value.description"
          />
        </div>
      </div>
    </section>

    <!-- Guiding Principles -->
    <section class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader title="Our Guiding Principles" :description="GUIDING_PRINCIPLES_INTRO" />
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6">
          <UiInfoCard
            v-for="(principle, index) in GUIDING_PRINCIPLES"
            :key="principle.title"
            :icon="principle.icon"
            :title="principle.title"
            :description="principle.description"
            :class="index < 3 ? 'lg:col-span-2' : 'lg:col-span-3'"
          />
        </div>
      </div>
    </section>

    <!-- Strategic Goals -->
    <section class="section">
      <div class="container">
        <UiSectionHeader
          title="Our Strategic Goals"
          :description="`The four goals of our ${STRATEGIC_PLAN_TITLE}`"
        />
        <ol class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 list-none p-0 m-0">
          <li
            v-for="(goal, index) in STRATEGIC_GOALS"
            :key="goal"
            class="bg-gray-100 dark:bg-gray-800 rounded-lg p-6"
          >
            <span
              class="block text-xs font-semibold uppercase tracking-wider text-primary dark:text-primary-200 mb-2"
            >
              Goal {{ index + 1 }}
            </span>
            <span class="block font-semibold text-gray-900 dark:text-white leading-snug">
              {{ goal }}
            </span>
          </li>
        </ol>
        <div class="text-center mt-8">
          <NuxtLink :to="STRATEGIC_PLAN_PATH" class="btn-primary">
            View {{ STRATEGIC_PLAN_TITLE }}
          </NuxtLink>
        </div>
      </div>
    </section>

    <!-- Constitutional Mandate -->
    <section class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <div class="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-10">
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              Constitutional Mandate
            </h2>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-6">
              The 1992 Constitution (Articles 184, 187 and 286) gives the Auditor-General a broad
              mandate to audit public offices and report the findings to Parliament. Any public
              institution or body established by the Constitution or by an Act of Parliament
              automatically falls under the purview of the Auditor-General. Public offices include:
            </p>
            <UiCheckList :items="mandateItems" icon="check" divided />

            <h3 class="text-lg font-semibold text-gray-900 dark:text-white mt-10 mb-4">
              Powers and Safeguards
            </h3>
            <UiCheckList :items="mandatePowers" icon="check" divided />
          </div>
          <div>
            <div
              class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6"
            >
              <h3
                class="text-base mb-4 font-semibold flex items-center gap-2 text-gray-900 dark:text-white"
              >
                <Icon name="heroicons:document" class="w-5 h-5" aria-hidden="true" />
                Legal Framework
              </h3>
              <UiCheckList :items="legalFramework" icon="bullet" spacing="sm" icon-color="gray" />
              <UiViewAllLink
                to="/publications/applicable-laws"
                label="View All Applicable Laws"
                size="sm"
                class="mt-6"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- About Navigation Cards -->
    <section class="section">
      <div class="container">
        <UiSectionHeader
          title="Learn More About Us"
          description="Explore our history, leadership, and organizational structure"
        />
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <UiInfoCard
            v-for="nav in aboutNavigation"
            :key="nav.title"
            :icon="nav.icon"
            :title="nav.title"
            :description="nav.description"
            :to="nav.to"
            hover
          />
        </div>
      </div>
    </section>

    <!-- International Affiliations -->
    <section class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          title="International Affiliations"
          description="We work with global organizations to uphold international auditing standards"
        />
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <UiInfoCard
            v-for="affiliation in affiliations"
            :key="affiliation.name"
            :icon="affiliation.icon"
            :title="affiliation.name"
            :description="affiliation.description"
            variant="centered"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import {
    CORE_VALUES,
    CORE_VALUES_INTRO,
    GUIDING_PRINCIPLES,
    GUIDING_PRINCIPLES_INTRO,
    MISSION_STATEMENT,
    PHILOSOPHY,
    STRATEGIC_GOALS,
    STRATEGIC_PLAN_PATH,
    STRATEGIC_PLAN_TITLE,
    VISION_STATEMENT
  } from '~/utils/strategicPlan'
  import { YEARS_OF_SERVICE_STAT_KEY } from '~/utils/siteStats'

  // Overview statistics: the same four figures as the home page, set at
  // /admin/site-stats ("Home Page and About Us").
  const { stats: overviewStats } = useSiteStats('home')

  // The page's text names the years of service too, so it takes the number from
  // the same figure: "115 years". If an admin has hidden that figure the text
  // says "a century" rather than a number nobody maintains.
  const serviceSpan = computed(() => {
    const years = overviewStats.value.find(
      (stat) => stat.statKey === YEARS_OF_SERVICE_STAT_KEY
    )?.value
    return years ? `${years} years` : 'a century'
  })

  // Page meta
  useHead({
    title: 'About Us'
  })

  useSeoMeta({
    title: 'About Ghana Audit Service',
    description: () =>
      `Learn about the Ghana Audit Service - Ghana's Supreme Audit Institution with over ${serviceSpan.value} of service, ensuring accountability and transparency in public financial management.`,
    ogTitle: 'About Ghana Audit Service',
    ogDescription:
      "Ghana's Supreme Audit Institution ensuring accountability and transparency in public financial management."
  })

  // Breadcrumbs
  const breadcrumbs = [{ label: 'About Us', path: '/about' }]

  // Constitutional mandate (section 2 of the Strategic Plan 2026-2030)
  const mandateItems = [
    'The Central Bank and the courts',
    'Central government administrations: Ministries, Departments and Agencies',
    'Local government administrations: Metropolitan, Municipal and District Assemblies',
    'Public educational institutions',
    'Public corporations and other entities established by an Act of Parliament'
  ]

  const mandatePowers = [
    'The Auditor-General audits the half-yearly Foreign Exchange Receipts and Payments statements prepared by the Bank of Ghana and reports the findings to Parliament (Article 184).',
    'Public office holders declare their assets and liabilities to the Auditor-General before taking office, every four years after that and on leaving office (Article 286).',
    'The Auditor-General may disallow unlawful expenditure and surcharge those responsible for unauthorised spending, unaccounted funds, or losses arising from negligence or misconduct.',
    'In performing these functions, the Auditor-General is not subject to the direction or control of any other person or authority.',
    'The President, acting on the advice of the Council of State, may request the Auditor-General to audit the accounts of any such body in the public interest (Article 187(8)).'
  ]

  // Legal framework
  const legalFramework = [
    '1992 Constitution of Ghana (Articles 184, 187-189 and 286)',
    'Audit Service Act, 2000 (Act 584)',
    'Public Financial Management Act, 2016 (Act 921)',
    'Public Office Holders (Declaration of Assets and Disqualification) Act, 1998 (Act 550)',
    'Internal Audit Agency Act, 2003 (Act 658)'
  ]

  // About navigation
  const aboutNavigation = [
    {
      icon: 'heroicons:book-open',
      title: 'The Service',
      description: 'Our history, core functions, and the types of audit we conduct',
      to: '/about/the-service'
    },
    {
      icon: 'heroicons:users',
      title: 'Board Members',
      description: 'The Audit Service Board, which governs the Service',
      to: '/about/board-members'
    },
    {
      icon: 'heroicons:user-group',
      title: 'Management Team',
      description: 'The Auditor-General and the Deputy Auditors-General',
      to: '/about/management-team'
    },
    {
      icon: 'heroicons:building-office',
      title: 'Departmental Profile',
      description: 'Our six departments and the units that support them',
      to: '/about/departmental-profile'
    },
    {
      icon: 'heroicons:user',
      title: 'Past Auditors-General',
      description: 'The distinguished leaders who shaped our institution',
      to: '/about/past-auditors-general'
    },
    {
      icon: 'heroicons:flag',
      title: STRATEGIC_PLAN_TITLE,
      description: 'Our goals, targets, and how we will measure progress',
      to: STRATEGIC_PLAN_PATH
    }
  ]

  // International affiliations
  const affiliations = [
    {
      name: 'INTOSAI',
      icon: 'heroicons:globe-americas',
      description:
        'International Organization of Supreme Audit Institutions - the global umbrella organization for external government audit.'
    },
    {
      name: 'AFROSAI-E',
      icon: 'heroicons:globe-americas',
      description:
        'African Organisation of English-speaking Supreme Audit Institutions - promoting cooperation among African SAIs.'
    },
    {
      name: 'ISSAI',
      icon: 'heroicons:clipboard-document-list',
      description:
        'International Standards of Supreme Audit Institutions - the global auditing standards we adhere to.'
    },
    {
      name: 'INTOSAI-IDI',
      icon: 'heroicons:academic-cap',
      description:
        'INTOSAI Development Initiative - supporting capacity development for supreme audit institutions.'
    }
  ]
</script>
