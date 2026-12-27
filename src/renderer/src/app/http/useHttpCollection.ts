import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { allRequests, DEFAULT_HTTP_SETTINGS, findNode, newFolder, newRequest, type HttpDoc, type HttpNode, type HttpRequest } from '@shared/http'
import { cloneWithNewIds, importInto, moveNode, parentListOf, parseCopiedRequest, targetListFor, searchRows } from '@shared/httpCollection'
import { docVarMap } from '@shared/httpEnv'
import { isCurl, parseCurl } from '@shared/httpCurl'
import { postmanImport } from '@shared/httpPostman'
import { firstRequestOf, holdHttpDoc, httpDocChanged } from '../../lib/httpImport'
import { backTo } from '../../lib/httpRuns'
import { remoteError } from '@shared/remoteError'

const SEL_KEY = 'qa.http.sel'

/**
 * The HTTP collection: loaded once and kept by itself (a moment after the last change, and when the section closes);
 * the tree of requests and folders, the selected node, adding / copying / removing / moving nodes.
 */
export function useHttpCollection() {
  const doc = reactive<HttpDoc>({ v: 1, items: [], vars: [], envs: [], settings: { ...DEFAULT_HTTP_SETTINGS } })
  const loaded = ref(false)
  const sel = ref<string | undefined>(localStorage.getItem(SEL_KEY) ?? undefined)
  watch(sel, (v) => {
    try {
      if (v) localStorage.setItem(SEL_KEY, v)
    } catch {
      // fine
    }
  })
  // a request sent here from another section (the browser's recording) while this one stays on (in «Инструменты»)
  const onSelect = (e: Event) => {
    const id = (e as CustomEvent<string>).detail
    if (id) sel.value = id
  }
  window.addEventListener('qa:http-select', onSelect)
  onBeforeUnmount(() => window.removeEventListener('qa:http-select', onSelect))
  /** Why the collection could not be read or kept (shown in the tree; not loaded — nothing is saved over the file). */
  const failure = ref<string>()
  const loading = window.qa.httpLoad().then(
    (d) => {
      doc.items = d.items
      doc.vars = d.vars
      doc.envs = d.envs ?? []
      doc.env = d.env
      doc.settings = { ...DEFAULT_HTTP_SETTINGS, ...d.settings }
      loaded.value = true
      if (!sel.value || !findNode(doc.items, sel.value)) sel.value = allRequests(doc.items)[0]?.req.id
    },
    (e: unknown) => void (failure.value = `Коллекция не прочитана: ${remoteError(e)}`),
  )
  // requests brought in from elsewhere while the section is open: into this copy (it is the one saved)
  onBeforeUnmount(holdHttpDoc(async () => {
    await loading
    if (!loaded.value) throw new Error(failure.value ?? 'Коллекция HTTP не прочитана')
    return doc
  }))
  // kept by itself (a moment after the last change)
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  const saveNow = () =>
    void window.qa.httpSave(JSON.parse(JSON.stringify(doc)) as HttpDoc).then(
      () => {
        failure.value = undefined
        void httpDocChanged()
      },
      (e: unknown) => void (failure.value = `Изменения не сохранены: ${remoteError(e)}`),
    )
  watch(
    doc,
    () => {
      if (!loaded.value) return
      clearTimeout(saveTimer)
      saveTimer = setTimeout(saveNow, 400)
    },
    { deep: true },
  )
  onBeforeUnmount(() => {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveNow()
    }
  })

  const selectedNode = computed(() => (sel.value ? findNode(doc.items, sel.value) : undefined))
  /** The selected request, if a request is selected. */
  const req = computed(() => (selectedNode.value?.type === 'request' ? selectedNode.value : undefined))
  /** The selected folder, if a folder is selected. */
  const folder = computed(() => (selectedNode.value?.type === 'folder' ? selectedNode.value : undefined))
  /** What is looked for in the tree. */
  const query = ref('')
  const rows = computed(() => searchRows(doc.items, query.value))
  const varMap = computed(() => docVarMap(doc))
  /** The node whose name is being typed. */
  const renaming = ref<string>()

  /** A new node where the selection is, selected and named at once. */
  function addNode(n: HttpNode): void {
    targetListFor(doc.items, sel.value).push(n)
    // (a new one is not what is looked for: it would not be seen)
    query.value = ''
    sel.value = n.id
    renaming.value = n.id
  }
  const addRequest = () => addNode(newRequest())
  const addFolder = () => addNode(newFolder())
  function remove(n: HttpNode): void {
    const what = n.type === 'folder' ? `папку «${n.name}» со всем, что в ней` : `запрос «${n.name}»`
    if (!confirm(`Удалить ${what}?`)) return
    const p = parentListOf(doc.items, n.id)
    if (!p) return
    p.splice(p.indexOf(n), 1)
    if (sel.value === n.id) sel.value = allRequests(doc.items)[0]?.req.id
  }
  /** A copy right below the node (a folder — with everything in it). */
  function duplicate(n: HttpNode): void {
    const p = parentListOf(doc.items, n.id)
    if (!p) return
    const c = cloneWithNewIds(n)
    c.name = `${n.name} (копия)`
    p.splice(p.indexOf(n) + 1, 0, c)
    sel.value = c.id
  }
  /** Nothing put into it yet: may be filled in place. */
  const isBlank = (r: HttpRequest) => !r.url.trim() && r.body.mode === 'none' && ![...r.params, ...r.headers].some((x) => x.key || x.value)
  /** A cURL command: into the blank request it is pasted in, else a new one beside (what is filled is not lost). */
  function takeCurl(text: string, into?: HttpRequest): void {
    try {
      const { request, notes } = parseCurl(text)
      if (into && isBlank(into)) Object.assign(into, request, { id: into.id, pre: into.pre, post: into.post, checks: into.checks })
      else {
        targetListFor(doc.items, into?.id ?? sel.value).push(request)
        sel.value = request.id
      }
      if (notes.length) alert(`Из команды cURL не всё перенеслось:\n\n· ${notes.join('\n· ')}`)
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }
  /** «Вставить»: a cURL command, or a request copied with «Весь запрос», becomes a new one here. */
  async function paste(): Promise<void> {
    const text = await navigator.clipboard.readText().catch(() => '')
    if (isCurl(text)) return takeCurl(text)
    const copied = parseCopiedRequest(text)
    if (!copied) {
      alert('В буфере нет ни команды cURL, ни запроса, скопированного кнопкой «Копировать → Весь запрос»')
      return
    }
    const r = cloneWithNewIds({ ...newRequest(), ...copied })
    targetListFor(doc.items, sel.value).push(r)
    sel.value = r.id
  }
  /** Postman files (collections, environments) brought in: what did not come over as it was, for the person. */
  async function importPostman(files: readonly File[]): Promise<string[]> {
    const said: string[] = []
    for (const f of files) {
      try {
        const got = postmanImport(JSON.parse(await f.text()))
        importInto(doc, got.folder, got.vars)
        if (got.folder) sel.value = firstRequestOf(got.folder)
        const what = got.folder ? `коллекция «${got.folder.name}»: запросов ${allRequests(got.folder.children).length}` : `окружение: переменных ${got.vars.length}`
        said.push(`${f.name} — ${what}${got.notes.length ? `\n  · ${got.notes.join('\n  · ')}` : ''}`)
      } catch (e) {
        said.push(`${f.name} — не загружен: ${e instanceof SyntaxError ? 'это не JSON' : e instanceof Error ? e.message : String(e)}`)
      }
    }
    return said
  }
  /** A row clicked: selected (a folder also opens / closes); the way back to a chain forgotten. */
  function onRowClick(n: HttpNode): void {
    backTo.value = undefined
    if (n.type === 'folder') n.open = !n.open
    sel.value = n.id
  }
  /** A node dropped onto another one (or onto the empty space — undefined). */
  const dropNode = (id: string, target?: HttpNode) => void moveNode(doc.items, id, target)

  return { doc, loaded, failure, sel, req, folder, query, rows, varMap, renaming, addNode, addRequest, addFolder, remove, duplicate, paste, takeCurl, importPostman, onRowClick, dropNode }
}
export type HttpCollection = ReturnType<typeof useHttpCollection>
