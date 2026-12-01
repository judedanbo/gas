<template>
  <div>
    <CommonBreadcrumb :crumbs="breadcrumbs" />

    <!-- Page Header -->
    <section class="page-header">
      <div class="container">
        <h1 class="text-4xl md:text-5xl font-heading font-bold mb-4">Past Auditors-General</h1>
        <p class="max-w-[600px] mx-auto text-lg text-white/90">
          Honoring the distinguished leaders who have shaped our institution
        </p>
      </div>
    </section>

    <!-- Current Auditor-General -->
    <section v-if="currentAG" class="section">
      <div class="container">
        <UiProfileCard
          :name="currentAG.name"
          :subtitle="currentAG.tenureStart ? formatTenure(currentAG.tenureStart) : undefined"
          :image="currentAG.photo"
          size="lg"
          featured
        >
          <template #default>
            <UiBadge variant="primary" size="lg" class="mb-4">Current Auditor-General</UiBadge>
          </template>
        </UiProfileCard>
      </div>
    </section>

    <!-- Past Auditors-General List -->
    <section v-if="pastAuditorsGeneral.length > 0" class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          title="Our Distinguished Predecessors"
          description="Leaders who established the foundation of public accountability in Ghana"
        />
        <div class="flex flex-col gap-6">
          <div
            v-for="(ag, index) in pastAuditorsGeneral"
            :key="ag.id"
            class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6 transition-all hover:border-primary dark:hover:border-primary-light hover:shadow-md"
            :class="{
              'border-primary dark:border-primary-light bg-primary/5 dark:bg-primary/20':
                index === 0
            }"
          >
            <UiProfileCard
              :name="ag.name"
              :subtitle="formatTenure(ag.tenureStart, ag.tenureEnd)"
              :image="ag.photo"
              size="sm"
              layout="horizontal"
            >
              <!-- In the slot, not `bio`: that prop is clamped to four lines -->
              <p
                v-if="ag.description"
                class="text-gray-600 dark:text-gray-400 leading-relaxed whitespace-pre-line m-0"
              >
                {{ ag.description }}
              </p>
            </UiProfileCard>
          </div>
        </div>
      </div>
    </section>

    <!-- Legacy Section -->
    <section class="section">
      <div class="container">
        <div class="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-10 items-center">
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              A Legacy of Excellence
            </h2>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
              The Auditors-General of Ghana have collectively built an institution known for its
              integrity, professionalism, and commitment to public service. Each leader has
              contributed to strengthening the culture of accountability and transparency that
              defines the Ghana Audit Service today.
            </p>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed">
              From the colonial era to the present day, these distinguished professionals have
              navigated changing political landscapes while maintaining the independence and
              credibility of the office.
            </p>
          </div>
          <UiStatGrid :stats="legacyStats" :columns="3" />
        </div>
      </div>
    </section>

    <!-- Role of the Auditor-General -->
    <section class="section bg-gradient-to-br from-primary to-primary-dark">
      <div class="container">
        <div class="text-center max-w-[1000px] mx-auto">
          <h2 class="text-2xl md:text-3xl font-heading font-bold text-white mb-4">
            The Role of the Auditor-General
          </h2>
          <p class="text-white/90 text-lg leading-relaxed mb-10">
            The Auditor-General leads the implementation of the mandate of the Ghana Audit Service
            and provides strategic leadership for the Service, under the broad mandate that the 1992
            Constitution gives the office to audit public offices.
          </p>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div
              v-for="role in agRoles"
              :key="role.title"
              class="bg-white/10 rounded-lg p-6 text-center"
            >
              <Icon
                :name="role.icon"
                class="w-12 h-12 mx-auto mb-3 text-accent"
                aria-hidden="true"
              />
              <h3 class="text-accent mb-2 font-semibold text-base">{{ role.title }}</h3>
              <p class="text-white/80 text-sm m-0 leading-relaxed">{{ role.description }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { formatTenure } from '~/utils/auditorGeneralTenure'

  useHead({ title: 'Past Auditors-General' })

  useSeoMeta({
    title: 'Past Auditors-General - Ghana Audit Service',
    description:
      'Learn about the distinguished Auditors-General who have led the Ghana Audit Service throughout its history.',
    ogTitle: 'Past Auditors-General - Ghana Audit Service',
    ogDescription: 'Honoring the distinguished leaders who have shaped our institution.'
  })

  const breadcrumbs = [
    { label: 'About Us', path: '/about' },
    { label: 'Past Auditors-General', path: '/about/past-auditors-general' }
  ]

  // The serving Auditor-General and the list of past holders come from the
  // database (admin: /admin/auditor-general and /admin/past-auditors-general).
  // Either section is left out when there is nothing to show — e.g. between a
  // holder being moved to the past list and the successor being entered.
  const { message: currentAG } = useAuditorGeneral()
  const { pastAuditorsGeneral } = usePastAuditorsGeneral()

  // A Legacy of Excellence statistics (admin-managed via /admin/site-stats)
  const { stats: legacyStats } = useSiteStats('about_legacy')

  const agRoles = [
    {
      icon: 'heroicons:scale',
      title: 'Constitutional Authority',
      description: 'Exercises a mandate set by Articles 184, 187 and 286 of the 1992 Constitution'
    },
    {
      icon: 'heroicons:pencil-square',
      title: 'Reporting to Parliament',
      description:
        "Submits annual reports on the public accounts, district assemblies, educational institutions and the Bank of Ghana's foreign exchange receipts and payments"
    },
    {
      icon: 'heroicons:shield-check',
      title: 'Independence',
      description: 'Not subject to the direction or control of any other person or authority'
    },
    {
      icon: 'heroicons:banknotes',
      title: 'Disallowance and Surcharge',
      description:
        'May disallow unlawful expenditure and surcharge those responsible for unauthorised spending or losses'
    }
  ]
</script>
