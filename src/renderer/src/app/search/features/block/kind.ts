import { ALL_BLOCK_SPECS } from '../../../../../../notebook/blocks/specs'
import type { FeatureKind } from '../featureKind'

/** The notes' components: found by their «@» commands' words; picked — the notes having one. */
export const kind: FeatureKind = {
  order: 80,
  way: 'notes',
  features: () =>
    ALL_BLOCK_SPECS.map((s) => ({
      id: s.kind,
      title: s.title,
      hint: s.commands?.[0]?.hint,
      icon: s.commands?.[0]?.icon ?? 'layers',
      words: [...new Set([...(s.commands ?? []).flatMap((c) => c.words), ...(s.words ?? [])])],
    })),
}
