<template>
  <p class="truncate text-sm text-white" :title="tooltip" data-testid="seasonal-greeting">
    <span
      v-if="badge"
      class="seasonal-badge mr-2 inline-block rounded bg-accent px-1.5 align-middle text-[0.6875rem] font-semibold uppercase leading-4 tracking-wide text-gray-900"
      data-testid="seasonal-badge"
      >{{ badge }}</span
    >
    <NuxtLink
      v-if="isInternal"
      :to="localePath(linkUrl as string)"
      class="text-white underline-offset-2 hover:underline"
    >
      {{ text }}
    </NuxtLink>
    <a v-else-if="linkUrl" :href="linkUrl" class="text-white underline-offset-2 hover:underline">
      {{ text }}
    </a>
    <template v-else>{{ text }}</template>
  </p>
</template>

<script setup lang="ts">
  /**
   * The seasonal greeting in the top bar: one line of admin-written text,
   * optionally a link. Rendered as text, never HTML; white on the green bar
   * (6.61:1 — gold would fail at this size). Cut short with an ellipsis when it
   * doesn't fit; the tooltip has it all.
   *
   * `badge` (the launch's "New website") is a small gold label before the
   * text: gray-900 on the flag's gold (11.9:1), 16 px tall, so it stays under
   * the 24 px controls and the bar doesn't grow. It is outside the link.
   * High-contrast mode darkens the gold (130 100 0), so the label's text turns
   * white there (5.6:1); in dark high-contrast the gold is bright again.
   */
  const props = defineProps<{ text: string; linkUrl?: string | null; badge?: string | null }>()

  const localePath = useLocalePath()
  const isInternal = computed(() => Boolean(props.linkUrl?.startsWith('/')))
  const tooltip = computed(() => (props.badge ? `${props.badge}: ${props.text}` : props.text))
</script>

<style scoped>
  :global(:root.high-contrast:not(.dark)) .seasonal-badge {
    color: #fff;
  }
</style>
