import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Sessions } from '../auth/sessions'
import { allowed, Fault, requireThat } from '../domain/shared'
import { beginAuthorization, callback, origin, registerClient, SwiggyFood } from '../integrations/swiggyMcp'
import { SwiggyDiscovery } from '../services/swiggyDiscovery'

type Pending = { state: string; verifier: string; binding: string }
type Connection = {
  pending?: Pending
  client?: SwiggyFood
  discovery?: SwiggyDiscovery
  busy?: boolean
  expires: number
}
const base = '/v1/swiggy'
const invalid = () => new Fault(503, 'SWIGGY_UNAVAILABLE', 'Swiggy Discovery is unavailable.')
const cookie = 'campus_swiggy_flow'
const cookieOptions = '; HttpOnly; SameSite=Lax; Path=' + callback + '; Max-Age='
const empty = z.strictObject({})

export function registerSwiggy(app: FastifyInstance, auth: Sessions, demo: boolean) {
  // Local development only. Never derive a redirect target from request headers.
  const enabled = demo && process.env.CAMPUS_SWIGGY_DISCOVERY === '1'
  const sessions = new Map<string, Connection>()
  let registration: Promise<string> | undefined

  function forget(sid: string) {
    const session = sessions.get(sid)
    sessions.delete(sid)
    void session?.client?.close()
  }
  function clear() {
    for (const sid of sessions.keys()) forget(sid)
  }
  function current(sid: string) {
    const session = sessions.get(sid)
    if (!session) return
    if (session.expires <= Date.now() || !auth.valid(sid) || session.client?.revoked) {
      forget(sid)
      return
    }
    session.discovery?.expireSelection()
    return session
  }
  const cleanup = enabled ? setInterval(() => {
    for (const sid of sessions.keys()) current(sid)
  }, 30000).unref() : undefined
  app.addHook('preClose', async () => {
    clearInterval(cleanup)
    clear()
  })

  async function student(req: FastifyRequest) {
    const { actor, sid } = await auth.verify(req.headers.cookie)
    allowed(actor.role === 'STUDENT')
    return sid
  }
  function local(req: FastifyRequest) {
    return enabled && req.headers.host === new URL(origin).host
  }
  app.get(base + '/status', async (req) => {
    const sid = await student(req)
    if (!local(req)) return { status: 'disabled' }
    const session = current(sid)
    return { status: session?.discovery ? 'ready' : session ? 'pending' : 'disconnected' }
  })

  app.post(base + '/connect', async (req, res) => {
    const sid = await student(req)
    allowed(local(req) && req.headers.origin === origin)
    empty.parse(req.body)
    try {
      registration ??= registerClient().catch(() => {
        registration = undefined
        throw invalid()
      })
      const { url, state, binding, verifier } = beginAuthorization(await registration)
      if (!auth.valid(sid)) throw invalid()
      forget(sid)
      sessions.set(sid, { pending: { state, verifier, binding }, expires: Date.now() + 300000 })
      // The Campus+ cookie stays Strict. A one-use Lax cookie binds only this top-level callback.
      res.header('Set-Cookie', cookie + '=' + binding + cookieOptions + '300')
      return { url }
    } catch {
      throw invalid()
    }
  })
  app.get(callback, async (req, res) => {
    res.header('Referrer-Policy', 'no-referrer')
    const failed = base + '/finished'
    if (!local(req)) return res.redirect(failed, 303)
    const { state, code, error } = req.query as Record<string, unknown>
    const binding = req.headers.cookie?.split(/;\s*/).find((s) => s.startsWith(cookie + '='))?.slice(cookie.length + 1)
    const entry = [...sessions].find(([, s]) =>
      s.pending && s.pending.state === state && s.pending.binding === binding)
    if (!entry) return res.redirect(failed, 303)
    const [sid, session] = entry
    const pending = session.pending!
    session.pending = undefined
    res.header('Set-Cookie', cookie + '=' + cookieOptions + '0')
    try {
      if (error || typeof code !== 'string' || !code || current(sid) !== session) throw invalid()
      const client = await SwiggyFood.connect(code, pending.verifier)
      if (current(sid) !== session) {
        await client.close()
        throw invalid()
      }
      session.client = client
      session.discovery = new SwiggyDiscovery(client)
      session.expires = Date.now() + 900000
      req.log.info({ server: 'food', method: 'tools/list', permitted: 3 }, 'Swiggy discovery ready')
      return res.redirect(base + '/connected', 303)
    } catch {
      if (sessions.get(sid) === session) forget(sid)
      return res.redirect(failed, 303)
    }
  })
  app.get(base + '/finished', async () =>
    'Swiggy Discovery is unavailable. Close this tab and return to Reverse to retry or use Campus+ Demo.')
  app.get(base + '/connected', async () =>
    'Swiggy Discovery connected. Close this tab and return to Reverse.')
  app.post(base + '/disconnect', async (req) => {
    const sid = await student(req)
    allowed(local(req) && req.headers.origin === origin)
    empty.parse(req.body)
    forget(sid)
    return { status: 'disconnected' }
  })
  app.post(base + '/discover', async (req) => {
    const sid = await student(req)
    allowed(local(req) && req.headers.origin === origin)
    const session = current(sid)
    requireThat(session?.discovery, 'Connect Swiggy first.', 401, 'SWIGGY_CONNECT')
    requireThat(!session.busy, 'Search already in progress.', 409)
    session.busy = true
    try {
      const response = await session.discovery.discover(req.body)
      if (current(sid) !== session) throw invalid()
      const tool = {
        restaurants: 'search_restaurants', menu: 'get_restaurant_menu', dishes: 'search_menu',
      }[response.kind]
      req.log.info({ server: 'food', method: 'tools/call', tool }, 'Swiggy discovery succeeded')
      return response
    } catch (e) {
      if (e instanceof Fault || e instanceof z.ZodError) throw e
      if (session.client?.revoked) {
        forget(sid)
        throw new Fault(401, 'SWIGGY_CONNECT', 'Reconnect Swiggy.')
      }
      throw invalid()
    } finally {
      session.busy = false
    }
  })
  return {
    clear,
    async release(req: FastifyRequest) {
      if (!sessions.size) return
      const previous = await auth.verify(req.headers.cookie).catch(() => undefined)
      if (previous) forget(previous.sid)
    },
  }
}
