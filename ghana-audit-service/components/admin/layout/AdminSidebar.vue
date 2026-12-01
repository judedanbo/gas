<template>
  <aside
    :class="[
      'fixed top-0 left-0 z-50 h-screen bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 transition-all duration-300',
      isCollapsed ? 'w-16' : 'w-64',
      mobileOpen ? 'translate-x-0' : '-translate-x-full',
      'lg:translate-x-0'
    ]"
  >
    <!-- Logo -->
    <div
      class="flex items-center justify-between h-16 px-4 border-b border-gray-200 dark:border-gray-700"
    >
      <NuxtLink to="/admin" class="flex items-center gap-2">
        <div class="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
          <span class="text-white font-bold text-sm">GAS</span>
        </div>
        <span
          v-if="!isCollapsed"
          class="font-semibold text-gray-900 dark:text-white whitespace-nowrap"
        >
          Admin Panel
        </span>
      </NuxtLink>
      <button
        v-if="!isCollapsed"
        type="button"
        aria-label="Collapse sidebar"
        class="hidden lg:block p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
        @click="$emit('toggle')"
      >
        <svg
          class="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
          />
        </svg>
      </button>
    </div>

    <!-- Navigation -->
    <nav class="p-3 space-y-1 overflow-y-auto h-[calc(100vh-4rem)]">
      <!-- Dashboard -->
      <SidebarLink to="/admin" icon="home" label="Dashboard" :collapsed="isCollapsed" />
      <SidebarLink
        to="/admin/notifications"
        icon="bell"
        label="Notifications"
        :collapsed="isCollapsed"
      />
      <template v-if="hasModule('analytics')">
        <SidebarLink
          to="/admin/analytics"
          icon="chart-bar"
          label="Analytics"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/analytics/abuse"
          icon="shield-exclamation"
          label="Abuse"
          :collapsed="isCollapsed"
          :badge="criticalIncidents"
          :badge-label="criticalIncidentsLabel"
        />
        <SidebarLink
          to="/admin/analytics/capacity"
          icon="server"
          label="Capacity"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/analytics/insights"
          icon="light-bulb"
          label="Insights"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/analytics/geo"
          icon="globe-alt"
          label="Geo"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/analytics/report"
          icon="document-text"
          label="PDF Report"
          :collapsed="isCollapsed"
        />
      </template>

      <!-- Content Section -->
      <SidebarSection
        v-if="hasModule('reports') || hasModule('content')"
        title="Content"
        :collapsed="isCollapsed"
      >
        <SidebarLink
          v-if="hasModule('reports')"
          to="/admin/reports"
          icon="document-report"
          label="A-G Reports"
          :collapsed="isCollapsed"
        />
        <template v-if="hasModule('content')">
          <SidebarLink
            to="/admin/publications"
            icon="document-text"
            label="Publications"
            :collapsed="isCollapsed"
          />
          <SidebarLink to="/admin/news" icon="newspaper" label="News" :collapsed="isCollapsed" />
          <SidebarLink to="/admin/events" icon="calendar" label="Events" :collapsed="isCollapsed" />
          <SidebarLink
            to="/admin/popups"
            icon="speakerphone"
            label="Pop-ups"
            :collapsed="isCollapsed"
          />
          <SidebarLink
            to="/admin/seasonal-theme"
            icon="sparkles"
            label="Seasonal Theme"
            :collapsed="isCollapsed"
          />
          <SidebarLink
            to="/admin/site-stats"
            icon="chart-bar"
            label="Site Statistics"
            :collapsed="isCollapsed"
          />
          <SidebarLink
            to="/admin/carousel"
            icon="photograph"
            label="Home Carousel"
            :collapsed="isCollapsed"
          />
          <SidebarLink to="/admin/apps" icon="view-grid" label="Apps" :collapsed="isCollapsed" />
        </template>
      </SidebarSection>

      <!-- Careers Section -->
      <SidebarSection v-if="hasModule('careers')" title="Careers" :collapsed="isCollapsed">
        <SidebarLink
          to="/admin/vacancies"
          icon="briefcase"
          label="Vacancies"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/tenders"
          icon="document-duplicate"
          label="Tenders"
          :collapsed="isCollapsed"
        />
      </SidebarSection>

      <!-- Organization Section -->
      <SidebarSection
        v-if="hasModule('organization')"
        title="Organization"
        :collapsed="isCollapsed"
      >
        <SidebarLink
          to="/admin/auditor-general"
          icon="annotation"
          label="Auditor-General"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/past-auditors-general"
          icon="clock"
          label="Past Auditors-General"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/the-service"
          icon="library"
          label="The Service Page"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/management-team"
          icon="user-circle"
          label="Management Team"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/board-members"
          icon="user-group"
          label="Board Members"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/departments"
          icon="office-building"
          label="Departments"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/team-members"
          icon="users"
          label="Team Members"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/offices"
          icon="location-marker"
          label="Offices"
          :collapsed="isCollapsed"
        />
      </SidebarSection>

      <!-- Media Section -->
      <SidebarSection v-if="hasModule('media')" title="Media" :collapsed="isCollapsed">
        <SidebarLink
          to="/admin/gallery"
          icon="photograph"
          label="Gallery"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          to="/admin/videos"
          icon="video-camera"
          label="Videos"
          :collapsed="isCollapsed"
        />
      </SidebarSection>

      <!-- Settings Section -->
      <SidebarSection
        v-if="hasModule('content') || hasPermission('manage_users')"
        title="Settings"
        :collapsed="isCollapsed"
      >
        <SidebarLink
          v-if="hasModule('content')"
          to="/admin/tags"
          icon="tag"
          label="Tags"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          v-if="hasModule('content')"
          to="/admin/languages"
          icon="translate"
          label="Languages"
          :collapsed="isCollapsed"
        />
        <SidebarLink
          v-if="hasPermission('manage_users')"
          to="/admin/users"
          icon="user-group"
          label="Users"
          :collapsed="isCollapsed"
        />
      </SidebarSection>

      <!-- Activity Section -->
      <SidebarSection
        v-if="hasModule('analytics') || hasModule('communications')"
        title="Activity"
        :collapsed="isCollapsed"
      >
        <SidebarLink
          v-if="hasModule('analytics')"
          to="/admin/audit-logs"
          icon="clipboard-list"
          label="Audit Logs"
          :collapsed="isCollapsed"
        />
        <template v-if="hasModule('communications')">
          <SidebarLink
            to="/admin/newsletter"
            icon="mail"
            label="Newsletter"
            :collapsed="isCollapsed"
          />
          <SidebarLink
            to="/admin/contact-submissions"
            icon="chat-alt-2"
            label="Contact Forms"
            :collapsed="isCollapsed"
          />
        </template>
      </SidebarSection>
    </nav>

    <!-- Expand Button (collapsed state, desktop only) -->
    <button
      v-if="isCollapsed"
      type="button"
      aria-label="Expand sidebar"
      class="hidden lg:block absolute bottom-4 left-1/2 -translate-x-1/2 p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
      @click="$emit('toggle')"
    >
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M13 5l7 7-7 7M5 5l7 7-7 7"
        />
      </svg>
    </button>
  </aside>
</template>

<script setup lang="ts">
  interface Props {
    collapsed: boolean
    mobileOpen?: boolean
  }

  const props = defineProps<Props>()
  const emit = defineEmits<{
    toggle: []
    close: []
  }>()

  // On mobile the drawer is always shown expanded (with labels); the collapsed
  // icon-only state only applies to the desktop sidebar.
  const isCollapsed = computed(() => props.collapsed && !props.mobileOpen)

  const { hasPermission, hasModule } = useAdminAuth()

  // Critical abuse incidents in the last 24 hours, as a badge on "Abuse".
  // Polled every 5 minutes as background requests (they don't keep an idle
  // session alive); the Abuse page refreshes the same figures every minute.
  const ABUSE_POLL_MS = 5 * 60_000
  const { summary: abuseSummary, startPolling: startAbusePolling } = useAbuseSummary()
  const criticalIncidents = computed(() => abuseSummary.value?.critical.current ?? 0)
  const criticalIncidentsLabel = computed(() => {
    const n = criticalIncidents.value
    return `${n} critical incident${n === 1 ? '' : 's'} in the last 24 hours`
  })
  let stopAbusePolling: (() => void) | null = null
  watch(
    () => hasModule('analytics'),
    (allowed) => {
      if (allowed && !stopAbusePolling && import.meta.client) {
        stopAbusePolling = startAbusePolling(ABUSE_POLL_MS)
      } else if (!allowed && stopAbusePolling) {
        stopAbusePolling()
        stopAbusePolling = null
      }
    },
    { immediate: true }
  )
  onBeforeUnmount(() => stopAbusePolling?.())

  /* eslint-disable vue/one-component-per-file -- small colocated render-function helpers used only by this sidebar */

  // Sidebar Link Component
  const SidebarLink = defineComponent({
    props: {
      to: { type: String, required: true },
      icon: { type: String, required: true },
      label: { type: String, required: true },
      collapsed: { type: Boolean, default: false },
      /** A count to flag on the link (shown when above zero). */
      badge: { type: Number, default: 0 },
      /** What the count means, for screen readers and the tooltip. */
      badgeLabel: { type: String, default: '' }
    },
    setup(props) {
      const route = useRoute()
      const isActive = computed(() => {
        if (props.to === '/admin') {
          return route.path === '/admin'
        }
        return route.path.startsWith(props.to)
      })

      return () =>
        h(
          resolveComponent('NuxtLink'),
          {
            to: props.to,
            class: [
              'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
              isActive.value
                ? 'bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-200'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700',
              props.collapsed ? 'justify-center' : ''
            ],
            title: props.collapsed
              ? props.badge > 0
                ? `${props.label} — ${props.badgeLabel}`
                : props.label
              : undefined,
            onClick: () => emit('close')
          },
          () => {
            const flagged = props.badge > 0
            const icon = h('span', { class: 'relative inline-flex' }, [
              h(SidebarIcon, { name: props.icon }),
              flagged &&
                props.collapsed &&
                h('span', {
                  class:
                    'absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white dark:ring-gray-800',
                  'aria-hidden': 'true'
                })
            ])
            return [
              icon,
              !props.collapsed && h('span', props.label),
              flagged &&
                !props.collapsed &&
                h(
                  'span',
                  {
                    class:
                      'ml-auto min-w-[1.25rem] rounded-full bg-red-600 px-1.5 text-center text-xs font-semibold leading-5 text-white',
                    'aria-hidden': 'true'
                  },
                  props.badge > 99 ? '99+' : String(props.badge)
                ),
              flagged && h('span', { class: 'sr-only' }, `, ${props.badgeLabel}`)
            ]
          }
        )
    }
  })

  // Sidebar Section Component
  const SidebarSection = defineComponent({
    props: {
      title: { type: String, required: true },
      collapsed: { type: Boolean, default: false }
    },
    setup(props, { slots }) {
      return () =>
        h('div', { class: 'pt-4' }, [
          !props.collapsed &&
            h(
              'h3',
              {
                class:
                  'px-3 mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider'
              },
              props.title
            ),
          h('div', { class: 'space-y-1' }, slots.default?.())
        ])
    }
  })

  // Sidebar Icon Component
  const SidebarIcon = defineComponent({
    props: {
      name: { type: String, required: true }
    },
    setup(props) {
      const icons: Record<string, string> = {
        bell: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
        home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
        'document-report':
          'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
        'document-text':
          'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
        newspaper:
          'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z',
        calendar:
          'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
        briefcase:
          'M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
        'document-duplicate':
          'M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2',
        library: 'M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z',
        'office-building':
          'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
        users:
          'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
        'user-circle':
          'M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z',
        'location-marker':
          'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z',
        photograph:
          'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z',
        'video-camera':
          'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
        translate:
          'M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129',
        tag: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
        'user-group':
          'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
        'clipboard-list':
          'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01',
        mail: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
        annotation:
          'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z',
        'chat-alt-2':
          'M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z',
        'view-grid':
          'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
        sparkles:
          'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z',
        speakerphone:
          'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z',
        'chart-bar':
          'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
        'shield-exclamation':
          'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
        server: 'M5 12H3l9-9 9 9h-2M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7M5 12h14M9 16h6',
        clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
        'light-bulb':
          'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z'
      }

      return () =>
        h(
          'svg',
          {
            class: 'w-5 h-5 flex-shrink-0',
            fill: 'none',
            stroke: 'currentColor',
            viewBox: '0 0 24 24'
          },
          [
            h('path', {
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
              'stroke-width': '2',
              d: icons[props.name] || icons.home
            })
          ]
        )
    }
  })
</script>
