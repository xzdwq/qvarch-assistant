import type { SafeDoc } from '@shared/safe/safe'

/** Whose PIN opens a document, in words. */
export const SAFE_PIN_TITLE: Record<SafeDoc['pin'], string> = { common: 'ПИН сейфа', own: 'ПИН документа', other: 'ПИН прежнего сейфа' }
