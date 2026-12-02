<template>
  <LazySeasonalSnowfall v-if="showSnow" />
  <!-- The arrival burst first; any continuous confetti once it is over -->
  <LazySeasonalConfetti v-if="showBurst" mode="burst" @done="bursting = false" />
  <LazySeasonalConfetti v-else-if="showContinuousConfetti" mode="continuous" />
</template>

<script setup lang="ts">
  /**
   * Starts the seasonal theme on public pages (mounted once, in
   * layouts/default.vue) and shows what falls over the page: the snow and the
   * confetti. The lights, bunting, greeting and "Festive effects" button are in
   * the top bar (components/common/AppHeader.vue).
   *
   * Loaded once the page is up and the browser is idle, so it never competes
   * with the page itself. A visitor who starts on a page without the theme
   * (CitizensEye) gets it on the first page that has it; load() asks only once.
   */
  const route = useRoute()
  const localePath = useLocalePath()
  const { load, canAnimate, snowAllowed, continuousConfettiAllowed, burstDue, markBurstShown } =
    useSeasonalTheme()

  const onHomePage = computed(() => route.path === localePath('/'))
  const showSnow = computed(() => snowAllowed(onHomePage.value))
  const showContinuousConfetti = computed(() => continuousConfettiAllowed(onHomePage.value))

  // The arrival burst plays once per visit. It is marked as shown as it
  // starts, so moving to another page mid-burst doesn't start it again; the
  // "Festive effects" button, or the device asking for less motion, stops it
  // at once.
  const bursting = ref(false)
  const showBurst = computed(() => bursting.value && canAnimate.value)

  watch(
    burstDue,
    (due) => {
      if (!due || bursting.value) return
      bursting.value = true
      markBurstShown()
    },
    { immediate: true }
  )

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
