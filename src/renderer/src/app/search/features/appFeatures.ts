/// <reference types="vite/client" />
import { FeatureGraph, type AppFeature } from '../../../../../shared/things/feature'
import type { FeatureKind } from './featureKind'

/**
 * Every function of the app, found by the build: each kind's folder takes them from the modules' own collector. A module
 * added is found by the search with nothing written here.
 */
const FOUND = import.meta.glob<FeatureKind | undefined>('./*/kind.ts', { eager: true, import: 'kind' })
const idOf = (file: string): string => file.split('/')[1]
/** Each kind's file, its folder's id and what it gives (none — the tests fail on it). */
export const featureKindFiles = (): ReadonlyArray<{ file: string; id: string; kind: FeatureKind | undefined }> => Object.entries(FOUND).map(([file, kind]) => ({ file, id: idOf(file), kind }))

export const FEATURE_KINDS: ReadonlyArray<FeatureKind & { id: string }> = Object.entries(FOUND)
  .flatMap(([file, k]) => (k ? [{ ...k, id: idOf(file) }] : []))
  .sort((a, b) => a.order - b.order)

export const APP_FEATURES: readonly AppFeature[] = FEATURE_KINDS.flatMap((k) =>
  k.features().map((f) => ({ ...f, hint: f.hint ?? '', relates: f.relates ?? [], id: `${k.id}:${f.id}`, kind: k.id, way: k.way })),
)
export const FEATURE_GRAPH = new FeatureGraph(APP_FEATURES)
