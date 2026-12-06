<template>
  <button
    type="button"
    class="touch-target-area flex items-center justify-center rounded p-1 text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
    :aria-pressed="!optedOut"
    :title="optedOut ? $t(toggle.turnOnKey) : $t(toggle.turnOffKey)"
    data-testid="seasonal-toggle"
    @click="setEffectsOn(optedOut)"
  >
    <Icon :name="toggle.icon" class="h-4 w-4" aria-hidden="true" />
    <span class="sr-only">{{ $t(toggle.labelKey) }}</span>
  </button>
</template>

<script setup lang="ts">
  /**
   * Turns the seasonal decorations off and on for this visitor, for the rest
   * of the season — the "pause, stop, hide" control WCAG 2.2.2 asks for. Its
   * name, tooltips and icon are the live theme's (`toggle` in its preset:
   * "Festive effects" for Christmas, "Celebration effects" for the launch).
   * The name stays the same for the theme; aria-pressed says whether they are
   * on. 24 px, like the controls beside it, with a 44 px hit area.
   */
  const { optedOut, setEffectsOn, toggle } = useSeasonalTheme()
</script>
