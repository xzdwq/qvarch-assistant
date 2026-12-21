import { defineAsyncComponent, type Component } from 'vue'

/**
 * A component loaded the first time it is shown: its code is a chunk of its own, not the window's start. Typed as the
 * component itself, so its props and events are still checked where it is used.
 */
export function lazyView<C extends Component>(load: () => Promise<{ default: C }>): C {
  return defineAsyncComponent(load) as unknown as C
}
