export function serverPort(value = process.env.PORT) {
  const port = value?.trim() || '4174'
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)
    throw Error('PORT must be an integer between 1 and 65535.')
  return Number(port)
}

const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const localOrigin = /^http:\/\/(localhost|127\.0\.0\.1):(?:5173|4174|4173)$/

export function originPolicy(demo: boolean, env = process.env) {
  const origins = new Set<string>()
  const host = demo ? undefined : env.RENDER_EXTERNAL_HOSTNAME?.toLowerCase()
  if (host) origins.add('https://' + host)
  const invalid = new Set<string>()
  if (!demo) {
    for (const key of ['FRONTEND_URL', 'CORS_ORIGIN']) {
      for (const entry of (env[key] ?? '').split(',')) {
        const value = entry.trim()
        if (!value) continue
        const url = URL.parse(value)
        if (
          !url || url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
          url.host.includes('*') ||
          (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback.test(url.host)))
        ) {
          invalid.add(key)
          continue
        }
        origins.add(url.origin)
      }
    }
  }
  const local = demo || (env.NODE_ENV !== 'production' && !env.RENDER)
  return {
    invalid: [...invalid],
    origins: [...origins],
    acceptsHost: (value = '') => loopback.test(value) || (!!host && value.toLowerCase() === host),
    acceptsOrigin: (origin?: string) =>
      !origin || origins.has(origin) || (local && localOrigin.test(origin)),
  }
}
export type OriginPolicy = ReturnType<typeof originPolicy>

// The callback has one canonical HTTPS origin. CORS aliases and forwarded headers
// must never select the OAuth target.
export function hostedDiscoverySite(env = process.env) {
  if (env.NODE_ENV !== 'production') return
  const frontend = env.FRONTEND_URL?.trim()
  const backend = env.RENDER_EXTERNAL_HOSTNAME?.trim().toLowerCase()
  if (!frontend || !backend || !/^[a-z0-9.-]+$/.test(backend)) return
  const url = URL.parse(frontend)
  if (!url || url.protocol !== 'https:' || frontend.replace(/\/$/, '') !== url.origin ||
      !/^[a-z0-9.-]+$/.test(url.hostname) || loopback.test(url.host)) return
  return { origin: url.origin, frontend: url.host, backend }
}
