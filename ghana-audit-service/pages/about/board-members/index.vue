<template>
  <div>
    <CommonBreadcrumb :crumbs="breadcrumbs" />

    <!-- Page Header -->
    <section class="page-header">
      <div class="container">
        <h1 class="text-4xl md:text-5xl font-heading font-bold mb-4">Board Members</h1>
        <p class="max-w-[600px] mx-auto text-lg text-white/90">
          Meet the members of the Audit Service Board, the governing board of the Ghana Audit
          Service
        </p>
      </div>
    </section>

    <!-- Loading State -->
    <div v-if="pending" class="section">
      <div class="container flex justify-center py-12" role="status">
        <div
          class="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full"
        />
        <span class="sr-only">Loading board members...</span>
      </div>
    </div>

    <template v-else>
      <!-- Chairperson -->
      <section v-if="chairperson" class="section">
        <div class="container">
          <div class="max-w-[900px] mx-auto">
            <NuxtLink
              :to="`/about/board-members/${chairperson.slug}`"
              class="block no-underline text-inherit hover:no-underline"
            >
              <UiProfileCard
                :name="chairperson.name"
                :title="chairperson.title"
                :bio="getIntro(chairperson.bio)"
                :image="chairperson.photo"
                size="lg"
                featured
              >
                <template #default>
                  <UiBadge variant="accent" size="lg" class="mb-4">Chairperson</UiBadge>
                </template>
                <template v-if="chairperson.email" #actions>
                  <a
                    :href="`mailto:${chairperson.email}`"
                    class="no-underline hover:text-primary transition-colors"
                  >
                    <UiIconText icon="heroicons:envelope" color="default">{{
                      chairperson.email
                    }}</UiIconText>
                  </a>
                </template>
              </UiProfileCard>
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- Board Members -->
      <section
        v-if="members.length > 0"
        class="section"
        :class="{ 'bg-gray-50 dark:bg-gray-900': chairperson }"
      >
        <div class="container">
          <UiSectionHeader title="Members" description="Members of the governing board" />
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div
              v-for="member in members"
              :key="member.id"
              class="bg-gray-100 dark:bg-gray-800 rounded-lg p-6"
            >
              <NuxtLink
                :to="`/about/board-members/${member.slug}`"
                class="block no-underline text-inherit hover:no-underline"
              >
                <UiProfileCard
                  :name="member.name"
                  :title="member.title"
                  :bio="getIntro(member.bio)"
                  :image="member.photo"
                  size="sm"
                  layout="horizontal"
                >
                  <template #default>
                    <UiBadge variant="primary" size="sm" class="mb-2">Board Member</UiBadge>
                  </template>
                </UiProfileCard>
              </NuxtLink>
            </div>
          </div>
        </div>
      </section>

      <!-- Empty State -->
      <section v-if="!chairperson && members.length === 0" class="section">
        <div class="container text-center py-12">
          <Icon
            name="heroicons:user-group"
            class="w-16 h-16 text-primary dark:text-primary-200 mb-4 mx-auto"
            aria-hidden="true"
          />
          <p class="text-gray-600 dark:text-gray-400">
            Board member information will be available soon.
          </p>
        </div>
      </section>
    </template>

    <!-- The Board's composition and powers -->
    <section class="section">
      <div class="container">
        <UiSectionHeader
          title="The Audit Service Board"
          description="The Audit Service operates under a structured governance system led by the Board"
        />
        <div class="grid grid-cols-1 lg:grid-cols-[1fr_1.5fr] gap-8 items-start">
          <div class="bg-gray-100 dark:bg-gray-800 rounded-lg p-6">
            <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-3">Composition</h3>
            <p class="text-gray-600 dark:text-gray-400 leading-relaxed mb-4">
              The Board has seven members:
            </p>
            <UiCheckList :items="boardComposition" icon="bullet" spacing="sm" />
          </div>
          <div>
            <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Key Powers</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <UiInfoCard
                v-for="power in boardPowers"
                :key="power.title"
                :icon="power.icon"
                :title="power.title"
                :description="power.description"
                :heading-level="4"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Contact CTA -->
    <section class="section bg-gradient-to-br from-primary to-primary-dark">
      <div class="container">
        <div class="text-center max-w-[600px] mx-auto">
          <h2 class="text-2xl md:text-3xl font-heading font-bold text-white mb-4">
            Contact the Board
          </h2>
          <p class="text-white/90 leading-relaxed mb-8">
            For official inquiries to the Board, please contact our Public Relations Unit.
          </p>
          <div class="flex gap-4 justify-center flex-wrap">
            <a v-if="primaryEmail" :href="primaryEmail.href" class="btn-accent btn-lg"
              >Send Email</a
            >
            <NuxtLink
              to="/contact"
              class="btn border-2 border-white text-white hover:bg-white hover:text-primary"
              >Contact Page</NuxtLink
            >
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import type { BoardMember } from '~/types'
  import { parseBioSections } from '~/utils/parseBioSections'
  import { htmlToExcerpt } from '~/utils/htmlToPlainText'

  // "Send Email" writes to the head office's first email address (/admin/offices).
  const { primaryEmail } = useSiteContact()

  // Flattened to text: ProfileCard interpolates this, and admin-authored bios are HTML.
  function getIntro(bio?: string): string | undefined {
    if (!bio) return undefined
    const sections = parseBioSections(bio)
    // Prefer the untitled preamble, else the first section's content
    const content = sections.find((s) => s.heading === null)?.content || sections[0]?.content
    return htmlToExcerpt(content, 200) || undefined
  }

  useHead({ title: 'Board Members' })

  useSeoMeta({
    title: 'Board Members - Ghana Audit Service',
    description: 'Meet the members of the governing board of the Ghana Audit Service.',
    ogTitle: 'Board Members - Ghana Audit Service',
    ogDescription: 'Meet the members of the governing board of the Ghana Audit Service.'
  })

  const breadcrumbs = [
    { label: 'About Us', path: '/about' },
    { label: 'Board Members', path: '/about/board-members' }
  ]

  const { data: boardMembers, pending } = await useFetch<BoardMember[]>('/api/board-members')

  const chairperson = computed(
    () => boardMembers.value?.find((m) => m.role === 'chairperson') || null
  )

  // Everyone except the featured chairperson — filtering by id (not role) so an
  // unexpected second chairperson is still shown rather than silently dropped
  const members = computed(
    () => boardMembers.value?.filter((m) => m.id !== chairperson.value?.id) || []
  )

  // The Board as the Strategic Plan 2026-2030 describes it (section 7)
  const boardComposition = [
    'A Chairman',
    'The Auditor-General',
    'The Head of the Civil Service',
    'Four members appointed by the President'
  ]

  const boardPowers = [
    {
      icon: 'heroicons:user-group',
      title: 'Human Resources',
      description: 'Appoints staff and determines their terms and conditions of service.'
    },
    {
      icon: 'heroicons:building-office',
      title: 'Structure',
      description: 'Defines the technical expertise and organisational structure of the Service.'
    },
    {
      icon: 'heroicons:document-text',
      title: 'Regulations',
      description: 'Makes rules for the efficient administration of the Service.'
    },
    {
      icon: 'heroicons:banknotes',
      title: 'Estimates and Reporting',
      description:
        'Prepares and submits the annual estimates to the President, and the annual report and accounts, as the Audit Service Act requires.'
    }
  ]
</script>
