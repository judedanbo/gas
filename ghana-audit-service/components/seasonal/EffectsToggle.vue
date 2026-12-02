<template>
  <button
    type="button"
    class="touch-target-area flex items-center justify-center rounded p-1 text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
    :aria-pressed="!optedOut"
    :title="optedOut ? $t('seasonal.turnOn') : $t('seasonal.turnOff')"
    data-testid="seasonal-toggle"
    @click="setEffectsOn(optedOut)"
  >
    <Icon name="heroicons:sparkles" class="h-4 w-4" aria-hidden="true" />
    <span class="sr-only">{{ $t('seasonal.effects') }}</span>
  </button>
</template>

<script setup lang="ts">
  /**
   * Turns the seasonal decorations (snow, lights) off and on for this visitor,
   * for the rest of the season — the "pause, stop, hide" control WCAG 2.2.2
   * asks for. The name stays "Festive effects"; aria-pressed says whether they
   * are on. 24 px, like the controls beside it, with a 44 px hit area.
   */
  const { optedOut, setEffectsOn } = useSeasonalTheme()
</script>
