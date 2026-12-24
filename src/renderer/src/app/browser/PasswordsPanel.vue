<script setup lang="ts">
import Icon from '../../components/Icon.vue'
import { hostOf } from '../../lib/browser'
import { useBrowserView } from './browserViewContext'
import { originOf } from './usePasswords'

/**
 * The saved passwords in the side panel: all, or a site's (its key in the address line) — shown, copied, filled into
 * the page, deleted; the sites never offered. A row: the site with its actions, below — the login and the password.
 */
const view = useBrowserView()
const { byId, curId } = view.tabs
const { pwSite, pwQ, pwShown, pwList, never, pwToggle, pwCopy, pwCopied, pwDel, pwFill, neverRemove } = view.passwords
/** A small copy button (seen on the field's hover; a tick for a moment once copied). */
const copyBtn = 'tw:invisible tw:group-hover/f:visible tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-18 tw:h-18 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:text-text'
const actBtn = 'tw:inline-flex tw:flex-none tw:items-center tw:justify-center tw:w-24 tw:h-24 tw:p-0 tw:border-0 tw:rounded-r2 tw:bg-transparent tw:text-muted tw:hover:bg-hover tw:hover:text-text tw:[&.on]:text-up-fg'
const cap = 'tw:text-muted tw:font-data tw:text-[10.5px] tw:tracking-[0.06em] tw:uppercase'
</script>

<template>
  <div class="tw:flex tw:flex-col tw:min-h-0">
    <div class="tw:flex-none tw:flex tw:items-center tw:gap-6 tw:h-40 tw:px-10 tw:border-b tw:border-b-border">
      <!-- a site's passwords: its name, × — all of them -->
      <span v-if="pwSite" class="tw:inline-flex tw:items-center tw:gap-6 tw:min-w-0 tw:h-24 tw:pl-8 tw:pr-2 tw:rounded-r2 tw:bg-accent/18 tw:text-text-hi tw:text-[12px]" :title="pwSite"><Icon name="lock" :size="11" class="tw:flex-none" /><span class="tw:truncate">{{ hostOf(pwSite) }}</span><button :class="actBtn" class="tw:w-20 tw:h-20" title="Все сайты" @click="pwSite = ''"><Icon name="x" :size="11" /></button></span>
      <label class="tw:flex tw:flex-1 tw:items-center tw:gap-6 tw:min-w-0 tw:h-28 tw:px-8 tw:border tw:border-line-control tw:rounded-r2 tw:bg-bg tw:text-muted tw:focus-within:border-accent/60">
        <Icon name="search" :size="12" class="tw:flex-none" />
        <input v-model="pwQ" class="tw:flex-1 tw:min-w-0 tw:h-26 tw:p-0 tw:border-0 tw:bg-transparent tw:text-text tw:text-[12.5px] tw:outline-none" placeholder="Сайт или логин" spellcheck="false" />
      </label>
    </div>
    <div class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:flex tw:flex-col tw:gap-8 tw:p-10">
      <div class="tw:flex tw:flex-col tw:border tw:border-border tw:rounded-r2">
        <div v-for="x in pwList" :key="x.id" class="tw:flex tw:flex-col tw:gap-2 tw:py-6 tw:pr-6 tw:pl-10 tw:border-b tw:border-b-border tw:text-[12.5px] tw:last:border-b-0">
          <div class="tw:flex tw:items-center tw:gap-4 tw:min-w-0">
            <span class="tw:group/f tw:flex tw:flex-1 tw:items-center tw:gap-4 tw:min-w-0" :title="x.origin">
              <span class="tw:truncate tw:text-text-hi tw:select-text tw:cursor-text">{{ hostOf(x.origin) }}</span>
              <button :class="copyBtn" title="Копировать адрес" @click="pwCopy(x.id, 'site')"><Icon :name="pwCopied === `${x.id}:site` ? 'check' : 'copy'" :size="11" /></button>
            </span>
            <button :class="actBtn" :title="pwShown[x.id] !== undefined ? 'Скрыть пароль' : 'Показать пароль'" @click="pwToggle(x.id)"><Icon :name="pwShown[x.id] !== undefined ? 'eyeOff' : 'eye'" :size="12" /></button>
            <button :class="[actBtn, { on: pwCopied === `${x.id}:pass` }]" :title="pwCopied === `${x.id}:pass` ? 'Скопировано' : 'Копировать пароль'" @click="pwCopy(x.id)"><Icon :name="pwCopied === `${x.id}:pass` ? 'check' : 'copy'" :size="12" /></button>
            <button v-if="originOf(byId(curId)?.url) === x.origin" :class="actBtn" title="Подставить в форму входа на странице" @click="pwFill(x)"><Icon name="keyboard" :size="12" /></button>
            <button :class="actBtn" title="Удалить" @click="pwDel(x)"><Icon name="trash" :size="12" /></button>
          </div>
          <div class="tw:flex tw:items-center tw:gap-8 tw:min-w-0">
            <span class="tw:group/f tw:flex tw:items-center tw:gap-4 tw:min-w-0 tw:text-text-2">
              <span class="tw:min-w-0 tw:truncate tw:select-text tw:cursor-text">{{ x.username || '(без логина)' }}</span>
              <button v-if="x.username" :class="copyBtn" title="Копировать логин" @click="pwCopy(x.id, 'user')"><Icon :name="pwCopied === `${x.id}:user` ? 'check' : 'copy'" :size="11" /></button>
            </span>
            <code class="tw:ml-auto tw:min-w-0 tw:max-w-[50%] tw:truncate tw:py-0 tw:px-4 tw:rounded-r1 tw:bg-panel-3 tw:font-data tw:text-[11.5px] tw:select-text tw:cursor-text">{{ pwShown[x.id] ?? '••••••••' }}</code>
          </div>
        </div>
        <p v-if="!pwList.length" class="tw:m-0 tw:p-10 tw:text-muted tw:text-[11.5px]">{{ pwQ || pwSite ? 'Ничего не нашлось' : 'Сохранённых паролей нет. Когда вы входите на сайт, Qvarch предложит сохранить пароль (полоса сверху).' }}</p>
      </div>
      <template v-if="!pwSite && never.length">
        <div :class="cap">Не предлагать для сайтов</div>
        <div class="tw:flex tw:flex-col tw:border tw:border-border tw:rounded-r2">
          <div v-for="o in never" :key="o" class="tw:flex tw:items-center tw:gap-8 tw:min-h-32 tw:pr-6 tw:pl-10 tw:border-b tw:border-b-border tw:text-[12.5px] tw:last:border-b-0">
            <span class="tw:flex-1 tw:min-w-0 tw:truncate tw:text-text-hi" :title="o">{{ hostOf(o) }}</span>
            <button class="tw:flex-none tw:py-2 tw:px-7 tw:text-[11.5px]" @click="neverRemove(o)">Убрать</button>
          </div>
        </div>
      </template>
      <p class="tw:m-0 tw:text-muted tw:text-[11px]">Хранятся на этом компьютере зашифрованными (Windows, только для вашей учётной записи). Сайт получает пароль, только когда открыт именно он.</p>
    </div>
  </div>
</template>
