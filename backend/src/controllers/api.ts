import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { Sessions, cookieName } from '../auth/sessions'
import { allowed, found, requireThat, partner, Fault, type Principal } from '../domain/shared'
import { clock, type Database } from '../db/connection'
import { snapshot, campusLocations } from '../db/repository'
import { deliveryDetails } from '../services/campus'
import { fixtures } from '../db/seed'
import { identifier, filters } from '../domain/validate'
import { execute } from '../services/commands'
import { analytics } from '../services/analytics'
import { discover } from '../services/reverse'
import type { Channel } from '../integrations/realtime'
import type { OriginPolicy } from '../config'
import { DiscoveryAdapter } from '../integrations/discovery'
import { spec } from '../spec'
import { registerSwiggy } from './swiggy'
const emptyBody = z.strictObject({})

export function register(
  app: FastifyInstance,
  db: Database,
  auth: Sessions,
  channel: Channel,
  demo: boolean,
  policy: OriginPolicy,
) {
  const adapter = new DiscoveryAdapter()
  app.setErrorHandler((err, req, res) => {
    const bad = err instanceof z.ZodError
    const fault =
      err instanceof Fault
        ? err
        : bad
          ? new Fault(
              400,
              'INVALID_INPUT',
              'Invalid ' + (err.issues[0]?.path.join('.') || 'request') + '.',
            )
          : new Fault(
              (err as { statusCode?: number }).statusCode ?? 500,
              'FAILED',
              'Could not process request.',
            )
    if (fault.status >= 500)
      req.log.error({ code: fault.code, requestId: req.id }, 'Request failed')
    res
      .code(fault.status)
      .send({ code: fault.code, message: fault.message, retryable: fault.status >= 500 })
  })
  app.addHook('onRequest', async (req, res) => {
    res.header('Cache-Control', 'no-store')
    const origin = req.headers.origin
    const probe = req.routeOptions.url === '/health' || req.routeOptions.url === '/'
    allowed((!demo && probe) || policy.acceptsHost(req.headers.host) ||
      (!!req.routeOptions.url?.startsWith('/v1/swiggy/') && swiggy.acceptsProxyHost(req.headers.host)))
    allowed(policy.acceptsOrigin(origin))
    res.header('Vary', 'Origin')
    if (origin) {
      res.header('Access-Control-Allow-Origin', origin)
      res.header('Access-Control-Allow-Credentials', 'true')
    }
    if (req.method === 'OPTIONS') return
    if (!probe)
      requireThat(db.ready !== false, 'API is starting. Retry shortly.', 503, 'STARTING')
    if (req.method !== 'GET' && req.method !== 'HEAD')
      allowed(
        req.headers['x-campus-client'] === 'campus-plus' &&
          req.headers['content-type']?.startsWith('application/json'),
      )
  })
  app.options('/*', async (_req, res) => {
    res.header('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS')
    res.header('Access-Control-Allow-Headers', 'Content-Type, X-Campus-Client, Idempotency-Key')
    return res.code(204).send()
  })
  const swiggy = registerSwiggy(app, auth, demo)
  app.get('/', async () => ({ ok: true, ready: db.ready !== false }))
  app.get('/health', async (_req, res) => {
    if (db.ready === false) return res.code(503).send({ ok: false, status: 'starting' })
    return { ok: true, demo, database: db.adapter, realtime: channel.io ? 'socket.io' : 'poll' }
  })
  app.get('/openapi.json', async () => spec)
  const login = (fixture: boolean) => async (req: FastifyRequest, res: FastifyReply) => {
    const next = await auth.login(req.body, fixture, req.ip)
    await swiggy.release(req)
    await auth.revoke(req.headers.cookie)
    res.header('Set-Cookie', next.cookie)
    return next.actor
  }
  if (demo) app.post('/v1/demo/login', login(true))
  app.post('/v1/auth/login', login(false))
  app.post('/v1/auth/logout', async (req, res) => {
    emptyBody.parse(req.body)
    await swiggy.release(req)
    await auth.revoke(req.headers.cookie)
    res.header('Set-Cookie', cookieName + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
    return { ok: true }
  })
  const who = async (req: FastifyRequest) => (await auth.verify(req.headers.cookie)).actor
  if (demo)
    app.post('/v1/demo/reset', async (req) => {
      const actor = await who(req)
      allowed(actor.demo && actor.role === 'ADMIN')
      emptyBody.parse(req.body)
      await db.transaction((tx) => fixtures(tx, true, demo))
      swiggy.clear()
      channel.clear()
      auth.clear()
      return { ok: true }
    })
  app.get('/v1/session', async (req) => who(req))
  app.get('/v1/sync', async (req) => {
    await who(req)
    return db.transaction(async (tx) => {
      const { rev, elapsed, generation } = await clock(tx)
      return { revision: rev, now: elapsed, generation }
    })
  })
  const getCampus = (req: FastifyRequest) => filters.parse(req.query).campus ?? 0
  const state = (req: FastifyRequest, actor: Principal) =>
    db.transaction(async (tx) => snapshot(tx, actor, await clock(tx), getCampus(req)))
  app.get('/v1/state', async (req) => state(req, await who(req)))
  app.post('/v1/actions', async (req) => {
    const actor = await who(req),
      response = await execute(
        db,
        actor,
        req.body,
        req.headers['idempotency-key'],
        demo,
        getCampus(req),
      )
    if (response.event) channel.publish(response.event)
    return { state: response.state, result: response.result, replayed: response.replayed }
  })
  app.post('/v1/discovery', async (req) => {
    const actor = await who(req)
    allowed(actor.role === 'STUDENT')
    return db.transaction(async (tx) => {
      const t = await clock(tx, true)
      const s = await snapshot(tx, actor, t)
      return discover({ tx, clock: t, s, actor, demo }, req.body, s.prompt)
    })
  })
  app.get('/v1/operations', async (req) => {
    const actor = await who(req)
    allowed(actor.role === 'ADMIN')
    return analytics(await state(req, actor), req.query)
  })
  app.get('/v1/plans', async (req) => {
    await who(req)
    return db.transaction((tx) =>
      tx.all('select id,name,price as "pricePaise",meals,active from plan order by id'),
    )
  })
  app.get('/v1/campuses', async (req) => {
    await who(req)
    return db.transaction(campusLocations)
  })
  app.get('/v1/kitchens/:id/menu', async (req) => {
    const actor = await who(req),
      s = await state(req, actor)
    const id = identifier.parse((req.params as { id: string }).id)
    found(s.shops[id])
    return adapter.discover(
      'get_restaurant_menu',
      {},
      { ...s, items: s.items.filter((i) => i.kitchen === id) },
      '',
    )
  })
  app.get('/v1/:resource', async (req) => {
    const actor = await who(req),
      s = await state(req, actor)
    const { resource } = req.params as { resource: string }
    const query = z.object({ q: z.string().max(100).default('') }).parse(req.query)
    switch (resource) {
      case 'kitchens':
        return adapter.discover('search_restaurants', {}, s, query.q)
      case 'menu':
        return adapter.discover('search_menu', {}, s, query.q)
      case 'chefs':
        return s.shops.filter(
          (x) =>
            'chef' in x &&
            [x.city, x.chef, x.cuisine].join(' ').toLowerCase().includes(query.q.toLowerCase()),
        )
      case 'demands':
        return s.demands
      case 'bids':
        return s.bids
      case 'drops':
        return s.drops.map((group) =>
          deliveryDetails(group, actor.role === 'STUDENT' ? s.orders : [], s.now),
        )
      case 'orders':
        allowed(actor.role === 'STUDENT' || partner(actor))
        return s.orders
      case 'notifications':
        return s.notifications
      case 'me':
        allowed(actor.role === 'STUDENT')
        return s.student
      case 'subscription':
        allowed(actor.role === 'STUDENT')
        return s.pass
      case 'cart':
        allowed(actor.role === 'STUDENT')
        return { cart: s.cart, quote: s.serverQuote }
      case 'ledger':
        allowed(actor.role === 'STUDENT')
        return db.transaction((tx) =>
          tx.all(
            'select delta,balance,reason,created,purchase_price from ledger where owner=$1 order by id desc',
            actor.id,
          ),
        )
      default:
        requireThat(false, 'Unknown resource.', 404, 'NOT_FOUND')
    }
  })
}
