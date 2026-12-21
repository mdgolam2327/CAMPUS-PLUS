import type { CampusDrop, Order } from '../domain/shared'
import { usedCapacity } from '../domain/capacity'
import {
  allowed,
  cents,
  compatible,
  fee,
  found,
  partner,
  requireThat,
  canJoin,
  cuisines,
  itemById,
} from '../domain/shared'
import { pointId } from '../db/seed'
import { clearCart } from '../db/repository'
import type { Context } from './context'
import { next } from './context'
import type { CommandOf } from '../domain/validate'
export function deliveryDetails(d: CampusDrop, orders: Order[], now: number) {
  const confirmed = orders.find((order) => order.drop === d.id && order.stage !== 7)
  const current = fee(d.count)
  return {
    ...d,
    remainingCapacity: d.capacity - d.count,
    currentFeePaise: cents(current),
    estimatedSavingsPaise: cents(fee(0) - current),
    joiningFeePaise: canJoin(d, now) ? cents(fee(d.count + Number(!d.joined))) : undefined,
    finalFeePaise: confirmed ? cents(confirmed.quote.fee) : undefined,
  }
}

export async function preferences(
  c: Context,
  a: CommandOf<'profile' | 'follow' | 'favorite' | 'read' | 'removeSchedule'>,
) {
  const {
    tx,
    s,
    actor: { id },
  } = c
  if (a.type === 'profile') {
    const u = a.student
    requireThat(
      u.name === s.student.name &&
        u.cuisines.every((x) => cuisines.includes(x)) &&
        new Set(u.cuisines).size === u.cuisines.length,
      'Invalid preferences.',
    )
    if (u.campus !== s.student.campus) await clearCart(tx, id)
    await tx.run(
      'update student set campus=$1,point=$2,residence=$3,diet=$4,budget=$5,language=$6 where owner=$7',
      u.campus,
      pointId(u.campus, u.point),
      u.residence,
      u.diet,
      cents(u.budget),
      u.language,
      id,
    )
    await tx.run('delete from preference where owner=$1', id)
    for (const cuisine of u.cuisines) await tx.put('preference', { owner: id, cuisine })
  } else if (a.type === 'read')
    await tx.run('update notification set seen=true where owner=$1 and (id=$2 or $2=-1)', id, a.id)
  else if (a.type === 'removeSchedule')
    await tx.run('delete from schedule where owner=$1 and order_id=$2', id, a.id)
  else if (a.type === 'follow') {
    allowed('chef' in found(s.shops[a.id]))
    if (s.following.includes(a.id))
      await tx.run('delete from follower where owner=$1 and kitchen=$2', id, a.id)
    else await tx.put('follower', { owner: id, kitchen: a.id })
  } else {
    found(itemById(s.items, a.id))
    if (s.favorites.includes(a.id))
      await tx.run('delete from favorite where owner=$1 and item=$2', id, a.id)
    else await tx.put('favorite', { owner: id, item: a.id })
  }
}
export async function menu(
  c: Context,
  a: CommandOf<'available' | 'participate' | 'cost' | 'capacity'>,
) {
  const { tx, s, actor } = c
  allowed(partner(actor))
  const k = found(s.shops[s.partner])
  if (a.type === 'available') {
    const m = found(itemById(s.items, a.id))
    allowed(m.kitchen === actor.kitchen)
    await tx.run(
      'update menu_item set available=not available where id=$1 and kitchen=$2',
      a.id,
      k.id,
    )
    if (!m.available)
      await tx.run(
        'insert into notification(owner,message,destination,seen) select owner,$1,$2,false from follower where kitchen=$3',
        k.name + ' is accepting orders for ' + m.name,
        '/kitchen/' + k.id,
        k.id,
      )
  } else if (a.type === 'participate')
    await tx.run('update kitchen set pass=not pass where id=$1', k.id)
  else if (a.type === 'cost')
    await tx.run('update kitchen set cost=$1 where id=$2', cents(a.value), k.id)
  else {
    const peak = await tx.one<{ n: number }>(
      'select sum(i.quantity)::int n from order_item i join meal_order o on o.id=i.order_id where not o.sample and o.kitchen=$1 and o.stage<>7 group by floor((o.slot+43200)/86400.0) order by n desc limit 1',
      k.id,
    )
    requireThat(
      a.value >= Math.max(peak?.n ?? 0, await usedCapacity(tx, k.id, s.now, s.now)),
      'Capacity below existing orders.',
    )
    await tx.run('update kitchen set capacity=$1 where id=$2', a.value, k.id)
  }
}
export async function drop(c: Context, a: CommandOf<'drop'>) {
  const { tx, actor, s } = c,
    d = found(s.drops.find((g) => g.id === a.id))
  allowed(s.student.campus === d.campus)
  requireThat(d.joined !== a.join && canJoin(d, s.now), 'Already joined, full or closed.')
  if (a.join) {
    requireThat(
      d.time >= s.now + s.shops[d.kitchen].prep * 60 &&
        s.items.some((i) => i.kitchen === d.kitchen && i.available),
      'Kitchen unavailable.',
    )
    const k = s.shops[d.kitchen]
    const used = await usedCapacity(tx, k.id, d.time, s.now)
    requireThat(used < k.capacity, 'No preparation capacity.')
    await tx.put('drop_member', { owner: actor.id, group_id: d.id, paid: false })
  } else {
    await tx.run(
      'delete from drop_member where owner=$1 and group_id=$2 and not paid',
      actor.id,
      d.id,
    )
    if (s.cart?.drop === a.id) await clearCart(tx, actor.id)
  }
  const current = fee(d.count + Number(a.join) * 2 - 1)
  if (current < fee(d.count))
    await tx.run(
      'insert into notification(owner,message,destination,seen) select owner,$1,$2,false from drop_member where group_id=$3 and not paid',
      'Delivery decreased to ₹' + current,
      '/drops/' + d.id,
      d.id,
    )
}
export async function demand(
  c: Context,
  a: CommandOf<'request' | 'join' | 'peers' | 'confirmBid' | 'cancelDemand'>,
) {
  const {
    tx,
    s,
    actor: { id },
  } = c
  if (a.type === 'request') {
    const v = a.data,
      campus = s.student.campus,
      demand = next(c)
    requireThat(
      v.min <= v.max && v.time >= s.now + 1800 && v.time < s.now + 86400,
      'Invalid group size or pickup.',
    )
    await tx.put('demand', {
      id: demand,
      creator: id,
      campus,
      point: pointId(campus, v.point),
      slot: v.time,
      deadline: v.time - 1500,
      food: v.food,
      cuisine: v.cuisine,
      min_count: v.min,
      max_count: v.max,
      max_price: cents(v.maxPrice),
      peers: 0,
      committed: 0,
      status: 'OPEN',
    })
    await tx.put('demand_member', { owner: id, demand, paid: false })
    return
  }
  const offer = a.type === 'confirmBid' ? found(s.bids.find((x) => x.id === a.id)) : undefined
  const d = found(s.demands.find((x) => x.id === (offer?.demand ?? a.id)))
  allowed(d.campus === s.student.campus)
  requireThat(!d.ordered && d.deadline > s.now, 'Request closed.', 410, 'CLOSED')
  if (a.type === 'cancelDemand') {
    const row = found(
      await tx.one<{ creator: number; status: string }>(
        'select creator,status from demand where id=$1',
        d.id,
      ),
    )
    allowed(row.creator === id)
    requireThat(row.status === 'OPEN', 'Request already finalized.')
    await tx.run("update demand set status='CANCELLED' where id=$1", d.id)
    await tx.run('update bid set active=false where demand=$1', d.id)
  } else if (a.type === 'join') {
    requireThat(
      d.joined !== a.join && (!a.join || d.count < d.max),
      'Duplicate participation or group full.',
    )
    if (a.join) await tx.put('demand_member', { owner: id, demand: d.id, paid: false })
    else {
      const commitment = await tx.one(
        'select m.id from demand_member m join bid b on m.bid=b.id where b.selected and m.demand=$1 and m.owner=$2',
        d.id,
        id,
      )
      requireThat(!commitment, 'This confirmation is already part of a finalized group.')
      await tx.run('delete from demand_member where demand=$1 and owner=$2', d.id, id)
      if (s.bids.some((b) => b.id === s.cart?.bid && b.demand === d.id)) await clearCart(tx, id)
    }
  } else if (a.type === 'peers') {
    allowed(c.demo && d.joined)
    const extra = Math.max(0, d.min - d.count)
    await tx.run('update demand set peers=peers+$1,committed=peers+$1 where id=$2', extra, d.id)
  } else if (offer) {
    requireThat(
      d.joined && offer.expires > s.now && itemById(s.items, offer.item).available,
      'Join a live offer first.',
    )
    const counts = found(
      await tx.one<{ confirmed: number; paid: number }>(
        `select (d.committed+count(m.id) filter (where m.owner<>$1))::int confirmed,
 (count(m.id) filter (where m.paid))::int paid from bid b join demand d on d.id=b.demand
 left join demand_member m on m.bid=b.id where b.id=$2 group by b.id,d.id`,
        id,
        offer.id,
      ),
    )
    const k = s.shops[itemById(s.items, offer.item).kitchen]
    const required = counts.confirmed + 1
    const used = await usedCapacity(tx, k.id, d.time, s.now, { owner: id, demand: d.id })
    requireThat(
      required <= Math.min(d.max, offer.portions) && used + required - counts.paid <= k.capacity,
      'Offer capacity reached.',
      409,
      'FULL',
    )
    await tx.run(
      'update demand_member set bid=$1 where demand=$2 and owner=$3 and not paid',
      offer.id,
      d.id,
      id,
    )
  }
}
export async function bids(c: Context, a: CommandOf<'bid' | 'withdraw'>) {
  const { tx, s, actor } = c
  allowed(partner(actor))
  const k = found(s.shops[s.partner])
  if (a.type === 'withdraw') {
    const b = found(s.bids.find((x) => x.id === a.id))
    allowed(itemById(s.items, b.item).kitchen === k.id)
    requireThat(
      await tx.one('update bid set active=false where id=$1 and not selected returning id', a.id),
      'Offer locked.',
    )
    return
  }
  const m = found(itemById(s.items, a.item)),
    d = found(s.demands.find((x) => x.id === a.demand))
  allowed(m.kitchen === actor.kitchen)
  const g = compatible(s, k.id, d),
    delivery = g ? fee(g.count + 1) : 30
  requireThat(
    m.available && d.deadline > s.now && d.time >= s.now + k.prep * 60,
    'Request expired or kitchen unavailable.',
  )
  requireThat(
    a.price + delivery <= d.maxPrice &&
      a.price <= m.original &&
      a.portions >= Math.max(d.min, a.minimum) &&
      a.portions <= k.capacity - (await usedCapacity(tx, k.id, d.time, s.now)) &&
      a.minimum <= d.max,
    'Insufficient portions or offer over budget.',
  )
  requireThat(
    !(await tx.one('select id from bid where demand=$1 and selected', d.id)),
    'Offer already selected.',
  )
  await tx.run('update bid set active=false where kitchen=$1 and demand=$2', k.id, d.id)
  await tx.put('bid', {
    id: next(c),
    kitchen: k.id,
    item: m.id,
    demand: d.id,
    price: cents(a.price),
    minimum: a.minimum,
    portions: a.portions,
    expires: Math.min(d.deadline, s.now + 1200),
    active: true,
    selected: false,
  })
  await tx.run(
    'insert into notification(owner,message,destination,seen) select owner,$1,$2,false from demand_member where demand=$3',
    k.name + ' submitted an offer for ' + d.food,
    '/bids/' + d.id,
    d.id,
  )
}
