// Also imported by backend tests under plain Node, where Vite metadata is absent.
const vite = (import.meta as ImportMeta & { env?: { DEV: boolean; PROD: boolean; MODE: string } }).env
export const swiggyDev = vite?.DEV === true && vite.MODE === 'swiggy'
export const hosted = vite?.PROD === true && typeof window !== 'undefined' &&
  window.location.protocol !== 'file:' && !('campusArt' in window && window.campusArt)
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
  SWIGGY_DISABLED: 'Swiggy Discovery is disabled on this backend. Contact the Campus+ team or use Campus+ Demo.',
  SWIGGY_CALLBACK: 'Callback address mismatch or invalid sign-in session. Use the approved Campus+ site and reconnect in the same browser.',
  SWIGGY_APPROVAL: 'Swiggy requires developer approval. Ask the Campus+ team to verify Food access and the exact OAuth redirect URI.',
  SWIGGY_REJECTED: 'Swiggy authorization was declined or rejected. Connect again when ready.',
  SWIGGY_EXPIRED: 'Authorization expired. Reconnect Swiggy or choose Campus+ Demo.',
  SWIGGY_TOOLS: 'This account lacks one or more required Swiggy Food tools. Check access with Swiggy Builders Club.',
  SWIGGY_UNAVAILABLE: 'The official Swiggy service is unavailable. Try again later or choose Campus+ Demo.',
  OFFLINE: 'The Campus+ backend is offline or unreachable. Wait a moment and retry.',
  SESSION: 'Your Campus+ session ended. Sign in again.',
  SIGNIN_FAILED: 'Campus+ sign-in failed. Check your student account or invitation and retry.',
  FORBIDDEN: 'Student access is required. Use an authorized Campus+ student account.',
  RATE_LIMIT: 'Too many sign-in attempts. Wait a minute before trying again.',
  API: 'The Campus+ discovery API did not respond correctly. Check your connection and retry.',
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
  path: 'status' | 'connect' | 'disconnect' | 'discover' | 'access' | 'logout',
  signal: AbortSignal,
  body?: object,
): Promise<T> {
  const res = await fetch('/v1/swiggy/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Campus-Client': 'campus-plus', 'Content-Type': 'application/json' },
    cache: 'no-store', redirect: 'error', credentials: 'same-origin',
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    body: body && JSON.stringify(body),
  }).catch(() => { throw new DiscoveryError(0, 'OFFLINE') })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const code = data?.code
    if (res.status === 429) throw new DiscoveryError(429, 'RATE_LIMIT')
    if (code === 'FORBIDDEN') throw new DiscoveryError(403, 'FORBIDDEN')
    if (path === 'access' && body && (res.status === 401 || res.status === 400))
      throw new DiscoveryError(res.status, 'SIGNIN_FAILED')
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

export async function hostedAccess(signal: AbortSignal) {
  const health = await fetch('/health', {
    cache: 'no-store', redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(65000)]),
  }).catch(() => { throw new DiscoveryError(0, 'OFFLINE') })
  const info = await health.json().catch(() => null)
  if (!health.ok || !info?.ok) throw new DiscoveryError(health.status, 'OFFLINE')
  if (info.demo !== false) throw new DiscoveryError(403, 'SWIGGY_CALLBACK')
  const access = await swiggy<{
    status: 'authenticated' | 'signin' | 'disabled' | 'mismatch'
    origin?: string
    invites?: boolean
  }>('access', signal)
  if (access.status === 'disabled') throw new DiscoveryError(403, 'SWIGGY_DISABLED')
  if (access.status === 'mismatch' || access.origin !== window.location.origin)
    throw new DiscoveryError(403, 'SWIGGY_CALLBACK')
  if (!['authenticated', 'signin'].includes(access.status)) throw new DiscoveryError(502)
  return access
}
