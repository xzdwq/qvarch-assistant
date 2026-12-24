import { pickProfile } from '../../../shared/extensions/pickProfile'
import { fieldsOf, textArg, type AppMethod } from '../appHost'

/** One plain question to a model: no tools, nothing of the app but the text given. */
export const actions = {
  ask: async (h, from, raw) => {
    if (!h.ai) throw new Error('ИИ ещё не запущен')
    const a = fieldsOf(raw)
    const prompt = textArg(a.prompt, 'prompt', 20_000)
    const profile = pickProfile(h.ai.profiles(), typeof a.profile === 'string' ? a.profile : undefined)
    return h.ai.ask(profile, prompt, typeof a.text === 'string' ? a.text.slice(0, 200_000) : '', from.signal)
  },
} satisfies Record<string, AppMethod>
