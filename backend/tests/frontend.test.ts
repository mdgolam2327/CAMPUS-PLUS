import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBackend } from '../../frontend/src/services/backend'
import { seed, forBid, parse, quote } from '../src/domain/shared'
import { connect, migrate } from '../src/db/connection'
import { initialize } from '../src/db/seed'
import { createApp } from '../src/app'

test('frontend CampusService, authentication and database communicate end-to-end without a TCP listener', async () => {
  const db = await connect('memory')
  await migrate(db)
  await initialize(db, true)
  const { app } = await createApp(db, { demo: true })
  let cookie = '',
    current = seed(),
    unavailable = false,
    lost = false
  const bridge: typeof fetch = async (path, init) => {
    if (unavailable) throw Error('Simulated disconnection')
    const req = await app.inject({
      method: init?.body ? 'POST' : 'GET',
      url: String(path),
      headers: { ...(init?.headers as Record<string, string>), cookie },
      payload: init?.body as string | undefined,
    })
    if (req.cookies[0]) cookie = req.cookies[0].name + '=' + req.cookies[0].value
    if (lost) {
      lost = false
      throw Error('Response lost after commit')
    }
    return new Response(req.body, { status: req.statusCode })
  }
  const api = createBackend(
    () => current,
    (s) => {
      current = s
    },
    () => {},
    bridge,
  )
  const role = (role: 'Student' | 'Partner' | 'Operations', path = '/bids/0') =>
    api.execute({ type: 'role', role, path })
  try {
    await api.load()
    const prompt = 'I want homemade Bengali chicken curry under ₹120.',
      r = parse(prompt, current)
    await api.execute({ type: 'search', request: r, prompt })
    const result = await api.search(r)
    assert.equal(quote(current, result.offers[0]).total, 117)
    assert.equal(result.offers[0].limit, 120)
    assert.deepEqual(
      await db.transaction((tx) => tx.one('select count(*)::int count from reverse_request')),
      { count: 1 },
    )
    await api.execute({ type: 'join', id: result.groups[0] })
    await role('Partner')
    assert.equal(current.partner, 12)
    assert.equal(current.role, 'Partner')
    await api.execute({ type: 'bid', demand: 0, item: 120, price: 89, minimum: 10, portions: 30 })
    await role('Student')
    assert.equal(current.returnPath, '/bids/0')
    const cart = forBid(current, current.bids[0])
    await api.execute({ type: 'cart', cart })
    assert.equal(current.serverQuote?.total, 97)
    await api.execute({ type: 'cart', cart: { ...current.cart!, method: 'FoodPass' } })
    const id = current.cart!.id
    lost = true
    await api.execute({ type: 'pay', id, total: 8 })
    assert.equal(current.pass.remaining, 11)
    assert.equal(current.orders.length, 9)
    await role('Partner', '/orders/' + id)
    for (let n = 0; n < 3; n++) await api.execute({ type: 'advance', id })
    await role('Student')
    for (let n = 0; n < 3; n++) await api.execute({ type: 'advance', id })
    assert.equal(current.orders[0].stage, 6)
    assert.equal(current.orders[0].quote.saved, 66)
    await api.execute({ type: 'review', id, rating: 5, review: 'Very good' })
    await role('Operations')
    assert.equal(current.orders[0].note, '')
    await api.execute({ type: 'reset' })
    assert.equal(current.pass.remaining, 12)
    assert.equal(current.orders.length, 8)
    unavailable = true
    await assert.rejects(api.execute({ type: 'follow', id: 12 }), /unreachable/)
    assert.deepEqual(current.following, [])
  } finally {
    await app.close()
    await db.close()
  }
})
