import { componentCatalog, componentsList } from '../../notebook/blocks/catalog'
import { areaContents } from '../../shared/agent/spec/areas'
import type { AreaData } from '../../shared/agent/spec/compile'
import type { ToolMeta } from '../../shared/agent/toolPolicy'
import { moduleAreaTitles, moduleRules } from '../mcpTools'
import { sectionsSaid } from '../../renderer/src/app/sectionModules'

let components: { list: string; kinds: string } | undefined
/** The notebook's components from the block registry (the same for every turn: made once). */
const componentsNow = () =>
  (components ??= {
    list: componentsList(),
    kinds: componentCatalog()
      .map((c) => c.kind)
      .join(', '),
  })

/**
 * The areas as the app has them, from its registries — what each area has (the tools given, the notebook's component
 * kinds), the components in a line each, the areas' rules (from the tool modules): nothing listed by hand to fall
 * behind the app.
 */
export function appAreaData(tools: readonly ToolMeta[]): AreaData {
  const c = componentsNow()
  const said = { titles: moduleAreaTitles(), sections: sectionsSaid() }
  return { ...said, areas: areaContents(tools, said, { notebook: `компоненты: ${c.kinds}` }), components: c.list, rules: moduleRules() }
}
