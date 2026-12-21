import { z } from 'zod'
import { points } from './shared'
const id = z.int().nonnegative().max(2_000_000_000),
  point = z.enum(points),
  quantity = z.int().min(1).max(10),
  campus = id.max(5)
const diet = z.enum(['Any', 'Vegetarian', 'Non-veg']),
  budget = z.int().min(1).max(10000)
const fields = z.strictObject({
  food: z.string().trim().max(140),
  home: z.boolean(),
  quantity,
  point,
  budget,
  cuisine: z.string().max(40),
  time: id,
  diet,
})
export const searchInput = z.union([
  fields.extend({ campus: campus.optional() }),
  z.strictObject({ prompt: z.string().trim().min(1).max(140), campus: campus.optional() }),
])
export const authInput = z.strictObject({
  account: z.string().regex(/^(aarav|diya|kabir|operations|kitchen-([0-9]|1[0-9]))$/),
})
export const loginInput = z.strictObject({
  handle: z.string().min(1).max(80),
  password: z.string().min(10).max(72),
})
export const requestKey = z.string().regex(/^[a-zA-Z0-9_-]{12,100}$/)
export const cartInput = z.strictObject({
  id,
  item: id,
  quantity,
  extras: z
    .array(z.strictObject({ item: id, quantity }))
    .max(9)
    .optional(),
  campus,
  point,
  time: id,
  method: z.enum(['UPI', 'Demo wallet', 'FoodPass']),
  note: z.string().max(120),
  repeat: z.enum(['Once', 'Daily', 'Weekdays', 'Weekly']),
  service: z.enum(['CampusDrop', 'CampusBid', 'Reverse', 'GharKaKhana', 'Explore']),
  limit: budget.optional(),
  drop: id.optional(),
  bid: id.optional(),
  expires: id.optional(),
  scheduleId: id.optional(),
})
const withId = <T extends string>(type: T) => z.strictObject({ type: z.literal(type), id })
export const actionInput = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('profile'),
    student: z.strictObject({
      name: z.string().max(50),
      campus,
      point,
      residence: z.enum(['Hostel', 'PG', 'Day scholar']),
      diet,
      cuisines: z.array(z.string().max(40)).max(10),
      language: z.enum(['English', 'Hindi', 'Bengali']),
      budget: budget.min(30).max(2000),
    }),
  }),
  withId('favorite'),
  withId('follow'),
  withId('available'),
  withId('removeSchedule'),
  withId('withdraw'),
  withId('peers'),
  withId('confirmBid'),
  withId('cancelDemand'),
  withId('refreshProof'),
  z.strictObject({ type: z.literal('drop'), id, join: z.boolean() }),
  z.strictObject({ type: z.literal('join'), id, join: z.boolean() }),
  z.strictObject({ type: z.literal('read'), id: z.int().min(-1).max(2000000000) }),
  z.strictObject({ type: z.literal('cart'), cart: cartInput }),
  z.strictObject({ type: z.literal('empty') }),
  z.strictObject({ type: z.literal('pay'), id, total: id }),
  z.strictObject({ type: z.literal('advance'), id, expected: id.max(4) }),
  z.strictObject({ type: z.literal('cancel'), id }),
  z.strictObject({ type: z.literal('collect'), id, proof: z.string().min(20).max(120) }),
  z.strictObject({
    type: z.literal('review'),
    id,
    rating: z.int().min(1).max(5),
    review: z.string().max(180),
  }),
  z.strictObject({
    type: z.literal('transfer'),
    friend: z.enum(['Diya · Room 12', 'Kabir · Room 24']),
    version: id,
  }),
  z.strictObject({ type: z.literal('purchase'), plan: id.max(2), version: id }),
  z.strictObject({ type: z.literal('passToggle'), version: id }),
  z.strictObject({ type: z.literal('planStatus'), id: id.max(2), active: z.boolean() }),
  z.strictObject({
    type: z.literal('request'),
    data: z.strictObject({
      food: z.string().trim().min(2).max(60),
      point,
      time: id,
      cuisine: z.string().max(40),
      min: z.int().min(2).max(100),
      max: id.max(100),
      maxPrice: budget.min(30).max(2000),
    }),
  }),
  z.strictObject({
    type: z.literal('bid'),
    item: id,
    demand: id,
    price: budget,
    minimum: z.int().positive().max(100),
    portions: z.int().positive().max(500),
  }),
  z.strictObject({ type: z.literal('capacity'), value: budget.max(500) }),
  z.strictObject({ type: z.literal('cost'), value: budget.max(500) }),
  z.strictObject({ type: z.literal('participate') }),
  z.strictObject({ type: z.literal('search'), prompt: z.string().max(140), request: fields }),
  z.strictObject({
    type: z.literal('tick'),
    seconds: z.union([z.literal(60), z.literal(600), z.literal(1800)]),
  }),
])
export type Command = z.infer<typeof actionInput>
export type CommandOf<K extends Command['type']> = Extract<Command, { type: K }>
export const filters = z.object({
  campus: z.coerce.number().int().min(0).max(5).optional(),
  period: z.enum(['today', 'week', 'month']).default('month'),
  service: z
    .enum(['CampusDrop', 'FoodPass', 'CampusBid', 'GharKaKhana', 'Reverse', 'Explore'])
    .optional(),
})
export const identifier = z.coerce.number().int().nonnegative().max(2000000000)
