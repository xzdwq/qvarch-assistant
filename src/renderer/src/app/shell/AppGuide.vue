<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { findGuideSections } from '@shared/guideText'
import type { AppSection } from '@shared/appSections'
import Icon from '../../components/Icon.vue'
import Markdown from '../../components/Markdown.vue'
import { vFocusSelect as vFocus } from '../../lib/focusSelect'
import { useEscLayer } from '../../lib/usePopover'
import { GUIDE, guideStart } from '../sectionGuides'

/**
 * «Инструкция»: the one guide of the app — every section's chapters on the left (found by the build:
 * app/<id>/guide.ts), the chapter on the right, a search over all of them. Opens at the section it is asked from.
 */
const props = defineProps<{ section: AppSection }>()
const emit = defineEmits<{ close: [] }>()
const q = ref('')
const shown = computed(() => findGuideSections(GUIDE, q.value))
const groups = computed(() => [...new Set(shown.value.map((s) => s.group))])
const cur = ref(guideStart(props.section))
const sec = computed(() => shown.value.find((s) => s.id === cur.value) ?? shown.value[0])
const body = ref<HTMLElement>()
function pick(id: string): void {
  cur.value = id
  void nextTick(() => body.value?.scrollTo({ top: 0 }))
}
useEscLayer(ref(true), () => emit('close'))
/** The chapter it opens at is in sight in the list. */
const vSeen = { mounted: (el: HTMLElement, b: { value: boolean }) => b.value && el.scrollIntoView({ block: 'center' }) }
</script>

<template>
  <Teleport to="body">
    <div class="hl-back tw:fixed tw:inset-0 tw:z-1800 tw:grid tw:place-items-center tw:bg-scrim-soft" @mousedown.self="emit('close')">
      <div class="hl tw:flex tw:w-[min(980px,calc(100vw-32px))] tw:h-[min(720px,calc(100vh-48px))] tw:border tw:border-border-2 tw:rounded-r3 tw:bg-panel tw:shadow-pop tw:overflow-hidden" role="dialog" aria-label="Инструкция">
        <nav class="tw:flex tw:flex-[0_0_250px] tw:min-w-0 tw:flex-col tw:border-r tw:border-r-border">
          <label class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:m-8 tw:py-0 tw:px-8 tw:border tw:border-border tw:rounded-[5px] tw:bg-field tw:text-muted"><Icon name="search" :size="12" /><input v-model="q" v-focus class="tw:flex-1 tw:min-w-0 tw:h-28 tw:border-0 tw:bg-transparent tw:text-text tw:[font:inherit]" placeholder="Поиск по инструкции" spellcheck="false" /></label>
          <div class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:gap-1 tw:pt-0 tw:px-8 tw:pb-10 tw:overflow-y-auto">
            <template v-for="g in groups" :key="g">
              <p class="tw:mt-10 tw:mr-8 tw:mb-4 tw:ml-8 tw:text-muted tw:text-[11px] tw:font-semibold tw:tracking-[0.04em] tw:uppercase">{{ g }}</p>
              <button v-for="s in shown.filter((x) => x.group === g)" :key="s.id" v-seen="s.id === cur" class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:h-30 tw:py-0 tw:px-8 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-text-2 tw:text-left tw:whitespace-nowrap tw:hover:not-[&.on]:bg-hover tw:hover:not-[&.on]:text-text tw:[&.on]:bg-accent/16 tw:[&.on]:text-text" :class="{ on: sec?.id === s.id }" :title="s.title" @click="pick(s.id)"><Icon :name="s.icon" :size="13" class="tw:flex-none" /><span class="tw:min-w-0 tw:truncate">{{ s.title }}</span></button>
            </template>
            <p v-if="!shown.length" class="tw:m-8 tw:text-muted">Ничего не найдено</p>
          </div>
        </nav>
        <section ref="body" class="tw:flex-1 tw:min-w-0 tw:overflow-y-auto">
          <header class="tw:sticky tw:top-0 tw:z-1 tw:flex tw:items-center tw:gap-8 tw:pt-14 tw:pr-20 tw:pb-8 tw:pl-20 tw:bg-panel">
            <h2 class="tw:flex-1 tw:min-w-0 tw:m-0 tw:text-[18px] tw:truncate">{{ sec?.title }}</h2>
            <button class="tw:flex-none tw:grid tw:place-items-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-[5px] tw:bg-transparent tw:text-text-2 tw:hover:bg-hover" title="Закрыть (Esc)" @click="emit('close')"><Icon name="x" :size="14" /></button>
          </header>
          <div v-if="sec" class="tw:pt-0 tw:pr-20 tw:pb-24 tw:pl-20">
            <Markdown v-if="'md' in sec" :key="sec.id" :text="sec.md" />
            <!-- (the guide's own static text — no one else's) -->
            <div v-else class="hl-body tw:text-text tw:text-[13.5px] tw:leading-[1.55]" v-html="sec.html"></div>
          </div>
        </section>
      </div>
    </div>
  </Teleport>
</template>

<style scoped src="./AppGuide.css"></style>
