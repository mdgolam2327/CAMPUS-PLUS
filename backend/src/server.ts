import { createRequire } from 'node:module'
import { connect, migrate } from './db/connection'
import { initialize } from './db/seed'
import { createApp } from './app'
import { demoAllowed, production } from './domain/shared'
const pg = process.argv.includes('--postgres'),
  demo = demoAllowed(process.argv.includes('--demo'))
const db = await connect(pg ? 'postgres' : demo ? 'embedded' : 'server')
try {
  await migrate(db)
  if (demo) await initialize(db, demo)
  let sockets = true
  try {
    createRequire(import.meta.url).resolve('socket.io')
  } catch {
    if (pg) throw Error('Install Socket.IO before starting the Docker profile.')
    sockets = false
  }
  const { app } = await createApp(db, { demo, logging: true, sockets, timer: demo })
  if (!sockets)
    app.log.warn('Socket.IO unavailable in embedded profile. Using authenticated revision polling.')
  try {
    await app.listen({
      port: Number(process.env.PORT ?? 4174),
      host: !demo && (production() || process.env.PORT) ? '0.0.0.0' : '127.0.0.1',
    })
  } catch (e) {
    await app.close()
    throw e
  }
  const close = async () => {
    await app.close()
    await db.close()
  }
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
} catch (error) {
  await db.close()
  throw error
}
