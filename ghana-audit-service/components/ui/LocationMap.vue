<template>
  <iframe
    :src="src"
    :title="title"
    class="block w-full border-0"
    loading="lazy"
    referrerpolicy="strict-origin-when-cross-origin"
    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  />
</template>

<script setup lang="ts">
  /**
   * OpenStreetMap's embeddable map with a marker on the point: pan, zoom and
   * OSM's own attribution. The CSP's frame-src allows www.openstreetmap.org
   * (nuxt.config.ts). Give it a height with a class (`h-64`). The sandbox lets
   * the map run its script and open OSM's links in a new tab, nothing more:
   * it cannot navigate this page.
   */
  import { osmEmbedUrl, type Coordinates } from '~/utils/officeLocation'

  const props = defineProps<{
    point: Coordinates
    /** Names the map for screen readers ("Map showing Bechem District"). */
    title: string
  }>()

  const src = computed(() => osmEmbedUrl(props.point))
</script>
