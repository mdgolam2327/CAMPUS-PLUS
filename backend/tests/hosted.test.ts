import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { hash } from 'bcryptjs'
import { createApp } from '../src/app'
import { connect, migrate } from '../src/db/connection'
import { hostedDiscoverySite } from '../src/config'

const origin = 'https://campus-plus-azure.vercel.app'
const host = 'campus-plus-sbez.onrender.com'
const callback = '/v1/swiggy/callback'
const config = {
  NODE_ENV: 'production', RENDER: 'true', RENDER_EXTERNAL_HOSTNAME: host,
  FRONTEND_URL: origin, CAMPUS_SWIGGY_DISCOVERY: '1',
}
const headers = { origin, host, 'x-campus-client': 'campus-plus', 'content-type': 'application/json' }

test('hosted discovery rejects invalid, insecure or ambiguous site configuration', () => {
  for (const frontend of ['', 'http://localhost:5173', 'http://frontend.test', 'https://*.vercel.app',
    origin + '/path', origin + ',https://elsewhere.test', 'https://user@frontend.test']) {
    assert.equal(hostedDiscoverySite({ ...config, FRONTEND_URL: frontend }), undefined)
  }
  assert.equal(hostedDiscoverySite({ ...config, FRONTEND_URL: origin + '/' })?.origin, origin)
})

test('production student sign-in, invite isolation, restoration and hosted OAuth via Render', async (t) => {
  // Create only an isolated in-memory test database before switching on production guards.
  const db = await connect('memory')
  await migrate(db)
  const password = randomUUID()
  const digest = await hash(password, 4)
  await db.transaction(async (tx) => {
    for (const [i, role] of ['STUDENT', 'ADMIN'].entries()) {
      await tx.put('account', { id: i + 1, handle: role, role, demo: false, pass_hash: digest })
    }
  })
  const prior = process.env, original = globalThis.fetch
  const invite = randomBytes(32).toString('hex')
  process.env = { ...config, CAMPUS_DISCOVERY_INVITES_ENABLED: '1',
    CAMPUS_DISCOVERY_INVITE_HASHES: createHash('sha256').update(invite).digest('hex') }
  const { app } = await createApp(db, { demo: true })
  t.after(async () => {
    process.env = prior
    globalThis.fetch = original
    await app.close()
    await db.close()
  })
  const get = (url: string, cookie = '') => app.inject({ url, headers: { host, cookie } })
  const post = (url: string, body: object, cookie = '', site = origin) =>
    app.inject({ method: 'POST', url, headers: { ...headers, cookie, origin: site }, payload: body })
  const access = '/v1/swiggy/access'
  assert.equal((await get('/health')).json().demo, false)
  assert.equal((await get(access)).json().status, 'signin')
  assert.equal((await post('/v1/demo/login', { account: 'operations' })).statusCode, 404)
  assert.equal((await post(access, { handle: 'ADMIN', password })).statusCode, 401)
  assert.equal((await post(access, { invite: randomBytes(32).toString('hex') })).statusCode, 401)
  assert.equal((await post(access, { invite }, '', 'https://wrong.example')).statusCode, 403)
  assert.equal((await post(access, { invite, role: 'ADMIN' })).statusCode, 400)
  assert.equal((await post('/v1/swiggy/connect', {})).statusCode, 401)

  const signed = await post(access, { handle: 'STUDENT', password })
  assert.equal(signed.statusCode, 200)
  const login = signed.cookies.find((c) => c.name === 'campus_session')!
  assert.ok(login.httpOnly && login.secure && login.sameSite === 'Strict')
  const identity = login.name + '=' + login.value
  assert.equal((await get('/v1/session', identity)).json().role, 'STUDENT')
  assert.equal((await get(access, identity)).json().status, 'authenticated')
  assert.equal((await post('/v1/swiggy/logout', {}, identity)).statusCode, 200)
  assert.equal((await get(access, identity)).json().status, 'signin')

  async function invited() {
    const granted = await post(access, { invite })
    assert.equal(granted.statusCode, 200)
    const cookie = granted.cookies[0]
    assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite === 'Strict' && cookie.path === '/')
    return cookie.name + '=' + cookie.value
  }
  const first = await invited(), second = await invited()
  assert.equal((await get(access, first)).json().status, 'authenticated')
  for (const path of ['state', 'session', 'operations', 'orders'])
    assert.equal((await get('/v1/' + path, first)).statusCode, 401)
  assert.equal((await post('/v1/actions', { type: 'pay' }, first)).statusCode, 401)
  assert.equal((await post('/v1/swiggy/discover', {}, first)).statusCode, 401)

  // Exercise the SDK against a controlled peer. No live calls or customer information.
  let exchanges = 0
  const methods: string[] = []
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(String(url)).origin, 'https://mcp.swiggy.com')
    const path = new URL(String(url)).pathname
    if (options?.method === 'GET') return new Response(null, { status: 405 })
    const body = JSON.parse(String(options?.body))
    if (path === '/auth/register') {
      assert.deepEqual(body.redirect_uris, [origin + callback])
      return Response.json({ client_id: randomUUID() })
    }
    if (path === '/auth/token') {
      assert.equal(body.redirect_uri, origin + callback)
      exchanges++
      return Response.json({ access_token: randomUUID(), expires_in: 900 })
    }
    assert.equal(path, '/food')
    methods.push(body.method)
    const reply = (result: object) => Response.json({ jsonrpc: '2.0', id: body.id, result })
    if (body.method === 'initialize') return reply({
      protocolVersion: body.params.protocolVersion, capabilities: { tools: {} },
      serverInfo: { name: 'controlled', version: '1' },
    })
    if (body.method === 'notifications/initialized') return new Response(null, { status: 202 })
    if (body.method === 'tools/list') return reply({
      tools: ['search_restaurants', 'search_menu', 'get_restaurant_menu'].map((name) =>
        ({ name, inputSchema: { type: 'object' } })),
    })
    throw Error('Unexpected call')
  }
  const begin = await post('/v1/swiggy/connect', {}, first)
  assert.equal(begin.statusCode, 200)
  const auth = new URL(begin.json().url)
  assert.equal(auth.searchParams.get('redirect_uri'), origin + callback)
  assert.equal(auth.searchParams.get('code_challenge_method'), 'S256')
  const flow = begin.cookies[0]
  assert.ok(flow.secure && flow.httpOnly && flow.sameSite === 'Lax' && flow.path === callback)
  const binding = flow.name + '=' + flow.value
  const url = callback + '?state=' + auth.searchParams.get('state') + '&code=' + randomUUID()
  const failed = origin + '/v1/swiggy/finished'
  assert.equal((await get(url, second)).headers.location, failed)
  assert.equal((await get(callback + '?state=wrong', binding)).headers.location, failed)
  assert.equal((await get('/v1/swiggy/finished')).headers.location, origin + '/reverse?swiggy=SWIGGY_CALLBACK')
  assert.equal(exchanges, 0)
  assert.equal((await get(url, binding)).headers.location, origin + '/reverse?swiggy=return')
  assert.equal((await get(url, binding)).headers.location, failed)
  assert.equal(exchanges, 1)
  assert.ok(methods.includes('tools/list'))
  assert.equal((await get('/v1/swiggy/status', first)).json().status, 'ready')
  assert.equal((await get('/v1/swiggy/status', second)).json().status, 'disconnected')
  await post('/v1/swiggy/logout', {}, first)
  assert.equal((await get('/v1/swiggy/status', first)).statusCode, 401)
  assert.equal((await get(access, second)).json().status, 'authenticated')
  const now = Date.now()
  t.mock.method(Date, 'now', () => now + 31 * 60000)
  assert.equal((await get(access, second)).json().status, 'signin')
})
