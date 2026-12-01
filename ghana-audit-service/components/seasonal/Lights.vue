<template>
  <div
    aria-hidden="true"
    data-testid="seasonal-lights"
    class="seasonal-lights pointer-events-none absolute inset-x-0 bottom-0 z-10 h-4 translate-y-1/2 print:hidden"
    :class="{ 'seasonal-lights--animated': animated }"
  >
    <span class="seasonal-lights__wire" />
    <span
      v-for="bulb in BULBS"
      :key="bulb.name"
      class="seasonal-lights__bulbs"
      :style="{
        '--bulb-color': bulb.color,
        '--bulb-offset': bulb.offset,
        animationDelay: bulb.delay
      }"
    />
  </div>
</template>

<script setup lang="ts">
  /**
   * String lights along the bottom edge of the top bar (seasonal theme).
   * Decorative: hidden from screen readers and the pointer, never printed.
   * Absolutely positioned, so the page doesn't move when they appear.
   *
   * Each colour is one repeating layer of bulbs with a dark ring (red vanishes
   * on the green bar and gold on the white header without it). The layers glow
   * in turn — a 4.8 s fade, never a flash — and stand still when `animated` is
   * false (or under the global prefers-reduced-motion rule).
   */
  withDefaults(defineProps<{ animated?: boolean }>(), { animated: true })

  // Ghana red, gold, a light green and white: a bulb every 32 px, each colour 8 px on.
  const BULBS = [
    { name: 'red', color: '#CE1126', offset: '0px', delay: '0s' },
    { name: 'gold', color: '#FCD116', offset: '8px', delay: '0.6s' },
    { name: 'green', color: '#2FBF71', offset: '16px', delay: '1.2s' },
    { name: 'white', color: '#FFFFFF', offset: '24px', delay: '1.8s' }
  ]
</script>

<style scoped>
  .seasonal-lights__wire {
    position: absolute;
    inset-inline: 0;
    top: 3px;
    border-top: 1px solid rgb(0 0 0 / 0.35);
  }

  .seasonal-lights__bulbs {
    position: absolute;
    inset: 0;
    background-image: radial-gradient(
      circle at center,
      var(--bulb-color) 0 3.5px,
      rgb(0 0 0 / 0.45) 3.5px 4.5px,
      transparent 5px
    );
    background-size: 32px 16px;
    background-position: var(--bulb-offset) 0;
    background-repeat: repeat-x;
  }

  .seasonal-lights--animated .seasonal-lights__bulbs {
    animation: seasonal-glow 2.4s ease-in-out infinite alternate;
  }

  @keyframes seasonal-glow {
    from {
      opacity: 0.45;
    }
    to {
      opacity: 1;
    }
  }
</style>
