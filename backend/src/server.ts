import { createRequire } from 'node:module'
import { connect, migrate } from './db/connection'
import { initialize } from './db/seed'
import { createApp } from './app'
import { demoAllowed } from './domain/shared'
const pg = process.argv.includes('--postgres'),
  demo = demoAllowed(process.argv.includes('--demo'))
if (!demo) throw Error('Local demo requires explicit --demo in development or test.')
const db = await connect(pg ? 'postgres' : 'embedded')
try {
  await migrate(db)
  await initialize(db, true)
  let sockets = true
  try {
    createRequire(import.meta.url).resolve('socket.io')
  } catch {
    if (pg) throw Error('Install Socket.IO before starting the Docker profile.')
    sockets = false
  }
  const { app } = await createApp(db, { demo, logging: true, sockets, timer: true })
  if (!sockets)
    app.log.warn('Socket.IO unavailable in embedded profile. Using authenticated revision polling.')
  try {
    await app.listen({ port: 4174, host: '127.0.0.1' })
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
