<template>
  <div>
    <CommonBreadcrumb :crumbs="breadcrumbs" />
    <AboutTheServiceContent :content="content" :stats="universeStats" />
  </div>
</template>

<script setup lang="ts">
  import { THE_SERVICE_PAGE_PATH, defaultTheServiceContent } from '~/utils/theServicePage'

  /**
   * "The Service". Its text is managed at /admin/the-service, and the figures
   * under "Our Audit Universe" at /admin/site-stats.
   */
  const { t } = useI18n()
  const localePath = useLocalePath()

  // Universe statistics (admin-managed via /admin/site-stats)
  const { stats: universeStats } = useSiteStats('about_service')

  const { data } = await useTheServicePage()

  // A failed request shows the built-in page rather than nothing. (Such a
  // render is not kept by the page cache — see plugins/page-cache.server.ts.)
  const content = computed(() => data.value ?? defaultTheServiceContent())

  useHead({
    title: () => content.value.title
  })

  useSeoMeta({
    title: () => `${content.value.title} - Ghana Audit Service`,
    description: () => content.value.metaDescription || content.value.subtitle,
    ogTitle: () => `${content.value.title} - Ghana Audit Service`,
    ogDescription: () => content.value.subtitle || content.value.metaDescription
  })

  const breadcrumbs = computed(() => [
    { label: t('common.about'), path: localePath('/about') },
    { label: content.value.title, path: localePath(THE_SERVICE_PAGE_PATH) }
  ])
</script>
