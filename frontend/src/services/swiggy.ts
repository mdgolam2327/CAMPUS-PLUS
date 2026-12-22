// Also imported by backend tests under plain Node, where Vite metadata is absent.
const vite = (import.meta as ImportMeta & { env?: { DEV: boolean; MODE: string } }).env
export const swiggyDev = vite?.DEV === true && vite.MODE === 'swiggy'
export type Connection = 'disabled' | 'mismatch' | 'disconnected' | 'pending' | 'ready'
export type Restaurant = {
  id?: string
  name: string
  areaName?: string
  cuisines?: string[]
  availabilityStatus?: string
  deliveryTimeMinutes?: number
  deliveryTimeRange?: string
}
export type Dish = {
  id?: string
  restaurantId?: string
  name: string
  price?: number
  inStock?: number | boolean
  isVeg?: boolean
}

export type SwiggyResult = { source: 'swiggy' } & (
  | { kind: 'restaurants'; restaurants: Restaurant[] }
  | {
      kind: 'menu'
      restaurant: { id: string; name: string; isOpen?: boolean; deliveryTime?: number; slaString?: string }
      categories: { title: string; items: Dish[]; hasMoreItems?: boolean }[]
      page: number
      hasMore: boolean
    }
  | { kind: 'dishes'; items: Dish[]; hasMore: boolean }
)

export const messages: Readonly<Record<string, string>> = {
  SWIGGY_DISABLED: 'Swiggy Discovery is disabled on this backend. Start Campus+ with npm run dev:swiggy.',
  SWIGGY_CALLBACK: 'Callback address mismatch or invalid sign-in session. Open http://localhost:5173 and reconnect in the same browser.',
  SWIGGY_APPROVAL: 'Swiggy requires developer approval. Request Food access for http://localhost:5173/v1/swiggy/callback in Swiggy Builders Club.',
  SWIGGY_REJECTED: 'Swiggy authorization was declined or rejected. Connect again when ready.',
  SWIGGY_EXPIRED: 'Authorization expired. Reconnect Swiggy or choose Campus+ Demo.',
  SWIGGY_TOOLS: 'This account lacks one or more required Swiggy Food tools. Check access with Swiggy Builders Club.',
  SWIGGY_UNAVAILABLE: 'The official Swiggy service is unavailable. Try again later or choose Campus+ Demo.',
  OFFLINE: 'The Campus+ backend is offline or unreachable on port 4174. Restart npm run dev:swiggy and retry.',
  SESSION: 'Your Campus+ session ended. Reload Campus+ to sign in again.',
  API: 'The Campus+ discovery API did not respond correctly. Check the local server and retry.',
}
export function problem(code: string) {
  return Object.hasOwn(messages, code) ? messages[code] : messages.API
}
export class DiscoveryError extends Error {
  constructor(public status: number, public code = 'API') {
    super(problem(code))
  }
}

// Live data stays outside the persisted demo store, action queue and query cache.
export async function swiggy<T>(
  path: 'status' | 'connect' | 'disconnect' | 'discover',
  signal: AbortSignal,
  body?: object,
): Promise<T> {
  const res = await fetch('/v1/swiggy/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Campus-Client': 'campus-plus', 'Content-Type': 'application/json' },
    cache: 'no-store', redirect: 'error', credentials: 'same-origin',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    body: body && JSON.stringify(body),
  }).catch(() => { throw new DiscoveryError(0, 'OFFLINE') })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const code = data?.code
    if (typeof code === 'string' && code.startsWith('SWIGGY_'))
      throw new DiscoveryError(res.status, code === 'SWIGGY_CONNECT' ? 'SWIGGY_EXPIRED' : code)
    if (res.status === 401)
      throw new DiscoveryError(401, path === 'discover' && !code ? 'SWIGGY_EXPIRED' : 'SESSION')
    if (!data && res.status >= 500) throw new DiscoveryError(res.status, 'OFFLINE')
    throw new DiscoveryError(res.status)
  }
  if (!data || (path === 'discover' && data.source !== 'swiggy') ||
      (path === 'status' && !['disabled', 'mismatch', 'pending', 'disconnected', 'ready'].includes(data.status)))
    throw new DiscoveryError(502)
  return data
}
