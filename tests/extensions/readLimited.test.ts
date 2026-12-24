import { describe, expect, it } from 'vitest'
import { readLimited } from '../../src/main/extensions/readLimited'

const streamed = (...sizes: number[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        for (const [i, n] of sizes.entries()) c.enqueue(new Uint8Array(n).fill(i + 1))
        c.close()
      },
    }),
  )

describe('readLimited', () => {
  it('joins the parts in order', async () => {
    expect([...(await readLimited(streamed(2, 3), 5))]).toEqual([1, 1, 2, 2, 2])
  })
  it('refuses more than the limit, told ahead or found on the way', async () => {
    await expect(readLimited(streamed(4, 4), 5)).rejects.toThrow('Файл больше')
    await expect(readLimited(new Response('x', { headers: { 'content-length': '100' } }), 5)).rejects.toThrow('Файл больше')
  })
  it('an answer with no body — no bytes', async () => {
    expect((await readLimited(new Response(null), 5)).byteLength).toBe(0)
  })
})
