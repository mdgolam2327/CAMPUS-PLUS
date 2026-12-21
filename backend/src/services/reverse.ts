import { usedCapacity } from '../domain/capacity'
import {
  cents,
  contains,
  eligible,
  itemById,
  matches,
  parse,
  quote,
  requireThat,
  rupees,
  type ReverseRequest,
} from '../domain/shared'
import type { Context } from './context'
import { searchInput } from '../domain/validate'
export async function discover(c: Context, input: unknown, source = '') {
  const request = searchInput.parse(input),
    { tx, s, actor } = c
  let r: ReverseRequest
  requireThat(request.campus === undefined || request.campus === s.student.campus, 'Wrong campus.')
  if ('prompt' in request) {
    source = request.prompt
    r = parse(source, s)
    searchInput.parse(r)
  } else {
    delete request.campus
    r = request
  }
  const result = matches(s, r)
  const offers = []
  for (const cart of result.offers) {
    const m = itemById(s.items, cart.item),
      k = s.shops[m.kitchen],
      bill = quote(s, cart)
    const spare =
      k.capacity -
      (await usedCapacity(tx, k.id, cart.time, s.now, { owner: actor.id, group: cart.drop }))
    if (bill.error || bill.total > r.budget || spare < r.quantity) continue
    const score =
      Number(contains(m.name, r.food)) * 100 +
      Number(cart.drop !== undefined) * 5 +
      Number(eligible(s, m)) * 3 +
      k.rating * 2 -
      k.prep / 5 +
      Math.min(spare, 50) / 20 -
      (50 * bill.total) / r.budget
    offers.push({ cart, score, bill })
  }
  offers.sort((a, b) => b.score - a.score || a.cart.item - b.cart.item)
  const { budget, ...criteria } = r
  const id = await tx.put('reverse_request', {
    owner: actor.id,
    campus: s.student.campus,
    prompt: source,
    criteria: JSON.stringify(criteria),
    budget: cents(budget),
    created: s.now,
  })
  for (const { cart, bill } of offers)
    await tx.put('reverse_offer', {
      request: id,
      item: cart.item,
      total: cents(bill.total),
      expires: cart.expires,
    })
  return {
    source: 'simulation',
    request: r,
    offers: offers.map((o) => o.cart),
    groups: result.groups,
    prices: offers.map(({ bill, cart }) => ({ item: cart.item, total: rupees(cents(bill.total)) })),
  }
}
