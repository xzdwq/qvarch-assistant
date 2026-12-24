/**
 * An AI agent's DOM side of a page: find by a locator, read as structured text, point at an element, watch what an
 * action changed, scroll, wait — no IPC: the preload (./agent/pageAgent.ts) answers main with it, the tests run it in
 * a real page against fixtures.
 */
export * from './agent/findByLocator'
export * from './agent/queryCss'
export * from './agent/pageRead'
export * from './agent/pageGroups'
export * from './agent/pageTarget'
export * from './agent/pageWatch'
export * from './agent/pageScroll'
