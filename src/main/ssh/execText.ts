import { StringDecoder } from 'node:string_decoder'
import type { ClientChannel } from 'ssh2'

/** At most this much of a command's output is kept. */
const OUT_MAX = 64 * 1024

/** A command's output (stdout; errors — dropped), or undefined: it failed to start (`open`) or ran out of time. */
export async function execText(open: () => Promise<ClientChannel>, ms: number): Promise<string | undefined> {
  let ch: ClientChannel
  try {
    ch = await open()
  } catch {
    return undefined
  }
  return new Promise((done) => {
    let out = ''
    const text = new StringDecoder('utf8')
    const timer = setTimeout(() => {
      ch.close()
      done(undefined)
    }, ms)
    ch.on('data', (d: Buffer) => out.length < OUT_MAX && (out += text.write(d)))
    ch.stderr.on('data', () => undefined)
    ch.on('close', () => {
      clearTimeout(timer)
      done(out)
    })
  })
}
