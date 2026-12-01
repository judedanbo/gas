<template>
  <div v-if="point" class="space-y-2">
    <div
      class="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-900"
    >
      <UiLocationMap :point="point" :title="mapTitle" class="h-56" />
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
      Visitors see this map on the Contact page, and "View on map" opens this spot in Google Maps.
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
  /**
   * The office's latitude / longitude on the embedded OpenStreetMap map the
   * Contact page shows (<UiLocationMap>), so the editor can see the pin is on
   * the office before saving.
   */
  import {
    formatCoordinate,
    isInGhana,
    mapLinkUrl,
    parseCoordinate,
    toCoordinates,
    type Coordinates
  } from '~/utils/officeLocation'

  const props = defineProps<{
    /** As typed in the form. */
    latitude: string
    longitude: string
  }>()

  // Wait for a pause in typing, so the map neither reloads for every
  // half-typed number nor flickers away while a "-" is being typed.
  const SETTLE_MS = 400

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

  const inGhana = computed(() => (point.value ? isInGhana(point.value) : true))
  const googleMapsUrl = computed(() => (point.value ? mapLinkUrl(point.value) : ''))
  const mapTitle = computed(() =>
    point.value
      ? `Map with a marker at latitude ${formatCoordinate(point.value.lat)}, longitude ${formatCoordinate(point.value.lng)}`
      : ''
  )
</script>
