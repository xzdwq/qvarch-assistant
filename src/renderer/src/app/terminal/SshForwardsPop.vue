<script setup lang="ts">
/** A session's port forwards in its popover: each one's state and what went wrong, switched on and off by hand. */
import { ref } from 'vue'
import { FORWARD_DIR_INFO, FORWARD_STATE_LABEL, forwardText, type PortForward } from '@shared/ssh/forwards'
import type { SshSession } from '@shared/ssh/sessions'
import Icon from '../../components/Icon.vue'
import { useSshForwards, withConnected } from '../../lib/ssh'

const props = defineProps<{ session: SshSession }>()
const emit = defineEmits<{ edit: [] }>()
const statuses = useSshForwards()
const statusOf = (f: PortForward) => statuses.value.find((x) => x.sessionId === props.session.id && x.id === f.id)
/** On, or being switched on: a press switches it off (one that failed — tries again). */
const isOn = (f: PortForward) => ['on', 'starting'].includes(statusOf(f)?.state ?? '')
const error = ref('')

async function toggle(f: PortForward): Promise<void> {
  const { id } = props.session
  const on = !isOn(f)
  error.value = ''
  try {
    await withConnected(id, () => window.qa.ssh('setForward', id, f.id, on))
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>

<template>
  <div class="cap tw:flex-none tw:px-6 tw:truncate">Пробросы портов · {{ session.name }}</div>
  <div v-for="f in session.forwards" :key="f.id" class="tw:flex tw:items-start tw:gap-8 tw:min-w-0 tw:px-6">
    <div class="tw:flex-1 tw:min-w-0 tw:flex tw:flex-col tw:gap-2">
      <span class="tw:truncate tw:font-data tw:text-[12px]" :title="forwardText(f)">{{ forwardText(f) }}</span>
      <span class="tw:truncate tw:text-muted tw:text-[11.5px]" :title="FORWARD_DIR_INFO[f.dir].hint">{{ FORWARD_DIR_INFO[f.dir].label }} · {{ statusOf(f) ? FORWARD_STATE_LABEL[statusOf(f)!.state] : 'выключен' }}</span>
      <span v-if="statusOf(f)?.error" class="tw:text-down-fg tw:text-[11.5px] tw:wrap-anywhere">{{ statusOf(f)!.error }}</span>
    </div>
    <button class="tw:flex-none tw:h-24 tw:py-0 tw:px-8 tw:text-[12px]" @click="toggle(f)">{{ isOn(f) ? 'Выключить' : 'Включить' }}</button>
  </div>
  <p v-if="error" class="tw:m-0 tw:px-6 tw:text-down-fg tw:text-[11.5px] tw:wrap-anywhere">{{ error }}</p>
  <button class="tw:flex tw:flex-none tw:items-center tw:gap-8 tw:h-28 tw:px-6 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-text-2 tw:text-[12.5px] tw:text-left tw:hover:bg-hover" @click="emit('edit')"><Icon name="pencil" :size="12" class="tw:text-muted" />Изменить…</button>
</template>
