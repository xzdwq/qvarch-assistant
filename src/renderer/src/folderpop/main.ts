import { createApp } from 'vue'
import '../lib/base.css'
import '../styles/tailwind.css'
import { syncTheme } from '../lib/theme'
import { catchWindowErrors } from '../lib/windowErrors'
import FolderPopup from './FolderPopup.vue'

/** A bookmark folder's popup window (main/browser/folderPopup): its page, in the app's theme. */
syncTheme()
const app = createApp(FolderPopup)
catchWindowErrors(app, 'folderpop')
app.mount('#app')
