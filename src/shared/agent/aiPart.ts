/**
 * What a module of the app tells the AI of itself — said in the module (its spec, its manifest), never in a list
 * elsewhere: the module gone, its words are gone; a module added must say it (the field is required) — how the AI
 * works with it, or why it does not.
 * - guide — how the AI writes / uses it;
 * - sample — its «@» sample says all there is (no words needed);
 * - none — not the AI's (a recording, a drawing, a part of another module): why.
 */
export type AiPart<Extra extends object = object> = ({ guide: string } & Extra) | { sample: true } | { none: string }

/** The guide a part gives (none for a sample or a part not the AI's). */
export const aiGuide = (a: AiPart): string | undefined => ('guide' in a ? a.guide : undefined)
/** The AI is told of it at all. */
export const forAi = (a: AiPart): boolean => !('none' in a)
