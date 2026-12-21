import type { Bid, CampusDrop, Cart, Demo, MenuItem, Quote, Slot } from '../types'
import { itemById, plans } from '../data/catalog'
export const money = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
// The fictional calendar starts on a Monday at noon.
export const demoDay = (s: number) => Math.floor((s + 43200) / 86400)
export function nextOccurrence(previous: number, repeat: string, now: number) {
  let next = previous
  do {
    next += 86400 * (repeat === 'Weekly' ? 7 : 1)
  } while (next <= now + 1800 || (repeat === 'Weekdays' && demoDay(next) % 7 > 4))
  return next
}
export const time = (s: number) =>
  (demoDay(s) > 0 ? 'Day ' + (demoDay(s) + 1) + ' · ' : '') +
  new Date((43200 + s) * 1000).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  })
export const countdown = (s: number) =>
  s <= 0
    ? 'Closed'
    : [...(s >= 3600 ? [Math.floor(s / 3600)] : []), Math.floor(s / 60) % 60, Math.floor(s) % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')
export const tiers = [
  [20, 5],
  [15, 8],
  [10, 12],
  [5, 20],
  [1, 30],
]
export const fee = (count: number) => tiers.find(([n]) => count >= n)?.[1] ?? 30
export function unlock(count: number) {
  const next = tiers.filter(([n]) => n > count).at(-1)
  return next
    ? `${next[0] - count} more to unlock ${money(next[1])} delivery`
    : 'Lowest delivery fee unlocked'
}
export const canJoin = (d: CampusDrop, now: number) =>
  !d.paid && d.cutoff > now && (d.joined || d.count < d.capacity)
export const compatible = (s: Demo, kitchen: number, l: Slot) =>
  s.drops.find(
    (d) =>
      d.kitchen === kitchen &&
      d.campus === l.campus &&
      d.point === l.point &&
      d.time === l.time &&
      canJoin(d, s.now),
  )
export const activePass = (s: Demo) => s.pass.pausedAt === undefined && s.pass.expires > s.now
export const eligible = (s: Demo, m: MenuItem) => s.shops[m.kitchen].pass && m.eligible
export const lines = (c: Cart) => [{ item: c.item, quantity: c.quantity }, ...(c.extras ?? [])]
export const portions = (c: Cart) => lines(c).reduce((n, row) => n + row.quantity, 0)
export const lineSummary = (s: Demo, c: Cart) =>
  lines(c)
    .map((l) => itemById(s.items, l.item).name + ' × ' + l.quantity)
    .join(' · ')
export function remaining(s: Demo, kitchen: number, at = s.now) {
  return (
    s.shops[kitchen].capacity -
    s.orders
      .filter(
        (o) =>
          !o.sample &&
          demoDay(o.time) === demoDay(at) &&
          o.stage !== 7 &&
          itemById(s.items, o.item).kitchen === kitchen,
      )
      .reduce((n, o) => n + portions(o), 0)
  )
}
export function forBid(s: Demo, b: Bid): Cart {
  const { campus, point, time, maxPrice } = s.demands.find((d) => d.id === b.demand)!
  const drop = compatible(s, itemById(s.items, b.item).kitchen, { campus, point, time })
  return {
    id: s.next,
    campus,
    point,
    time,
    drop: drop?.id,
    quantity: 1,
    item: b.item,
    bid: b.id,
    note: '',
    method: 'UPI',
    limit: maxPrice,
    service: 'CampusBid',
    repeat: 'Once',
  }
}
export function quote(s: Demo, c: Cart): Quote {
  const m = itemById(s.items, c.item),
    k = s.shops[m.kitchen],
    b = s.bids.find((x) => x.id === c.bid),
    d = s.demands.find((x) => x.id === b?.demand)
  const drop = compatible(s, m.kitchen, c)
  const shared = c.drop !== undefined && drop?.id === c.drop ? drop : undefined
  const count = shared ? shared.count + Number(!shared.joined) : 0
  const selections = lines(c).map((line) => ({ ...line, meal: itemById(s.items, line.item) }))
  const charge = fee(count),
    q = portions(c),
    subtotal = selections.reduce((sum, l) => sum + l.meal.original * l.quantity, 0),
    food = b ? b.price * q : selections.reduce((sum, l) => sum + l.meal.price * l.quantity, 0)
  const passOK =
    activePass(s) && selections.every((l) => eligible(s, l.meal)) && s.pass.remaining >= q
  const credit = c.method === 'FoodPass' && passOK ? food : 0,
    total = food + charge - credit
  let error: string | undefined
  if (
    selections.some((l) => l.meal.kitchen !== k.id) ||
    new Set(selections.map((l) => l.item)).size !== selections.length
  )
    error = 'Use one kitchen and one line per dish.'
  else if (selections.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1) || q > 10)
    error = 'Choose 1 to 10 portions.'
  else if (selections.some((l) => !l.meal.available) || remaining(s, k.id, c.time) < q)
    error = 'This kitchen has insufficient portions. Try another meal.'
  else if (c.campus !== s.student.campus || c.time < s.now + k.prep * 60)
    error = 'Choose a later pickup at your current campus.'
  else if (c.expires !== undefined && c.expires <= s.now)
    error = 'This offer has expired. Search again.'
  else if (c.drop !== undefined && !shared)
    error = 'This drop is full, closed or incompatible. Choose another slot.'
  else if (c.bid !== undefined) {
    if (!b || !d || b.expires <= s.now || d.deadline <= s.now)
      error = 'Offer expired. Choose a live request.'
    else if (
      d.ordered ||
      !d.joined ||
      b.item !== m.id ||
      c.time !== d.time ||
      c.point !== d.point ||
      d.campus !== c.campus ||
      q !== 1
    )
      error = 'Join this request first. One portion per student.'
    else if (Math.min(d.count, d.confirmed + 1) < Math.max(d.min, b.minimum))
      error = 'Waiting for more confirmed students. No payment taken.'
    else if (
      b.portions < Math.max(d.min, b.minimum) ||
      b.portions < d.confirmed + 1 ||
      remaining(s, k.id) < d.confirmed + 1
    )
      error = 'Insufficient offer capacity.'
    else if (food + charge > d.maxPrice) error = 'This offer exceeds the group budget.'
  }
  if (!error && c.method === 'FoodPass' && !passOK)
    error = 'Insufficient active credits or ineligible meal.'
  if (!error && c.limit !== undefined && total > c.limit)
    error = `Over your ${money(c.limit)} limit. Change your selection.`
  const plan = plans[s.pass.plan]
  return {
    subtotal,
    fee: charge,
    discount: subtotal - food,
    credit,
    total,
    count,
    passOK,
    saved: Math.round(subtotal + 30 - total - (credit ? (plan.price / plan.meals) * q : 0)),
    error,
  }
}
export const savings = (s: Demo) =>
  s.orders
    .filter((o) => o.stage === 6 && s.now - o.placed < 30 * 86400)
    .reduce((sum, o) => sum + o.quote.saved, 0)
export function slots(s: Demo, kitchen: number, point = s.student.point) {
  const first = Math.ceil((s.now + s.shops[kitchen].prep * 60 + 300) / 900) * 900
  return [
    ...new Set([
      ...s.drops
        .filter(
          (d) =>
            d.kitchen === kitchen &&
            d.point === point &&
            d.campus === s.student.campus &&
            canJoin(d, s.now),
        )
        .map((d) => d.time),
      ...Array.from({ length: 6 }, (_, i) => first + i * 900),
      23400,
      27000,
    ]),
  ]
    .filter((t) => t >= first - 300)
    .sort((a, b) => a - b)
}
