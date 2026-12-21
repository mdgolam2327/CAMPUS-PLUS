import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { createApp } from '../src/app.ts'
import { connect, migrate } from '../src/db/connection.ts'
import { initialize } from '../src/db/seed.ts'

// Use an ephemeral port and fixtures. The running presentation database stays untouched.
const db = await connect('memory')
let app, peer, guest
const wait = (client, event) => once(client, event, { signal: AbortSignal.timeout(6000) })
try {
  await migrate(db)
  await initialize(db, true)
  ;({ app } = await createApp(db, { demo: true, sockets: true }))
  const url = await app.listen({ host: '127.0.0.1', port: 0 })
  const options = { transports: ['websocket'], forceNew: true, reconnection: false }
  guest = io(url, options)
  const [denied] = await wait(guest, 'connect_error')
  assert.equal(denied.message, 'Unauthorized')
  const headers = { 'x-campus-client': 'campus-plus', 'content-type': 'application/json' }
  const login = await app.inject({
    method: 'POST',
    url: '/v1/demo/login',
    headers,
    payload: { account: 'aarav' },
  })
  assert.equal(login.statusCode, 200)
  const cookie = login.cookies[0].name + '=' + login.cookies[0].value
  peer = io(url, { ...options, extraHeaders: { Cookie: cookie } })
  await wait(peer, 'connect')
  const [event, reply] = await Promise.all([
    wait(peer, 'drop:price'),
    app.inject({
      method: 'POST',
      url: '/v1/actions',
      headers: { ...headers, cookie, 'idempotency-key': randomUUID() },
      payload: { type: 'drop', id: 0, join: true },
    }),
  ])
  assert.equal(reply.statusCode, 200)
  assert.deepEqual(event, [{ revision: reply.json().state.revision }])
  console.log(
    'Socket.IO rejected the guest and delivered the committed revision to the authenticated student.',
  )
} finally {
  guest?.disconnect()
  peer?.disconnect()
  await app?.close()
  await db.close()
}
