<script setup lang="ts">
import { computed } from 'vue'
import { agoText, GIT_OPS, isFetchOld, OLD_FETCH_MS } from '@shared/releaseGit'
import Icon from '../../components/Icon.vue'
import { rs } from '../../lib/releaseStore'
import { useNow } from '../../lib/useDay'
import { refreshAll } from './releaseActions'

/** What goes on with the repository now, else how fresh the server's data is; the button brings it anew. */
const now = useNow(30_000)
const busy = computed(() => rs.server.fetching || rs.busy.refresh)
const text = computed(() => {
  if (rs.op) return GIT_OPS[rs.op]
  if (rs.server.fetching) return 'Обновляем с сервера…'
  if (!rs.server.hasRemote) return 'Без сервера'
  // the clock ticks twice a minute: the data may be newer than its last tick
  return rs.server.fetchedAt === null ? 'С сервера не загружено' : `Обновлено ${agoText(rs.server.fetchedAt, Math.max(now.value, rs.server.fetchedAt))}`
})
const stale = computed(() => !rs.op && !rs.server.fetching && rs.server.hasRemote && (!!rs.server.error || isFetchOld(rs.server.fetchedAt, now.value, OLD_FETCH_MS)))
const title = computed(() => {
  if (rs.server.error) return `Последнее обновление не удалось:\n${rs.server.error}`
  return `Релиз считается от ${rs.server.mainRef || rs.mainBranch}: открывать её и делать pull не нужно`
})
</script>

<template>
  <span class="tw:inline-flex tw:items-center tw:gap-4 tw:min-w-0 tw:text-[12px]">
    <span class="tw:min-w-0 tw:overflow-hidden tw:text-ellipsis tw:whitespace-nowrap tw:@max-[620px]:hidden" :class="stale ? 'tw:text-warn' : 'tw:text-muted'" :title="title">{{ text }}</span>
    <button class="tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-26 tw:h-26 tw:p-0 tw:border-0 tw:rounded-[50%] tw:bg-transparent tw:cursor-pointer tw:hover:enabled:bg-wash/8 tw:hover:enabled:text-text tw:disabled:cursor-default" :class="stale ? 'tw:text-warn' : 'tw:text-muted'" :disabled="busy" :title="`${text}.\nОбновить ветки и данные с сервера (рабочая папка не меняется)`" @click="refreshAll">
      <span v-if="busy || rs.op" class="tw:w-10 tw:h-10 tw:rounded-[50%] tw:border-2 tw:border-wash/18 tw:[&&]:border-t-current tw:animate-[Shared-spin_0.8s_linear_infinite]"></span>
      <Icon v-else name="refresh" :size="14" />
    </button>
  </span>
</template>
