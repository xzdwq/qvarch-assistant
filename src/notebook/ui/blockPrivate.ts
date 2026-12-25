import { inject, provide, type InjectionKey } from 'vue'

/** Whether a component stands in a document of the safe: what it shows is not offered to be sent anywhere. */
const BLOCK_PRIVATE: InjectionKey<boolean> = Symbol('block-private')
export const provideBlockPrivate = (on: boolean): void => provide(BLOCK_PRIVATE, on)
export const useBlockPrivate = (): boolean => inject(BLOCK_PRIVATE, false)
