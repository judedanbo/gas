<template>
  <section class="section bg-gray-50 dark:bg-gray-900">
    <div class="container">
      <UiSectionHeader
        title="About Audit Service"
        description="Established over a century ago, we continue to uphold the highest standards of public accountability."
      />
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <UiInfoCard
          v-for="card in aboutCards"
          :key="card.title"
          :icon="card.icon"
          :title="card.title"
          :description="card.description"
          variant="centered"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { MISSION_STATEMENT, VISION_STATEMENT } from '~/utils/strategicPlan'

  const aboutCards = [
    {
      icon: 'heroicons:building-library',
      title: 'Who We Are',
      description:
        'The Supreme Audit Institution of Ghana and one of the monitoring and accountability organs of the state.'
    },
    {
      icon: 'heroicons:flag',
      title: 'Our Mission',
      description: MISSION_STATEMENT
    },
    {
      icon: 'heroicons:eye',
      title: 'Our Vision',
      description: VISION_STATEMENT
    },
    {
      icon: 'heroicons:document',
      title: 'Our Mandate',
      description:
        'A constitutional mandate to audit all public offices and report our findings and recommendations to Parliament.'
    }
  ]
</script>
