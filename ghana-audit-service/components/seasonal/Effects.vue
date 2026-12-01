<template>
  <LazySeasonalSnowfall v-if="showSnow" />
</template>

<script setup lang="ts">
  /**
   * Starts the seasonal theme on public pages (mounted once, in
   * layouts/default.vue) and shows the snow. The lights, greeting and
   * "Festive effects" button are in the top bar (components/common/AppHeader.vue).
   *
   * Loaded once the page is up and the browser is idle, so it never competes
   * with the page itself. A visitor who starts on a page without the theme
   * (CitizensEye) gets it on the first page that has it; load() asks only once.
   */
  const route = useRoute()
  const localePath = useLocalePath()
  const { load, snowAllowed } = useSeasonalTheme()

  const showSnow = computed(() => snowAllowed(route.path === localePath('/')))

  function whenIdle(task: () => void) {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => task(), { timeout: 3000 })
    else setTimeout(task, 300)
  }

  onMounted(() => {
    watch(
      () => route.path,
      () => whenIdle(() => void load()),
      { immediate: true }
    )
  })
</script>
