import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app'
import { originPolicy, serverPort } from '../src/config'
import type { Database } from '../src/db/connection'

const host = 'campus-plus-sbez.onrender.com'
const origin = 'https://campus-plus-ki4r25bfm-kuchbhi8.vercel.app'

test('uses the assigned port or the local fallback and rejects invalid ports', () => {
  assert.equal(serverPort('10000'), 10000)
  assert.equal(serverPort(''), 4174)
  for (const port of ['0', '65536', '1234.5', 'invalid']) assert.throws(() => serverPort(port))
})

test('the origin policy accepts exact origins and keeps demo access local', () => {
  const env = {
    NODE_ENV: 'production',
    RENDER_EXTERNAL_HOSTNAME: host,
    FRONTEND_URL: origin + '/',
    CORS_ORIGIN: 'https://second.example,https://*.vercel.app,https://bad.example/path',
  }
  const policy = originPolicy(false, env)
  assert.deepEqual(policy.invalid, ['CORS_ORIGIN'])
  assert.ok(policy.acceptsOrigin(origin))
  assert.ok(policy.acceptsOrigin('https://second.example'))
  assert.ok(!policy.acceptsOrigin(origin + '.example'))
  assert.ok(!policy.acceptsOrigin('https://bad.example'))
  assert.ok(!policy.acceptsOrigin('https://other.vercel.app'))
  assert.ok(!policy.acceptsHost('unrelated.onrender.com'))
  assert.ok(!originPolicy(true, env).acceptsOrigin(origin))
})

test('liveness, readiness, CORS and authentication during and after startup', async (t) => {
  const env = process.env
  process.env = { ...env, NODE_ENV: 'production', RENDER_EXTERNAL_HOSTNAME: host, FRONTEND_URL: origin }
  t.after(() => { process.env = env })
  let ready = false
  const db: Database = {
    adapter: 'pglite',
    get ready() { return ready },
    transaction() { throw Error('No database query expected') },
    async close() {},
  }
  const { app } = await createApp(db)
  t.after(() => app.close())
  const headers = { host, origin }
  const get = (url: string) => app.inject({ url, headers })
  assert.deepEqual((await get('/')).json(), { ok: true, ready: false })
  assert.equal((await get('/health')).statusCode, 503)
  assert.equal((await get('/v1/session')).statusCode, 503)
  const preflight = await app.inject({
    url: '/v1/actions',
    method: 'OPTIONS',
    headers: {
      ...headers,
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type,x-campus-client,idempotency-key',
    },
  })
  assert.equal(preflight.statusCode, 204)
  assert.equal(preflight.headers['access-control-allow-origin'], origin)
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true')
  ready = true
  const health = await get('/health')
  assert.equal(health.statusCode, 200)
  assert.equal(health.json().demo, false)
  assert.equal(health.headers['access-control-allow-origin'], origin)
  assert.equal((await get('/v1/session')).statusCode, 401)
  const denied = await app.inject({ url: '/health', headers: { host, origin: 'https://other.vercel.app' } })
  assert.equal(denied.statusCode, 403)
  assert.equal(denied.headers['access-control-allow-origin'], undefined)
})
