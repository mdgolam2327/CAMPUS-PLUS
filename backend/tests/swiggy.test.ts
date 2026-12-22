import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createApp } from '../src/app'
import { connect, migrate } from '../src/db/connection'
import { initialize } from '../src/db/seed'
import { origin, callback, authorizationFailure } from '../src/integrations/swiggyMcp'

test('authorization errors distinguish approval, refusal, callback, expiry and service failures', () => {
  assert.equal(authorizationFailure('access_denied').code, 'SWIGGY_REJECTED')
  assert.equal(authorizationFailure('access_denied', 'Client not allowlisted').code, 'SWIGGY_APPROVAL')
  assert.equal(authorizationFailure('invalid_redirect_uri').code, 'SWIGGY_CALLBACK')
  assert.equal(authorizationFailure('invalid_grant').code, 'SWIGGY_EXPIRED')
  assert.equal(authorizationFailure('server_error').code, 'SWIGGY_UNAVAILABLE')
})

// No external traffic. Exercise the real MCP SDK with a deterministic HTTP peer.
test('Reverse uses a session-bound, read-only Swiggy connection (simulated HTTP server)', async (t) => {
  const db = await connect('memory')
  const original = globalThis.fetch
  const originalEnv = process.env
  process.env = { ...originalEnv, CAMPUS_SWIGGY_DISCOVERY: '1' }
  const { app } = await createApp(db, { demo: true })
  t.after(async () => {
    await app.close()
    await db.close()
    globalThis.fetch = original
    process.env = originalEnv
  })
  await migrate(db)
  await initialize(db, true, true)

  const methods: string[] = []
  const calls: { name: string; arguments: Record<string, unknown> }[] = []
  const tools = ['search_restaurants', 'get_restaurant_menu', 'search_menu', 'unrelated_tool']
  let challenge = '', refreshes = 0, expire = false, failure = false, missingTool = false
  const restaurantId = '001023'
  const location = { latitude: 12.9, longitude: 77.6 }
  const fixtures: Record<string, unknown> = {
    search_restaurants: { restaurants: [
      { id: restaurantId, name: 'Test cafe', availabilityStatus: 'OPEN', deliveryTimeMinutes: 22 },
      { id: 'closed', name: 'Closed cafe', availabilityStatus: 'CLOSED' },
    ] },
    get_restaurant_menu: {
      restaurant: { id: restaurantId, name: 'Test cafe', isOpen: true },
      categories: [{ subcategories: [{ title: 'Meals', items: [
        { id: 'A', name: 'Test dosa', price: 84.5, inStock: 0, unneeded: 'omit' },
      ] }] }],
      hasMore: false, page: 1,
    },
    search_menu: {
      items: [
        { menu_item_id: '0007', restaurant_id: restaurantId, name: 'Test rice', price: 93, inStock: 1 },
        { restaurant_id: 'other', name: 'Other cafe' },
      ], hasMore: false,
    },
  }
  globalThis.fetch = async (url, init) => {
    const endpoint = new URL(String(url))
    assert.equal(endpoint.origin, 'https://mcp.swiggy.com')
    assert.equal(init?.redirect, 'error')
    if (init?.method === 'GET') return new Response(null, { status: 405 })
    const body = JSON.parse(String(init?.body))
    if (endpoint.pathname === '/auth/register') {
      assert.deepEqual(body.redirect_uris, [origin + callback])
      assert.equal(body.scope, 'mcp:tools')
      return Response.json({ client_id: randomUUID() })
    }
    if (endpoint.pathname === '/auth/token') {
      if (body.grant_type === 'refresh_token') refreshes++
      else {
        assert.equal(body.grant_type, 'authorization_code')
        assert.ok(createHash('sha256').update(body.code_verifier).digest('base64url') === challenge)
      }
      return Response.json({ access_token: randomUUID(), refresh_token: randomUUID(), expires_in: 600 })
    }
    assert.equal(endpoint.pathname, '/food')
    assert.ok(new Headers(init?.headers).has('authorization'))
    if (expire) {
      expire = false
      return new Response(null, { status: 401 })
    }
    methods.push(body.method)
    const reply = (result: object) => Response.json({ jsonrpc: '2.0', id: body.id, result })
    switch (body.method) {
      case 'initialize':
        return reply({
          protocolVersion: body.params.protocolVersion, capabilities: { tools: {} },
          serverInfo: { name: 'fixture', version: '1' },
        })
      case 'notifications/initialized':
        return new Response(null, { status: 202 })
      case 'tools/list':
        return reply({ tools: (missingTool ? tools.slice(0, 1) : tools)
          .map((name) => ({ name, inputSchema: { type: 'object' } })) })
      case 'tools/call':
        calls.push(body.params)
        if (failure) return reply({ isError: true, content: [{ type: 'text', text: 'do not echo' }] })
        return reply({ content: [], structuredContent: { success: true, data: fixtures[body.params.name] } })
      default:
        throw Error('Unexpected protocol method')
    }
  }
  const host = 'localhost:5173'
  const post = (path: string, cookie: string, payload: object = {}) => app.inject({
    url: '/v1/' + path, method: 'POST', payload,
    headers: { cookie, host, origin, 'x-campus-client': 'campus-plus', 'content-type': 'application/json' },
  })
  async function login(account: string) {
    const response = await post('demo/login', '', { account })
    assert.equal(response.statusCode, 200)
    return String(response.headers['set-cookie']).split(';')[0]
  }
  const student = await login('aarav'), other = await login('aarav')
  const mismatch = await app.inject({
    url: '/v1/swiggy/status', headers: { host: '127.0.0.1:4174', cookie: student },
  })
  assert.equal(mismatch.json().status, 'mismatch')
  const search = { action: 'restaurants', query: 'dosa', location, approved: true }
  const discover = (body: object) => post('swiggy/discover', student, body)
  const status = async () => (await app.inject({
    url: '/v1/swiggy/status', headers: { host, cookie: student },
  })).json().status
  async function begin() {
    const start = await post('swiggy/connect', student)
    assert.equal(start.statusCode, 200)
    const authorization = new URL(start.json().url)
    assert.equal(authorization.pathname, '/auth/authorize')
    assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256')
    challenge = authorization.searchParams.get('code_challenge')!
    const state = authorization.searchParams.get('state')!
    const binding = String(start.headers['set-cookie']).split(';')[0]
    return (correct = true, denied = false) => app.inject({
      url: callback + '?state=' + state + (denied ? '&error=access_denied' : '&code=' + randomUUID()),
      headers: { host, cookie: correct ? binding : '' },
    })
  }
  assert.equal((await post('swiggy/connect', await login('operations'))).statusCode, 403)
  assert.equal((await discover(search)).statusCode, 401)
  const denied = await begin()
  assert.equal((await denied(true, true)).headers.location, '/reverse?swiggy=SWIGGY_REJECTED')
  assert.equal(await status(), 'disconnected')
  missingTool = true
  await (await begin())()
  assert.equal(await status(), 'disconnected')
  missingTool = false
  const complete = await begin()
  await complete(false)
  assert.equal(await status(), 'pending')
  assert.equal((await complete()).headers.location, '/reverse?swiggy=return')
  assert.equal(await status(), 'ready')
  assert.ok(methods.includes('initialize') && methods.includes('tools/list'))
  assert.ok((await complete()).headers.location?.endsWith('/finished'))
  assert.equal((await post('swiggy/discover', other, search)).statusCode, 401)
  assert.equal((await discover({ ...search, approved: false })).statusCode, 400)
  assert.equal((await discover({ ...search, location: { latitude: 91, longitude: 0 } })).statusCode, 400)
  assert.equal((await discover({ ...search, tool: 'unrelated_tool' })).statusCode, 400)
  assert.equal((await discover({ action: 'unrelated_tool' })).statusCode, 400)
  assert.equal((await discover({ action: 'menu', restaurantId })).statusCode, 409)
  assert.equal(calls.length, 0)

  expire = true
  const found = await discover(search)
  assert.equal(found.statusCode, 200)
  assert.equal(found.json().source, 'swiggy')
  assert.equal(found.json().restaurants[0].id, restaurantId)
  assert.equal(refreshes, 1)
  assert.equal((await discover({ action: 'menu', restaurantId: 'closed' })).statusCode, 409)
  const menu = await discover({ action: 'menu', restaurantId })
  assert.deepEqual(menu.json().categories[0].items, [{ id: 'A', name: 'Test dosa', price: 84.5, inStock: 0 }])
  const dish = await discover({ action: 'dish', restaurantId, query: 'rice' })
  assert.deepEqual(dish.json().items, [
    { id: '0007', restaurantId, name: 'Test rice', price: 93, inStock: 1 },
  ])
  assert.deepEqual(calls.map((call) => [call.name, call.arguments]), [
    ['search_restaurants', { ...location, query: 'dosa' }],
    ['get_restaurant_menu', { ...location, restaurantId, page: 1 }],
    ['search_menu', { ...location, restaurantIdOfAddedItem: restaurantId, query: 'rice' }],
  ])
  failure = true
  const failed = await discover(search)
  assert.equal(failed.statusCode, 503)
  assert.ok(!/do not echo|simulation/.test(failed.body))
  assert.equal((await post('swiggy/disconnect', student)).statusCode, 200)
  assert.equal((await discover(search)).statusCode, 401)
})
