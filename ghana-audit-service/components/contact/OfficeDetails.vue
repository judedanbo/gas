<template>
  <!--
    An office's details in the "Our Offices Nationwide" list on /contact:
    address lines on the left, phone numbers and emails on the right (stacked
    in the compact variant). Whatever the office has not been given is left out.
    An office with a location gets "Show map", which opens an embedded map
    below its details (nothing is loaded from OpenStreetMap until then), and
    "View on map" (Google Maps, new tab).
  -->
  <div
    :class="
      compact
        ? 'space-y-1.5 text-xs text-gray-600 dark:text-gray-400'
        : 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm text-gray-600 dark:text-gray-400'
    "
  >
    <template v-for="(rows, index) in groups" :key="index">
      <div v-if="rows.length" :class="compact ? 'space-y-1.5' : 'space-y-2'">
        <p
          v-for="row in rows"
          :key="row.key"
          class="flex items-start"
          :class="compact ? 'gap-1.5' : 'gap-2'"
        >
          <Icon
            :name="row.icon"
            class="text-gray-400 mt-0.5 flex-shrink-0"
            :class="compact ? 'w-3.5 h-3.5' : 'w-4 h-4'"
            aria-hidden="true"
          />
          <span v-if="row.mapToggle" class="flex flex-wrap gap-x-3 gap-y-1">
            <button
              type="button"
              class="font-medium text-primary dark:text-primary-200 hover:text-primary-dark dark:hover:text-primary hover:underline"
              :aria-expanded="mapOpen"
              :aria-controls="mapId"
              @click="mapOpen = !mapOpen"
            >
              {{ mapOpen ? hideMapLabel : showMapLabel
              }}<span class="sr-only">, {{ office.name }}</span>
            </button>
            <a
              :href="row.href"
              target="_blank"
              rel="noopener noreferrer"
              class="text-primary dark:text-primary-200 hover:text-primary-dark dark:hover:text-primary"
              >{{ row.lines[0]
              }}<span v-if="row.linkContext" class="sr-only">, {{ row.linkContext }}</span></a
            >
          </span>
          <span v-else>
            <span v-if="row.label" class="sr-only">{{ row.label }}: </span>
            <a
              v-if="row.href"
              :href="row.href"
              :target="row.external ? '_blank' : undefined"
              :rel="row.external ? 'noopener noreferrer' : undefined"
              class="text-primary dark:text-primary-200 hover:text-primary-dark dark:hover:text-primary"
              :class="{ 'break-all': !row.external }"
              >{{ row.lines[0]
              }}<span v-if="row.linkContext" class="sr-only">, {{ row.linkContext }}</span></a
            >
            <template v-for="(line, i) in row.lines" v-else :key="i">
              {{ line }}<br v-if="i < row.lines.length - 1" />
            </template>
          </span>
        </p>
      </div>
    </template>
    <div
      v-if="office.coordinates"
      :id="mapId"
      :hidden="!mapOpen"
      class="sm:col-span-2 mt-1 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700"
    >
      <UiLocationMap
        v-if="mapOpen"
        :point="office.coordinates"
        :title="mapTitle"
        :class="compact ? 'h-48' : 'h-64'"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { Office } from '~/types'
  import { mapLinkUrl } from '~/utils/officeLocation'

  const props = withDefaults(defineProps<{ office: Office; compact?: boolean }>(), {
    compact: false
  })

  const { t } = useI18n()

  // The embedded map loads only once the visitor asks for it.
  const mapOpen = ref(false)
  const mapId = `office-map-${useId()}`
  const showMapLabel = computed(() => t('contact.showMap'))
  const hideMapLabel = computed(() => t('contact.hideMap'))
  const mapTitle = computed(() => t('contact.mapTitle', { name: props.office.name }))

  interface Row {
    key: string
    icon: string
    /**
     * Read out before the value; the icon alone says nothing to a screen
     * reader. Left out for a link whose text says what it is.
     */
    label?: string
    lines: string[]
    href?: string
    /** Opens in a new tab. */
    external?: boolean
    /** Read out after the link text, so each office's link can be told apart. */
    linkContext?: string
    /** The location row: "Show map" (embedded map) beside the "View on map" link. */
    mapToggle?: boolean
  }

  const groups = computed<Row[][]>(() => {
    const office = props.office
    const where: Row[] = []
    if (office.address) {
      where.push({
        key: 'address',
        icon: 'heroicons:map-pin',
        label: 'Address',
        lines: [office.address]
      })
    }
    if (office.digitalAddress) {
      where.push({
        key: 'digital',
        icon: 'heroicons:globe-alt',
        label: 'Digital address',
        lines: [office.digitalAddress]
      })
    }
    if (office.coordinates) {
      where.push({
        key: 'map',
        icon: 'heroicons:map',
        lines: [t('contact.viewOnMap')],
        href: mapLinkUrl(office.coordinates),
        external: true,
        linkContext: `${office.name} ${t('contact.opensInNewTab')}`,
        mapToggle: true
      })
    }
    if (office.postalLines?.length) {
      where.push({
        key: 'postal',
        icon: 'heroicons:inbox',
        label: 'Postal address',
        lines: [office.postalLines.join(', ')]
      })
    }
    const hours = [...(office.workingHours ?? []), office.workingHoursNote].filter(
      (line): line is string => Boolean(line)
    )
    if (hours.length) {
      where.push({ key: 'hours', icon: 'heroicons:clock', label: 'Working hours', lines: hours })
    }

    const reach: Row[] = [
      ...(office.phones ?? []).map((phone) => ({
        key: `phone-${phone}`,
        icon: 'heroicons:phone',
        label: 'Phone',
        lines: [phone]
      })),
      ...(office.emails ?? []).map((email) => ({
        key: `email-${email}`,
        icon: 'heroicons:envelope',
        label: 'Email',
        lines: [email],
        href: `mailto:${email}`
      }))
    ]

    return [where, reach]
  })
</script>
