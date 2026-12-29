<script setup lang="ts">
import { ref } from 'vue'
import { shotFileName, type PageShot, type ShotArea } from '@shared/browser'
import { remoteError } from '@shared/remoteError'
import MenuButton, { type MenuItem } from '../../components/MenuButton.vue'
import { pageNotice } from '../../lib/browserInspect'
import { shotPicture } from './shotPicture'

/** «Снимок страницы»: what is on the screen or the whole page, its address over it — copied or saved as a picture. */
const props = defineProps<{ tabId?: string; disabled?: boolean }>()
const busy = ref(false)

type Give = (png: Uint8Array, shot: PageShot) => Promise<string>
const copy: Give = async (png) => {
  await window.qa.copyImage(png)
  return 'Снимок скопирован'
}
// (saved or not — the download's news tells)
const save: Give = async (png, shot) => {
  await window.qa.browser('saveShot', png, shotFileName(shot, new Date()))
  return ''
}
async function take(area: ShotArea, give: Give): Promise<void> {
  if (!props.tabId || busy.value) return
  busy.value = true
  try {
    const shot = await window.qa.browser('pageShot', props.tabId, area)
    const picture = await shotPicture(shot)
    const said = [await give(picture.png, shot), shot.cut ? 'страница слишком длинная — снята только её верхняя часть' : ''].filter(Boolean)
    if (said.length) pageNotice(said.join(' · '))
  } catch (e) {
    pageNotice(`Снимок не вышел: ${remoteError(e)}`, true)
  } finally {
    busy.value = false
  }
}
const items: MenuItem[] = [
  { label: 'Видимая область — скопировать', icon: 'copy', run: () => take('view', copy) },
  { label: 'Видимая область — сохранить…', icon: 'download', run: () => take('view', save) },
  { label: 'Вся страница — скопировать', icon: 'copy', separated: true, run: () => take('page', copy) },
  { label: 'Вся страница — сохранить…', icon: 'download', run: () => take('page', save) },
]
</script>

<template>
  <MenuButton icon="camera" :title="busy ? 'Снимок делается…' : 'Снимок страницы: видимая область или вся, с адресом вверху — скопировать или сохранить'" :items="items" :width="260" :disabled="disabled || busy" :active="busy" btn-class="tw:[&:not(.on,:hover)]:text-muted tw:[&&&]:w-28 tw:[&&&]:h-28" />
</template>
