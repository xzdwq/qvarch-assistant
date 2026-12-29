<script setup lang="ts">
import { computed } from 'vue'
import { releaseChecks, type CheckLevel } from '@shared/releaseGit'
import { taskState } from '@shared/releaseTasks'
import Icon from '../../components/Icon.vue'
import { rs } from '../../lib/releaseStore'
import { useNow } from '../../lib/useDay'
import { chronologySummary, planInSync, planItems } from './planView'

/** What to look at before the build: the data, the selection, the conflicts, the folder. Nothing here is a button. */
const LEVELS: Record<CheckLevel, { icon: string; cls: string }> = {
  ok: { icon: 'check', cls: 'tw:text-up' },
  warn: { icon: 'alertTriangle', cls: 'tw:text-warn' },
  bad: { icon: 'x', cls: 'tw:text-down' },
}
const now = useNow(30_000)
const checks = computed(() =>
  releaseChecks({
    now: now.value,
    server: rs.server,
    working: rs.working,
    mainBranch: rs.mainBranch,
    hasPlan: planItems.value.length > 0,
    planInSync: planInSync.value !== false,
    planOutdated: rs.planOutdated,
    conflicts: chronologySummary.value.conflicts,
    conditional: chronologySummary.value.conditional,
    tasksWithoutBranch: rs.jiraMatches.length ? rs.jiraMatches.filter((m) => taskState(m, rs.selected) !== 'ready').length : null,
  }).map((c) => ({ ...c, ...LEVELS[c.level] })),
)
</script>

<template>
  <ul class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] tw:gap-y-4 tw:gap-x-14 tw:m-0 tw:mb-12 tw:p-0 tw:list-none tw:text-[12px]">
    <li v-for="c in checks" :key="c.id" class="tw:flex tw:items-start tw:gap-6 tw:text-text-2">
      <Icon class="tw:flex-none tw:mt-2" :class="c.cls" :name="c.icon" :size="12" />{{ c.text }}
    </li>
  </ul>
</template>
