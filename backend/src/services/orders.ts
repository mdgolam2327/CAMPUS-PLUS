import { usedCapacity } from '../domain/capacity'
import { randomBytes } from 'node:crypto'
import type { Context } from './context'
import { next } from './context'
import { clearCart, notify, saveCart } from '../db/repository'
import { writeOrder } from '../db/seed'
import {
  allowed,
  found,
  itemById,
  lines,
  partner,
  portions,
  quote,
  requireThat,
  stages,
  rupees,
  type Order,
  type Cart,
  type Principal,
} from '../domain/shared'
import type { CommandOf } from '../domain/validate'
import type { Tx } from '../db/connection'
import { ledger } from './foodpass'

async function capacity(c: Context, cart: Cart, reserve: number) {
  const { s, tx } = c,
    k = s.shops[itemById(s.items, cart.item).kitchen]
  const demand = cart.bid === undefined ? undefined : s.bids.find((b) => b.id === cart.bid)?.demand
  const used = await usedCapacity(tx, k.id, cart.time, s.now, {
    owner: c.actor.id,
    group: cart.drop,
    demand,
  })
  requireThat(used + reserve <= k.capacity, 'Kitchen capacity reached.', 409, 'FULL')
}

async function verifySelection(c: Context, cart: Cart) {
  const { s, tx, actor } = c
  const meal = found(itemById(s.items, cart.item))
  for (const l of lines(cart))
    requireThat(
      found(itemById(s.items, l.item)).kitchen === meal.kitchen,
      'Use one kitchen per cart.',
    )
  allowed(cart.campus === s.student.campus)
  requireThat(
    portions(cart) <= 10 && new Set(lines(cart).map((x) => x.item)).size === lines(cart).length,
    'Invalid cart quantities.',
  )
  requireThat(cart.time <= s.now + 86400 * 366, 'Select an earlier slot.')
  if (cart.scheduleId !== undefined)
    requireThat(
      s.schedules.some((o) => o.id === cart.scheduleId && o.time < cart.time),
      'Invalid schedule.',
    )
  if (cart.repeat !== 'Once')
    requireThat(
      'chef' in s.shops[meal.kitchen] && cart.bid === undefined,
      'Only chef preorders can repeat.',
    )
  if (cart.drop !== undefined) {
    const d = found(s.drops.find((x) => x.id === cart.drop))
    requireThat(
      d.kitchen === meal.kitchen &&
        d.campus === cart.campus &&
        d.point === cart.point &&
        d.time === cart.time,
      'Incompatible CampusDrop.',
    )
  }
  if (cart.bid !== undefined) {
    const b = found(s.bids.find((x) => x.id === cart.bid)),
      d = found(s.demands.find((x) => x.id === b.demand))
    requireThat(b.expires > s.now && d.deadline > s.now, 'Offer expired.', 410, 'EXPIRED')
    requireThat(
      b.item === meal.id &&
        d.joined &&
        !d.ordered &&
        d.point === cart.point &&
        d.time === cart.time &&
        d.campus === cart.campus &&
        portions(cart) === 1,
      'Invalid demand selection.',
    )
    cart.service = 'CampusBid'
    cart.limit = d.maxPrice
  } else if (cart.service === 'Reverse' || cart.expires !== undefined) {
    const result = await tx.one<{ budget: number; expires: number }>(
      `select r.budget,o.expires from reverse_offer o join reverse_request r on r.id=o.request where r.owner=$1 and r.campus=$2 and o.item=$3 and o.expires=$4 order by o.id desc limit 1`,
      actor.id,
      cart.campus,
      meal.id,
      cart.expires ?? -1,
    )
    requireThat(result && result.expires > s.now, 'Offer expired. Search again.', 410, 'EXPIRED')
    cart.limit = rupees(result.budget)
    cart.service = 'Reverse'
  } else
    cart.service =
      cart.drop !== undefined
        ? 'CampusDrop'
        : 'chef' in s.shops[meal.kitchen]
          ? 'GharKaKhana'
          : 'Explore'
}
export async function cart(c: Context, a: CommandOf<'cart' | 'empty'>) {
  if (a.type === 'empty') return clearCart(c.tx, c.actor.id)
  const value = { ...a.cart, id: next(c) }
  await verifySelection(c, value)
  await saveCart(c.tx, value, c.actor.id)
}
export async function checkout(c: Context, a: CommandOf<'pay'>) {
  const { s, tx, actor } = c,
    owner = actor.id,
    cart = s.cart
  requireThat(
    cart && cart.id === a.id,
    'This cart has changed or was already paid.',
    409,
    'STALE_CART',
  )
  await verifySelection(c, cart)
  let reserve = portions(cart)
  if (cart.bid !== undefined) {
    const b = found(s.bids.find((x) => x.id === cart.bid)),
      d = found(s.demands.find((x) => x.id === b.demand))
    const count = found(
      await tx.one<{ n: number }>(
        `select (d.committed+count(m.id))::int n from demand d left join demand_member m on d.id=m.demand and m.bid=$1 and m.owner<>$2 where d.id=$3 group by d.id`,
        b.id,
        owner,
        d.id,
      ),
    )
    d.confirmed = count.n
    const groupSize = d.confirmed + 1
    const paid = await tx.one<{ n: number }>(
      'select count(*)::int as n from demand_member where bid=$1 and paid',
      b.id,
    )
    reserve = groupSize - (paid?.n ?? 0)
    requireThat(
      groupSize >= Math.max(d.min, b.minimum) && groupSize <= Math.min(d.max, b.portions),
      'Awaiting confirmed portions. No charge.',
      409,
      'THRESHOLD',
    )
  }
  const bill = quote(s, cart)
  requireThat(!bill.error, bill.error ?? 'Invalid quote.', 409, 'INVALID_QUOTE')
  requireThat(
    a.total === bill.total,
    'Price changed. Review the current quote.',
    409,
    'PRICE_CHANGED',
  )
  await capacity(c, cart, reserve)
  if (cart.drop !== undefined) {
    const g = found(s.drops.find((x) => x.id === cart.drop))
    requireThat(
      !g.paid && g.cutoff > s.now && (g.joined || g.count < g.capacity),
      'Drop full or closed.',
    )
    await tx.run(
      'insert into drop_member(group_id,owner,paid) values ($1,$2,true) on conflict(group_id,owner) do update set paid=true',
      g.id,
      owner,
    )
  }
  if (cart.bid !== undefined) {
    const bid = found(s.bids.find((b) => b.id === cart.bid))
    await tx.run('update bid set selected=true where id=$1', bid.id)
    await tx.run("update demand set status='SELECTED' where id=$1", bid.demand)
    await tx.run(
      'update demand_member set paid=true,bid=$1 where owner=$2 and demand=$3',
      bid.id,
      owner,
      bid.demand,
    )
  }
  const credits = bill.credit ? portions(cart) : 0
  const order: Order = {
    ...cart,
    quote: bill,
    payment: { method: cart.method, credits, total: bill.total, refunded: false },
    stage: 0,
    placed: s.now,
    updated: s.now,
  }
  await writeOrder(tx, s, order, owner)
  if (credits)
    await ledger(c, owner, -credits, 'Redeemed ' + credits + ' · #' + order.id, {
      order_id: order.id,
    })
  if (cart.repeat !== 'Once')
    await tx.put('schedule', { owner, order_id: order.id, slot: cart.time })
  if (cart.scheduleId !== undefined)
    await tx.run(
      'update schedule set slot=$1 where owner=$2 and order_id=$3',
      cart.time,
      owner,
      cart.scheduleId,
    )
  await clearCart(tx, owner)
  await notify(tx, owner, 'Order placed · awaiting kitchen confirmation', '/orders/' + order.id)
  return { order: order.id, kitchen: itemById(s.items, order.item).kitchen }
}
interface Handle {
  id: number
  owner: number
  stage: number
  kitchen: number
}
export async function issue(tx: Tx, id: number, now: number) {
  await tx.run(
    'insert into pickup_token(order_id,proof,expires,used) values($1,$2,$3,false) on conflict(order_id) do update set proof=excluded.proof,expires=excluded.expires where not pickup_token.used',
    id,
    randomBytes(24).toString('base64url'),
    now + 180,
  )
}
export async function move(tx: Tx, row: Handle, stage: number, now: number) {
  requireThat(
    row.stage < 6 && (stage === row.stage + 1 || (stage === 7 && row.stage < 2)),
    'Invalid order transition.',
  )
  await tx.run('update meal_order set stage=$1,updated=$2 where id=$3', stage, now, row.id)
  await tx.run('update batch set stage=$1 where order_id=$2', stage, row.id)
  if (stage === 5) await issue(tx, row.id, now)
  await notify(
    tx,
    row.owner,
    stage === 5
      ? 'Your meal arrived · pickup QR ready'
      : stage === 7
        ? 'Cancelled · simulated refund issued'
        : 'Order #' + row.id + ' · ' + stages[stage],
    '/orders/' + row.id,
  )
}
function owns(actor: Principal, row: Handle) {
  return actor.role === 'STUDENT'
    ? row.owner === actor.id
    : partner(actor) && row.kitchen === actor.kitchen
}
export async function lifecycle(
  c: Context,
  a: CommandOf<'advance' | 'collect' | 'cancel' | 'review' | 'refreshProof'>,
) {
  const { s, tx, actor } = c,
    row = found(
      await tx.one<Handle>(
        'select id,owner,stage,kitchen from meal_order where id=$1 for update',
        a.id,
      ),
    )
  allowed(owns(actor, row))
  const order = found(s.orders.find((o) => o.id === a.id))
  if (a.type === 'advance') {
    requireThat(row.stage === a.expected && row.stage < 5, 'Order already advanced.')
    if (row.stage < 3) allowed(partner(actor))
    else allowed(actor.role === 'STUDENT' && c.demo)
    await move(tx, row, row.stage + 1, s.now)
  } else if (a.type === 'cancel') {
    requireThat(row.stage < 2, 'Preparation already started.')
    await move(tx, row, 7, s.now)
    await tx.run('update payment set refunded=true where order_id=$1 and not refunded', row.id)
    if (order.payment.credits)
      await ledger(c, row.owner, order.payment.credits, 'Restored credits · #' + row.id, {
        order_id: row.id,
      })
    if (order.drop !== undefined)
      await tx.run('delete from drop_member where group_id=$1 and owner=$2', order.drop, row.owner)
    if (order.bid !== undefined) {
      await tx.run(
        'update demand_member set paid=false,bid=null where owner=$1 and bid=$2',
        row.owner,
        order.bid,
      )
      if (!(await tx.one('select id from demand_member where paid and bid=$1', order.bid))) {
        await tx.run('update bid set selected=false where id=$1', order.bid)
        await tx.run(
          "update demand set status=case when deadline>$1 then 'OPEN' else 'EXPIRED' end where id=(select demand from bid where id=$2)",
          s.now,
          order.bid,
        )
      }
    }
    await tx.run('delete from schedule where order_id=$1', row.id)
  } else {
    allowed(actor.role === 'STUDENT')
    if (a.type === 'review') {
      requireThat(order.stage === 6 && !order.rating, 'Review unavailable.')
      await tx.put('review', { order_id: row.id, stars: a.rating, comment: a.review })
    } else {
      requireThat(row.stage === 5, 'Order is not awaiting pickup.')
      if (a.type === 'refreshProof') {
        await issue(tx, row.id, s.now)
        return
      }
      requireThat(
        await tx.one(
          'update pickup_token set used=true where order_id=$1 and proof=$2 and expires>$3 and not used returning id',
          row.id,
          a.proof,
          s.now,
        ),
        'Code expired or invalid.',
        410,
        'PICKUP_EXPIRED',
      )
      await move(tx, row, 6, s.now)
    }
  }
}
