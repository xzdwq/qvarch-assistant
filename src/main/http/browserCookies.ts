import { session } from 'electron'

/** The built-in browser's cookies an address would be sent with (only read: an answer's cookies are not put there). */
export async function cookieHeader(partition: string, url: string): Promise<string> {
  const list = await session.fromPartition(partition).cookies.get({ url })
  return list.map((c) => `${c.name}=${c.value}`).join('; ')
}
