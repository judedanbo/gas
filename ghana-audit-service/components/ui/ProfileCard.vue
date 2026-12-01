<template>
  <div :class="containerClasses">
    <!-- Avatar Section -->
    <div :class="avatarContainerClasses">
      <div :class="avatarClasses">
        <UiBaseImage
          v-if="image"
          :src="image"
          :alt="name"
          fallback-icon="heroicons:user"
          class="w-full h-full object-cover"
          loading="lazy"
        />
        <Icon v-else name="heroicons:user" class="w-28 h-28 text-gray-300" aria-hidden="true" />
      </div>
    </div>

    <!-- Content Section -->
    <div :class="contentClasses">
      <!-- Name. With `to` it is the card's link: the ::after covers the whole card
           (the root is `relative`), so the card is clickable everywhere while the
           link itself holds only the name and no other link is nested inside it. -->
      <h3 :class="nameClasses">
        <NuxtLink
          v-if="to"
          :to="to"
          class="text-inherit no-underline hover:no-underline after:absolute after:inset-0"
          >{{ name }}</NuxtLink
        >
        <template v-else>{{ name }}</template>
      </h3>

      <!-- Title/Position -->
      <p v-if="title" class="text-primary dark:text-primary-200 font-semibold mb-1">
        {{ title }}
      </p>

      <!-- Subtitle (e.g., tenure) -->
      <p v-if="subtitle" class="text-gray-500 dark:text-gray-400 text-sm mb-4">{{ subtitle }}</p>

      <!-- Badge -->
      <div v-if="badge" class="mb-4">
        <UiBadge :variant="badgeVariant" size="sm">{{ badge }}</UiBadge>
      </div>

      <p v-if="bio" class="text-gray-600 dark:text-gray-400 mb-4 line-clamp-4">{{ bio }}</p>

      <!-- Additional content slot -->
      <slot />

      <!-- Actions slot. In a linked card its links and buttons are raised above the
           card link's overlay, so they stay reachable; the space around them still
           belongs to the card link. -->
      <div v-if="$slots.actions" :class="actionsClasses">
        <slot name="actions" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  interface Props {
    name: string
    title?: string
    subtitle?: string
    bio?: string
    image?: string
    badge?: string
    badgeVariant?: 'primary' | 'secondary' | 'accent' | 'success' | 'info'
    layout?: 'horizontal' | 'vertical'
    size?: 'sm' | 'md' | 'lg'
    featured?: boolean
    compact?: boolean
    /**
     * Where the card leads (the person's profile). Makes the whole card clickable
     * through a link on the name. Use this instead of wrapping the card in a
     * `<NuxtLink>`: a wrapper would nest the links in `#actions` inside it, which is
     * invalid HTML and breaks hydration. Anything else a visitor can click or focus
     * goes in `#actions` — elsewhere in the card it would sit under the card link.
     */
    to?: string
  }

  const props = withDefaults(defineProps<Props>(), {
    layout: 'horizontal',
    size: 'md',
    featured: false,
    compact: false,
    badgeVariant: 'primary',
    title: undefined,
    subtitle: undefined,
    bio: undefined,
    image: undefined,
    badge: undefined,
    to: undefined
  })

  const containerClasses = computed(() => {
    const layout =
      props.layout === 'vertical'
        ? 'text-center'
        : 'grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 md:gap-10 items-start'
    // `relative` anchors the name link's overlay to the card; `isolate` keeps the
    // raised actions from stacking against anything outside it.
    return props.to ? `relative isolate ${layout}` : layout
  })

  const avatarContainerClasses = computed(() => {
    if (props.layout === 'vertical') {
      return 'flex justify-center mb-4'
    }
    return 'flex justify-center md:justify-start'
  })

  const avatarClasses = computed(() => {
    const sizes = {
      sm: 'w-[100px] h-[120px]',
      md: 'w-[150px] h-[180px]',
      lg: 'w-[220px] h-[280px]'
    }

    const base =
      'bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center overflow-hidden'
    const border = props.featured
      ? 'border-4 border-primary shadow-lg'
      : 'border border-gray-200 dark:border-gray-600'

    return [base, sizes[props.size], border].join(' ')
  })

  const contentClasses = computed(() => {
    if (props.layout === 'vertical') {
      return ''
    }
    return ''
  })

  const actionsClasses = computed(() => {
    const base = 'mt-4 pt-4 border-t border-gray-200 dark:border-gray-700'
    return props.to ? `${base} *:relative *:z-10` : base
  })

  const nameClasses = computed(() => {
    const sizes = {
      sm: 'text-lg',
      md: 'text-xl',
      lg: 'text-2xl'
    }
    return `${sizes[props.size]} font-bold text-gray-900 dark:text-white mb-1`
  })
</script>
