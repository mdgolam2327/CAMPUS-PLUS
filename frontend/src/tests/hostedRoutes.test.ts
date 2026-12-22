import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'))
const render = 'https://campus-plus-sbez.onrender.com'
it('proxies APIs, OAuth and realtime before the SPA catch-all', () => {
  expect(rewrites.slice(0, 3)).toEqual(['/health', '/v1/:path*', '/socket.io/:path*'].map((path) =>
    ({ source: path, destination: render + path })))
  expect(rewrites[3].destination).toBe('/index.html')
  const spa = new RegExp('^' + rewrites[3].source + '$')
  for (const path of ['/', '/reverse', '/drops', '/pass', '/bids', '/chefs', '/profile',
    '/orders', '/orders/1', '/bids/new', '/drops/2', '/kitchen/8', '/checkout', '/explore',
    '/welcome', '/campus', '/partner', '/operations']) expect(path).toMatch(spa)
  for (const path of ['/health', '/v1/session', '/v1/swiggy/callback', '/socket.io/',
    '/assets/app.js', '/images/test.webp', '/swiggy-square.jpg', '/campus.svg']) {
    expect(path).not.toMatch(spa)
  }
})
