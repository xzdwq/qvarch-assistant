<script setup lang="ts">
import { computed, ref } from 'vue'
import { branchesToTick, taskState, type TaskState } from '@shared/releaseTasks'
import Icon from '../../components/Icon.vue'
import { requestTaskBranches, rs } from '../../lib/releaseStore'
import { openLink, setSelected } from './releaseActions'

/** The picked Jira release by task: each one's branches with their boxes, so that a task left without one is seen. */
const STATES: Record<TaskState, { icon: string; cls: string; title: string }> = {
  ready: { icon: 'check', cls: 'tw:text-up', title: 'Ветка выбрана' },
  check: { icon: 'alertTriangle', cls: 'tw:text-warn', title: 'Ветка есть, но не выбрана' },
  none: { icon: 'x', cls: 'tw:text-down', title: 'Ветки нет' },
}
const collapsed = ref(false)
const summaries = computed(() => new Map(rs.jiraTasks.map((t) => [t.key, t.summary])))
const rows = computed(() =>
  rs.jiraMatches.map((m) => ({ ...m, summary: summaries.value.get(m.key) ?? '', state: STATES[taskState(m, rs.selected)] })),
)
/** Sure branches not ticked yet: after a switch to another project nothing is ticked by itself. */
const canTick = computed(() => {
  const names = new Set([...rs.selected].map((r) => rs.nameByRef.get(r)))
  return branchesToTick(rs.jiraMatches).filter((b) => !names.has(b.name)).length
})
const tracker = computed(() => rs.projects.find((p) => p.id === rs.projectId)?.taskTrackerBaseUrl?.replace(/\/+$/, '') ?? '')
</script>

<template>
  <div class="tw:my-8 tw:border tw:border-border tw:rounded-(--rad-sm) tw:text-[12px]">
    <div class="tw:flex tw:items-center tw:gap-8 tw:h-30 tw:px-8 tw:text-text-2">
      <button class="tw:inline-flex tw:items-center tw:gap-6 tw:min-w-0 tw:p-0 tw:border-0 tw:bg-transparent tw:text-inherit tw:cursor-pointer" @click="collapsed = !collapsed">
        <Icon :name="collapsed ? 'chevronRight' : 'chevronDown'" :size="12" />Задачи релиза · {{ rows.length }}
      </button>
      <button v-if="canTick" class="tw:h-22 tw:ml-auto tw:px-8 tw:border-0 tw:rounded-(--rad-sm) tw:bg-wash/8 tw:text-text tw:text-[11px] tw:whitespace-nowrap tw:cursor-pointer tw:hover:enabled:bg-(--release-button-hover)" title="Выбрать ветки, в названии которых есть полный номер задачи, и построить хронологию" @click="requestTaskBranches('build')">Отметить найденные ({{ canTick }})</button>
    </div>
    <div v-if="!collapsed" class="tw:max-h-240 tw:overflow-y-auto tw:border-t tw:border-t-border">
      <div v-for="t in rows" :key="t.key" class="tw:grid tw:grid-cols-[16px_92px_minmax(80px,1fr)_minmax(140px,1.4fr)] tw:items-start tw:gap-8 tw:py-4 tw:px-8 tw:border-b tw:border-b-border tw:last:border-b-0">
        <span class="tw:inline-flex tw:h-16 tw:items-center" :class="t.state.cls" :title="t.state.title"><Icon :name="t.state.icon" :size="12" /></span>
        <a v-if="tracker" class="tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:text-(--link) tw:font-data tw:text-[11.5px] tw:no-underline tw:cursor-pointer tw:hover:underline" @click="openLink(`${tracker}/${t.key}`)">{{ t.key }}</a>
        <span v-else class="tw:font-data tw:text-[11.5px]">{{ t.key }}</span>
        <span class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:text-text-2" :title="t.summary">{{ t.summary }}</span>
        <div class="tw:min-w-0">
          <label v-for="b in t.branches" :key="b.ref" class="tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:cursor-pointer">
            <input class="tw:flex-none tw:m-0 tw:[accent-color:var(--accent)]" type="checkbox" :checked="rs.selected.has(b.ref)" @change="setSelected(b.ref, ($event.target as HTMLInputElement).checked)" />
            <span class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:font-data tw:text-[11.5px]" :title="b.ref">{{ b.ref }}</span>
            <span v-if="!b.exact" class="tw:min-w-0 tw:shrink-[99] tw:overflow-hidden tw:text-ellipsis tw:text-warn tw:text-[11px] tw:whitespace-nowrap" title="В названии ветки только номер задачи, без ключа проекта: проверьте, что она та самая">совпал только номер</span>
          </label>
          <span v-if="!t.branches.length" class="tw:text-muted">ветка не найдена</span>
        </div>
      </div>
    </div>
  </div>
</template>
