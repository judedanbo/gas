<template>
  <svg
    aria-hidden="true"
    focusable="false"
    data-testid="seasonal-bunting"
    class="pointer-events-none absolute inset-x-0 top-full z-10 h-3 w-full print:hidden"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <pattern :id="patternId" width="54" height="12" patternUnits="userSpaceOnUse">
        <path d="M1 0 H17 L9 11 Z" fill="#CE1126" :stroke="EDGE" stroke-width="1" />
        <path d="M19 0 H35 L27 11 Z" fill="#FCD116" :stroke="EDGE" stroke-width="1" />
        <!-- The black star, as on the gold band of the flag -->
        <path
          d="M27 1.4 L27.68 3.27 L29.66 3.34 L28.09 4.56 L28.65 6.47 L27 5.35 L25.35 6.47 L25.91 4.56 L24.34 3.34 L26.32 3.27 Z"
          fill="#000000"
        />
        <path d="M37 0 H53 L45 11 Z" fill="#006B3F" :stroke="EDGE" stroke-width="1" />
      </pattern>
    </defs>
    <line x1="0" y1="0.5" x2="100%" y2="0.5" :stroke="EDGE" stroke-width="1" />
    <rect width="100%" height="12" :fill="`url(#${patternId})`" />
  </svg>
</template>

<script setup lang="ts">
  /**
   * Flag bunting along the bottom edge of the top bar (seasonal theme): red,
   * gold and green pennants, the gold one with the black star, hanging into the
   * header's top padding. Decorative: hidden from screen readers and the
   * pointer, never printed. It doesn't move, so it needs no motion check; it
   * is absolutely positioned, so the page doesn't move when it appears. It
   * takes the place of the string lights, which hang from the same edge.
   */
  // A dark edge, so the gold shows on white and the green on the dark header.
  const EDGE = 'rgba(0, 0, 0, 0.45)'

  const patternId = `seasonal-bunting-${useId()}`
</script>
