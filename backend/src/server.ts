import { createRequire } from 'node:module'
import { connect, migrate, type Database } from './db/connection'
import { initialize } from './db/seed'
import { createApp } from './app'
import { serverPort } from './config'
import { demoAllowed, requireThat } from './domain/shared'

const pg = process.argv.includes('--postgres')
const demo = !process.env.RENDER && demoAllowed(process.argv.includes('--demo'))
const mode = pg ? 'postgres' : demo ? 'embedded' : 'server'
const host = demo ? '127.0.0.1' : '0.0.0.0'
let stage = 'validate PORT (1-65535)'
let connection: Database | undefined
let ready = false

// Register the routes before opening the database. No transaction can use a partial migration.
const db: Database = {
  adapter: pg ? 'prisma' : 'pglite',
  get ready() {
    return ready
  },
  transaction(work) {
    requireThat(ready && connection, 'Database is starting.', 503, 'STARTING')
    return connection.transaction(work)
  },
  async close() {
    await connection?.close()
  },
}

let server: Awaited<ReturnType<typeof createApp>> | undefined
let stopping = false
async function shutdown(code: number) {
  if (stopping) return
  stopping = true
  ready = false
  process.exitCode = code
  const deadline = setTimeout(() => process.exit(1), 10000)
  deadline.unref()
  try {
    await server?.app.close()
  } finally {
    await db.close()
  }
}

function failure(error: unknown) {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  const known = ['EADDRINUSE', 'EACCES', 'ENOENT', 'ENOSPC', 'ECONNREFUSED', 'ERR_MODULE_NOT_FOUND']
  console.error('Campus+ startup failed', { stage, code: code && known.includes(code) ? code : 'FAILED' })
}

async function start() {
  const port = serverPort()
  stage = 'create HTTP server'
  server = await createApp(db, { demo, logging: true, timer: demo })
  const { app, events } = server
  stage = 'bind HTTP listener'
  app.log.info({ host, port, mode }, 'Starting Campus+')
  await app.listen({ port, host })
  app.log.info({ host, port }, 'HTTP listener open')
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      app.log.info({ signal }, 'Shutting down')
      void shutdown(0).catch(() => {
        app.log.error('Shutdown failed')
        process.exitCode = 1
      })
    })

  const timeout = setTimeout(() => {
    app.log.error({ stage }, 'Startup timed out')
    process.exit(1)
  }, 120000)
  try {
    stage = 'connect database'
    app.log.info({ adapter: db.adapter }, 'Opening database')
    connection = await connect(mode)
    if (stopping) return await connection.close()
    stage = 'migrate database'
    app.log.info('Checking database schema')
    await migrate(connection)
    if (demo) {
      stage = 'initialize local demo'
      await initialize(connection, demo)
    }
    if (stopping) return
    stage = 'initialize Socket.IO'
    try {
      createRequire(import.meta.url).resolve('socket.io')
      await events.attach(app.server)
    } catch (error) {
      if (pg) throw error
      app.log.warn('Socket.IO unavailable. Using authenticated revision polling.')
    }
    if (stopping) return
    ready = true
    app.log.info({ database: db.adapter, realtime: events.io ? 'socket.io' : 'poll' }, 'API ready')
  } finally {
    clearTimeout(timeout)
  }
}

try {
  await start()
} catch (error) {
  failure(error)
  await shutdown(1).catch(() => console.error('Cleanup failed'))
}
