<script setup lang="ts">
import { ref } from 'vue'
import Icon from '../../components/Icon.vue'
import Popover from '../../components/Popover.vue'
import { openProject, rs } from '../../lib/releaseStore'
import BranchSwitcher from './BranchSwitcher.vue'
import ServerFreshness from './ServerFreshness.vue'
import { changeBlocked, openInCode, pullBranch, repoPath } from './releaseActions'

/** The git bar: the project, the open branch with Pull, how fresh the server's data is, "open in the editor". */
const emit = defineEmits<{ manage: [] }>()

// ---------- the projects' menu: over everything (Popover), kept by its button ----------
const projOpen = ref(false)
const projEl = ref<HTMLElement>()
const ITEM = 'tw:flex tw:items-baseline tw:gap-8 tw:py-6 tw:px-8 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:text-left tw:cursor-pointer tw:hover:enabled:bg-accent/16 tw:[&.on]:text-accent-fg tw:disabled:opacity-40'
function pickProject(id: string): void {
  projOpen.value = false
  void openProject(id, true)
}
function manage(): void {
  projOpen.value = false
  emit('manage')
}
function resumeBuild(): void {
  projOpen.value = false
  void openProject(rs.projectId, true, true)
}
</script>

<template>
  <div class="card gitbar tw:mb-14 tw:py-10 tw:px-14 tw:rounded-(--rad) tw:border tw:border-border tw:bg-panel tw:@container tw:flex tw:items-center tw:gap-10">
    <button ref="projEl" class="pname tw:inline-flex tw:items-center tw:gap-4 tw:h-28 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text tw:text-[13px] tw:font-bold tw:whitespace-nowrap tw:cursor-pointer tw:hover:not-[&.on]:bg-wash/6 tw:[&.on]:bg-wash/6" :class="{ on: projOpen }" title="Проект" @mousedown.prevent @click="projOpen = !projOpen">{{ rs.projectName || 'Проект' }}<Icon name="chevronDown" :size="12" /></button>
    <Popover v-model:open="projOpen" :anchor="projEl" :width="340" align-left :chrome="0" class="tw:overflow-y-auto tw:p-5 tw:flex tw:flex-col tw:rounded-[4px] tw:border tw:border-wash/10 tw:bg-panel-2 tw:[box-shadow:var(--shadow-menu)]">
      <button v-for="p in rs.projects" :key="p.id" :class="[ITEM, { on: p.id === rs.projectId }]" @click="pickProject(p.id)">
        <span class="tw:flex-none">{{ p.name }}</span><small class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:text-muted tw:text-[11px]">{{ p.repositoryPath }}</small>
      </button>
      <div class="tw:my-4 tw:mx-6 tw:border-t tw:border-t-wash/7"></div>
      <button :class="ITEM" @click="manage">Проекты…</button>
      <button :class="ITEM" :disabled="!rs.projectId" @click="resumeBuild">Продолжить сохранённую сборку</button>
    </Popover>
    <BranchSwitcher />
    <button class="tw:inline-flex tw:items-center tw:gap-6 tw:h-28 tw:px-10 tw:border-0 tw:rounded-(--rad-sm) tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-pointer tw:disabled:opacity-50 tw:disabled:cursor-default" :class="rs.working.behind ? 'tw:bg-accent tw:text-on-accent tw:hover:enabled:filter-[brightness(1.12)]' : 'tw:bg-wash/8 tw:text-text tw:hover:enabled:bg-(--release-button-hover)'" :disabled="!!changeBlocked || !rs.working.current" :title="changeBlocked || 'Получить изменения текущей ветки. Только вперёд: если ветка разошлась с сервером, ничего не изменится'" @click="pullBranch">
      Pull<span v-if="rs.working.behind" class="tw:font-data tw:text-[11.5px]">↓{{ rs.working.behind }}</span>
    </button>
    <span v-if="rs.working.ahead" class="tw:text-muted tw:font-data tw:text-[11.5px]" :title="`Не отправлено на сервер коммитов: ${rs.working.ahead}`">↑{{ rs.working.ahead }}</span>
    <div class="acts tw:flex tw:items-center tw:gap-6 tw:min-w-0 tw:ml-auto">
      <ServerFreshness />
      <button class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[50%] tw:bg-transparent tw:text-muted tw:cursor-pointer tw:hover:enabled:bg-wash/8 tw:hover:enabled:text-text tw:disabled:opacity-40" title="Открыть в VS Code" :disabled="!repoPath" @click="openInCode(repoPath)"><Icon name="code" :size="14" /></button>
    </div>
  </div>
</template>
