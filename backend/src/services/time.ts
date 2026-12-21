import type { Tx, Clock } from '../db/connection'
import { issue, move } from './orders'
export async function advanceTime(tx: Tx, clock: Clock, seconds: number) {
  const old = clock.elapsed,
    now = old + seconds
  let changed = false
  if (old < 600 && now >= 600) {
    await tx.run(`with increased as (
 update drop_group g set peers=peers+2 where id%20=0 and peers+2+(select count(*) from drop_member m where m.group_id=g.id)<=capacity returning campus,id
 ) insert into notification(owner,message,destination,seen) select s.owner,'Two more students joined Biryani House. Check the new delivery fee.','/drops/'||g.id,false from increased g join student s using(campus)`)
    changed = true
  }
  for (const r of await tx.all<{
    id: number
    owner: number
    stage: number
    kitchen: number
    updated: number
  }>(
    'select id,owner,stage,kitchen,updated from meal_order where stage in (3,4) and updated+20<=$1',
    now,
  )) {
    await move(tx, r, r.stage + 1, now)
    changed = true
  }
  for (const row of await tx.all<{ order_id: number }>(
    'select order_id from pickup_token where not used and expires<=$1',
    now,
  )) {
    await issue(tx, row.order_id, now)
    changed = true
  }
  if (
    await tx.one(
      "update demand set status='EXPIRED' where status='OPEN' and deadline<=$1 returning id",
      now,
    )
  ) {
    await tx.run(
      `insert into notification(owner,message,destination,seen) select m.owner,d.food||' closed without your order. No charge.','/bids/'||d.id,false from demand d join demand_member m on m.demand=d.id where not m.paid and d.deadline>$1 and d.deadline<=$2`,
      old,
      now,
    )
    changed = true
  }
  if (
    await tx.one(
      `insert into notification(owner,message,destination,seen) select owner,'Your FoodPass expires in 5 days.','/pass',false from subscription where paused is null and expires-432000>$1 and expires-432000<=$2 returning id`,
      old,
      now,
    )
  )
    changed = true
  clock.elapsed = now
  if (changed) clock.rev++
  await tx.run('update runtime set elapsed=$1,rev=$2 where id=1', now, clock.rev)
  return changed
}
