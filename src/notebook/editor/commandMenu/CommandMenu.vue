<script setup lang="ts">
import { toRef } from 'vue'
import { durText, periodText, statusOf, statusText } from '@shared/noteEvents'
import { events, kindOf } from '@renderer/lib/noteEvents'
import Icon from '@renderer/components/Icon.vue'
import type { ChatRoom } from '@shared/transport/chat'
import { remoteError } from '@shared/remoteError'
import { deleteChat } from '@renderer/lib/chat'
import { homeless } from '@nb/workspace/treeFacts'
import { chipClock, issueStatusClass, shortDate } from '../eventChips'
import { usePopover, type Placement } from '@renderer/lib/usePopover'
import type { CommandMenuState } from './useCommandMenu'
import type { MenuRow } from './menuRows'

/**
 * The «@» menu drawn by the cursor's «@» (over everything): the general list (commands, emoji, boards, events, Jira
 * tasks) or a sub-menu of its own — the emoji grid, a table's size. Its state and keys — useCommandMenu. A popover at
 * the «@»'s point: it moves with the «@» when the text scrolls (gone from sight — closed); a press outside or Esc (the
 * last thing opened first) closes it.
 */
const props = defineProps<{ menu: CommandMenuState }>()
/** At the «@»: the corner the menu worked out (under it, or over it when there is no room under). */
const atMenuCorner: Placement = () => {
  const p = props.menu.place
  // (kept inside the note's pane: no taller than the room there — 360 px at most, as its sheet says)
  const style: Record<string, string> = p ? { left: `${p.x}px`, [p.up ? 'bottom' : 'top']: `${p.y}px`, maxHeight: `${Math.min(360, p.room)}px` } : {}
  return { style, up: !!p?.up }
}
const { panelRef, style } = usePopover(
  () => (props.menu.place ? { x: props.menu.place.x, y: props.menu.place.y } : undefined),
  { place: atMenuCorner, esc: () => props.menu.dismiss(), follow: () => props.menu.keepAtAt() },
  toRef(props.menu, 'open'),
)
const rowIndex = (r: MenuRow) => props.menu.pickable.indexOf(r)
const kindIcon = (k: string) => kindOf(k)?.icon ?? 'tag'
const kindColor = (k: string) => kindOf(k)?.color ?? 'var(--muted)'
const kindLabel = (k: string) => kindOf(k)?.label ?? k
const boardName = (p: string) => (p.split('/').pop() ?? p).replace(/\.qboard$/i, '')
const boardDir = (p: string) => p.split('/').slice(0, -1).join(' / ')
/** The menu's element: the popover's panel and the list scrolled to the row picked. */
const setPanel = (el: unknown) => {
  panelRef(el)
  props.menu.listEl = (el as HTMLElement | null) ?? undefined
}
/** A chat in none of one's notes taken away (asked first). */
async function removeChat(r: ChatRoom): Promise<void> {
  const alone = r.members.length <= 1
  const what = alone ? 'Вы в нём один — он удалится полностью, со всеми сообщениями и файлами.' : 'В нём есть другие люди — у них он останется, у вас исчезнет.'
  if (!confirm(`Удалить чат «${r.title}»? Он не стоит ни в одной заметке. ${what}`)) return
  await deleteChat(r.id).catch((e: unknown) => alert(remoteError(e)))
}
</script>

<template>
  <Teleport to="body">
    <div v-if="menu.place && menu.mode?.mode === 'emoji'" :ref="setPanel" class="mde-pick" :style="style" @mousedown.prevent>
      <div class="pk-h stick">Эмодзи<span class="pk-more">{{ menu.mode.q ? `по запросу «${menu.mode.q}»` : 'пишите название — по-русски или по-английски' }}</span></div>
      <div class="em-grid">
        <button v-for="(e, i) in menu.emojiShown" :key="e.u" class="em" :class="{ on: i === menu.emojiIdx }" :title="`${e.ru} · ${e.en}`" @mouseenter="menu.emojiIdx = i" @click="menu.pickEmoji(e)">{{ e.u }}</button>
      </div>
      <p v-if="!menu.emojiShown.length" class="pk-empty">{{ menu.emojiAll.length ? 'Такого эмодзи нет' : 'Загружаю эмодзи…' }}</p>
      <div class="pk-f">{{ menu.emojiShown[menu.emojiIdx] ? `${menu.emojiShown[menu.emojiIdx].u}  ${menu.emojiShown[menu.emojiIdx].ru} · ${menu.emojiShown[menu.emojiIdx].en}` : 'Стрелки — выбрать · Enter — вставить · Esc — закрыть' }}</div>
    </div>
    <div v-else-if="menu.place && menu.mode?.mode === 'table'" :ref="setPanel" class="mde-pick narrow" :style="style" @mousedown.prevent>
      <div class="pk-h">Таблица<span class="pk-more">наведите или стрелки, Enter — вставить</span></div>
      <div class="ts-grid">
        <template v-for="r in 12" :key="r">
          <span v-for="c in 10" :key="c" class="ts" :class="{ on: c <= menu.size.c && r <= menu.size.r }" @mouseenter="menu.size = { c, r: Math.max(2, r) }" @click="menu.pickTable"></span>
        </template>
      </div>
      <div class="ts-n">{{ menu.size.c }} × {{ menu.size.r }}</div>
    </div>
    <div v-else-if="menu.place" :ref="setPanel" class="mde-pick" :class="{ up: menu.place.up }" :style="style" @mousedown.prevent>
      <template v-for="(r, i) in menu.rows" :key="i">
        <div v-if="'head' in r" class="pk-h">{{ r.head }}<span v-if="r.more" class="pk-more">ещё {{ r.more }} — уточните поиск</span></div>
        <button v-else-if="'cmd' in r" class="pk cmd" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd"><Icon :name="r.cmd.icon" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ r.cmd.title }}</span>
            <span class="pk-m">{{ r.cmd.hint }}</span>
          </span>
          <span></span>
        </button>
        <div v-else-if="'emojis' in r" class="pk strip" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)">
          <button v-for="(e, ei) in r.emojis" :key="e.u" class="em" :class="{ on: rowIndex(r) === menu.pickIdx && ei === menu.stripIdx }" :title="`${e.ru} · ${e.en}`" @mouseenter="menu.stripIdx = ei" @click="menu.pickEmoji(e)">{{ e.u }}</button>
        </div>
        <button v-else-if="'currency' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd tw:font-semibold tw:text-[13px]">{{ r.currency.sign }}</span>
          <span class="pk-b">
            <span class="pk-t">{{ r.currency.name }} · {{ r.currency.code }}</span>
            <span class="pk-m">{{ r.currency.where }}</span>
          </span>
          <span></span>
        </button>
        <button v-else-if="'board' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd"><Icon name="presentation" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ boardName(r.board) }}</span>
            <span class="pk-m">Доска{{ boardDir(r.board) ? ` · ${boardDir(r.board)}` : '' }} — встанет в заметку, рисовать можно прямо здесь</span>
          </span>
          <span></span>
        </button>
        <button v-else-if="'newBoard' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd"><Icon name="plus" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ r.newBoard ? `Новая доска «${r.newBoard}»` : 'Новая доска' }}</span>
            <span class="pk-m">Создаётся рядом с заметкой и встаёт сюда; название — словами после «@доска»</span>
          </span>
          <span></span>
        </button>
        <button v-else-if="'chatFeed' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd"><Icon name="inbox" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">Лента чатов</span>
            <span class="pk-m">Все чаты и обсуждения в одном блоке: список слева, переписка справа</span>
          </span>
          <span></span>
        </button>
        <button v-else-if="'chatRoom' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd"><Icon name="chat" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ r.chatRoom.title }}</span>
            <span v-if="homeless(r.chatRoom)" class="pk-m">Ни в одной заметке — документ удалён · {{ r.chatRoom.members.map((m) => m.name).join(', ') }} — вставить сюда или удалить</span>
            <span v-else class="pk-m">Чат · {{ r.chatRoom.members.map((m) => m.name).join(', ') }} — встанет в заметку, писать можно прямо здесь</span>
          </span>
          <span v-if="homeless(r.chatRoom)" class="tw:inline-flex tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:rounded-r2 tw:text-muted tw:hover:bg-wash/10 tw:hover:text-down-fg" title="Удалить чат" @click.stop="removeChat(r.chatRoom)"><Icon name="trash" :size="13" /></span>
          <span v-else></span>
        </button>
        <button v-else-if="'newChat' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic cmd"><Icon name="plus" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ r.newChat ? `Новый чат «${r.newChat}»` : 'Новый чат' }}</span>
            <span class="pk-m">Общая заметка — с её участниками, иначе — пока только вы (людей добавите в шапке чата); название — словами после «@чат»</span>
          </span>
          <span></span>
        </button>
        <button v-else-if="'ev' in r" class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic tw:text-data" :style="{ '--c': kindColor(r.ev.kind), background: `color-mix(in srgb, ${kindColor(r.ev.kind)} 16%, transparent)` }"><Icon :name="kindIcon(r.ev.kind)" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ r.ev.label || 'Без названия' }}</span>
            <span class="pk-m">{{ kindLabel(r.ev.kind) }}<template v-if="r.ev.outlook"> · Outlook</template> · {{ periodText(r.ev, chipClock) }} · {{ durText(r.ev.end - r.ev.start) }}<template v-if="r.ev.created"> · созд. {{ shortDate(r.ev.created) }}</template></span>
          </span>
          <span class="pk-st" :class="statusOf(r.ev, chipClock)">{{ statusText(r.ev, chipClock) }}</span>
        </button>
        <button v-else class="pk" :class="{ on: rowIndex(r) === menu.pickIdx }" @mouseenter="menu.pickIdx = rowIndex(r)" @click="menu.pickAt(rowIndex(r))">
          <span class="pk-ic" style="color: var(--editor-jira-chip); background: color-mix(in srgb, var(--editor-jira-chip) 16%, transparent)"><Icon name="jira" :size="14" /></span>
          <span class="pk-b">
            <span class="pk-t">{{ r.jira.key }} {{ r.jira.summary }}</span>
            <span class="pk-m">{{ r.jira.type }} · {{ r.jira.project.name }}</span>
          </span>
          <span class="pk-st" :class="issueStatusClass(r.jira.category)">{{ r.jira.status }}</span>
        </button>
      </template>
      <p v-if="!menu.rows.length" class="pk-empty">{{ events.length ? 'Ничего не нашлось' : 'Загружаю события…' }}</p>
      <div class="pk-f">↑↓ — выбрать · Enter — вставить · Esc — закрыть · пишите дальше — поиск</div>
    </div>
  </Teleport>
</template>

<style src="./CommandMenu.global.css"></style>
