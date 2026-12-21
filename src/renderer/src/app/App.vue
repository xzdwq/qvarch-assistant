<script setup lang="ts">
import ImageMenu from '../components/ImageMenu.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { AppCommand } from '@shared/api'
import type { PublicSettings } from '@shared/types'
import Icon from '../components/Icon.vue'
import ZoomChip from '../components/ZoomChip.vue'
import { setKinds } from '../lib/palette'
import { setAttrDefs } from '../lib/attributes'
import { SECTION_VIEWS } from './sectionViews'
import TermDock from './terminal/TermDock.vue'
import TermSlot from './terminal/TermSlot.vue'
import { listenTermKey, termEver, termTarget } from '../lib/termDock'
import SeriesAsk from '../components/SeriesAsk.vue'
import StatusBar from '../components/StatusBar.vue'
import { todayKey } from '../lib/today'
import { setupLinks } from '../lib/links'
import { startBrowser } from '../lib/browser'
import { watchPwRec } from '../lib/pwrec'
import { startMcpBridge } from '../lib/mcpBridge'
import { startShellApprovals } from '../lib/shellApprovals'
import { startNoteSource } from '../lib/noteRunAccess'
import ShellApprovalDialog from '../components/ShellApprovalDialog.vue'
import { startChat } from '../lib/chat'
import { startAgents } from '../lib/agentTurns'
import { startHarnessDriver } from '../lib/harness/harnessDriver'
import { startRunJournal } from '../lib/runJournalHost'
import { startIslandChat } from '../lib/islandChat'
import { chatPortLocal } from '../lib/chatPortLocal'
import { provideChatPort } from '@nb/blocks/chat/chatPort'
import { setChatSend } from '@nb/engine'
import { startAppLinks } from '../lib/appLinks'
import { startSharedFolders } from '@nb/workspace/sharedFolders'
import { startSharedRunResults } from '@nb/workspace/sharedRunResults'
import { startSharedAttachments } from '@nb/workspace/sharedAttachments'
import Popover from '../components/Popover.vue'
import { lazyView } from '../lib/lazyView'
import { provideAgentPanel } from './agent/agentPanelContext'
import { chatAttention } from '../lib/agent/chatStatus'
setupLinks()
// the browser's news from the start (a tab the app opens is placed even before the section is first shown)
startBrowser()
watchPwRec()
startMcpBridge()
// who ran which block — into each note's journal («Метаданные»)
startRunJournal()
// the notebook's shell scripts: asked about here whatever section is open (a schedule, the AI may run them)
startShellApprovals()
// a note's «Значения заметки» block runs another note: the engine is given the notes
startNoteSource()
// the chats: their news from the start (a notification may open a chat's document any time)
startChat()
// this person's AI agents answer in the chats when called
startAgents()
startHarnessDriver()
startIslandChat()
// the chats every chat block, the feed and the comments of this window work with; a run's text sent into one too
provideChatPort(chatPortLocal)
setChatSend(chatPortLocal.send)
// the chat with one's agents from any section (the logo opens it)
const agentPanel = provideAgentPanel()
/** The chat panel loads the first time it is opened: the window starts without the chat's code. */
const AgentPanel = lazyView(() => import('./agent/AgentPanel.vue'))
/** The logo's hint: what of the agents' work waits or goes on. */
const brandTitle = computed(() => {
  const a = chatAttention.value
  return ['Чат и агент (Ctrl+J)', a.waiting ? `ждут вас: ${a.waiting}` : '', a.working ? `работают: ${a.working}` : ''].filter(Boolean).join(' · ')
})
// the app's own links (a shared note — joined by its code when not here yet, a task, an event) open wherever clicked
startAppLinks()
// the shared folders kept in step from the start (not only once the notebook is opened)
startSharedFolders()
startSharedRunResults()
startSharedAttachments()

import { isKept, onScreen, openDay, openHttp, openPlace, orderedViews, scrollsAsPage, setMenu, showForRun, view, VIEWS } from '../lib/views'
import { focusArea, split, splitHost } from '../lib/appSplit'
import { splitAcross } from '@shared/appSplit'
import PlainSection from './shell/PlainSection.vue'
import SectionNav from './shell/SectionNav.vue'
import SplitPane from './shell/SplitPane.vue'
import { placeOf } from '@shared/places'
// the kept sections and the one terminal, loaded when first shown
const { notebook: NotebookView, tools: ToolsView, terminal: TerminalView, browser: BrowserView } = SECTION_VIEWS
const settings = ref<PublicSettings>()
const menuOpen = ref(false)

/** Opened from somewhere (a reminder, the island) — that section, not the menu's first one. */
let navigated = false
function onSettings(s: PublicSettings): void {
  settings.value = s
  setMenu(s.ui.menu)
  setKinds(s.kinds)
  setAttrDefs(s.attributes)
}
void window.qa.getSettings().then((s) => {
  onSettings(s)
  // the window opens on the first section of the user's menu
  // (the split's section stays in the split: the main area shows another one then)
  if (!navigated) openPlace(orderedViews(s.ui.menu).find((v) => !s.ui.menu.hidden.includes(v.id) && v.id !== split.section)?.id ?? 'work')
})

const offSettings = window.qa.onSettings(onSettings)
onBeforeUnmount(offSettings)
const off = window.qa.onNavigate((nav) => {
  navigated = true
  if (nav.run) return showForRun(nav.run)
  // no section or «day»: a day / a block is shown in Моя работа
  if (!nav.view || nav.view === 'day') {
    if (nav.day || nav.entryId) openDay(nav.day ?? todayKey.value, nav.entryId)
    else openPlace('work')
  } else openPlace(nav.view)
})
onBeforeUnmount(off)

/** The «Ещё» menu's button (the menu — a popover by it). */
const menuBtn = ref<HTMLElement>()

function run(cmd: AppCommand): void {
  menuOpen.value = false
  window.qa.command(cmd)
}

/** The browser too: once opened it stays (its pages live in the main process; hidden in other sections). */
const brOpened = ref(false)
watch(() => onScreen('browser'), (on) => on && (brOpened.value = true), { immediate: true })
/** The notes too: once opened they stay — a note shown again is as it was left (its scroll, its blocks' pages). */
const nbOpened = ref(false)
watch(() => onScreen('notebook'), (on) => on && (nbOpened.value = true), { immediate: true })
/** «Инструменты» too: the browser moved there lives in it. */
const toolsOpened = ref(false)
watch(() => onScreen('tools'), (on) => on && (toolsOpened.value = true), { immediate: true })
/**
 * A kept section (lib/views KEPT_SECTIONS) shown in the split: moved into its area (the same one — never made twice),
 * back into the main area when it leaves the split.
 */
const inSplit = (id: string) => split.section === id && !!splitHost.value
/** The two areas side by side or one over the other, the split's on its side. */
const areasFlow = computed(() => {
  if (!split.section) return 'tw:flex-row'
  const across = splitAcross(split.side)
  const first = split.side === 'left' || split.side === 'top'
  return across ? (first ? 'tw:flex-row-reverse' : 'tw:flex-row') : first ? 'tw:flex-col-reverse' : 'tw:flex-col'
})
// a section moved into «Инструменты» lives there now (never twice)
watch(
  () => settings.value?.ui.menu,
  (m) => {
    if (!m) return
    if (placeOf(m, 'browser') === 'tools') brOpened.value = false
    if (placeOf(m, 'notebook') === 'tools') nbOpened.value = false
  },
)
// Ctrl+` — the terminal's panel, from any section
let stopTermKey: (() => void) | undefined
onMounted(() => (stopTermKey = listenTermKey()))
onBeforeUnmount(() => stopTermKey?.())
const menu = computed(() => orderedViews(settings.value?.ui.menu).filter((v) => onScreen(v.id) || !settings.value?.ui.menu.hidden.includes(v.id)))

const sectionName = computed(() => (view.value === 'settings' ? 'Настройки' : (VIEWS.find((v) => v.id === view.value)?.label ?? '')))

/** The window reloaded (as F5 in a browser): the notes' typing is saved first. */
const reloading = ref(false)
async function reloadApp(): Promise<void> {
  if (reloading.value) return
  // a turn of the icon: something is happening
  reloading.value = true
  try {
    const { saveAll } = await import('../lib/notebook')
    await Promise.race([saveAll(), new Promise((r) => setTimeout(r, 1500))])
  } catch {
    // reload anyway
  }
  await new Promise((r) => setTimeout(r, 450))
  // by the main process: the window itself never navigates (a guard against files dropped on it)
  window.qa.command('reload')
}

// ---------- the whole window's scale (remembered) ----------
// CSS zoom of the content only — Chromium's page zoom would be shared with the island (the same file:// origin), and a
// zoomed title bar gets its drag areas computed wrong (the buttons at its right stop taking clicks)
const ZOOM_KEY = 'qa.zoom'
const appZoom = ref(readZoom())
function readZoom(): number {
  try {
    const v = Number(localStorage.getItem(ZOOM_KEY))
    return v >= 50 && v <= 200 ? v : 100
  } catch {
    return 100
  }
}
function setAppZoom(z: number): void {
  appZoom.value = Math.min(200, Math.max(50, Math.round(z / 5) * 5))
  try {
    localStorage.setItem(ZOOM_KEY, String(appZoom.value))
  } catch {
    // not remembered — fine
  }
}
</script>

<template>
  <div class="shell tw:flex tw:flex-col tw:h-screen">
    <header class="titlebar tw:relative tw:z-50 tw:flex-none tw:h-38 tw:flex tw:items-stretch tw:gap-4 tw:pt-0 tw:pr-140 tw:pb-0 tw:pl-0 tw:bg-bg tw:select-none tw:@container">
      <div class="tside tw:flex-[1_0_auto] tw:min-w-0 tw:flex tw:items-center tw:gap-4">
      <button type="button" class="brand nodrag tw:relative tw:cursor-default tw:flex tw:items-center tw:gap-7 tw:pt-0 tw:pr-14 tw:pb-0 tw:pl-12 tw:border-0 tw:border-r tw:border-r-border tw:bg-transparent tw:text-accent tw:hover:bg-hover tw:[&.on]:bg-accent-soft" :class="{ on: agentPanel.open.value }" :title="brandTitle" aria-label="Чат и агент" @click="agentPanel.toggle()">
        <Icon name="qlogo" :size="17" :stroke="3.8" />
        <!-- the agents: waiting for the person (a count) / at work (a pulse) -->
        <b v-if="chatAttention.waiting" class="tw:absolute tw:top-4 tw:left-22 tw:min-w-14 tw:h-14 tw:px-3 tw:rounded-[7px] tw:bg-warn tw:text-bg tw:text-[9.5px] tw:leading-14 tw:text-center tw:font-bold">{{ chatAttention.waiting }}</b>
        <span v-else-if="chatAttention.working" class="tw:absolute tw:top-7 tw:left-25 tw:w-7 tw:h-7 tw:rounded-full tw:bg-accent tw:animate-pulse"></span>
        <b class="tw:font-data tw:text-[11.5px] tw:font-bold tw:tracking-[0.14em] tw:text-text-hi tw:@max-[980px]:hidden">QVARCH</b>
      </button>

      <SectionNav :sections="menu" />

      <span class="dragfill tw:[-webkit-app-region:drag] tw:flex-1 tw:self-stretch tw:min-w-12"></span>
      </div>

      <div class="tside r tw:flex-[1_0_auto] tw:min-w-0 tw:flex tw:items-center tw:gap-4 tw:justify-end">
      <span class="dragfill tw:[-webkit-app-region:drag] tw:flex-1 tw:self-stretch tw:min-w-12"></span>
      <button class="ico nodrag tw:cursor-default tw:inline-flex tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:rounded-r2 tw:text-[12.5px] tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:p-0 tw:w-28 tw:h-28 tw:justify-center" :class="{ spin: reloading }" title="Обновить приложение (как обновление страницы) — несохранённое сохраняется" aria-label="Обновить приложение" @click="reloadApp"><Icon name="refresh" :size="15" /></button>
      <ZoomChip class="azoom tw:[&&]:cursor-default tw:[&&]:inline-flex tw:[&&]:items-center tw:[&&]:gap-6 tw:[&&]:bg-transparent tw:[&&]:not-hover:border tw:[&&]:not-hover:border-transparent tw:[&&]:rounded-r2 tw:[&&]:py-3 tw:[&&]:px-9 tw:[&&]:text-[12.5px] tw:[&&]:not-hover:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:mr-6 tw:overflow-hidden" :model-value="appZoom" :min="50" :max="200" title="Масштаб окна · колесо — изменить, клик — 100%" @update:model-value="setAppZoom" />
      <button class="ico nodrag tw:cursor-default tw:inline-flex tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:rounded-r2 tw:text-[12.5px] tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:p-0 tw:w-28 tw:h-28 tw:justify-center tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" :class="{ on: view === 'settings' }" title="Настройки" aria-label="Настройки" @click="openPlace('settings')">
        <Icon name="settings" :size="16" />
      </button>
      <div class="menu nodrag tw:relative">
        <button ref="menuBtn" class="ico tw:cursor-default tw:inline-flex tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:rounded-r2 tw:text-[12.5px] tw:text-muted tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text tw:p-0 tw:w-28 tw:h-28 tw:justify-center tw:[&.on]:bg-accent-soft tw:[&.on]:text-accent-fg" :class="{ on: menuOpen }" title="Ещё" aria-label="Ещё" @click="menuOpen = !menuOpen"><Icon name="more" :size="16" /></button>
        <Popover v-model:open="menuOpen" :anchor="menuBtn" :width="280" :chrome="0" transition="pop" class="dropdown tb-menu tw:p-4 tw:overflow-y-auto tw:bg-pop tw:border tw:border-border-2 tw:rounded-r3 tw:shadow-pop tw:flex tw:flex-col">
            <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text" @click="run('island-toggle')"><Icon name="layers" :size="14" />Показать / скрыть island</button>
            <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text" @click="run('island-reset')"><Icon name="move" :size="14" />Вернуть island наверх по центру</button>
            <div class="sep tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
            <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text" @click="run('open-data-folder')"><Icon name="external" :size="14" />Открыть папку с данными</button>
            <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text" @click="run('devtools')"><Icon name="code" :size="14" />Инструменты разработчика</button>
            <div class="sep tw:h-1 tw:my-4 tw:mx-6 tw:bg-border"></div>
            <button class="tw:cursor-default tw:inline-flex tw:flex-none tw:items-center tw:gap-6 tw:bg-transparent tw:border tw:border-transparent tw:text-[12.5px] tw:text-left tw:text-text-2 tw:py-6 tw:px-10 tw:rounded-r2 tw:hover:enabled:bg-hover tw:hover:enabled:border-transparent tw:hover:enabled:text-text" @click="run('quit')"><Icon name="x" :size="14" />Выход <span class="muted">(трекинг остановится)</span></button>
        </Popover>
      </div>
      </div>
    </header>

    <SeriesAsk />
    <ShellApprovalDialog />
    <!-- the agent panel docked on the left (over the screen — moved to the page's body) -->
    <div class="tw:flex-1 tw:min-h-0 tw:flex">
    <AgentPanel v-if="agentPanel.open.value && agentPanel.mode.value === 'docked'" />
    <Teleport to="body"><AgentPanel v-if="agentPanel.open.value && agentPanel.mode.value === 'popup'" /></Teleport>
    <!-- the window's areas: the main one and the split's (the app's zoom on both) -->
    <div v-if="settings" class="areas tw:min-w-0 tw:flex-1 tw:min-h-0 tw:flex" :class="areasFlow" :style="{ zoom: appZoom / 100 }">
    <main class="tw:flex-1 tw:min-h-0 tw:min-w-0" :class="scrollsAsPage(view) ? 'tw:overflow-auto' : 'tw:overflow-hidden'" @pointerdown.capture="focusArea('main')" @focusin="focusArea('main')">
      <Transition name="fade" mode="out-in">
        <!-- a kept section shown here is one of the ones below; another one is made here -->
        <div v-if="isKept(view)" class="termslot tw:hidden"></div>
        <PlainSection v-else :key="view" :id="view" :settings="settings" @settings="onSettings" />
      </Transition>
      <!-- the kept sections: here, or moved into the split's area while they are in it -->
      <!-- the terminal's section: the one terminal is moved in while shown here (else it is in the bottom panel) -->
      <Teleport :to="splitHost" :disabled="!inSplit('terminal')"><TermSlot v-show="onScreen('terminal')" :active="onScreen('terminal')" class="termkeep tw:[&&]:h-full" /></Teleport>
      <Teleport :to="splitHost" :disabled="!inSplit('notebook')"><div v-if="nbOpened" v-show="onScreen('notebook')" class="nbkeep tw:h-full"><NotebookView :active="onScreen('notebook')" /></div></Teleport>
      <Teleport :to="splitHost" :disabled="!inSplit('browser')"><BrowserView v-if="brOpened" v-show="onScreen('browser')" class="termkeep tw:[&&]:h-full" :active="onScreen('browser')" @open-http="openHttp" /></Teleport>
      <Teleport :to="splitHost" :disabled="!inSplit('tools')"><div v-if="toolsOpened" v-show="onScreen('tools')" class="toolskeep tw:h-full"><ToolsView :menu="settings.ui.menu" /></div></Teleport>
    </main>
    <!-- the split's area: one section of the bar beside the main one -->
    <SplitPane v-if="split.section" :settings="settings" @settings="onSettings" />
    </div>
    </div>
    <TermDock :zoom="appZoom" />
    <StatusBar :section="sectionName" @browser="openPlace('browser')" />
    <!-- the one terminal: in the bottom panel or in its section, wherever it is shown -->
    <Teleport v-if="termEver && termTarget" :to="termTarget"><TerminalView class="tw:[&&]:h-full" /></Teleport>
      <ImageMenu />
  </div>
</template>

<style scoped src="./App.css"></style>
