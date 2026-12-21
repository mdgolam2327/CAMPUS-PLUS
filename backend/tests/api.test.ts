import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { connect, migrate, type Database } from '../src/db/connection'
import { initialize } from '../src/db/seed'
import { createApp } from '../src/app'
import { topics } from '../src/integrations/realtime'
import { demoAllowed, fee, forBid, quote, type Demo, type Principal } from '../src/domain/shared'
import type { FastifyInstance } from 'fastify'
import type { View } from '../src/db/repository'
let db: Database, app: FastifyInstance
const client = { 'x-campus-client': 'campus-plus', 'content-type': 'application/json' }
async function login(account = 'aarav') {
  const result = await app.inject({
    method: 'POST',
    url: '/v1/demo/login',
    headers: client,
    payload: { account },
  })
  assert.equal(result.statusCode, 200, result.body)
  return result.cookies[0].name + '=' + result.cookies[0].value
}
function get(cookie: string, url = '/v1/state') {
  return app.inject({ method: 'GET', url, headers: { cookie } })
}
async function view(cookie: string): Promise<View> {
  const r = await get(cookie)
  assert.equal(r.statusCode, 200, r.body.slice(0, 140))
  return r.json()
}
function post(cookie: string, payload: object, key: string = randomUUID(), url = '/v1/actions') {
  return app.inject({
    method: 'POST',
    url,
    headers: { ...client, cookie, 'idempotency-key': key },
    payload,
  })
}
async function run(cookie: string, action: object): Promise<View> {
  const response = await post(cookie, action)
  assert.equal(response.statusCode, 200, JSON.stringify(action) + ' ' + response.body.slice(0, 160))
  return response.json().state
}
let student: string, chef: string, admin: string, other: string
before(async () => {
  db = await connect('memory')
  await migrate(db)
  await migrate(db)
  app = (await createApp(db, { demo: true })).app
})
beforeEach(async () => {
  await initialize(db, true, true)
  ;[student, chef, admin, other] = await Promise.all(
    ['aarav', 'kitchen-12', 'operations', 'diya'].map(login),
  )
})
after(async () => {
  await app.close()
  await db.close()
})
const meal = {
  id: 0,
  item: 120,
  time: 3600,
  point: 'Main Gate',
  campus: 0,
  quantity: 1,
  drop: 3,
  method: 'FoodPass',
  note: 'No chilli',
  repeat: 'Once',
  service: 'GharKaKhana',
}
const bid = { type: 'bid', demand: 0, item: 120, price: 89, minimum: 10, portions: 30 }
async function pay(c = student) {
  const s = await run(c, { type: 'cart', cart: meal })
  return run(c, { type: 'pay', id: s.cart!.id, total: 8 })
}
test('authentication, request validation, isolation and admin authorization', async () => {
  assert.equal((await get('')).statusCode, 401)
  assert.equal((await get(student, '/v1/operations')).statusCode, 403)
  assert.equal((await post(student, bid)).statusCode, 403)
  assert.equal((await post(student, { type: 'role', role: 'Operations' })).statusCode, 400)
  assert.equal((await post(chef, { type: 'available', id: 0 })).statusCode, 403)
  assert.equal((await post(chef, { type: 'drop', id: 0, join: true })).statusCode, 403)
  assert.equal((await post(student, {}, undefined, '/v1/demo/reset')).statusCode, 403)
  assert.equal((await get(admin, '/v1/operations')).statusCode, 200)
  assert.equal((await view(other)).orders.length, 0)
  const privateOrder = (await pay()).orders[0]
  assert.equal((await post(other, { type: 'cancel', id: privateOrder.id })).statusCode, 403)
  assert.equal(
    (await post(await login('kitchen-0'), { type: 'advance', id: privateOrder.id, expected: 0 }))
      .statusCode,
    403,
  )
  const disabled = (await createApp(db)).app
  const probe = { url: '/health', headers: { host: 'campus-test.onrender.com' } }
  const health = await disabled.inject(probe)
  assert.equal(health.statusCode, 200)
  assert.equal(health.json().demo, false)
  assert.equal((await app.inject(probe)).statusCode, 403)
  assert.equal(
    (
      await disabled.inject({
        method: 'POST',
        url: '/v1/demo/login',
        headers: client,
        payload: { account: 'aarav' },
      })
    ).statusCode,
    404,
  )
  await disabled.close()
  const env = process.env.NODE_ENV
  try {
    process.env.NODE_ENV = 'production'
    assert.equal(demoAllowed(true), false)
    await assert.rejects(initialize(db, true, true))
  } finally {
    if (env === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = env
  }
})
test('capacity is atomic, membership unique, all pricing bands work', async () => {
  assert.deepEqual([1, 4, 5, 9, 10, 14, 15, 19, 20].map(fee), [30, 30, 20, 20, 12, 12, 8, 8, 5])
  await db.transaction((t) => t.run('update drop_group set capacity=19 where id=0'))
  const requests = await Promise.all(
    [student, other].map((c) => post(c, { type: 'drop', id: 0, join: true })),
  )
  assert.deepEqual(requests.map((x) => x.statusCode).sort(), [200, 409])
  assert.equal((await view(student)).drops[0].count, 19)
  assert.equal((await post(student, { type: 'drop', id: 0, join: true })).statusCode, 409)
})
test('idempotent payment, duplicate key conflicts, immutable fee, refund restores once', async () => {
  const s = await run(student, { type: 'cart', cart: meal }),
    id = s.cart!.id
  const action = { type: 'pay', id, total: 8 },
    key = randomUUID()
  assert.equal((await post(student, { ...action, total: 0 })).statusCode, 409)
  const results = await Promise.all([post(student, action, key), post(student, action, key)])
  assert.deepEqual(
    results.map((x) => x.statusCode),
    [200, 200],
  )
  assert.equal(results.filter((x) => x.json().replayed).length, 1)
  assert.equal((await post(student, { type: 'empty' }, key)).statusCode, 409)
  assert.equal((await post(student, action)).statusCode, 409)
  assert.equal((await view(student)).pass.remaining, 11)
  const rows = await db.transaction((t) =>
    t.all('select total,credits from payment where order_id=$1', id),
  )
  assert.deepEqual(rows, [{ total: 800, credits: 1 }])
  const cancelled = await run(student, { type: 'cancel', id })
  assert.equal(cancelled.pass.remaining, 12)
  assert.equal(cancelled.orders[0].payment.refunded, true)
  assert.equal((await post(student, { type: 'cancel', id })).statusCode, 409)
})
test('ledger transfers are atomic, no negative credits and no duplicate transfers', async () => {
  const action = { type: 'transfer', friend: 'Diya · Room 12', version: 1 }
  await run(student, action)
  assert.equal((await view(other)).pass.remaining, 1)
  assert.equal((await post(student, action)).statusCode, 409)
  await pay(other)
  assert.equal((await view(other)).pass.remaining, 0)
  const s = await run(other, { type: 'cart', cart: { ...meal, drop: undefined } })
  assert.equal((await post(other, { type: 'pay', id: s.cart!.id, total: 30 })).statusCode, 409)
  assert.equal((await view(other)).pass.remaining, 0)
  const paused = await run(student, { type: 'passToggle', version: 2 })
  assert.equal(paused.pass.pausedAt, 0)
  const resumed = await run(student, { type: 'passToggle', version: 3 })
  assert.equal(resumed.pass.pausedAt, undefined)
  const purchased = await run(student, { type: 'purchase', version: 4, plan: 2 })
  assert.equal(purchased.pass.remaining, 30)
})
test('expired offers, insufficient confirmations, modification and withdrawal', async () => {
  const joined = await run(student, { type: 'join', id: 3, join: true })
  const offer = joined.bids.find((b) => b.demand === 3)!
  const s = await run(student, { type: 'cart', cart: forBid(joined, offer) })
  assert.equal(
    (await post(student, { type: 'pay', id: s.cart!.id, total: 87 })).json().code,
    'THRESHOLD',
  )
  await run(chef, bid)
  let current = await run(chef, { ...bid, price: 88 })
  await run(chef, { type: 'withdraw', id: current.bids[0].id })
  await run(student, { type: 'tick', seconds: 1800 })
  current = await run(student, { type: 'tick', seconds: 600 })
  assert.equal(
    (await post(student, { type: 'pay', id: current.cart!.id, total: 105 })).json().code,
    'EXPIRED',
  )
  assert.equal(current.orders.length, 8)
})
test('English, Hindi and Bengali matches respect delivery inclusive limits', async () => {
  for (const prompt of [
    'I want biryani under 100 rupees.',
    'Mujhe 100 rupaye ke andar biryani chahiye.',
    'Ami 100 takar moddhe biryani chai.',
  ]) {
    const result = await post(student, { prompt }, undefined, '/v1/discovery')
    assert.equal(result.statusCode, 200, result.body.slice(0, 100))
    assert.ok(result.json().offers.length > 0)
    assert.ok(result.json().prices.every((p: { total: number }) => p.total <= 100))
  }
  assert.equal(
    (await post(student, { prompt: 'Chicken curry under ₹20' }, undefined, '/v1/discovery')).json()
      .offers.length,
    0,
  )
})
test('connected discovery, bid, drop, pass, kitchen, expiration, collection, review and reset', async () => {
  const r = (
    await post(
      student,
      { prompt: 'I want homemade Bengali chicken curry under ₹120.' },
      undefined,
      '/v1/discovery',
    )
  ).json()
  assert.deepEqual(r.groups, [0])
  assert.equal(r.prices[0].total, 117)
  await run(student, { type: 'join', id: 0, join: true })
  await run(chef, bid)
  const s = await view(student),
    offer = s.bids.find((b) => b.item === 120)!
  const cart = forBid(s as Demo, offer)
  assert.equal(quote(s, cart).total, 97)
  const holding = await run(student, { type: 'cart', cart: { ...cart, method: 'FoodPass' } })
  const id = holding.cart!.id
  let state = await run(student, { type: 'pay', id, total: 8 })
  assert.equal(state.pass.remaining, 11)
  assert.equal(state.drops[3].paid, true)
  assert.equal((await post(student, { type: 'advance', id, expected: 0 })).statusCode, 403)
  for (const expected of [0, 1, 2]) await run(chef, { type: 'advance', id, expected })
  for (const expected of [3, 4]) state = await run(student, { type: 'advance', id, expected })
  const proof = (v: View) => (v.orders[0] as { pickupProof?: string }).pickupProof
  const expired = proof(state)
  assert.ok(expired)
  assert.equal(proof(await view(chef)), undefined)
  state = await run(student, { type: 'tick', seconds: 600 })
  assert.equal((await post(student, { type: 'collect', id, proof: expired })).statusCode, 410)
  const scan = { type: 'collect', id, proof: proof(state) }
  const complete = await run(student, scan)
  assert.equal(complete.orders[0].stage, 6)
  assert.equal(complete.orders[0].quote.saved, 66)
  assert.equal((await post(student, scan)).statusCode, 409)
  await run(student, { type: 'review', id, rating: 5, review: 'Excellent' })
  assert.equal((await view(chef)).orders[0].rating, 5)
  assert.equal((await get(admin, '/v1/operations?period=today')).json().totalOrders, 1)
  assert.equal((await post(admin, {}, undefined, '/v1/demo/reset')).statusCode, 200)
  assert.equal((await get(student)).statusCode, 401)
  assert.equal((await view(await login())).pass.remaining, 12)
})
test('event recipients include the owner and assigned kitchen only', () => {
  const event = { kind: 'advance', actor: 112, rev: 1, scope: 'order', owner: 1, kitchen: 12 }
  const a: Principal = { id: 1, role: 'STUDENT', kitchen: null, demo: true }
  assert.ok(topics(event, a).includes('delivery:status'))
  assert.deepEqual(topics(event, { ...a, id: 2 }), [])
  assert.deepEqual(topics(event, { ...a, id: 111, kitchen: 11, role: 'RESTAURANT' }), [])
  assert.ok(topics(event, { ...a, id: 112, kitchen: 12, role: 'HOME_CHEF' }).length)
})

test('a real peer can confirm the same offer without being charged', async () => {
  const created = await run(student, {
    type: 'request',
    data: {
      food: 'Bengali Chicken Curry',
      point: 'Main Gate',
      time: 3600,
      cuisine: 'Bengali',
      min: 2,
      max: 4,
      maxPrice: 120,
    },
  })
  const id = created.demands[0].id
  await run(other, { type: 'join', id, join: true })
  const offered = await run(chef, { ...bid, demand: id, minimum: 2, portions: 4 })
  const choice = offered.bids[0]
  const first = await view(student)
  const selection = forBid(first, choice)
  const saved = await run(student, { type: 'cart', cart: selection })
  assert.equal(
    (await post(student, { type: 'pay', id: saved.cart!.id, total: 97 })).json().code,
    'THRESHOLD',
  )
  await run(other, { type: 'confirmBid', id: choice.id })
  assert.equal((await view(other)).orders.length, 0)
  const confirmed = await run(student, { type: 'pay', id: saved.cart!.id, total: 97 })
  assert.equal(confirmed.orders[0].payment.total, 97)
  assert.equal((await post(chef, { type: 'withdraw', id: choice.id })).statusCode, 409)
})
test('capacity includes other accounts and holds, even on individual orders', async () => {
  await run(chef, { type: 'capacity', value: 1 })
  await run(other, { type: 'drop', id: 3, join: true })
  const order = await run(student, { type: 'cart', cart: { ...meal, drop: undefined } })
  const payNow = { type: 'pay', id: order.cart!.id, total: 30 }
  assert.equal((await post(student, payNow)).json().code, 'FULL')
  await run(other, { type: 'drop', id: 3, join: false })
  await run(student, payNow)
  assert.equal((await post(other, { type: 'drop', id: 3, join: true })).statusCode, 409)
})
test('partner menu changes, follower notifications, recurring orders and closed demands', async () => {
  await run(student, { type: 'follow', id: 12 })
  await run(chef, { type: 'available', id: 120 })
  const disabled = await run(student, { type: 'cart', cart: meal })
  assert.equal(
    (await post(student, { type: 'pay', id: disabled.cart!.id, total: 8 })).statusCode,
    409,
  )
  await run(chef, { type: 'available', id: 120 })
  assert.match((await view(student)).notifications[0].text, /accepting orders/)
  const updated = await run(student, { type: 'cart', cart: { ...meal, repeat: 'Weekly' } })
  const scheduled = await run(student, { type: 'pay', id: updated.cart!.id, total: 8 })
  assert.equal(scheduled.schedules[0].repeat, 'Weekly')
  await run(student, { type: 'removeSchedule', id: scheduled.schedules[0].id })
  assert.equal((await view(student)).schedules.length, 0)
  const next = await run(student, {
    type: 'request',
    data: {
      food: 'Dal Chawal',
      point: 'Main Gate',
      time: 5400,
      cuisine: 'Any',
      min: 5,
      max: 8,
      maxPrice: 140,
    },
  })
  const request = next.demands[0].id
  assert.equal((await post(other, { type: 'cancelDemand', id: request })).statusCode, 403)
  await run(student, { type: 'cancelDemand', id: request })
  assert.equal((await post(student, { type: 'join', id: request, join: true })).statusCode, 404)
})
test('reset refuses a foreign marker and cannot erase ordinary rows', async () => {
  await db.transaction((tx) => tx.run("update runtime set marker='FOREIGN'"))
  await assert.rejects(initialize(db, true, true))
  await db.transaction(async (tx) => {
    assert.ok(await tx.one('select id from account limit 1'))
    await tx.run("update runtime set marker='CAMPUS_PLUS_FIXTURES_V1'")
  })
})
test('sessions revoke on logout and writes emit scoped events only after commit', async () => {
  const local = await createApp(db, { demo: true })
  const seen: string[] = []
  const login = await local.auth.login({ account: 'aarav' }, true, '127.0.0.1')
  const cookie = login.cookie.split(';')[0]
  const data = await local.auth.verify(cookie)
  local.events.io = {
    use() {},
    close(cb) {
      cb()
    },
    sockets: {
      sockets: new Map([
        [
          'browser',
          {
            data,
            handshake: { headers: {} },
            emit: (name, payload) => {
              assert.deepEqual(Object.keys(payload), ['revision'])
              seen.push(name)
            },
            disconnect: () => {},
          },
        ],
      ]),
    },
  }
  try {
    const send = (type: string) =>
      local.app.inject({
        method: 'POST',
        url: '/v1/actions',
        headers: { ...client, cookie, 'idempotency-key': randomUUID() },
        payload: { type, id: 0, join: true },
      })
    assert.equal((await send('drop')).statusCode, 200)
    assert.ok(seen.includes('drop:price'))
    const count = seen.length
    assert.equal((await send('drop')).statusCode, 409)
    assert.equal(seen.length, count)
    await local.auth.revoke(cookie)
    assert.equal((await send('drop')).statusCode, 401)
  } finally {
    await local.app.close()
  }
})
test('confirmations are offer-specific and the last portion cannot be promised twice', async () => {
  const third = await login('kabir')
  const request = await run(student, {
    type: 'request',
    data: {
      food: 'Chicken curry',
      point: 'Main Gate',
      time: 3600,
      cuisine: 'Bengali',
      min: 2,
      max: 4,
      maxPrice: 150,
    },
  })
  const id = request.demands[0].id
  for (const account of [other, third]) await run(account, { type: 'join', id, join: true })
  const a = await run(chef, { ...bid, demand: id, minimum: 2, portions: 2 })
  const first = a.bids[0]
  const b = await run(await login('kitchen-4'), {
    ...bid,
    item: 41,
    demand: id,
    minimum: 2,
    portions: 3,
  })
  const second = b.bids[0]
  await run(other, { type: 'confirmBid', id: first.id })
  const wrongOffer = await run(student, { type: 'cart', cart: forBid(await view(student), second) })
  assert.match(wrongOffer.serverQuote!.error!, /Waiting/)
  const valid = await run(student, { type: 'cart', cart: forBid(await view(student), first) })
  assert.equal(valid.serverQuote!.error, undefined)
  await run(student, { type: 'pay', id: valid.cart!.id, total: 97 })
  assert.equal((await post(third, { type: 'confirmBid', id: first.id })).json().code, 'FULL')
  assert.equal((await post(other, { type: 'join', id, join: false })).statusCode, 409)
  const remaining = await run(other, { type: 'cart', cart: forBid(await view(other), first) })
  assert.equal(
    (await run(other, { type: 'pay', id: remaining.cart!.id, total: 97 })).orders.length,
    1,
  )
})
test('structured discovery belongs to the student campus and cannot exceed a quantity budget', async () => {
  const query = {
    food: 'chicken curry',
    cuisine: 'Bengali',
    home: true,
    budget: 120,
    quantity: 2,
    point: 'Main Gate',
    time: 3600,
    diet: 'Any',
    campus: 0,
  }
  const getResults = (input: object) => post(student, input, undefined, '/v1/discovery')
  assert.equal((await getResults({ ...query, campus: 1 })).statusCode, 409)
  assert.equal((await getResults(query)).json().offers.length, 0)
  const within = await getResults({ ...query, budget: 226 })
  assert.deepEqual(within.json().prices[0], { item: 120, total: 226 })
  const saved = await run(student, {
    type: 'cart',
    cart: { ...within.json().offers[0], limit: 500 },
  })
  assert.equal(saved.cart!.limit, 226)
  assert.equal(
    (await post(student, { type: 'pay', id: saved.cart!.id, total: 225 })).json().code,
    'PRICE_CHANGED',
  )
})
test('database plan controls, renewal, expiry reminder and ledger balance', async () => {
  const purchase = { type: 'purchase', plan: 0, version: 1 }
  assert.equal((await post(student, { type: 'planStatus', id: 0, active: false })).statusCode, 403)
  await run(admin, { type: 'planStatus', id: 0, active: false })
  assert.equal((await post(student, purchase)).statusCode, 409)
  await run(admin, { type: 'planStatus', id: 0, active: true })
  const p = await run(student, purchase)
  assert.equal(p.pass.remaining, 10)
  assert.equal((await post(student, purchase)).statusCode, 409)
  const history = (await get(student, '/v1/ledger')).json()
  assert.equal(history[0].purchase_price, 89900)
  assert.equal(
    history.reduce((sum: number, e: { delta: number }) => sum + e.delta, 0),
    10,
  )
  await db.transaction((tx) => tx.run('update subscription set expires=432060 where owner=1'))
  const expiring = await run(student, { type: 'tick', seconds: 60 })
  assert.match(expiring.notifications[0].text, /expires in 5 days/)
  await db.transaction((tx) => tx.run('update subscription set expires=120 where owner=1'))
  await run(student, { type: 'tick', seconds: 60 })
  const expired = await run(student, { type: 'cart', cart: meal })
  assert.equal(expired.serverQuote?.passOK, false)
  assert.equal(
    (await post(student, { type: 'pay', id: expired.cart!.id, total: 8 })).statusCode,
    409,
  )
})
test('OpenAPI, scoped catalogue, discovery attribution and same-origin safeguards', async () => {
  const spec = (await get('', '/openapi.json')).json()
  assert.equal(spec.openapi, '3.1.0')
  assert.ok(spec.paths['/v1/actions'].post.requestBody)
  assert.ok(spec.components.schemas.Result)
  for (const path of [
    'me',
    'sync',
    'session',
    'campuses',
    'kitchens',
    'chefs',
    'menu',
    'kitchens/12/menu',
    'bids',
    'demands',
    'drops',
    'orders',
    'plans',
    'subscription',
    'ledger',
    'cart',
    'notifications',
  ]) {
    const r = await get(student, '/v1/' + path)
    assert.equal(r.statusCode, 200, path)
    if (['kitchens', 'menu', 'kitchens/12/menu'].includes(path))
      assert.equal(r.json().source, 'simulation')
    if (path === 'kitchens/12/menu')
      assert.ok(r.json().results.every((v: { kitchen: number }) => v.kitchen === 12))
  }
  assert.equal((await get(chef, '/v1/me')).statusCode, 403)
  assert.equal((await get(student, '/v1/campuses')).json()[0].points[0], 'Main Gate')
  const first = (await get(student, '/v1/drops')).json()[0]
  assert.equal(first.currentFeePaise, 800)
  assert.equal(first.remainingCapacity, 7)
  assert.equal(first.estimatedSavingsPaise, 2200)
  await pay()
  assert.equal((await get(student, '/v1/drops')).json()[3].finalFeePaise, 800)
  assert.equal((await get(other, '/v1/drops')).json()[3].finalFeePaise, undefined)
  const external = await app.inject({
    method: 'POST',
    url: '/v1/demo/login',
    headers: { ...client, origin: 'https://example.org' },
    payload: { account: 'operations' },
  })
  assert.equal(external.statusCode, 403)
  assert.equal((await post(admin, { other: true }, undefined, '/v1/demo/reset')).statusCode, 400)
  assert.equal((await post(student, {}, undefined, '/v1/auth/logout')).statusCode, 200)
  assert.equal((await get(student)).statusCode, 401)
})
