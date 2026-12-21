import { cuisines, points } from '../../data/catalog'
import type { Cart, Demo, ReverseRequest } from '../../types'
import { compatible, quote } from '../../utils/commerce'
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
export function parse(prompt: string, s: Demo): ReverseRequest {
  const text = prompt.toLowerCase()
  const cuisine =
    cuisines
      .slice()
      .sort((a, b) => b.length - a.length)
      .find((x) => text.includes(x.toLowerCase())) ?? ''
  const point = points.find((p) => text.includes(p.toLowerCase())) ?? s.student.point
  const budget = Number(
    text.match(/(?:under|below|within|max|₹|rs\.?)\s*₹?\s*(\d+)/)?.[1] ??
      text.match(/(\d+)\s*(?:rupee|rupay|taka|rs)/)?.[1] ??
      s.student.budget,
  )
  const quantity = Number(
    text.match(
      /\b(\d+)\s*(?:portions?|plates?|servings?|x\b|(?=chicken|veg|biryani|homemade))/,
    )?.[1] ??
      text.match(/for (\d+) (?:people|students)/)?.[1] ??
      1,
  )
  const at = text.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/)
  const time = at
    ? ((Number(at[1]) % 12) + (at[3] === 'am' ? 12 : 0)) * 3600 + Number(at[2] ?? 0) * 60
    : Math.max(text.includes('biryani') ? 4500 : 3600, Math.ceil((s.now + 1800) / 900) * 900)
  const food = normalize(
    text
      .replace(cuisine.toLowerCase(), '')
      .replace(point.toLowerCase(), '')
      .replace(at?.[0] ?? '#', '')
      .replace(
        /\b(i|some|a|my|want|please|ke|andar|homemade|home cooked|home|made|at|college|the|gate|by|under|below|within|max|rs|rupees?|rupaye|takar?|mujhe|chahiye|ami|moddhe|chai|plates?|of|portions?|servings?|students|people|for|x|non[ -]?veg|veg|vegetarian|today|food|meals? under)\b|\d+/g,
        '',
      ),
  )
  return {
    food: food.replace(/\b\w/g, (x) => x.toUpperCase()),
    cuisine,
    point,
    budget,
    time,
    quantity,
    home: /home/.test(text),
    diet: /non[ -]?veg/.test(text) ? 'Non-veg' : /\bveg/.test(text) ? 'Vegetarian' : s.student.diet,
  }
}
export interface Matches {
  offers: Cart[]
  groups: number[]
}
export const contains = (name: string, food: string) =>
  normalize(food)
    .split(' ')
    .every((word) => normalize(name).includes(word))
export function matches(s: Demo, r: ReverseRequest): Matches {
  const slot = { point: r.point, time: r.time, campus: s.student.campus }
  const groups = s.demands
    .filter(
      (d) =>
        r.quantity === 1 &&
        d.campus === slot.campus &&
        d.point === r.point &&
        d.time <= r.time &&
        d.time > s.now &&
        d.deadline > s.now &&
        !d.ordered &&
        contains(d.food, r.food) &&
        (!r.cuisine || d.cuisine === r.cuisine) &&
        d.maxPrice * r.quantity <= r.budget,
    )
    .map((d) => d.id)
  const offers: Cart[] = []
  for (const m of s.items) {
    const k = s.shops[m.kitchen]
    if (
      (r.home && !('chef' in k)) ||
      !contains(m.name + ' ' + k.name, r.food) ||
      (r.cuisine && k.cuisine !== r.cuisine) ||
      (r.diet === 'Vegetarian' && !m.veg) ||
      (r.diet === 'Non-veg' && m.veg)
    )
      continue
    const drop = compatible(s, k.id, slot)
    const cart: Cart = {
      ...slot,
      id: 0,
      drop: drop?.id,
      quantity: r.quantity,
      item: m.id,
      limit: r.budget,
      method: 'UPI',
      note: '',
      repeat: 'Once',
      service: 'Reverse',
      expires: s.now + 900,
    }
    if (!quote(s, cart).error) offers.push(cart)
  }
  return { groups, offers: offers.sort((a, b) => quote(s, a).total - quote(s, b).total) }
}
