import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Fault, requireThat } from '../domain/shared'

const name = '__Host-campus_discovery'
const attributes = '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='
const digest = (value: string) => createHash('sha256').update(value).digest()

// These handles are deliberately absent from Sessions. They can never authorize Campus+
// state, actions, role changes, Socket.IO, demo accounts or database operations.
export class DiscoveryInvites {
  private readonly hashes: Buffer[] = []
  private readonly sessions = new Map<string, number>()
  private attempts = 0
  private reset = 0
  readonly expiredCookie = name + '=' + attributes + '0'

  constructor(enabled: boolean) {
    if (!enabled || process.env.CAMPUS_DISCOVERY_INVITES_ENABLED !== '1') return
    const hashes = process.env.CAMPUS_DISCOVERY_INVITE_HASHES?.split(',').map((s) => s.trim())
    if (hashes?.length && hashes.length <= 100 && hashes.every((s) => /^[a-f0-9]{64}$/i.test(s)))
      this.hashes = hashes.map((s) => Buffer.from(s, 'hex'))
  }

  get enabled() { return this.hashes.length > 0 }

  create(value: unknown) {
    if (!this.enabled) throw new Fault(403, 'INVITES_DISABLED', 'Invitations are disabled.')
    const now = Date.now()
    if (this.reset <= now) {
      this.attempts = 0
      this.reset = now + 60000
    }
    // Bound attempts across the proxy without trusting client-controlled forwarding headers.
    requireThat(++this.attempts <= 30, 'Try again later.', 429, 'RATE_LIMIT')
    if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value) ||
        !this.hashes.some((hash) => timingSafeEqual(hash, digest(value))))
      throw new Fault(401, 'SIGNIN_FAILED', 'Invalid Campus+ invitation.')
    const handle = randomBytes(32).toString('hex')
    this.sessions.set(digest(handle).toString('hex'), now + 30 * 60000)
    return name + '=' + handle + attributes + '1800'
  }

  read(header?: string) {
    const handle = header?.split(/;\s*/).find((part) => part.startsWith(name + '='))?.slice(name.length + 1)
    if (!handle || !this.enabled) return
    const sid = digest(handle).toString('hex')
    return this.valid(sid) ? sid : undefined
  }

  valid(sid: string) { return (this.sessions.get(sid) ?? 0) > Date.now() }
  revoke(sid: string) { this.sessions.delete(sid) }
  prune() {
    for (const sid of this.sessions.keys()) if (!this.valid(sid)) this.revoke(sid)
  }
  clear() { this.sessions.clear() }
}
