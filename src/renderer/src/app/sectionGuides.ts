/// <reference types="vite/client" />
import type { AppSection } from '@shared/appSections'
import type { GuideSection } from '@shared/guideText'

/** A section's part of «Инструкция» (`app/<id>/guide.ts`, its `guide`): where it stands and its chapters. */
export interface SectionGuide {
  order: number
  chapters: readonly GuideSection[]
}

/** The guides, found by the build: a section with a `guide.ts` has its chapters in the one guide of the app. */
const FOUND = import.meta.glob<SectionGuide>('./*/guide.ts', { eager: true, import: 'guide' })
const GUIDES = Object.entries(FOUND)
  .map(([file, g]) => ({ ...g, section: file.split('/')[1] as AppSection }))
  .sort((a, b) => a.order - b.order)

/** Every chapter, in the guide's order. */
export const GUIDE: readonly GuideSection[] = GUIDES.flatMap((g) => g.chapters)
/** The chapter the guide opens at from a section (one with no guide of its own — the first). */
export const guideStart = (section: AppSection): string => (GUIDES.find((g) => g.section === section)?.chapters[0] ?? GUIDE[0]).id
