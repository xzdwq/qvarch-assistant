<script setup lang="ts">
/**
 * The chat with one's agents and people, from any section (the logo opens it): one list of every chat (the latest
 * updated first or as picked, grouped by day, folder, section or not at all), and the chat picked — written in right here. A
 * rounded block of the window on its side, left or right: docked (the sections narrowed beside it, its inner edge
 * dragged) or over the screen (Esc puts it away when it is the last thing opened; a click elsewhere does not —
 * the agent's work stays in sight).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { clampPanelWidth, gripWidth, type AgentPanelSide } from '@shared/agent/panel'
import { chatRooms, feedRoom } from '@renderer/lib/chat'
import { useEscLayer } from '@renderer/lib/usePopover'
import { useFlash } from '@renderer/lib/useFlash'
import { appZoom } from '@renderer/lib/appZoom'
import { chatMd } from '@nb/blocks/chat/model'
import BlockChat from '@nb/blocks/chat/BlockChat.vue'
import ChatRoomList from '@nb/ui/ChatRoomList.vue'
import { chatRoomActions } from '@nb/workspace/chatRoomActions'
import AgentPanelHeader from './AgentPanelHeader.vue'
import AgentPlaces from './AgentPlaces.vue'
import AgentsAtWork from './AgentsAtWork.vue'
import ChatDocPane from './chatDoc/ChatDocPane.vue'
import MenuButton from '@renderer/components/MenuButton.vue'
import { PANEL_GROUPINGS, PANEL_GROUPING_LOOK, PANEL_SORTS, PANEL_SORT_LOOK } from '@shared/agent/panelList'
import { chatBadges, lostInPanel, noneHeadOf, panelGroupOf } from './panelRows'
import { useAgentPanel } from './agentPanelContext'
import { windowBlock } from '@renderer/lib/windowBlocks'

const p = useAgentPanel()
const room = computed(() => (p.room.value ? chatRooms.value.find((r) => r.id === p.room.value) : undefined))
// (the same block's text as long as the chat is the same: the block is not made again on a rename)
const src = computed(() => (room.value ? chatMd(room.value.id, room.value.title) : ''))
const docked = computed(() => p.mode.value === 'docked')

const { shown: said, flash: say } = useFlash<string>(4000)
const acts = chatRoomActions({
  say,
  targetDir: () => '',
  show: (id) => p.show(id),
  hide: () => (p.room.value = undefined),
  shown: () => p.room.value ?? '',
})
// (a word from outside — a chat's link that opens nothing: said here once)
watch(
  p.notice,
  (n) => {
    if (!n) return
    say(n)
    p.notice.value = ''
  },
  { immediate: true },
)
/** The list's grouping, then its order — picked from one button's menu (both kept). */
const listItems = computed(() => [
  ...PANEL_GROUPINGS.map((g) => ({ label: PANEL_GROUPING_LOOK[g].label, icon: p.group.value === g ? 'check' : PANEL_GROUPING_LOOK[g].icon, run: () => (p.group.value = g) })),
  ...PANEL_SORTS.map((s, i) => ({ label: PANEL_SORT_LOOK[s].label, icon: p.sort.value === s ? 'check' : PANEL_SORT_LOOK[s].icon, separated: !i, run: () => (p.sort.value = s) })),
])
const listTitle = computed(() => `Группировка: ${PANEL_GROUPING_LOOK[p.group.value].label.toLowerCase()} · ${PANEL_SORT_LOOK[p.sort.value].label.toLowerCase()}`)
const groupOf = computed(() => panelGroupOf(p.group.value, p.sort.value))
const picked = computed(() => [feedRoom.value, p.room.value ?? ''].filter(Boolean))

useEscLayer(
  computed(() => p.open.value && !docked.value),
  () => (p.open.value = false),
)

// ---------- its width: its inner edge dragged, kept on this computer (once the drag ends) ----------
const el = ref<HTMLElement>()
/** The width while dragged (kept only when let go). */
const dragged = ref<number>()
/** The window's width: the panel kept narrower than it as it is resized. */
const windowW = ref(window.innerWidth)
const onResize = () => (windowW.value = window.innerWidth)
onMounted(() => {
  window.addEventListener('resize', onResize)
  p.mounted()
})
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
function onGrip(e: PointerEvent): void {
  if (e.button !== 0) return
  const grip = e.currentTarget as HTMLElement
  const r = el.value?.getBoundingClientRect()
  if (!r) return
  const box = { left: r.left, right: r.right }
  const side = p.side.value
  grip.setPointerCapture(e.pointerId)
  const move = (m: PointerEvent) => (dragged.value = clampPanelWidth(gripWidth(side, box, m.clientX), windowW.value))
  // (let go, cancelled, the capture lost: the drag ends all the same)
  const end = () => {
    if (dragged.value !== undefined) p.width.value = dragged.value
    dragged.value = undefined
    grip.removeEventListener('pointermove', move)
    grip.removeEventListener('lostpointercapture', end)
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('lostpointercapture', end)
}
const width = computed(() => `${clampPanelWidth(dragged.value ?? p.width.value, windowW.value)}px`)

/**
 * Its block on each side: over the screen — held to that edge (under the app's head, over the status line), slid in
 * from it; its inner edge's grip — in the gap between it and the sections.
 */
const SIDE_LOOK: Record<AgentPanelSide, { popup: string; grip: string }> = {
  left: { popup: 'tw:left-6 tw:animate-[ChatPreview-slide_0.16s_ease-out]', grip: 'tw:-right-7' },
  right: { popup: 'tw:right-6 tw:animate-[AgentPanel-slide-right_0.16s_ease-out]', grip: 'tw:-left-7' },
}
const side = computed(() => SIDE_LOOK[p.side.value])
</script>

<template>
  <aside
    ref="el"
    data-agent-panel
    v-bind="windowBlock"
    class="tw:flex tw:flex-col tw:min-w-0 tw:bg-bg tw:border tw:rounded-frame"
    :class="docked ? 'tw:relative tw:flex-none tw:h-full tw:border-border' : ['tw:fixed tw:top-38 tw:bottom-30 tw:z-4000 tw:border-border-2 tw:[box-shadow:var(--shadow-menu)]', side.popup]"
    :style="{ width }"
  >
    <!-- its content at the window's scale (the frame — its width, the grip — in the window's pixels, as dragged), clipped by its corners -->
    <div class="tw:flex-1 tw:min-h-0 tw:min-w-0 tw:flex tw:flex-col tw:rounded-[inherit] tw:overflow-hidden" :style="{ zoom: appZoom / 100 }">
      <AgentPanelHeader :room="room" @say="say" @home="(r) => void acts.open(r)" />
      <AgentsAtWork class="tw:mt-6" />
      <!-- the chat open: a block of its own, its corners concentric with the panel's -->
      <div v-if="room" class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:p-6">
        <ChatDocPane :key="`doc-${room.id}`" :room="room" @say="say" />
        <BlockChat :key="room.id" :src="src" fill class="tw:[&&]:rounded-frame-in" />
      </div>
      <ChatRoomList
        v-else
        :rooms="chatRooms"
        :picked="picked"
        :acts="acts"
        :sections="false"
        :group-of="groupOf"
        :group-order="PANEL_GROUPING_LOOK[p.group.value].order"
        :sort="p.sort.value"
        :none-head="noneHeadOf(p.group.value)"
        :badges-of="chatBadges"
        :lost-of="lostInPanel"
        draft-key="agentpanel:all"
        empty="Чатов пока нет — карандаш в заголовке"
        @pick="(r) => p.show(r.id)"
      >
        <template #tools>
          <MenuButton :icon="PANEL_GROUPING_LOOK[p.group.value].icon" :title="listTitle" :items="listItems" :width="200" />
        </template>
      </ChatRoomList>
      <AgentPlaces v-if="!room" @say="say" />
      <p v-if="said" class="tw:flex-none tw:m-0 tw:py-6 tw:px-10 tw:border-t tw:border-border tw:text-muted tw:text-[12px]">{{ said }}</p>
    </div>
    <div class="tw:group/wgrip tw:absolute tw:top-0 tw:bottom-0 tw:flex tw:items-center tw:justify-center tw:w-7 tw:cursor-ew-resize tw:select-none tw:touch-none" :class="side.grip" title="Потяните — шире или уже" @pointerdown.prevent="onGrip">
      <span class="tw:w-3 tw:h-36 tw:rounded-[2px] tw:bg-border-2 tw:opacity-0 tw:group-hover/wgrip:opacity-100 tw:group-hover/wgrip:bg-accent"></span>
    </div>
  </aside>
</template>
