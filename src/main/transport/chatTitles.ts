import { CHAT_TITLE, isComment, type ChatRoom } from '../../shared/transport/chat'
import type { LocalChat } from '../../shared/transport/localChat'
import type { ChatCache } from './chatCache'
import type { LocalChats } from './localChats'

/** A chat as the app-wide search knows it: no messages. */
export interface ChatTitle {
  id: string
  title: string
  /** Its last message or when it was made, ms (0 — unknown). */
  at: number
}
const ofRoom = (r: ChatRoom): ChatTitle => ({ id: r.id, title: r.title.trim() || CHAT_TITLE, at: r.last?.at ?? r.createdAt ?? 0 })
const ofLocal = (c: LocalChat): ChatTitle => ({ id: c.id, title: c.title.trim() || CHAT_TITLE, at: c.messages.at(-1)?.at ?? c.createdAt ?? 0 })

/**
 * Every chat's title — the server's (as last seen) and the local ones, comments apart. The files are read once, when
 * first asked for: after that the savings themselves bring what changed.
 */
export class ChatTitles {
  private own?: Map<string, ChatTitle>
  private rooms?: ChatTitle[]
  private listeners: Array<() => void> = []

  constructor(
    private local: Pick<LocalChats, 'list'>,
    private cache: Pick<ChatCache, 'load'>,
  ) {}

  private ownOnes(): Map<string, ChatTitle> {
    return (this.own ??= new Map(this.local.list().map((c) => [c.id, ofLocal(c)])))
  }
  private roomsOf = (rooms: readonly ChatRoom[]): ChatTitle[] => rooms.filter((r) => !isComment(r)).map(ofRoom)

  list(): ChatTitle[] {
    this.rooms ??= this.roomsOf(this.cache.load()?.rooms ?? [])
    const own = this.ownOnes()
    // (one brought to the server is there under the same id)
    return [...own.values(), ...this.rooms.filter((r) => !own.has(r.id))]
  }

  onChange(cb: () => void): void {
    this.listeners.push(cb)
  }
  private changed(): void {
    for (const cb of this.listeners) cb()
  }
  /** The local chats just read for the window: taken as they are (reading big ones again would hold the app). */
  localRead(list: readonly LocalChat[]): void {
    this.own = new Map(list.map((c) => [c.id, ofLocal(c)]))
    this.changed()
  }
  // (not read yet — nothing to correct: the files have it by the time they are read)
  localSaved(c: LocalChat): void {
    this.own?.set(c.id, ofLocal(c))
    this.changed()
  }
  localDropped(id: string): void {
    this.own?.delete(id)
    this.changed()
  }
  roomsSaved(rooms: readonly ChatRoom[]): void {
    this.rooms = this.roomsOf(rooms)
    this.changed()
  }
}
