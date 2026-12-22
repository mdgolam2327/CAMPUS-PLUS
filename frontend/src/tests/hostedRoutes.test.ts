import { readFileSync } from 'node:fs'
import { getTransformedRoutes } from '@vercel/routing-utils'
import { expect, it } from 'vitest'

const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
const { routes, error } = getTransformedRoutes(config)
const render = 'https://campus-plus-sbez.onrender.com'

it('lets Vercel serve existing files before any rewrites', () => {
  expect(error).toBeNull()
  expect(routes?.[0]).toEqual({ handle: 'filesystem' })
})

// Vercel matches the pathname after a filesystem miss. Query strings do not select a route.
function destination(url: string) {
  const { pathname } = new URL(url, 'https://campus-plus-azure.vercel.app')
  for (const { src, dest } of routes ?? []) {
    if (!src || !dest) continue
    const pattern = new RegExp(src)
    if (pattern.test(pathname)) return pathname.replace(pattern, dest)
  }
}

it.each([
  '/health', '/health/', '/v1/session', '/v1/swiggy/access', '/v1/swiggy/callback?state=test',
  '/v1/orders/1/', '/socket.io/?EIO=4&transport=polling', '/socket.io/test',
])('proxies %s to Render before applying the SPA fallback', (url) => {
  expect(destination(url)).toBe(render + url.split('?')[0])
})

it.each([
  '/', '/reverse', '/drops', '/pass', '/bids', '/chefs', '/profile', '/orders', '/checkout',
  '/explore', '/welcome', '/campus', '/partner', '/operations', '/orders/1', '/bids/new',
  '/drops/2', '/kitchen/8', '/reverse?mode=api', '/orders/a.b', '/orders/1/details/',
])('serves the app shell for a direct request to %s', (url) => {
  expect(destination(url)).toBe('/index.html')
})
