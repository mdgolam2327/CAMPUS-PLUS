import type { Server } from 'node:http'
import type { Sessions } from '../auth/sessions'
import type { Principal } from '../domain/shared'
import type { OriginPolicy } from '../config'
export interface Change {
  kind: string
  actor: number
  rev: number
  scope: string
  kitchen?: number | null
  owner?: number
}
export function topics(event: Change, recipient: Principal): string[] {
  if (event.scope === 'private' && event.actor !== recipient.id && event.owner !== recipient.id)
    return []
  if (
    event.scope === 'order' &&
    recipient.role !== 'ADMIN' &&
    event.actor !== recipient.id &&
    event.owner !== recipient.id &&
    (recipient.kitchen === null || event.kitchen !== recipient.kitchen)
  )
    return []
  const names: Record<string, string[]> = {
    drop: ['drop:participants', 'drop:price'],
    bid: ['bid:submitted'],
    withdraw: ['bid:withdrawn'],
    join: ['demand:threshold'],
    confirmBid: ['demand:threshold'],
    pay: ['offer:accepted', 'order:updated', 'drop:price'],
    advance: ['order:updated', 'delivery:status', 'pickup:availability'],
    collect: ['order:updated'],
    clock: ['sync'],
    tick: ['sync'],
  }
  return [...(names[event.kind] ?? ['sync']), 'notification:refresh']
}
interface Peer {
  handshake: { headers: { cookie?: string } }
  data: { actor: Principal; sid: string }
  emit: (event: string, data: object) => void
  disconnect: (close: boolean) => void
}
interface SocketServer {
  use(fn: (s: Peer, next: (e?: Error) => void) => void): void
  sockets: { sockets: Map<string, Peer> }
  close(cb: () => void): void
}
export class Channel {
  io?: SocketServer
  constructor(private auth: Sessions, private policy: OriginPolicy) {}
  async attach(server: Server) {
    const pkg = 'socket.io'
    const { Server: IO } = (await import(pkg)) as {
      Server: new (http: Server, options: object) => SocketServer
    }
    const io = new IO(server, {
      serveClient: true,
      cors: { origin: this.policy.origins, credentials: true },
      allowRequest: (
        req: { headers: { origin?: string } },
        done: (err: null, ok: boolean) => void,
      ) => done(null, this.policy.acceptsOrigin(req.headers.origin)),
      maxHttpBufferSize: 65536,
    })
    this.io = io
    io.use((socket, next) => {
      this.auth
        .verify(socket.handshake.headers.cookie)
        .then(({ actor, sid }) => {
          socket.data.actor = actor
          socket.data.sid = sid
          next()
        })
        .catch(() => next(Error('Unauthorized')))
    })
  }
  publish(event: Change) {
    for (const socket of this.io?.sockets.sockets.values() ?? []) {
      const { sid, actor } = socket.data
      if (!this.auth.valid(sid)) {
        socket.disconnect(true)
        continue
      }
      for (const topic of topics(event, actor)) socket.emit(topic, { revision: event.rev })
    }
  }
  clear() {
    for (const socket of this.io?.sockets.sockets.values() ?? []) socket.disconnect(true)
  }
}
