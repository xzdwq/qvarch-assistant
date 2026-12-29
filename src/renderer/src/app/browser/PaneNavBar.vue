<script setup lang="ts">
import { computed } from 'vue'
import { addressParts } from '@shared/browser/addressParts'
import Icon from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import UrlParts from '../../components/UrlParts.vue'
import ZoomChip from '../../components/ZoomChip.vue'
import { PAGE_ZOOM } from '@shared/browser/zoom'
import { bLayout, hostOf, type BPane } from '../../lib/browser'
import { inspectNotice } from '../../lib/browserInspect'
import { useBrowserView } from './browserViewContext'
import PageShotButton from './PageShotButton.vue'
import { originOf } from './usePasswords'
import { useUrlFieldMenu } from './useUrlFieldMenu'

/**
 * A pane's navigation: back, forward, reload, the site's data reset; the address line (its colours, the lock, the
 * suggestions, its saved passwords, the star, the address in parts); the zoom, the rulers, the page's picture, a
 * copy's word, the device mode, the tools.
 */
const props = defineProps<{ p: BPane; pi: number }>()
const view = useBrowserView()
const { byId, pageShown } = view.tabs
const { urlEdit, urlEls, urlwEls, suggestFor, suggestions, sugIdx, bounced, partsFor, urlShown, onUrlInput, onUrlKey, typeUrl, endSuggest, openFromParts } = view.address
const { nav, zoom, toggleRuler, resetSite, showCert, certCls } = view.site
const { sitePasswords, openPasswords } = view.passwords
const { starred, toggleStar } = view.bookmarks
const { toggleDevice } = view.device
const { devSide } = view.layout
/** The suggestions close a moment after the line loses focus (a click on one comes first). */
const endSuggestSoon = () => void setTimeout(endSuggest, 150)
/** This pane's suggestions shown (the line owns the keys: Esc there ends the edit). */
const sugOpen = computed({ get: () => suggestFor.value === props.p.id, set: (on) => void (on || endSuggest()) })
const lineWidth = (el: HTMLElement) => el.getBoundingClientRect().width
/** The page's API description (Swagger UI, Scalar, Redoc) read into «Карта API». */
function showApiDocs(): void {
  // (the search is about the current pane's page)
  bLayout.cur = props.pi
  view.side.showPanel('map')
  void view.swagger.findSwagger()
}
/** The line's right-click menu («Вставить и перейти» — sent as typed). */
const { openMenu } = useUrlFieldMenu((text) => typeUrl(props.pi, text))
</script>

<template>
  <div class="nav tw:flex-none tw:flex tw:items-center tw:gap-2 tw:h-38 tw:py-0 tw:px-6 tw:border-b tw:border-b-border tw:bg-panel">
    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:hover:enabled:border-border-3" title="Назад (Alt+←)" :disabled="!byId(p.active)?.canBack" @click="p.active && nav(p.active, 'back')"><Icon name="chevronLeft" :size="15" /></button>
    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:hover:enabled:border-border-3" title="Вперёд (Alt+→)" :disabled="!byId(p.active)?.canFwd" @click="p.active && nav(p.active, 'fwd')"><Icon name="chevronRight" :size="15" /></button>
    <button v-if="byId(p.active)?.loading" class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:hover:enabled:border-border-3" title="Остановить" @click="p.active && nav(p.active, 'stop')"><Icon name="x" :size="14" /></button>
    <button v-else class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:hover:enabled:border-border-3" title="Обновить (F5)" :disabled="!p.active" @click="p.active && nav(p.active, 'reload')"><Icon name="refresh" :size="13" /></button>
    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:hover:enabled:border-border-3" title="Сбросить всё, что сайт сохранил (кэш, куки, хранилище), и перезагрузить" :disabled="!pageShown(p.active)" @click="p.active && resetSite(p.active)"><Icon name="eraser" :size="14" /></button>
    <div :ref="(el) => el && urlwEls.set(p.id, el as HTMLElement)" class="urlw tw:relative tw:flex-1 tw:min-w-0 tw:flex tw:items-center">
      <button v-if="pageShown(p.active)" class="certb tw:absolute tw:left-5 tw:z-1 tw:inline-flex tw:p-4 tw:border-0 tw:rounded-[50%] tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:[&.sec]:not-[&.insec]:text-up-fg tw:[&.insec]:text-down-fg tw:[&.nav]:not-[&.bmrow]:flex-none tw:[&.nav]:not-[&.key]:not-[&.rec]:not-[&.bmrow]:flex tw:[&.nav]:not-[&.bmrow]:items-center tw:[&.nav]:not-[&.bmrow]:gap-2 tw:[&.nav]:h-38 tw:[&.nav]:not-[&.key]:not-[&.body]:not-[&.bmrow]:py-0 tw:[&.nav]:not-[&.key]:not-[&.body]:not-[&.bmrow]:px-6 tw:[&.nav]:not-[&.key]:not-[&.bmrow]:border-b tw:[&.nav]:not-[&.key]:not-[&.bmrow]:border-b-border tw:[&.nav]:not-hover:not-[&.key]:not-[&.rec]:not-[&.body]:not-[&.bmrow]:bg-panel tw:[&.u-scheme]:not-[&.sec]:not-[&.insec]:not-[&.u-host]:not-[&.u-path]:not-[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-muted tw:[&.u-host]:not-[&.sec]:not-[&.insec]:not-[&.u-path]:not-[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-text-hi tw:[&.u-path]:not-[&.sec]:not-[&.insec]:not-[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-text-2 tw:[&.u-sep]:not-[&.sec]:not-[&.insec]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-muted tw:[&.u-key]:not-[&.sec]:not-[&.insec]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-accent-fg tw:[&.u-val]:not-[&.sec]:not-[&.insec]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-accent tw:[&.u-hash]:not-[&.sec]:not-[&.insec]:not-[&.key]:not-[&.bmrow]:text-info-fg tw:[&.key]:not-[&.rec]:absolute tw:[&.key]:right-52 tw:[&.key]:not-[&.rec]:not-[&.bmrow]:inline-flex tw:[&.key]:not-[&.body]:not-[&.bmrow]:p-5 tw:[&.key]:not-[&.rec]:not-[&.bmrow]:border-0 tw:[&.key]:not-hover:not-[&.rec]:not-[&.body]:not-[&.bmrow]:bg-transparent tw:[&.key]:not-[&.sec]:not-[&.insec]:not-[&.bmrow]:text-warn tw:[&.rec]:relative tw:[&.rec]:not-[&.bmrow]:flex tw:[&.rec]:flex-col tw:[&.rec]:min-w-0 tw:[&.rec]:min-h-0 tw:[&.rec]:not-[&.bmrow]:border-l tw:[&.rec]:not-[&.bmrow]:border-l-border tw:[&.rec]:not-hover:not-[&.body]:not-[&.bmrow]:bg-panel tw:[&.body]:max-h-260 tw:[&.body]:overflow-auto tw:[&.body]:mt-8 tw:[&.body]:mr-0 tw:[&.body]:mb-0 tw:[&.body]:ml-0 tw:[&.body]:not-[&.bmrow]:p-8 tw:[&.body]:not-[&.bmrow]:rounded-r2 tw:[&.body]:not-hover:not-[&.bmrow]:bg-bg tw:[&.body]:font-data tw:[&.body]:not-[&.bmrow]:text-[11px] tw:[&.body]:whitespace-pre-wrap tw:[&.body]:break-all tw:[&.bmrow]:flex-none tw:[&.bmrow]:flex tw:[&.bmrow]:items-center tw:[&.bmrow]:gap-8 tw:[&.bmrow]:py-6 tw:[&.bmrow]:px-8 tw:[&.bmrow]:border-0 tw:[&.bmrow]:rounded-r2 tw:[&.bmrow]:not-hover:bg-transparent tw:[&.bmrow]:not-[&.sec]:not-[&.insec]:text-text tw:[&.bmrow]:text-[12.5px] tw:[&.bmrow]:text-left tw:[&.bmrow]:touch-none tw:[&.bmrow]:hover:not-[&.dropin]:bg-hover tw:[&&]:[&.bmrow]:[&.dropin]:bg-accent/18 tw:[&&&]:hover:enabled:border-border-3" :class="certCls(p.active)" title="Сведения о подключении и сертификате" @click="showCert(p.active!, $event)"><Icon :name="byId(p.active)?.url.startsWith('https:') ? 'lock' : 'globe'" :size="12" /></button>
      <input
        :ref="(el) => el && urlEls.set(p.id, el as HTMLInputElement)"
        class="url tw:flex-1 tw:min-w-0 tw:h-28 tw:pt-0 tw:pr-58 tw:pb-0 tw:pl-30 tw:rounded-r2 tw:font-data tw:text-[12.5px] tw:[&.painted]:text-transparent tw:[&.painted]:caret-transparent"
        :class="{ painted: urlEdit[p.id] === undefined && !!urlShown(p.id, p.active) }"
        :value="urlShown(p.id, p.active)"
        placeholder="Адрес или поиск"
        data-dictation="url"
        spellcheck="false"
        @focus="urlEdit[p.id] = urlShown(p.id, p.active)"
        @input="onUrlInput(p.id, ($event.target as HTMLInputElement).value)"
        @keydown="onUrlKey($event, pi)"
        @blur="endSuggestSoon()"
        @contextmenu.prevent="openMenu($event.target as HTMLInputElement)"
      />
      <button class="upb tw:absolute tw:right-28 tw:inline-flex tw:p-5 tw:border-0 tw:rounded-[4px] tw:bg-transparent tw:text-muted tw:hover:enabled:bg-hover tw:[&.on]:bg-hover tw:hover:enabled:text-text tw:[&.on]:text-text tw:hover:enabled:border-border-3" :class="{ on: partsFor === p.id }" title="Адрес по частям: путь, параметры запроса — изменить, убрать, добавить и открыть" :disabled="!pageShown(p.active)" @click="partsFor = partsFor === p.id ? undefined : p.id"><Icon name="chevronDown" :size="13" /></button>
      <div v-if="urlEdit[p.id] === undefined && urlShown(p.id, p.active)" class="urlview tw:absolute tw:left-31 tw:right-84 tw:top-0 tw:bottom-0 tw:flex tw:items-center tw:overflow-hidden tw:whitespace-pre tw:pointer-events-none tw:font-data tw:text-[12.5px]" aria-hidden="true"><span class="tw:[&.nav]:not-[&.key]:not-[&.rec]:not-[&.bmrow]:flex tw:[&.nav]:not-[&.bmrow]:items-center tw:[&.nav]:not-[&.bmrow]:gap-2 tw:[&.nav]:h-38 tw:[&.nav]:not-[&.key]:not-[&.body]:not-[&.bmrow]:py-0 tw:[&.nav]:not-[&.key]:not-[&.body]:not-[&.bmrow]:px-6 tw:[&.nav]:not-[&.key]:not-[&.bmrow]:border-b tw:[&.nav]:not-[&.key]:not-[&.bmrow]:border-b-border tw:[&.nav]:not-[&.key]:not-[&.rec]:not-[&.body]:not-[&.bmrow]:bg-panel tw:flex-none tw:[&.u-scheme]:not-[&.u-host]:not-[&.u-path]:not-[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-muted tw:[&.u-host]:not-[&.u-path]:not-[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-text-hi tw:[&.u-path]:not-[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-text-2 tw:[&.u-sep]:not-[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-muted tw:[&.u-key]:not-[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-accent-fg tw:[&.u-val]:not-[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-accent tw:[&.u-hash]:not-[&.key]:not-[&.bmrow]:text-info-fg tw:[&.key]:not-[&.rec]:absolute tw:[&.key]:right-52 tw:[&.key]:not-[&.rec]:not-[&.bmrow]:inline-flex tw:[&.key]:not-[&.body]:not-[&.bmrow]:p-5 tw:[&.key]:not-[&.rec]:not-[&.bmrow]:border-0 tw:[&.key]:not-[&.rec]:not-[&.body]:not-[&.bmrow]:bg-transparent tw:[&.key]:not-[&.bmrow]:text-warn tw:[&.rec]:relative tw:[&.rec]:not-[&.bmrow]:flex tw:[&.rec]:flex-col tw:[&.rec]:min-w-0 tw:[&.rec]:min-h-0 tw:[&.rec]:not-[&.bmrow]:border-l tw:[&.rec]:not-[&.bmrow]:border-l-border tw:[&.rec]:not-[&.body]:not-[&.bmrow]:bg-panel tw:[&.body]:max-h-260 tw:[&.body]:overflow-auto tw:[&.body]:mt-8 tw:[&.body]:mr-0 tw:[&.body]:mb-0 tw:[&.body]:ml-0 tw:[&.body]:not-[&.bmrow]:p-8 tw:[&.body]:not-[&.bmrow]:rounded-r2 tw:[&.body]:not-[&.bmrow]:bg-bg tw:[&.body]:font-data tw:[&.body]:not-[&.bmrow]:text-[11px] tw:[&.body]:whitespace-pre-wrap tw:[&.body]:break-all tw:[&.bmrow]:flex tw:[&.bmrow]:items-center tw:[&.bmrow]:gap-8 tw:[&.bmrow]:py-6 tw:[&.bmrow]:px-8 tw:[&.bmrow]:border-0 tw:[&.bmrow]:rounded-r2 tw:[&.bmrow]:bg-transparent tw:[&.bmrow]:text-text tw:[&.bmrow]:text-[12.5px] tw:[&.bmrow]:text-left tw:[&.bmrow]:touch-none tw:[&.bmrow]:hover:not-[&.dropin]:bg-hover tw:[&.bmrow]:[&.dropin]:bg-accent/18" v-for="(x, i) in addressParts(urlShown(p.id, p.active))" :key="i" :class="x.c">{{ x.t }}</span></div>
      <button v-if="sitePasswords(p.active).length" class="key tw:absolute tw:right-52 tw:inline-flex tw:p-5 tw:border-0 tw:bg-transparent tw:text-warn tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" title="Сохранённые пароли этого сайта" @click="openPasswords(originOf(byId(p.active)?.url))"><Icon name="lock" :size="12" /></button>
      <button class="star tw:absolute tw:right-4 tw:inline-flex tw:p-5 tw:border-0 tw:bg-transparent tw:text-muted tw:[&.on]:text-warn tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" :class="{ on: starred(p.active) }" :title="starred(p.active) ? 'Убрать из закладок' : 'В закладки (Ctrl+D)'" :disabled="!pageShown(p.active)" @click="toggleStar(p.active)"><Icon name="star" :size="13" /></button>
      <UrlParts v-if="partsFor === p.id && p.active" :url="byId(p.active)?.url ?? ''" :anchor="urlwEls.get(p.id)" @open="(u, n) => openFromParts(pi, u, n)" @close="partsFor = undefined" />
      <Popover v-model:open="sugOpen" :anchor="urlwEls.get(p.id)" :width="lineWidth" align-left :chrome="0" :esc="false" class="sug tw:overflow-y-auto tw:flex tw:flex-col tw:p-4 tw:border tw:border-border-2 tw:rounded-r3 tw:bg-pop tw:shadow-pop">
          <button class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:py-6 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:whitespace-nowrap tw:overflow-hidden tw:[&.on]:not-hover:bg-hover tw:hover:bg-hover" v-for="(s, i) in suggestions" :key="s.url" :class="{ on: i === sugIdx }" @mousedown.prevent="typeUrl(pi, s.url)">
            <Icon :name="s.bookmark ? 'star' : 'clock'" :size="12" /><b class="tw:font-medium tw:overflow-hidden tw:text-ellipsis">{{ s.title || hostOf(s.url) }}</b><span class="tw:text-muted tw:font-data tw:text-[11px] tw:overflow-hidden tw:text-ellipsis">{{ s.url }}</span>
          </button>
      </Popover>
    </div>
    <button v-if="byId(p.active)?.apiDocs && pageShown(p.active)" class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-accent/16 tw:text-accent-fg tw:hover:enabled:bg-accent/22" :title="`Страница ${byId(p.active)?.apiDocs}: показать операции — перенести в HTTP или в заметку`" @click="showApiDocs"><Icon name="api" :size="14" /></button>
    <button v-if="bounced[p.id]" class="bounce tw:inline-flex tw:flex-none tw:items-center tw:gap-5 tw:h-26 tw:py-0 tw:px-8 tw:border tw:border-caution/50 tw:rounded-[13px] tw:bg-caution/12 tw:text-warn-fg tw:text-[12px] tw:whitespace-nowrap tw:hover:enabled:bg-hover tw:hover:enabled:border-border-3" :title="bounced[p.id]" @click="bounced[p.id] = undefined"><Icon name="undo" :size="12" />сайт вернул адрес</button>
    <ZoomChip v-if="p.active && pageShown(p.active)" :model-value="byId(p.active)?.zoom ?? PAGE_ZOOM.base" :min="PAGE_ZOOM.min" :max="PAGE_ZOOM.max" title="Масштаб страницы · колесо, Ctrl+колесо над страницей · клик — 100%" @update:model-value="(z) => p.active && zoom(p.active, z)" />
    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg tw:disabled:opacity-35 tw:hover:enabled:border-border-3" :class="{ on: byId(p.active)?.ruler }" :title="byId(p.active)?.ruler ? 'Убрать линейки' : 'Линейки: тяните из линейки — линия, обратно в линейку — убрать'" :disabled="!pageShown(p.active)" @click="p.active && toggleRuler(p.active)"><Icon name="ruler" :size="14" /></button>
    <PageShotButton :tab-id="p.active" :disabled="!pageShown(p.active)" />
    <span v-if="inspectNotice && pi === bLayout.cur" class="tw:flex-none tw:max-w-220 tw:truncate tw:px-6 tw:text-[11.5px] tw:text-up-fg tw:[&.err]:text-down-fg" :class="{ err: inspectNotice.error }" :title="inspectNotice.text">{{ inspectNotice.text }}</span>    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg tw:disabled:opacity-35 tw:hover:enabled:border-border-3" :class="{ on: !!byId(p.active)?.device }" :title="byId(p.active)?.device ? 'Выключить режим устройства (Ctrl+Shift+M)' : 'Режим устройства: страница как на телефоне, планшете или экране нужного размера (Ctrl+Shift+M)'" :disabled="!pageShown(p.active)" @click="toggleDevice(p.active)"><Icon name="devices" :size="15" /></button>
    <button v-if="byId(p.active)?.devtools" class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:disabled:opacity-35 tw:hover:enabled:border-border-3" :title="devSide === 'right' ? 'Инструменты разработчика — вниз' : 'Инструменты разработчика — справа'" @click="devSide = devSide === 'right' ? 'bottom' : 'right'"><Icon :name="devSide === 'right' ? 'rows' : 'columns'" :size="14" /></button>
    <button class="tb tw:flex-none tw:inline-flex tw:items-center tw:justify-center tw:w-28 tw:h-28 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:enabled:bg-wash/7 tw:hover:enabled:text-text tw:[&.on]:bg-accent/22 tw:[&.on]:text-accent-fg tw:disabled:opacity-35 tw:hover:enabled:border-border-3" :class="{ on: byId(p.active)?.devtools }" title="Инструменты разработчика (F12)" :disabled="!pageShown(p.active)" @click="p.active && nav(p.active, 'devtools')"><Icon name="code" :size="14" /></button>
  </div>
</template>

<style scoped src="./PaneNavBar.css"></style>
