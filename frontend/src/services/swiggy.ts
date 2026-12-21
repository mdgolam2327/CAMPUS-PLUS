export type Connection = 'disabled' | 'disconnected' | 'pending' | 'ready'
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

export class DiscoveryError extends Error {
  constructor(public status: number) {
    super('Swiggy Discovery unavailable')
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
  })
  if (!res.ok) throw new DiscoveryError(res.status)
  const data = await res.json()
  if (path === 'discover' && data?.source !== 'swiggy') throw new DiscoveryError(502)
  return data
}
