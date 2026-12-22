import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { cookieName, type Sessions } from '../auth/sessions'
import { DiscoveryInvites } from '../auth/discoveryInvites'
import { hostedDiscoverySite } from '../config'
import { allowed, Fault, requireThat } from '../domain/shared'
import {
  authorizationFailure, beginAuthorization, callback, origin as localOrigin, registerClient, SwiggyFood,
} from '../integrations/swiggyMcp'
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
const empty = z.strictObject({})

export function registerSwiggy(app: FastifyInstance, auth: Sessions, demo: boolean) {
  const site = demo ? undefined : hostedDiscoverySite()
  const requested = process.env.CAMPUS_SWIGGY_DISCOVERY === '1'
  const enabled = requested && (demo || !!site)
  const origin = site?.origin ?? (demo ? localOrigin : '')
  const redirect = origin + callback
  // Resolve the return against the configured public site even behind an external rewrite.
  const returnTo = (site?.origin ?? '') + '/reverse?swiggy='
  const cookieOptions = (site ? '; Secure' : '') + '; HttpOnly; SameSite=Lax; Path=' + callback + '; Max-Age='
  const invites = new DiscoveryInvites(enabled && !!site)
  const valid = (sid: string) => auth.valid(sid) || invites.valid(sid)
  const sessions = new Map<string, Connection>()
  let registration: Promise<string> | undefined

  function forget(sid: string) {
    const session = sessions.get(sid)
    sessions.delete(sid)
    void session?.client?.close()
  }
  function clear() {
    for (const sid of sessions.keys()) forget(sid)
    invites.clear()
  }
  function current(sid: string) {
    const session = sessions.get(sid)
    if (!session) return
    if (session.expires <= Date.now() || !valid(sid) || session.client?.revoked) {
      forget(sid)
      return
    }
    session.discovery?.expireSelection()
    return session
  }
  const cleanup = enabled ? setInterval(() => {
    invites.prune()
    for (const sid of sessions.keys()) current(sid)
  }, 30000).unref() : undefined
  app.addHook('preClose', async () => {
    clearInterval(cleanup)
    clear()
  })

  async function student(req: FastifyRequest) {
    const guest = invites.read(req.headers.cookie)
    if (guest) return guest
    const { actor, sid } = await auth.verify(req.headers.cookie)
    allowed(actor.role === 'STUDENT' && (!site || !actor.demo))
    return sid
  }
  function trusted(req: FastifyRequest) {
    const host = req.headers.host
    if (!enabled || (req.headers.origin && req.headers.origin !== origin)) return false
    return site ? host === site.backend || host === site.frontend : host === new URL(localOrigin).host
  }
  function checkOrigin(req: FastifyRequest) {
    requireThat(enabled, 'Discovery is disabled.', 403, 'SWIGGY_DISABLED')
    requireThat(trusted(req) && req.headers.origin === origin,
      'Use the configured Campus+ site.', 403, 'SWIGGY_CALLBACK')
  }

  async function release(req: FastifyRequest) {
    const guest = invites.read(req.headers.cookie)
    if (guest) {
      invites.revoke(guest)
      forget(guest)
    }
    if (!sessions.size) return
    const previous = await auth.verify(req.headers.cookie).catch(() => undefined)
    if (previous) forget(previous.sid)
  }

  if (!demo) {
    app.get(base + '/access', async (req) => {
      if (!requested) return { status: 'disabled' }
      if (!site || !trusted(req)) return { status: 'mismatch' }
      const result = await student(req).then(() => 'authenticated').catch((error) => {
        if (error instanceof Fault && error.status === 401) return 'signin'
        throw error
      })
      return { status: result, invites: invites.enabled, origin }
    })
    app.post(base + '/access', async (req, res) => {
      checkOrigin(req)
      const invitation = z.strictObject({ invite: z.string() }).safeParse(req.body)
      if (invitation.success) {
        const next = invites.create(invitation.data.invite)
        await release(req)
        res.header('Set-Cookie', next)
      } else {
        // Same password verifier, rate limit and session issuer as /v1/auth/login.
        const next = await auth.login(req.body, false, req.ip, true)
        await release(req)
        await auth.revoke(req.headers.cookie)
        res.header('Set-Cookie', [invites.expiredCookie, next.cookie])
      }
      return { ok: true }
    })
    app.post(base + '/logout', async (req, res) => {
      checkOrigin(req)
      empty.parse(req.body)
      const guest = invites.read(req.headers.cookie)
      if (!guest) await student(req)
      await release(req)
      if (guest) res.header('Set-Cookie', invites.expiredCookie)
      else {
        await auth.revoke(req.headers.cookie)
        res.header('Set-Cookie', cookieName + '=; Secure; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
      }
      return { ok: true }
    })
  }
  app.get(base + '/status', async (req) => {
    const sid = await student(req)
    if (!enabled) return { status: 'disabled' }
    if (!trusted(req)) return { status: 'mismatch' }
    const previous = sessions.get(sid)
    const session = current(sid)
    if (previous && !session) return { status: 'disconnected', reason: 'SWIGGY_EXPIRED' }
    return { status: session?.discovery ? 'ready' : session ? 'pending' : 'disconnected' }
  })

  app.post(base + '/connect', async (req, res) => {
    const sid = await student(req)
    checkOrigin(req)
    empty.parse(req.body)
    try {
      registration ??= registerClient(redirect).catch((error) => {
        registration = undefined
        throw error
      })
      const { url, state, binding, verifier } = beginAuthorization(await registration, redirect)
      if (!valid(sid)) throw invalid()
      forget(sid)
      sessions.set(sid, { pending: { state, verifier, binding }, expires: Date.now() + 300000 })
      // The Campus+ cookie stays Strict. A one-use Lax cookie binds only this top-level callback.
      res.header('Set-Cookie', cookie + '=' + binding + cookieOptions + '300')
      return { url }
    } catch (error) {
      if (error instanceof Fault) throw error
      throw invalid()
    }
  })
  app.get(callback, async (req, res) => {
    res.header('Referrer-Policy', 'no-referrer')
    const failed = (site?.origin ?? '') + base + '/finished'
    if (!trusted(req)) return res.redirect(failed, 303)
    const { state, code, error, error_description } = req.query as Record<string, unknown>
    const binding = req.headers.cookie?.split(/;\s*/).find((s) => s.startsWith(cookie + '='))?.slice(cookie.length + 1)
    const entry = [...sessions].find(([, s]) =>
      s.pending && s.pending.state === state && s.pending.binding === binding)
    if (!entry) return res.redirect(failed, 303)
    const [sid, session] = entry
    const pending = session.pending!
    session.pending = undefined
    res.header('Set-Cookie', cookie + '=' + cookieOptions + '0')
    try {
      if (current(sid) !== session)
        throw new Fault(401, 'SWIGGY_EXPIRED', 'Swiggy authorization expired.')
      if (error) throw authorizationFailure(error, error_description)
      if (typeof code !== 'string' || !code) throw invalid()
      const client = await SwiggyFood.connect(code, pending.verifier, redirect)
      if (current(sid) !== session) {
        await client.close()
        throw invalid()
      }
      session.client = client
      session.discovery = new SwiggyDiscovery(client)
      session.expires = Date.now() + 900000
      req.log.info({ server: 'food', method: 'tools/list', permitted: 3 }, 'Swiggy discovery ready')
      return res.redirect(returnTo + 'return', 303)
    } catch (error) {
      if (sessions.get(sid) === session) forget(sid)
      const reason = error instanceof Fault ? error.code : 'SWIGGY_UNAVAILABLE'
      return res.redirect(returnTo + encodeURIComponent(reason), 303)
    }
  })
  app.get(base + '/finished', async (_req, res) =>
    res.redirect(returnTo + 'SWIGGY_CALLBACK', 303))
  app.post(base + '/disconnect', async (req) => {
    const sid = await student(req)
    checkOrigin(req)
    empty.parse(req.body)
    forget(sid)
    return { status: 'disconnected' }
  })
  app.post(base + '/discover', async (req) => {
    const sid = await student(req)
    checkOrigin(req)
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
    release,
    acceptsProxyHost: (host?: string) => !!site && host === site.frontend,
  }
}
