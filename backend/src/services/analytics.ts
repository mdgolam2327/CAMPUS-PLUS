import { filters } from '../domain/validate'
import type { View } from '../db/repository'
import { demoDay, itemById } from '../domain/shared'
import { assumptions } from '../domain/assumptions'
export function analytics(s: View, query: unknown) {
  const f = filters.parse(query),
    campus = (x: number) => f.campus === undefined || x === f.campus
  const selected = s.orders.filter(
    (o) =>
      campus(o.campus) &&
      (f.period === 'today'
        ? demoDay(o.placed) === demoDay(s.now)
        : s.now - o.placed < (f.period === 'week' ? 7 : 30) * 86400) &&
      (!f.service ||
        o.service === f.service ||
        (f.service === 'CampusDrop' && o.drop !== undefined) ||
        (f.service === 'FoodPass' && o.method === 'FoodPass') ||
        (f.service === 'GharKaKhana' && itemById(s.items, o.item).kitchen >= 12)),
  )
  const all = selected.filter((o) => o.stage !== 7),
    n = all.length || 1,
    completed = all.filter((o) => o.stage === 6)
  const cuisines: Record<string, number> = {},
    demands = s.demands.filter((d) => campus(d.campus))
  let cost = 0,
    contribution = 0
  for (const o of all) {
    const name = s.shops[itemById(s.items, o.item).kitchen].cuisine
    cuisines[name] = (cuisines[name] ?? 0) + 1
    const expense = o.quote.count
      ? assumptions.sharedTripPaise / o.quote.count
      : assumptions.soloTripPaise
    cost += expense
    contribution +=
      ((o.quote.subtotal - o.quote.discount) * assumptions.commissionBps) / 100 +
      o.quote.fee * 100 -
      expense
  }
  const active = new Set(all.map((o) => (o as typeof o & { buyer: number }).buyer)).size
  const subscriptions = s.adoption?.filter(campus).length ?? 0
  return {
    source: 'demo',
    totalOrders: all.length,
    activeStudents: active,
    averagePaidPaise: Math.round(all.reduce((a, o) => a + o.payment.total * 100, 0) / n),
    averageSavedPaise: Math.round(
      completed.reduce((a, o) => a + o.quote.saved * 100, 0) / (completed.length || 1),
    ),
    subscriptions,
    subscriptionAdoption: subscriptions / (s.studentCampuses?.filter(campus).length || 1),
    dropParticipation: all.filter((o) => o.drop !== undefined).length / n,
    bidConversion:
      demands.filter(
        (d) =>
          d.confirmed >= d.min &&
          s.orders.some(
            (o) => o.stage !== 7 && s.bids.some((b) => b.demand === d.id && o.bid === b.id),
          ),
      ).length / (demands.length || 1),
    acceptanceRate: all.filter((o) => o.stage > 0).length / (selected.length || 1),
    completionRate: completed.length / (selected.length || 1),
    cuisines,
    openGroups: s.drops.filter((d) => campus(d.campus) && d.cutoff > s.now && d.count < d.capacity)
      .length,
    projection: {
      label: 'Illustrative projections based on demo assumptions.',
      assumptions,
      deliveryPaise: Math.round(cost / n),
      contributionPaise: Math.round(contribution / n),
    },
  }
}
