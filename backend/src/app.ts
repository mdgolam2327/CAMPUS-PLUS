import Fastify from 'fastify'
import { Sessions } from './auth/sessions'
import { register } from './controllers/api'
import { demoAllowed } from './domain/shared'
import { clock, type Database } from './db/connection'
import { Channel } from './integrations/realtime'
import { advanceTime } from './services/time'
export async function createApp(
  db: Database,
  options: { demo?: boolean; logging?: boolean; sockets?: boolean; timer?: boolean } = {},
) {
  const demo = demoAllowed(!!options.demo)
  const app = Fastify({
    logger: options.logging
      ? {
          level: 'info',
          serializers: {
            req(req: { method: string }) {
              return { method: req.method }
            },
          },
          redact: ['req.headers', 'res.headers', 'body'],
        }
      : false,
    bodyLimit: 16384,
    requestTimeout: 15000,
  })
  const auth = new Sessions(db, demo),
    events = new Channel(auth)
  if (options.sockets) await events.attach(app.server)
  register(app, db, auth, events, demo)
  app.addHook('onResponse', async (req, res) => {
    req.log.info(
      {
        method: req.method,
        route: req.routeOptions.url,
        status: res.statusCode,
        elapsed: res.elapsedTime,
      },
      'api',
    )
  })
  let busy = false
  const timer = options.timer
    ? setInterval(async () => {
        if (busy) return
        busy = true
        try {
          const rev = await db.transaction(async (tx) => {
            const t = await clock(tx, true)
            if (await advanceTime(tx, t, 1)) return t.rev
          })
          if (rev) events.publish({ kind: 'clock', rev, actor: 0, scope: 'catalog' })
        } catch {
          app.log.error('Clock update failed')
        } finally {
          busy = false
        }
      }, 1000)
    : undefined
  timer?.unref()
  app.addHook('preClose', async () => {
    clearInterval(timer)
    events.clear()
    auth.clear()
  })
  return { app, auth, events }
}
