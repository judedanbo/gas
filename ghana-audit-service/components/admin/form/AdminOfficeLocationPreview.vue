<template>
  <!--
    The office's latitude / longitude on a small OpenStreetMap preview, so the
    editor can see the pin is on the office before saving. Map images are
    plain <img>s (allowed by the CSP's img-src https:); nothing is embedded.
  -->
  <div v-if="point" class="space-y-2">
    <div
      class="relative h-48 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-900"
    >
      <div class="absolute inset-0" role="img" :aria-label="mapLabel">
        <img
          v-for="tile in tiles"
          :key="tile.key"
          :src="tile.url"
          alt=""
          width="256"
          height="256"
          draggable="false"
          class="absolute max-w-none select-none pointer-events-none"
          :style="{ left: `calc(50% + ${tile.left}px)`, top: `calc(50% + ${tile.top}px)` }"
        />
        <!-- The pin's tip is the point. -->
        <svg
          class="absolute left-1/2 top-1/2 w-6 h-8 -translate-x-1/2 -translate-y-full text-secondary drop-shadow"
          viewBox="0 0 24 32"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            stroke="white"
            stroke-width="1.5"
            d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 7.6 10.5 19.5 10.5 19.5S22.5 19.6 22.5 12C22.5 6.2 17.8 1.5 12 1.5z"
          />
          <circle cx="12" cy="12" r="3.5" fill="white" />
        </svg>
      </div>

      <div
        class="absolute top-2 right-2 flex flex-col overflow-hidden rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-sm"
      >
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          :disabled="zoom >= MAP_ZOOM.max"
          @click="zoom++"
        >
          <Icon name="heroicons:plus" class="w-4 h-4" aria-hidden="true" />
          <span class="sr-only">Zoom in</span>
        </button>
        <button
          type="button"
          class="flex h-8 w-8 items-center justify-center border-t border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          :disabled="zoom <= MAP_ZOOM.min"
          @click="zoom--"
        >
          <Icon name="heroicons:minus" class="w-4 h-4" aria-hidden="true" />
          <span class="sr-only">Zoom out</span>
        </button>
      </div>

      <!-- Required by the OpenStreetMap tile usage policy. -->
      <a
        :href="OSM_COPYRIGHT_URL"
        target="_blank"
        rel="noopener noreferrer"
        class="absolute bottom-0 right-0 rounded-tl bg-white/90 px-1.5 py-0.5 text-[11px] text-gray-700 hover:underline"
        >© OpenStreetMap contributors<span class="sr-only"> (opens in a new tab)</span></a
      >
    </div>

    <p
      v-if="!inGhana"
      role="status"
      class="p-3 rounded-lg border text-sm bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
    >
      This point is outside Ghana. Check that the latitude and longitude are the right way round and
      that a minus sign has not been lost.
    </p>

    <p class="text-sm text-gray-500 dark:text-gray-400">
      The Contact page's "View on map" link opens this spot in Google Maps.
      <a
        :href="googleMapsUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="text-primary dark:text-primary-200 hover:underline"
        >Check it there<span class="sr-only"> (opens in a new tab)</span></a
      >.
    </p>
  </div>
  <p v-else-if="incomplete" class="text-sm text-gray-500 dark:text-gray-400">
    Enter both latitude and longitude to show the office on a map.
  </p>
</template>

<script setup lang="ts">
  import {
    MAP_ZOOM,
    OSM_COPYRIGHT_URL,
    formatCoordinate,
    isInGhana,
    mapLinkUrl,
    parseCoordinate,
    tilesAround,
    toCoordinates,
    type Coordinates
  } from '~/utils/officeLocation'

  const props = defineProps<{
    /** As typed in the form. */
    latitude: string
    longitude: string
  }>()

  // Enough map either side of the pin for the widest the card gets (full
  // width below the lg breakpoint) and the preview's height.
  const HALF_WIDTH = 512
  const HALF_HEIGHT = 128
  // Wait for a pause in typing, so the preview neither fetches map images for
  // every half-typed number nor flickers away while a "-" is being typed.
  const SETTLE_MS = 300

  const zoom = ref<number>(MAP_ZOOM.default)

  const typedPoint = computed(() => toCoordinates(props.latitude, props.longitude))
  const point = ref<Coordinates | null>(typedPoint.value)

  let timer: ReturnType<typeof setTimeout> | undefined
  watch(typedPoint, (next) => {
    clearTimeout(timer)
    timer = setTimeout(() => (point.value = next), SETTLE_MS)
  })
  onBeforeUnmount(() => clearTimeout(timer))

  const incomplete = computed(
    () => (parseCoordinate(props.latitude) === null) !== (parseCoordinate(props.longitude) === null)
  )

  const tiles = computed(() =>
    point.value ? tilesAround(point.value, zoom.value, HALF_WIDTH, HALF_HEIGHT) : []
  )
  const inGhana = computed(() => (point.value ? isInGhana(point.value) : true))
  const googleMapsUrl = computed(() => (point.value ? mapLinkUrl(point.value) : ''))
  const mapLabel = computed(() =>
    point.value
      ? `Map with a pin at latitude ${formatCoordinate(point.value.lat)}, longitude ${formatCoordinate(point.value.lng)}`
      : ''
  )
</script>
