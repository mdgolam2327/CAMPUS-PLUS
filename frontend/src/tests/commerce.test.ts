import { describe, it, expect } from 'vitest'
import { seed } from '../services/mock/seed'
import { reduce } from '../services/mock/reduce'
import { matches, parse } from '../services/mock/search'
import { fee, forBid, quote, savings } from '../utils/commerce'
import { prompts } from '../data/catalog'
import type { Cart, Demo } from '../types'
function curry(s: Demo): Cart {
  return matches(s, parse(prompts[0], s)).offers[0]
}
function pay(s: Demo, c: Cart) {
  const cart = reduce(s, { type: 'cart', cart: c })
  return reduce(cart, { type: 'pay', id: cart.cart!.id, total: quote(cart, cart.cart!).total })
}
describe('Demo data and Reverse', () => {
  it('has the full catalog and compatible drop', () => {
    const s = seed()
    expect(s.items.length).toBeGreaterThanOrEqual(50)
    expect(s.shops).toHaveLength(20)
    expect(s.shops.filter((k) => 'chef' in k)).toHaveLength(8)
    expect(s.drops.filter((d) => d.campus === 0).length).toBeGreaterThanOrEqual(8)
    expect(s.demands.filter((d) => d.campus === 0)).toHaveLength(6)
    const r = parse(prompts[0], s)
    expect(r).toMatchObject({
      food: 'Chicken Curry',
      cuisine: 'Bengali',
      budget: 120,
      point: 'Main Gate',
      home: true,
      time: 3600,
    })
    expect(matches(s, r).groups).toContain(0)
    expect(quote(s, curry(s))).toMatchObject({ total: 117, fee: 8, passOK: true })
  })
  it.each(prompts.slice(1))('parses %s', (prompt) => {
    const s = seed(),
      r = parse(prompt, s)
    expect(r).toMatchObject({ budget: 100, food: 'Biryani', quantity: 1 })
    expect(matches(s, r).offers.length).toBeGreaterThan(0)
    expect(matches(s, r).offers.every((c) => quote(s, c).total <= 100)).toBe(true)
  })
  it('keeps pickup point, item count and total cap', () => {
    const s = seed(),
      r = parse(
        'I want 2 plates of homemade Bengali chicken curry under ₹120 at my college main gate by 1 PM.',
        s,
      )
    expect(r).toMatchObject({
      budget: 120,
      quantity: 2,
      time: 3600,
      point: 'Main Gate',
      food: 'Chicken Curry',
    })
    expect(matches(s, r)).toEqual({ offers: [], groups: [] })
  })
})
describe('CampusDrop and individual checkout', () => {
  it('recalculates all pricing boundaries and ignores larger groups after 20', () =>
    expect([1, 4, 5, 9, 10, 14, 15, 19, 20, 50].map(fee)).toEqual([
      30, 30, 20, 20, 12, 12, 8, 8, 5, 5,
    ]))
  it('supports independent joining, leaving and fee changes', () => {
    const s = seed(),
      joined = reduce(s, { type: 'drop', id: 0 })
    expect(joined.drops[0].count).toBe(19)
    expect(reduce(joined, { type: 'drop', id: 0 }).drops[0].count).toBe(18)
    const later = reduce(s, { type: 'tick', seconds: 600 })
    expect(fee(later.drops[0].count)).toBe(5)
    expect(later.notifications[0].text).toContain('₹5')
  })
  it('rejects full, incompatible and closed groups', () => {
    const s = seed(),
      c = curry(s),
      d = s.drops[c.drop!]
    expect(quote(s, { ...c, point: 'Central Library' }).error).toBeTruthy()
    expect(quote(s, { ...c, time: 4500 }).error).toBeTruthy()
    expect(quote(s, { ...c, item: 0 }).error).toBeTruthy()
    d.count = d.capacity
    expect(() => reduce(s, { type: 'drop', id: d.id })).toThrow()
    expect(() => pay(s, c)).toThrow()
    d.count--
    s.now = d.cutoff
    expect(() => reduce(s, { type: 'drop', id: d.id })).toThrow()
  })
  it('protects against changed quotes and repeated payments', () => {
    const s = seed(),
      withCart = reduce(s, { type: 'cart', cart: curry(s) }),
      id = withCart.cart!.id
    expect(() => reduce(withCart, { type: 'pay', id, total: 1 })).toThrow(/Price changed/)
    const paid = reduce(withCart, { type: 'pay', id, total: 117 })
    expect(() => reduce(paid, { type: 'pay', id, total: 117 })).toThrow()
    expect(paid.drops[3].count).toBe(18)
    expect(paid.orders.length).toBe(s.orders.length + 1)
  })
  it('honours availability, budget, quantities and pass participation', () => {
    const s = seed(),
      c = curry(s)
    for (const q of [0, -1, 1.5, 2, 11]) expect(() => pay(s, { ...c, quantity: q })).toThrow()
    const two = quote(s, { ...c, quantity: 2, limit: 300 })
    expect(two.total).toBe(226)
    expect(quote(reduce(s, { type: 'participate' }), c).passOK).toBe(false)
    expect(() => pay(reduce(s, { type: 'available', id: 120 }), c)).toThrow()
  })
})
describe('FoodPass', () => {
  it('prevents negative credits and duplicate transfers', () => {
    const s = seed()
    s.pass.remaining = 1
    const a = { type: 'transfer' as const, friend: 'Diya', version: 1 }
    const sent = reduce(s, a)
    expect(sent.pass.remaining).toBe(0)
    expect(() => reduce(sent, a)).toThrow()
    expect(() => pay(sent, { ...curry(sent), method: 'FoodPass' })).toThrow()
  })
  it('blocks ineligible, paused and expired redemptions', () => {
    const s = seed(),
      c = curry(s)
    expect(quote(s, { ...c, item: 20, drop: undefined, method: 'FoodPass' }).passOK).toBe(false)
    const paused = reduce(s, { type: 'passToggle' })
    expect(quote(paused, c).passOK).toBe(false)
    const resumed = reduce(reduce(paused, { type: 'tick', seconds: 40 }), { type: 'passToggle' })
    expect(resumed.pass.expires).toBe(s.pass.expires + 40)
    s.pass.expires = 0
    expect(() => pay(s, { ...c, method: 'FoodPass' })).toThrow()
  })
  it('restores a cancelled credit exactly once', () => {
    const s = seed(),
      paid = pay(s, { ...curry(s), method: 'FoodPass' }),
      id = paid.orders[0].id
    expect(paid.pass.remaining).toBe(11)
    const cancelled = reduce(paid, { type: 'cancel', id })
    expect(cancelled.pass.remaining).toBe(12)
    expect(cancelled.orders[0].payment.refunded).toBe(true)
    expect(() => reduce(cancelled, { type: 'cancel', id })).toThrow()
  })
  it('guards repeated subscription purchases', () => {
    const action = { type: 'purchase' as const, plan: 2, version: 1 },
      purchased = reduce(seed(), action)
    expect(purchased.pass.remaining).toBe(30)
    expect(() => reduce(purchased, action)).toThrow()
  })
})
describe('Connected journey', () => {
  it('blocks expired bids and missing confirmations before any payment', () => {
    const s = reduce(seed(), { type: 'join', id: 0 }),
      c = forBid(s, s.bids[0])
    s.demands[0].confirmed = 3
    expect(() => pay(s, c)).toThrow(/confirmed/)
    s.demands[0].confirmed = 9
    s.now = s.bids[0].expires
    expect(() => pay(s, c)).toThrow(/expired/)
    expect(s.pass.remaining).toBe(12)
  })
  it('connects Reverse, home chef offer, group checkout, delivery, collection and reset', () => {
    let s = seed()
    const start = savings(s),
      id = matches(s, parse(prompts[0], s)).groups[0]
    s = reduce(s, { type: 'join', id })
    s = reduce(s, { type: 'role', role: 'Partner', path: '/bids/0' })
    s = reduce(s, { type: 'bid', demand: id, item: 120, price: 89, minimum: 10, portions: 30 })
    s = reduce(s, { type: 'role', role: 'Student', path: '/partner' })
    expect(s.returnPath).toBe('/bids/0')
    const cart = forBid(s, s.bids[0])
    expect(quote(s, cart).total).toBe(97)
    s = pay(s, { ...cart, method: 'FoodPass' })
    const order = s.orders[0].id
    expect(s.orders[0].payment.total).toBe(8)
    expect(s.pass.remaining).toBe(11)
    expect(s.drops[3].paid).toBe(true)
    expect(() => pay(s, cart)).toThrow()
    for (let i = 0; i < 3; i++) s = reduce(s, { type: 'advance', id: order })
    for (let i = 0; i < 2; i++) s = reduce(s, { type: 'tick', seconds: 20 })
    expect(s.orders[0].stage).toBe(5)
    expect(savings(s)).toBe(start)
    s = reduce(s, { type: 'advance', id: order })
    expect(savings(s)).toBe(start + 66)
    s = reduce(s, { type: 'review', id: order, rating: 5, review: 'Great' })
    expect(s.orders[0].rating).toBe(5)
    expect(reduce(s, { type: 'reset' })).toEqual(seed())
  })
})
it('totals several dishes from one kitchen and redeems one credit per portion', () => {
  const s = seed(),
    c = { ...curry(s), expires: undefined, limit: undefined, extras: [{ item: 122, quantity: 2 }] }
  expect(quote(s, c).total).toBe(109 + 85 * 2 + 8)
  expect(pay(s, { ...c, method: 'FoodPass' }).pass.remaining).toBe(9)
  expect(() => pay(s, { ...c, extras: [{ item: 0, quantity: 1 }] })).toThrow()
  expect(() => pay(s, { ...c, extras: [{ item: 120, quantity: 1 }] })).toThrow()
})
it('reviews a future weekly meal without an automatic recurring charge', async () => {
  const { nextOccurrence } = await import('../utils/commerce')
  const s = seed(),
    original = pay(s, { ...curry(s), repeat: 'Weekly' })
  const schedule = original.schedules[0]
  expect(schedule.repeat).toBe('Weekly')
  const next = nextOccurrence(schedule.time, schedule.repeat, s.now)
  expect(next - schedule.time).toBe(7 * 86400)
  expect(nextOccurrence(4 * 86400, 'Weekdays', 0)).toBe(7 * 86400)
  const paid = pay(original, {
    ...schedule,
    time: next,
    drop: undefined,
    scheduleId: schedule.id,
    limit: undefined,
    repeat: 'Once',
  })
  expect(paid.schedules[0].time).toBe(next)
  expect(paid.orders.length).toBe(s.orders.length + 2)
})
it('invalidates a previous offer when a kitchen edits it and propagates sold-out status', () => {
  let s = reduce(seed(), { type: 'join', id: 0 })
  const a = { type: 'bid' as const, demand: 0, item: 120, price: 87, minimum: 10, portions: 20 }
  s = reduce(s, a)
  const original = forBid(s, s.bids[0])
  s = reduce(s, { ...a, price: 88 })
  expect(() => pay(s, original)).toThrow()
  expect(quote(s, forBid(s, s.bids[0])).total).toBe(96)
  s = reduce(s, { type: 'available', id: 120 })
  expect(matches(s, parse(prompts[0], s)).offers.length).toBe(0)
})
