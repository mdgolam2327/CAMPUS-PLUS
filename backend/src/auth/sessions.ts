import { randomBytes, randomUUID } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import { compare } from 'bcryptjs'
import type { Database } from '../db/connection'
import { authInput, loginInput } from '../domain/validate'
import { allowed, Fault, production, requireThat, type Principal } from '../domain/shared'

const invalid = () => new Fault(401, 'UNAUTHENTICATED', 'Sign in to continue.')
export const cookieName = 'campus_session'
export function readCookie(header?: string) {
  return header
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1)
}
export class Sessions {
  private key = randomBytes(32)
  private live = new Map<string, { actor: Principal; expires: number }>()
  private attempts = new Map<string, { since: number; count: number }>()
  constructor(
    private db: Database,
    private demo: boolean,
  ) {}
  async login(body: unknown, isDemo: boolean, remote: string, studentOnly = false) {
    if (isDemo)
      allowed(
        this.demo && !production() && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote),
      )
    else {
      const previous = this.attempts.get(remote),
        now = Date.now()
      const bucket = previous && previous.since > now - 60000 ? previous : { count: 0, since: now }
      this.attempts.set(remote, bucket)
      requireThat(++bucket.count <= 10, 'Try again later.', 429, 'RATE_LIMIT')
    }
    const credentials = isDemo ? undefined : loginInput.parse(body)
    const handle = credentials?.handle ?? authInput.parse(body).account
    const record = await this.db.transaction((tx) =>
      tx.one<Principal & { pass_hash: string | null }>(
        'select id,role,kitchen,demo,pass_hash from account where handle=$1 and demo=$2',
        handle,
        isDemo,
      ),
    )
    if (
      !record ||
      (!isDemo &&
        (!record.pass_hash ||
          !credentials ||
          !(await compare(credentials.password, record.pass_hash))))
    )
      throw invalid()
    const { id, role, kitchen, demo } = record
    if (studentOnly && (role !== 'STUDENT' || demo)) throw invalid()
    const actor = { id, role, kitchen, demo },
      sid = randomUUID()
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setJti(sid)
      .setSubject(String(id))
      .setAudience('campus-local')
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(this.key)
    this.live.set(sid, { actor, expires: Date.now() + 7200000 })
    return {
      actor,
      cookie:
        cookieName +
        '=' +
        token +
        '; Path=/; HttpOnly; SameSite=Strict; Max-Age=7200' +
        (production() ? '; Secure' : ''),
    }
  }
  valid(sid: string) {
    const s = this.live.get(sid)
    return !!s && s.expires > Date.now() && (!s.actor.demo || (this.demo && !production()))
  }
  async verify(header?: string) {
    const token = readCookie(header)
    if (!token) throw invalid()
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        audience: 'campus-local',
      })
      const sid = payload.jti
      if (!sid || !this.valid(sid)) throw invalid()
      const { actor } = this.live.get(sid)!
      if (payload.sub !== String(actor.id)) throw invalid()
      return { actor, sid }
    } catch {
      throw invalid()
    }
  }
  async revoke(header?: string) {
    const s = await this.verify(header).catch(() => undefined)
    if (s) this.live.delete(s.sid)
  }
  clear() {
    this.live.clear()
  }
}
