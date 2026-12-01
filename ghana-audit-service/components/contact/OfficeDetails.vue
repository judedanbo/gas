<template>
  <!--
    An office's details in the "Our Offices Nationwide" list on /contact:
    address lines on the left, phone numbers and emails on the right (stacked
    in the compact variant). Whatever the office has not been given is left out.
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
          <span>
            <span class="sr-only">{{ row.label }}: </span>
            <a
              v-if="row.href"
              :href="row.href"
              class="text-primary dark:text-primary-200 hover:text-primary-dark dark:hover:text-primary break-all"
              >{{ row.lines[0] }}</a
            >
            <template v-for="(line, i) in row.lines" v-else :key="i">
              {{ line }}<br v-if="i < row.lines.length - 1" />
            </template>
          </span>
        </p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import type { Office } from '~/types'

  const props = withDefaults(defineProps<{ office: Office; compact?: boolean }>(), {
    compact: false
  })

  interface Row {
    key: string
    icon: string
    /** Read out before the value; the icon alone says nothing to a screen reader. */
    label: string
    lines: string[]
    href?: string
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
