<template>
  <div>
    <!-- Page Header -->
    <section class="page-header">
      <div class="container">
        <component
          :is="embedded ? 'h2' : 'h1'"
          class="text-4xl md:text-5xl font-heading font-bold text-white mb-4"
        >
          {{ content.title }}
        </component>
        <p v-if="content.subtitle" class="max-w-[600px] mx-auto text-lg text-white/90">
          {{ content.subtitle }}
        </p>
      </div>
    </section>

    <!-- Introduction -->
    <section v-if="storyBody || content.story.figure" class="section">
      <div class="container">
        <div
          :class="
            content.story.figure
              ? 'grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-10 items-center'
              : 'max-w-4xl'
          "
        >
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              {{ content.story.title }}
            </h2>
            <!-- Rich text from the admin editor, sanitized in the script below. -->
            <!-- eslint-disable vue/no-v-html -->
            <div
              v-if="storyBody"
              class="prose dark:prose-invert max-w-none text-gray-600 dark:text-gray-400 leading-relaxed prose-p:my-0 [&>p+p]:mt-4"
              v-html="storyBody"
            />
            <!-- eslint-enable vue/no-v-html -->
          </div>
          <div v-if="content.story.figure">
            <div
              class="bg-gradient-to-br from-primary to-primary-dark text-white p-10 rounded-lg text-center"
            >
              <span class="block text-6xl font-bold text-accent leading-none mb-2">
                {{ content.story.figure }}
              </span>
              <span v-if="content.story.figureLabel" class="text-lg text-white/90">
                {{ content.story.figureLabel }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Historical Timeline -->
    <section v-if="content.timeline.items.length" class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          :title="content.timeline.title"
          :description="content.timeline.intro || undefined"
        />
        <ol class="timeline list-none p-0">
          <li
            v-for="(event, index) in content.timeline.items"
            :key="index"
            class="timeline-item"
            :class="{ 'timeline-item-right': index % 2 !== 0 }"
          >
            <div class="timeline-marker">
              <span class="timeline-year">{{ event.year }}</span>
            </div>
            <div class="timeline-content">
              <h3 class="text-primary dark:text-primary-200 text-lg font-semibold mb-2">
                {{ event.title }}
              </h3>
              <p v-if="event.description" class="text-gray-600 dark:text-gray-400 m-0 text-sm">
                {{ event.description }}
              </p>
            </div>
          </li>
        </ol>
      </div>
    </section>

    <!-- Core Functions -->
    <section v-if="content.functions.items.length" class="section">
      <div class="container">
        <UiSectionHeader
          :title="content.functions.title"
          :description="content.functions.intro || undefined"
        />
        <ul class="grid grid-cols-1 md:grid-cols-2 gap-6 list-none p-0 m-0">
          <li
            v-for="(func, index) in content.functions.items"
            :key="index"
            class="bg-gray-100 dark:bg-gray-800 rounded-lg p-6"
          >
            <Icon
              :name="func.icon"
              class="w-10 h-10 text-primary dark:text-primary-200 mb-4"
              aria-hidden="true"
            />
            <h3 class="text-base text-primary dark:text-primary-200 mb-2 font-semibold">
              {{ func.title }}
            </h3>
            <p v-if="func.description" class="text-gray-600 dark:text-gray-400 mb-4">
              {{ func.description }}
            </p>
            <UiCheckList
              v-if="func.points.length"
              :items="func.points"
              icon="bullet"
              spacing="sm"
            />
          </li>
        </ul>
      </div>
    </section>

    <!-- Types of Audits -->
    <section v-if="content.auditTypes.items.length" class="section bg-gray-50 dark:bg-gray-900">
      <div class="container">
        <UiSectionHeader
          :title="content.auditTypes.title"
          :description="content.auditTypes.intro || undefined"
        />
        <ul class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 list-none p-0 m-0">
          <li v-for="(audit, index) in content.auditTypes.items" :key="index">
            <UiInfoCard
              :icon="audit.icon"
              :title="audit.title"
              :description="audit.description || undefined"
              variant="centered"
              hover
              class="h-full"
            />
          </li>
        </ul>
      </div>
    </section>

    <!-- Audit Universe: the figures are site statistics (/admin/site-stats) -->
    <section v-if="stats.length || content.universe.items.length" class="section">
      <div class="container">
        <UiSectionHeader
          :title="content.universe.title"
          :description="content.universe.intro || undefined"
        />
        <UiStatGrid v-if="stats.length" :stats="stats" :columns="4" class="mb-10" />
        <ul
          v-if="content.universe.items.length"
          class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 list-none p-0 m-0"
        >
          <li
            v-for="(group, index) in content.universe.items"
            :key="index"
            class="bg-gray-100 dark:bg-gray-800 rounded-lg p-6"
          >
            <h3 class="text-primary dark:text-primary-200 text-base font-semibold mb-4">
              {{ group.title }}
            </h3>
            <UiCheckList
              v-if="group.entities.length"
              :items="group.entities"
              icon="bullet"
              spacing="sm"
              icon-color="gray"
            />
          </li>
        </ul>
      </div>
    </section>

    <!-- Independence -->
    <section
      v-if="content.independence.intro || content.independence.items.length"
      class="section bg-gradient-to-br from-primary to-primary-dark"
    >
      <div class="container">
        <div class="text-center max-w-[900px] mx-auto">
          <h2 class="text-2xl md:text-3xl font-heading font-bold text-white mb-4">
            {{ content.independence.title }}
          </h2>
          <p
            v-if="content.independence.intro"
            class="text-white/90 text-lg leading-relaxed whitespace-pre-line"
            :class="{ 'mb-10': content.independence.items.length }"
          >
            {{ content.independence.intro }}
          </p>
          <ul
            v-if="content.independence.items.length"
            class="grid grid-cols-1 gap-6 list-none p-0 m-0"
            :class="independenceColumns"
          >
            <li
              v-for="(item, index) in content.independence.items"
              :key="index"
              class="bg-white/10 rounded-lg p-6 text-center"
            >
              <Icon
                :name="item.icon"
                class="w-10 h-10 text-accent mx-auto mb-3"
                aria-hidden="true"
              />
              <h3 class="text-sm text-accent mb-2 font-semibold">{{ item.title }}</h3>
              <p v-if="item.description" class="text-white/80 text-sm m-0">
                {{ item.description }}
              </p>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Strategic Direction -->
    <section v-if="showStrategy" class="section">
      <div class="container">
        <div class="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-10 items-center">
          <div>
            <h2
              class="text-2xl md:text-3xl font-heading font-bold text-gray-900 dark:text-white mb-4"
            >
              {{ content.strategy.title }}
            </h2>
            <p
              v-if="content.strategy.body"
              class="text-gray-600 dark:text-gray-400 leading-relaxed mb-6 whitespace-pre-line"
            >
              {{ content.strategy.body }}
            </p>
            <UiCheckList
              v-if="content.strategy.goals.length"
              :items="content.strategy.goals"
              icon="check"
              divided
            />
            <template v-if="strategyLink">
              <a
                v-if="strategyLink.external"
                v-bind="strategyLink.attrs"
                class="btn-primary mt-6 inline-block"
              >
                {{ content.strategy.linkLabel }}
                <span aria-hidden="true">↗</span>
                <span class="sr-only">{{ $t('apps.opensInNewTab') }}</span>
              </a>
              <NuxtLink v-else v-bind="strategyLink.attrs" class="btn-primary mt-6 inline-block">
                {{ content.strategy.linkLabel }}
              </NuxtLink>
            </template>
          </div>
          <div>
            <UiBaseImage
              v-if="content.strategy.imageUrl"
              :src="content.strategy.imageUrl"
              :alt="content.strategy.imageAlt"
              class="w-full aspect-[4/3] object-cover rounded-lg"
            />
            <!-- No picture of its own: the cover of the Strategic Plan -->
            <UiBaseImage
              v-else
              :src="planCover.url"
              :alt="planCover.alt"
              :width="planCover.width"
              :height="planCover.height"
              sizes="xs:100vw sm:384px"
              fallback-icon="heroicons:chart-bar"
              class="block w-full max-w-sm h-auto aspect-[1000/1414] mx-auto rounded-lg shadow-lg ring-1 ring-black/10"
            />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import type { SiteStat } from '~/types'
  import { hasRichText, isSitePath, type TheServiceContent } from '~/utils/theServicePage'
  import { sanitizeHtml } from '~/utils/sanitizeHtml'
  import { SITE_DOCUMENTS } from '~/utils/siteDocuments'

  /**
   * The body of /about/the-service. The text comes from /admin/the-service
   * (already resolved for the visitor's language — see
   * resolveTheServiceContent()); a part of the page with nothing in it is not
   * shown. The admin page mounts this too, to preview unsaved text.
   */
  interface Props {
    content: TheServiceContent
    /** The "Our Audit Universe" figures (site statistics, section about_service). */
    stats?: SiteStat[]
    /** Shown inside another page (the admin preview): the title is not that page's h1. */
    embedded?: boolean
  }

  const props = withDefaults(defineProps<Props>(), {
    stats: () => [],
    embedded: false
  })

  const localePath = useLocalePath()

  /** Shown beside the strategic direction until a picture is uploaded for it. */
  const planCover = SITE_DOCUMENTS.strategicPlan.cover

  const storyBody = computed(() =>
    hasRichText(props.content.story.body) ? sanitizeHtml(props.content.story.body) : ''
  )

  const independenceColumns = computed(() => {
    const count = props.content.independence.items.length
    if (count >= 3) return 'md:grid-cols-3'
    if (count === 2) return 'md:grid-cols-2'
    return ''
  })

  /** The button: a page on this site, or another website in a new tab. */
  const strategyLink = computed(() => {
    const { linkLabel, linkUrl } = props.content.strategy
    if (!linkLabel || !linkUrl) return null
    if (isSitePath(linkUrl)) return { external: false, attrs: { to: localePath(linkUrl) } }
    return {
      external: true,
      attrs: { href: linkUrl, target: '_blank', rel: 'noopener noreferrer' }
    }
  })

  const showStrategy = computed(() => {
    const { body, goals, imageUrl } = props.content.strategy
    return !!body || goals.length > 0 || !!imageUrl || !!strategyLink.value
  })
</script>

<style scoped>
  /* Timeline - needs scoped styles for positioning */
  .timeline {
    @apply relative max-w-[900px] mx-auto;
  }

  .timeline::before {
    content: '';
    @apply absolute w-1 h-full bg-primary;
    left: 50%;
    transform: translateX(-50%);
  }

  .timeline-item {
    @apply flex justify-start py-6 relative;
  }

  .timeline-item-right {
    @apply justify-end;
  }

  .timeline-marker {
    @apply absolute z-10;
    left: 50%;
    transform: translateX(-50%);
  }

  /* A year, or a short label that may wrap inside the circle ("Present"). */
  .timeline-year {
    @apply flex items-center justify-center w-[70px] h-[70px] bg-primary text-white rounded-full font-bold text-sm text-center leading-tight;
  }

  .timeline-content {
    @apply w-[calc(50%-60px)] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6;
  }

  .timeline-item-right .timeline-content {
    @apply ml-auto;
  }

  @media (max-width: 767px) {
    .timeline::before {
      left: 35px;
    }

    .timeline-marker {
      left: 35px;
    }

    .timeline-year {
      @apply w-[50px] h-[50px] text-xs;
    }

    .timeline-content {
      width: calc(100% - 80px);
      margin-left: auto !important;
    }
  }
</style>
