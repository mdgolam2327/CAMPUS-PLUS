import type { Tx } from '../db/connection'
import { demoDay } from './shared'

// Count actual portions, live unpaid holds and committed peers on winning bids.
// A hold moving into checkout is excluded once, then replaced by the paid order.
export async function usedCapacity(
  tx: Tx,
  kitchen: number,
  time: number,
  now: number,
  exclude?: { owner: number; group?: number; demand?: number },
) {
  const day = demoDay(time)
  const row = await tx.one<{ n: number }>(
    `select (
 (select coalesce(sum(i.quantity),0) from meal_order o join order_item i on i.order_id=o.id
 where not o.sample and o.stage<>7 and o.kitchen=$1 and floor((o.slot+43200)/86400.0)=$2)
 + (select count(*) from drop_member m join drop_group g on g.id=m.group_id
 where not m.paid and g.kitchen=$1 and g.cutoff>$3 and floor((g.slot+43200)/86400.0)=$2
 and not (m.owner=$4 and g.id=$5))
 + (select coalesce(sum(d.committed),0) from demand d join bid b on b.demand=d.id
 where b.selected and b.kitchen=$1 and floor((d.slot+43200)/86400.0)=$2 and d.id<>$6)
 + (select count(*) from demand_member m join bid b on b.id=m.bid join demand d on d.id=m.demand
 where b.selected and b.kitchen=$1 and not m.paid and b.expires>$3 and d.id<>$6 and floor((d.slot+43200)/86400.0)=$2)
 )::int n`,
    kitchen,
    day,
    now,
    exclude?.owner ?? -1,
    exclude?.group ?? -1,
    exclude?.demand ?? -1,
  )
  return row?.n ?? 0
}
