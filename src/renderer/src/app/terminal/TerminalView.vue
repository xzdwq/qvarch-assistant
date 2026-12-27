<script setup lang="ts">
import TermSidePanel from './TermSidePanel.vue'
import TermAlerts from './TermAlerts.vue'
import TermPanes from './TermPanes.vue'
import TermEmptyInsertDialog from './TermEmptyInsertDialog.vue'
import TermAskDialog from './TermAskDialog.vue'
import TermPresetDialog from './TermPresetDialog.vue'
import TermVarDialog from './TermVarDialog.vue'
import TermWatchDialog from './TermWatchDialog.vue'
import TermSessionDialog from './TermSessionDialog.vue'
import SshPasswordDialog from './SshPasswordDialog.vue'
import SudoPasswordDialog from './SudoPasswordDialog.vue'
import SftpEditorDialog from './SftpEditorDialog.vue'
import ServerBar from './ServerBar.vue'
import { dockOn } from '../../lib/termDock'
import { shownServer } from '../../lib/serverStats'
import { provideTermView } from './termViewContext'

/**
 * Терминал: shells in tabs (they keep running while other sections are open), one or two panes side by side —
 * each with its own tabs, like the notebook. On the left: presets (commands with `{{ js }}` inserts), one's own
 * variables for them, and the reactions (a word in the output → a notice, the status bar blinks).
 */
const { prefs } = provideTermView()
const { sideW, sideHidden } = prefs
</script>

<template>
  <div class="tv2 tw:grid tw:h-full tw:min-h-0" :style="{ gridTemplateColumns: sideHidden ? 'minmax(0, 1fr)' : `${sideW}px minmax(0, 1fr)` }">
    <!-- presets / variables / reactions -->
    <TermSidePanel v-if="!sideHidden" />

    <section class="tm tw:flex tw:flex-col tw:min-w-0 tw:min-h-0">
      <!-- the reactions' notices -->
      <TermAlerts />

      <!-- the server of the tab in front (in the bottom panel — in its head) -->
      <div v-if="shownServer && !dockOn" class="tw:flex-none tw:flex tw:items-center tw:h-24 tw:px-10 tw:border-b tw:border-b-border tw:bg-panel tw:text-muted tw:font-data tw:text-[10.5px]">
        <ServerBar :key="shownServer.id" :server="shownServer" />
      </div>

      <!-- one or two panes, each with its tabs -->
      <TermPanes />
    </section>

    <Teleport to="body">
      <!-- an insert came out empty -->
      <TermEmptyInsertDialog />
      <!-- a preset's questions -->
      <TermAskDialog />
      <!-- a preset -->
      <TermPresetDialog />
      <!-- a variable -->
      <TermVarDialog />
      <!-- a reaction -->
      <TermWatchDialog />
      <!-- an SSH session, a password asked for -->
      <TermSessionDialog />
      <SshPasswordDialog />
      <SudoPasswordDialog />
      <!-- a server's text file being edited -->
      <SftpEditorDialog />
    </Teleport>
  </div>
</template>
