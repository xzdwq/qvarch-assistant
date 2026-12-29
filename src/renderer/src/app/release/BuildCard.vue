<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from '../../components/Icon.vue'
import { formatDateTime, shortSha } from '@shared/releaseView'
import { requestDateCheck, rs, send, showError } from '../../lib/releaseStore'
import { todayKey } from '../../lib/today'
import MenuButton, { type MenuItem } from '../../components/MenuButton.vue'
import BuildChecks from './BuildChecks.vue'
import ReleaseCardHead from './ReleaseCardHead.vue'
import { appliedCount, hasItems, hasPendingBuild, hasRelease, includedItems as included, pendingItems, plan, planItems as items } from './planView'
import { buildBlocked, changeBlocked, openLink, switchBranch } from './releaseActions'

/** 4. The build: the release date (the branch name), create the release branch, build / abort, publish. */
const collapsed = ref(false)
/** Its number: 3 when the cherry-pick card is not shown. */
const cardNo = computed(() => (pendingItems.value.length ? 4 : 3))
/** The branch of the date is there, but another one is open: it is opened instead of being made. */
const canOpenExisting = computed(() => rs.dateCheck.exists && !!rs.dateCheck.branchName && rs.working.current !== rs.dateCheck.branchName)
const createBlocked = computed(() => changeBlocked.value || (items.value.length ? '' : 'Сначала выберите ветки и постройте хронологию'))
/** One button: usually the branch is made to be built at once. */
const createVariants = computed<MenuItem[]>(() => [
  { label: 'Создать ветку и собрать', icon: 'branch', run: () => createBranch(true) },
  { label: 'Только создать ветку', icon: 'plus', run: () => createBranch(false) },
])
let dateTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => rs.releaseDate,
  () => {
    clearTimeout(dateTimer)
    dateTimer = setTimeout(requestDateCheck, 200)
  },
)
function createBranch(thenBuild: boolean): void {
  showError('')
  send({ command: 'startBuilding', releaseDate: rs.releaseDate.trim(), thenBuild })
}
function startAuto(): void {
  showError('')
  send({ command: 'startAuto' })
}
function abortBuild(): void {
  if (confirm('Отменить незаконченный cherry-pick?\n\nРазрешение текущего конфликта будет потеряно. Уже применённые коммиты останутся в релизной ветке.')) send({ command: 'abortBuild' })
}
function publish(): void {
  showError('')
  send({ command: 'publishRelease' })
}
</script>

<template>
  <section class="card tw:mb-14 tw:py-12 tw:px-14 tw:rounded-(--rad) tw:border tw:border-border tw:bg-panel">
    <ReleaseCardHead :num="cardNo" title="Сборка релизной ветки" :collapsed="collapsed" @toggle="collapsed = !collapsed" />
    <div v-show="!collapsed">
      <BuildChecks />
      <div class="frow2 tw:flex tw:flex-wrap tw:items-center tw:gap-8 tw:mb-8">
        <label>Дата релиза (для имени релизной ветки):</label>
        <input v-model="rs.releaseDate" class="din tw:h-28 tw:py-0 tw:px-6 tw:border tw:border-line-field tw:rounded-(--rad-sm) tw:bg-field tw:text-text tw:[font-style:inherit] tw:[font-variant:inherit] tw:[font-weight:inherit] tw:font-stretch-[inherit] tw:[line-height:inherit] tw:font-[inherit] tw:[&&]:text-[12.5px] tw:w-160" type="text" />
        <button class="ib tw:inline-flex tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[50%] tw:bg-transparent tw:text-muted tw:cursor-pointer tw:hover:enabled:bg-wash/8 tw:hover:enabled:text-text tw:disabled:opacity-40 tw:hover:enabled:border-border-3" title="Сбросить на сегодняшнюю дату" @click="rs.releaseDate = todayKey"><Icon name="refresh" :size="14" /></button>
      </div>
      <div class="brow-btns tw:flex tw:flex-wrap tw:items-center tw:gap-8 tw:mt-8">
        <MenuButton v-if="!rs.dateCheck.exists" :label="rs.op === 'create' ? 'Создаём…' : 'Создать релизную ветку'" :items="createVariants" :width="250" align-left :disabled="!!createBlocked" :title="createBlocked || `Создаётся от ${rs.server.mainRef || rs.mainBranch}, какая бы ветка ни была открыта`" />
        <button v-else-if="canOpenExisting" class="tw:h-28 tw:px-12 tw:border-0 tw:rounded-(--rad-sm) tw:bg-accent tw:text-on-accent tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-pointer tw:hover:enabled:filter-[brightness(1.12)] tw:disabled:opacity-50 tw:disabled:cursor-default" :disabled="!!changeBlocked" :title="changeBlocked || 'Открыть ветку и её сборку'" @click="switchBranch(rs.dateCheck.branchName!)">Перейти на релизную ветку</button>
        <span class="mut tw:text-muted tw:text-[12px]">
          <template v-if="hasRelease">Релизная ветка: {{ plan!.releaseBranch }}</template>
          <template v-else-if="rs.dateCheck.exists">Ветка "{{ rs.dateCheck.branchName }}" уже существует</template>
          <template v-else>Релизная ветка ещё не создана</template>
        </span>
      </div>
      <div v-if="rs.releaseInfo && !items.length" class="rinfo mut tw:text-muted tw:text-[12px] tw:mt-6">
        <div v-if="!rs.releaseInfo.commits.length">{{ rs.releaseInfo.note }}</div>
        <template v-else>
          <div>Уже в ветке {{ rs.releaseInfo.releaseBranch }} (плана нет — выберите те же ветки и постройте хронологию, чтобы увидеть полную картину):</div>
          <div v-for="c in rs.releaseInfo.commits" :key="c.sha">→ «{{ c.subject }}», <a class="tw:text-(--link) tw:cursor-pointer tw:underline" @click="openLink(c.commitUrl)">{{ shortSha(c.sha) }}</a> · {{ c.authorName }} · {{ formatDateTime(c.authorDate) }}<template v-if="c.taskUrl"> · <a class="tw:text-(--link) tw:cursor-pointer tw:underline" @click="openLink(c.taskUrl)">задача</a></template></div>
        </template>
      </div>
      <div class="brow-btns gap tw:flex tw:flex-wrap tw:items-center tw:gap-8 tw:mt-12">
        <button class="b green tw:inline-flex tw:items-center tw:h-30 tw:py-0 tw:px-12 tw:border-0 tw:rounded-(--rad-sm) tw:text-(--release-on-start) tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-pointer tw:hover:enabled:filter-[brightness(1.12)] tw:disabled:opacity-50 tw:disabled:cursor-default tw:bg-up tw:hover:enabled:border-border-3" :disabled="!hasPendingBuild || !!buildBlocked" :title="buildBlocked" @click="startAuto"><span v-if="rs.op === 'build'" class="ld tw:inline-block tw:flex-none tw:w-10 tw:h-10 tw:mr-6 tw:[vertical-align:-1px] tw:rounded-[50%] tw:border-2 tw:border-wash/18 tw:[&&]:border-t-current tw:animate-[Shared-spin_0.8s_linear_infinite]"></span>{{ rs.op === 'build' ? 'Собираем…' : appliedCount ? 'Продолжить сборку' : 'Начать сборку' }}</button>
        <button v-if="rs.working.cherryPick" class="b red tw:inline-flex tw:items-center tw:h-30 tw:py-0 tw:px-12 tw:border-0 tw:rounded-(--rad-sm) tw:text-(--release-on-cancel) tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-pointer tw:hover:enabled:filter-[brightness(1.12)] tw:disabled:opacity-50 tw:disabled:cursor-default tw:bg-down tw:hover:enabled:border-border-3" :disabled="!!rs.op" title="Отменить незаконченный cherry-pick" @click="abortBuild">Отменить сборку</button>
      </div>
      <div class="mut bst tw:text-muted tw:text-[12px] tw:mt-4">
        <template v-if="rs.published"><span class="okc tw:text-up">✓ Релизная ветка опубликована (запушена в remote).</span></template>
        <template v-else-if="hasRelease && !hasItems">В хронологии нет коммитов.</template>
        <template v-else-if="hasItems && !included.length">В хронологии нет отмеченных коммитов.</template>
        <template v-else-if="hasItems && appliedCount === included.length"><span class="okc tw:text-up">✓ Релиз собран — применено {{ included.length }} из {{ included.length }} коммитов.</span></template>
        <template v-else-if="hasItems">Применено {{ appliedCount }} из {{ included.length }} коммитов.</template>
      </div>
      <div v-if="hasItems && included.length && appliedCount === included.length && !rs.published" class="brow-btns tw:flex tw:flex-wrap tw:items-center tw:gap-8 tw:mt-8">
        <button class="b pri tw:inline-flex tw:items-center tw:h-30 tw:py-0 tw:px-12 tw:border-0 tw:rounded-(--rad-sm) tw:bg-accent tw:text-on-accent tw:text-[12.5px] tw:whitespace-nowrap tw:cursor-pointer tw:hover:enabled:filter-[brightness(1.12)] tw:disabled:opacity-50 tw:disabled:cursor-default" :disabled="!!rs.op" @click="publish"><span v-if="rs.op === 'publish'" class="ld tw:inline-block tw:flex-none tw:w-10 tw:h-10 tw:mr-6 tw:[vertical-align:-1px] tw:rounded-[50%] tw:border-2 tw:border-wash/18 tw:[&&]:border-t-current tw:animate-[Shared-spin_0.8s_linear_infinite]"></span>{{ rs.op === 'publish' ? 'Публикуем…' : 'Опубликовать релизную ветку' }}</button>
      </div>
    </div>
  </section>
</template>
