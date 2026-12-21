import { z } from 'zod'
import type { AuthorizedTools } from '../integrations/discovery'
import type { SwiggyResult } from '../../../frontend/src/services/swiggy'
import { requireThat } from '../domain/shared'

const query = z.string().trim().min(1).max(120)
const id = z.string().min(1).max(256)
const location = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
const input = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('restaurants'), query, location, approved: z.literal(true) }),
  z.strictObject({ action: z.literal('menu'), restaurantId: id, page: z.int().positive().optional() }),
  z.strictObject({ action: z.literal('dish'), restaurantId: id, query }),
])

// Keep only the display fields we need. Never pass raw MCP responses into Campus+ state.
const restaurant = z.object({
  id: id.optional(), name: z.string(), cuisines: z.array(z.string()).optional(),
  areaName: z.string().optional(), availabilityStatus: z.string().optional(),
  deliveryTimeMinutes: z.number().optional(), deliveryTimeRange: z.string().optional(),
})
const item = z.object({
  id: id.optional(), name: z.string(), price: z.number().nonnegative().optional(),
  inStock: z.union([z.boolean(), z.number()]).optional(), isVeg: z.boolean().optional(),
})
const category = z.object({
  title: z.string(), items: z.array(item), hasMoreItems: z.boolean().optional(),
})
const menu = z.object({
  restaurant: z.object({
    id, name: z.string(), isOpen: z.boolean().optional(),
    deliveryTime: z.number().optional(), slaString: z.string().optional(),
  }),
  categories: z.array(z.union([category, z.object({ subcategories: z.array(category) })])),
  page: z.int().positive(), hasMore: z.boolean(),
})
const search = z.object({
  restaurantIdOfAddedItem: id.optional(), hasMore: z.boolean(),
  items: z.array(item.extend({ restaurant_id: id.optional(), menu_item_id: id.optional() })),
})

export class SwiggyDiscovery {
  private selection?: {
    open: Set<string>
    coordinates: z.infer<typeof location>
    expires: number
  }

  constructor(private tools: AuthorizedTools) {}

  expireSelection() {
    if (this.selection && this.selection.expires <= Date.now()) this.selection = undefined
  }

  async discover(body: unknown): Promise<SwiggyResult> {
    const request = input.parse(body)
    const source = 'swiggy' as const
    if (request.action === 'restaurants') {
      this.selection = undefined
      const raw = await this.tools.call('search_restaurants', {
        query: request.query, ...request.location,
      })
      const { restaurants } = z.object({ restaurants: z.array(restaurant) }).parse(raw)
      const open = new Set<string>()
      for (const r of restaurants) if (r.id && r.availabilityStatus === 'OPEN') open.add(r.id)
      this.selection = { open, coordinates: request.location, expires: Date.now() + 300000 }
      return { source, kind: 'restaurants' as const, restaurants }
    }

    const { restaurantId } = request
    this.expireSelection()
    const selected = this.selection
    requireThat(
      selected && selected.open.has(restaurantId),
      'Search again and choose an open restaurant.', 409, 'SELECT_RESTAURANT',
    )
    if (request.action === 'menu') {
      const data = menu.parse(await this.tools.call('get_restaurant_menu', {
        ...selected.coordinates, restaurantId, page: request.page ?? 1,
      }))
      if (data.restaurant.id !== restaurantId) throw Error('Unexpected restaurant')
      if (data.restaurant.isOpen === false) selected.open.delete(restaurantId)
      return {
        source, kind: 'menu' as const, restaurant: data.restaurant,
        categories: data.categories.flatMap((c) => 'items' in c ? [c] : c.subcategories),
        page: data.page, hasMore: data.hasMore,
      }
    }
    const data = search.parse(await this.tools.call('search_menu', {
      ...selected.coordinates, restaurantIdOfAddedItem: restaurantId, query: request.query,
    }))
    if (data.restaurantIdOfAddedItem && data.restaurantIdOfAddedItem !== restaurantId)
      throw Error('Unexpected restaurant')
    const items = data.items
      .filter((i) => !i.restaurant_id || i.restaurant_id === restaurantId)
      .map(({ menu_item_id, restaurant_id, ...dish }) => ({
        ...dish, id: menu_item_id ?? dish.id, restaurantId: restaurant_id ?? restaurantId,
      }))
    return { source, kind: 'dishes' as const, items, hasMore: data.hasMore }
  }
}
