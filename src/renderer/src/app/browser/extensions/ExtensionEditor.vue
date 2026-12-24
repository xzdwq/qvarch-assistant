<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { draftDirty, newDraft, rebaseDraft } from '@shared/extensions/draft'
import { sitesMatch, type BrowserExtension } from '@shared/extensions/model'
import CodeArea from '../../../components/CodeArea.vue'
import Icon from '../../../components/Icon.vue'
import { extDrafts, extensions } from '../../../lib/extensions'
import { useFlash } from '../../../lib/useFlash'
import ExtAccessSection from './ExtAccessSection.vue'
import ExtApiHelp from './ExtApiHelp.vue'
import ExtBackgroundSection from './ExtBackgroundSection.vue'
import ExtButtonsSection from './ExtButtonsSection.vue'
import ExtSearchSection from './ExtSearchSection.vue'
import { EXT_UI } from './extUi'

/**
 * One extension edited: its name, on / off, its sites, and its parts by tabs — the page (CSS, JS), the background
 * (code, the traffic, its console), the search in the answers, its buttons, the app's areas
 * it may use. Saved by hand (with the shown page
 * loaded again, when it is of its sites).
 */
const props = defineProps<{ extId: string; url?: string; tabId?: string }>()
const emit = defineEmits<{ back: [] }>()
/** The editor's parts. */
const SECTIONS = [
  { id: 'page', label: 'Страница', icon: 'code' },
  { id: 'background', label: 'Фон', icon: 'zap' },
  { id: 'search', label: 'Поиск', icon: 'search' },
  { id: 'buttons', label: 'Кнопки', icon: 'puzzle' },
  { id: 'access', label: 'Доступ', icon: 'lock' },
] as const
type Section = (typeof SECTIONS)[number]['id']
const section = ref<Section>('page')
const { shown: msg, flash } = useFlash<string>(2500)

const saved = computed(() => extensions.value.find((x) => x.id === props.extId))
const clone = (x: BrowserExtension) => JSON.parse(JSON.stringify(x)) as BrowserExtension
/** What is typed (kept while the panel is away: lib/extensions). */
const draft = computed(() => extDrafts[props.extId]?.draft)
watch(saved, (x) => x && (extDrafts[x.id] ??= newDraft(x)), { immediate: true })
const dirty = computed(() => draftDirty(extDrafts[props.extId], saved.value))
/** What is typed thrown away: the extension as saved. */
const discard = () => saved.value && (extDrafts[props.extId] = newDraft(saved.value))
/** Its sites as one line (comma or space between them). */
const sitesText = computed({
  get: () => draft.value?.sites.join(', ') ?? '',
  set: (v: string) => draft.value && (draft.value.sites = v.split(/[\s,]+/).filter(Boolean)),
})

async function save(reload = false): Promise<void> {
  if (!draft.value) return
  const sent = clone(draft.value)
  const x = await window.qa.extensions('put', sent)
  // (typed while it was being saved — stays; the rest as main took it)
  const d = extDrafts[x.id]
  if (d) rebaseDraft(d, x, sent)
  const here = reload && props.tabId && props.url && sitesMatch(x.sites, props.url)
  if (here) void window.qa.extensions('reapply', props.tabId!)
  flash(here ? 'Сохранено — страница обновлена' : 'Сохранено')
}
async function remove(): Promise<void> {
  const d = draft.value
  if (!d || !confirm(`Удалить расширение «${d.name}», его данные и всё, что нашёл его поиск?`)) return
  await window.qa.extensions('remove', d.id)
  emit('back')
}
</script>

<template>
  <div v-if="draft" class="tw:flex tw:flex-col tw:gap-8">
    <div class="tw:flex tw:items-center tw:gap-6">
      <button :class="EXT_UI.icon" title="К списку" @click="emit('back')"><Icon name="chevronLeft" :size="14" /></button>
      <input v-model="draft.name" class="tw:flex-1 tw:min-w-0 tw:h-28 tw:py-0 tw:px-8 tw:border tw:border-line-control tw:rounded-[6px] tw:bg-bg tw:text-text tw:font-semibold" spellcheck="false" />
      <label :class="EXT_UI.check" title="Расширение включено"><input v-model="draft.on" type="checkbox" />вкл</label>
      <button :class="EXT_UI.icon" title="Удалить расширение" @click="remove"><Icon name="trash" :size="13" /></button>
    </div>
    <label :class="EXT_UI.label">Сайты<input v-model.lazy="sitesText" :class="EXT_UI.field" spellcheck="false" placeholder="app.example.com, *.example.com, https://site/путь, * — все сайты" /></label>
    <label :class="EXT_UI.label" title="Страница этого адреса открыта в фоне, пока расширение включено: его скрипт и кнопки работают без открытой вкладки (плеер играет дальше). На панели — кнопка «Открыть во вкладке»; закрытая вкладка возвращается в фон"
      >Сайт в фоне<input v-model.lazy.trim="draft.keepOpen" :class="EXT_UI.field" spellcheck="false" placeholder="https://… — держать открытым в фоне (пусто — нет)"
    /></label>

    <div class="tw:flex tw:gap-2 tw:border-b tw:border-b-border">
      <button v-for="s in SECTIONS" :key="s.id" class="tw:inline-flex tw:items-center tw:gap-5 tw:h-26 tw:px-8 tw:border-0 tw:border-b-2 tw:border-b-transparent tw:bg-transparent tw:text-muted tw:text-[12px] tw:whitespace-nowrap tw:hover:text-text tw:[&.on]:border-b-accent tw:[&.on]:text-text-hi" :class="{ on: section === s.id }" @click="section = s.id"><Icon :name="s.icon" :size="12" />{{ s.label }}</button>
    </div>

    <template v-if="section === 'page'">
      <p :class="EXT_UI.cap">CSS — на каждой странице сайтов</p>
      <div class="ed"><CodeArea v-model="draft.css" lang="css" :min-height="60" placeholder=".banner, .promo { display: none !important }" /></div>
      <p :class="EXT_UI.cap">JS — на странице, когда она готова (qa — связь с расширением)</p>
      <div class="ed"><CodeArea v-model="draft.js" lang="javascript" :min-height="80" placeholder="document.querySelector('.ad')?.remove()" /></div>
      <ExtApiHelp part="page" />
    </template>
    <ExtBackgroundSection v-else-if="section === 'background'" :draft="draft" />
    <ExtSearchSection v-else-if="section === 'search'" :draft="draft" @flash="flash" />
    <ExtButtonsSection v-else-if="section === 'buttons' && saved" :ext="saved" />
    <ExtAccessSection v-else-if="section === 'access'" :draft="draft" />

    <div class="tw:sticky tw:bottom-0 tw:flex tw:items-center tw:gap-6 tw:py-6 tw:bg-panel">
      <button :class="EXT_UI.primary" :disabled="!dirty" @click="save(true)"><Icon name="check" :size="13" />Сохранить и обновить страницу</button>
      <button :class="EXT_UI.btn" :disabled="!dirty" @click="save()">Сохранить</button>
      <button v-if="dirty" :class="EXT_UI.icon" title="Отменить правки — вернуть сохранённое" @click="discard"><Icon name="undo" :size="13" /></button>
      <span class="tw:text-hook-saved tw:text-[11.5px]">{{ msg }}</span>
    </div>
  </div>
</template>

<style scoped src="./ExtensionEditor.css"></style>
