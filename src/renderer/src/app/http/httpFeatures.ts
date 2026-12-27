/// <reference types="vite/client" />
import type { HttpFolder, HttpNode, HttpRequest } from '../../../../shared/http'
import type { HttpFeature, HttpFeatureAi, HttpTab } from './httpFeature'

/**
 * The HTTP section's features, found by the build: every `features/<id>/spec.ts` is one (its `spec`). A file that
 * gives none is said by `httpFeatureFiles` (the tests fail on it).
 */
const FOUND = import.meta.glob<HttpFeature | undefined>('./features/*/spec.ts', { eager: true, import: 'spec' })
const idOf = (file: string): string => file.split('/')[2]
/** Each spec file, its folder's id and what it gives. */
export const httpFeatureFiles = (): ReadonlyArray<{ file: string; id: string; spec: HttpFeature | undefined }> => Object.entries(FOUND).map(([file, spec]) => ({ file, id: idOf(file), spec }))

export type HttpFeatureOf = HttpFeature & { id: string }
/** The features, in their order. */
export const HTTP_FEATURES: readonly HttpFeatureOf[] = Object.entries(FOUND)
  .flatMap(([file, s]) => (s ? [{ ...s, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

const inOrder = <T extends HttpNode>(tabs: HttpTab<T>[]) => tabs.sort((a, b) => a.order - b.order)
/** The tabs of a request's page and of a folder's. */
export const REQUEST_TABS: readonly HttpTab<HttpRequest>[] = inOrder(HTTP_FEATURES.flatMap((f) => [...(f.requestTabs ?? [])]))
export const FOLDER_TABS: readonly HttpTab<HttpFolder>[] = inOrder(HTTP_FEATURES.flatMap((f) => [...(f.folderTabs ?? [])]))

/** A feature the agent works with, and how. */
export type AgentFeature = HttpFeatureOf & { ai: Exclude<HttpFeatureAi, { none: string }> }
export const AGENT_FEATURES: readonly AgentFeature[] = HTTP_FEATURES.filter((f): f is AgentFeature => !('none' in f.ai))
