<script setup lang="ts">
/**
 * A link alone on its line, as a card (shared/notebook/linkCards): a Jira task — its key, summary, status, who has
 * it, its type and priority (this person's Jira; a click — its card); a page — its icon, title, whole address and
 * description (read through the browser's profile; a click — the page, the wheel's click — in the app's browser).
 */
import { computed, onMounted, ref } from 'vue'
import { noteLinkUrl } from '@shared/noteEvents'
import type { LinkCard, LinkCardData } from '@shared/notebook/linkCards'
import Icon from '@renderer/components/Icon.vue'
import { issueOf } from '@renderer/lib/noteEvents'
import { linkInApp, openUrl } from '@renderer/lib/links'
import { openHint } from '@shared/notebook/linkActions'
import { jiraHint, opensLink } from '../editor/linkClick'
import { issueStatusClass, type RefCardAsk } from '../editor/eventChips'

const props = defineProps<{
  card: LinkCard
  notePath: string
  /** Its text shown to edit (a plain click in a note's editor; none — a click opens it). */
  edit?: () => void
  /** The note is in the reading mode now (a plain click opens the page). */
  reading?: () => boolean
}>()
/** The card's hint, said when it is pointed at (the reading mode may have changed since it was drawn). */
const hint = ref('')
function sayHint(): void {
  const c = props.card
  hint.value = !props.edit ? c.url : c.kind === 'jira' ? jiraHint(c.key, true) : openHint(c.url, !!props.reading?.())
}
const root = ref<HTMLElement>()
const issue = computed(() => (props.card.kind === 'jira' ? issueOf(props.card.key) : undefined))
const page = ref<LinkCardData>()
const failed = ref(false)
onMounted(() => {
  if (props.card.kind !== 'web') return
  window.qa
    .linkPreview(props.card.url)
    .then((p) => (page.value = p))
    .catch(() => (failed.value = true))
})
/** The whole address without its scheme (the card's second line; cut at its end when long). */
const bare = computed(() => {
  const url = props.card.url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  try {
    return decodeURI(url)
  } catch {
    return url
  }
})
/** The site's host (the title when the page could not be read). */
const host = computed(() => bare.value.split(/[/?#]/)[0])

/**
 * In a note's editor: a click — a task's card, any other link — its text to edit; Ctrl+click or the wheel's — the
 * page in the app's browser. Elsewhere: a known task — its card, else the page (the wheel — in the app's browser:
 * setupLinks clicks the card with linkInApp set).
 */
function go(e: MouseEvent): void {
  if (props.edit && opensLink(e)) return openUrl(props.card.url, true)
  if (props.edit && props.card.kind !== 'jira') return props.edit()
  const middle = !props.edit && (e.button === 1 || linkInApp())
  if (props.card.kind === 'jira' && (issue.value || props.edit) && !middle) {
    const r = root.value!.getBoundingClientRect()
    window.dispatchEvent(new CustomEvent<RefCardAsk>('qa:ref-card', { detail: { path: props.notePath, url: noteLinkUrl({ kind: 'jira', key: props.card.key }), x: r.left, y: r.bottom, from: root.value! } }))
    return
  }
  openUrl(props.card.url, middle)
}
</script>

<template>
  <span
    ref="root"
    class="tw:inline-flex tw:items-center tw:gap-10 tw:w-full tw:max-w-600 tw:min-w-0 tw:my-2 tw:py-7 tw:px-10 tw:border tw:border-border tw:rounded-[8px] tw:bg-panel tw:align-middle tw:cursor-pointer tw:select-none tw:hover:border-accent-line tw:[contain:inline-size]"
    :title="hint"
    data-link
    @mouseenter="sayHint"
    @mousedown.prevent
    @click="go"
  >
    <template v-if="card.kind === 'jira'">
      <Icon name="jira" :size="18" class="tw:flex-none tw:text-info-fg" />
      <span class="tw:flex tw:flex-col tw:flex-1 tw:min-w-0 tw:gap-2">
        <span class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:whitespace-nowrap">
          <b class="tw:flex-none tw:font-data tw:text-[12px] tw:text-info-fg">{{ card.key }}</b>
          <span class="tw:min-w-0 tw:truncate tw:text-text tw:text-[13px]">{{ issue?.summary ?? 'задачи нет в списке Jira этого компьютера' }}</span>
        </span>
        <span v-if="issue" class="tw:flex tw:items-center tw:gap-8 tw:min-w-0 tw:whitespace-nowrap tw:text-muted tw:text-[11.5px]">
          <span class="cm-ev-st tw:flex-none" :class="issueStatusClass(issue.category)">{{ issue.status }}</span>
          <span class="tw:flex-none">{{ issue.type }}</span>
          <span v-if="issue.priority" class="tw:flex-none">· {{ issue.priority }}</span>
          <span class="tw:min-w-0 tw:truncate">· {{ issue.assignee ?? 'не назначена' }}</span>
        </span>
      </span>
    </template>
    <template v-else>
      <img v-if="page?.icon" :src="page.icon" alt="" class="tw:flex-none tw:w-18 tw:h-18 tw:object-contain" />
      <Icon v-else name="globe" :size="18" class="tw:flex-none tw:text-muted" />
      <span class="tw:flex tw:flex-col tw:flex-1 tw:min-w-0 tw:gap-2">
        <span class="tw:min-w-0 tw:truncate tw:text-text tw:text-[13px]">{{ page?.title ?? (failed ? host : 'Загрузка…') }}</span>
        <span class="tw:min-w-0 tw:truncate tw:text-muted tw:text-[11px]">{{ bare }}</span>
        <span v-if="page?.description" class="tw:min-w-0 tw:truncate tw:text-text-2 tw:text-[12px]">{{ page.description }}</span>
      </span>
    </template>
  </span>
</template>
