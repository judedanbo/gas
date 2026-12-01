import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { parse } from 'vue/compiler-sfc'

/**
 * A link inside a link is invalid HTML. The browser's parser closes the outer
 * `<a>` early, so the server-rendered page stops matching what Vue hydrates
 * ("Hydration children mismatch"), and keyboard and screen-reader users get two
 * targets in one. It happens most easily through a slot: a `<NuxtLink>` around a
 * card whose slot holds an email or download link.
 *
 * To make a whole card clickable, link its title and stretch that link over the
 * card instead — `UiProfileCard`'s `to` prop, or `ReportsReportCard`.
 */

const root = resolve(__dirname, '../../..')

const LINK_TAGS = new Set(['a', 'NuxtLink', 'NuxtLinkLocale', 'RouterLink'])
// Components whose root element is the link, with their slots inside it.
const ALWAYS_LINKS = new Set(['UiDownloadButton'])
const LINKS_WHEN_GIVEN_TO = new Set(['UiBaseButton', 'UiInfoCard', 'UiTag'])

// The slice of the template AST this test reads.
interface TemplateNode {
  type: number
  tag?: string
  props?: { type: number; name: string; arg?: { content?: string } }[]
  children?: unknown[]
  loc: { start: { line: number } }
}

const ELEMENT = 1
const ATTRIBUTE = 6

function isLink(node: TemplateNode): boolean {
  const tag = node.tag ?? ''
  if (LINK_TAGS.has(tag) || ALWAYS_LINKS.has(tag)) return true
  if (!LINKS_WHEN_GIVEN_TO.has(tag)) return false
  return (node.props ?? []).some(
    (prop) => (prop.type === ATTRIBUTE ? prop.name : prop.arg?.content) === 'to'
  )
}

/** Every link that has another link above it in the same template. */
function nestedLinks(source: string, file: string): string[] {
  const { descriptor } = parse(source, { filename: file })
  const found: string[] = []

  function walk(node: TemplateNode, outer: TemplateNode | null) {
    const link = node.type === ELEMENT && isLink(node)
    if (link && outer) {
      found.push(
        `${file}:${node.loc.start.line} <${node.tag}> inside <${outer.tag}> (line ${outer.loc.start.line})`
      )
    }
    for (const child of node.children ?? []) {
      if (child && typeof child === 'object') walk(child as TemplateNode, link ? node : outer)
    }
  }

  const ast = descriptor.template?.ast
  if (ast) walk(ast as unknown as TemplateNode, null)
  return found
}

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return vueFiles(path)
    return name.endsWith('.vue') ? [path] : []
  })
}

describe('links inside links', () => {
  it('spots a link in the slot of a card that is wrapped in a link', () => {
    const page = `<template>
      <NuxtLink to="/about/board-members/chair">
        <UiProfileCard name="Chair">
          <template #actions><a href="mailto:chair@example.org">Email</a></template>
        </UiProfileCard>
      </NuxtLink>
    </template>`

    expect(nestedLinks(page, 'page.vue')).toEqual(['page.vue:4 <a> inside <NuxtLink> (line 2)'])
  })

  it('spots a link inside a component that renders as a link', () => {
    const page = `<template>
      <UiInfoCard to="/contact"><NuxtLink to="/about">About</NuxtLink></UiInfoCard>
      <UiInfoCard><NuxtLink to="/about">About</NuxtLink></UiInfoCard>
    </template>`

    expect(nestedLinks(page, 'page.vue')).toEqual([
      'page.vue:2 <NuxtLink> inside <UiInfoCard> (line 2)'
    ])
  })

  it('accepts a card that links from its name, with other links beside it', () => {
    const page = `<template>
      <UiProfileCard name="Chair" to="/about/board-members/chair">
        <template #actions><a href="mailto:chair@example.org">Email</a></template>
      </UiProfileCard>
    </template>`

    expect(nestedLinks(page, 'page.vue')).toEqual([])
  })

  it('are in no page, layout or component', () => {
    const found = ['pages', 'layouts', 'components']
      .flatMap((dir) => vueFiles(join(root, dir)))
      .flatMap((path) => nestedLinks(readFileSync(path, 'utf8'), relative(root, path)))

    expect(found).toEqual([])
  })
})
