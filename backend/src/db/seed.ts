import { randomUUID } from 'node:crypto'
import {
  campuses,
  plans,
  points,
  seed,
  cents,
  requireThat,
  demoAllowed,
  lines,
  itemById,
} from '../domain/shared'
import type { Demo, Order } from '../domain/shared'
import { tables } from './tables'
import { clock, type Database, type Tx } from './connection'
export const pointId = (campus: number, point: string) =>
  campus * points.length + points.findIndex((p) => p === point)
export const pickup = (id: number) => points[id % points.length]
export async function writeOrder(tx: Tx, s: Demo, o: Order, owner: number) {
  const m = itemById(s.items, o.item),
    b = o.quote
  await tx.put('meal_order', {
    id: o.id,
    owner,
    kitchen: m.kitchen,
    campus: o.campus,
    point: pointId(o.campus, o.point),
    slot: o.time,
    note: o.note,
    frequency: o.repeat,
    service: o.service,
    drop_id: o.drop,
    bid_id: o.bid,
    stage: o.stage,
    placed: o.placed,
    updated: o.updated,
    sample: !!o.sample,
    subtotal: cents(b.subtotal),
    discount: cents(b.discount),
    fee: cents(b.fee),
    credit: cents(b.credit),
    savings: cents(b.saved),
    participants: b.count,
    pass_ok: b.passOK,
  })
  for (const l of lines(o))
    await tx.put('order_item', {
      order_id: o.id,
      ...l,
      unit_price: cents(
        o.bid !== undefined ? b.subtotal - b.discount : itemById(s.items, l.item).price,
      ),
    })
  await tx.put('payment', {
    order_id: o.id,
    method: o.method,
    total: cents(o.payment.total),
    credits: o.payment.credits,
    refunded: false,
  })
  await tx.put('batch', { order_id: o.id, group_id: o.drop, stage: o.stage })
}
export async function fixtures(tx: Tx, reset: boolean, enabled: boolean) {
  requireThat(demoAllowed(enabled), 'Demo management is disabled.', 403)
  const existing = await tx.one('select id from runtime for update')
  if (existing) {
    await clock(tx, true)
    if (!reset) return
    requireThat(
      !(await tx.one('select id from account where demo=false limit 1')),
      'Refusing to alter non-demo accounts.',
    )
    // Restrict deletes to the marked fixture schema and enumerated application tables.
    for (const table of [...tables].reverse()) await tx.run('delete from ' + table)
  } else {
    for (const table of tables)
      requireThat(
        !(await tx.one('select 1 from ' + table + ' limit 1')),
        'Cannot initialize a nonempty database.',
      )
  }
  const s = seed()
  await tx.put('runtime', {
    id: 1,
    marker: 'CAMPUS_PLUS_FIXTURES_V1',
    generation: randomUUID(),
    elapsed: 0,
    rev: 0,
    next_id: s.next,
  })
  for (const { id, college, name } of campuses) {
    await tx.put('campus', { id, college, name })
    for (const label of points)
      await tx.put('pickup_point', { id: pointId(id, label), campus: id, name: label })
  }
  const categories = [...new Set(s.shops.map((k) => k.cuisine))]
  for (const [id, name] of categories.entries()) await tx.put('category', { id, name })
  for (const k of s.shops) {
    const { id, name, cuisine, capacity, prep, pass, rating } = k
    await tx.put('kitchen', {
      id,
      name,
      cuisine,
      capacity,
      prep,
      pass,
      rating,
      cost: cents(s.cost),
    })
    if ('chef' in k)
      await tx.put('home_chef', {
        id,
        kitchen: id,
        chef: k.chef,
        city: k.city,
        portrait: k.portrait,
        story: k.story,
        reviews: JSON.stringify(k.reviews),
      })
    await tx.put('account', {
      id: 100 + id,
      handle: 'kitchen-' + id,
      role: 'chef' in k ? 'HOME_CHEF' : 'RESTAURANT',
      kitchen: id,
      demo: true,
    })
  }
  for (const m of s.items)
    await tx.put('menu_item', {
      ...m,
      category: categories.indexOf(s.shops[m.kitchen].cuisine),
      price: cents(m.price),
      original: cents(m.original),
    })
  for (const [id, p] of plans.entries())
    await tx.put('plan', { id, ...p, price: cents(p.price), active: true })
  await tx.put('account', { id: 9, handle: 'operations', role: 'ADMIN', demo: true })
  for (const [i, name] of [s.student.name, 'Diya', 'Kabir'].entries()) {
    const id = i + 1
    await tx.put('account', {
      id,
      handle: ['aarav', 'diya', 'kabir'][i],
      role: 'STUDENT',
      demo: true,
    })
    const { campus, residence, diet, budget, language } = s.student
    await tx.put('student', {
      id,
      owner: id,
      name,
      campus,
      point: 0,
      residence,
      diet,
      budget: cents(budget),
      language,
    })
    for (const cuisine of s.student.cuisines) await tx.put('preference', { owner: id, cuisine })
    const balance = i ? 0 : s.pass.remaining
    await tx.put('subscription', {
      id,
      owner: id,
      plan: 1,
      balance,
      expires: s.pass.expires,
      version: 1,
    })
    if (!i) {
      await tx.put('ledger', {
        owner: id,
        delta: 20,
        balance: 20,
        reason: 'Student Pass · opening balance',
        created: -864000,
        purchase_price: cents(plans[1].price),
      })
      for (const [j, reason] of s.pass.history.entries())
        await tx.put('ledger', {
          owner: id,
          delta: -4,
          balance: 16 - j * 4,
          reason,
          created: -720000 + j * 86400,
        })
    }
  }
  for (const d of s.drops)
    await tx.put('drop_group', {
      id: d.id,
      campus: d.campus,
      point: pointId(d.campus, d.point),
      kitchen: d.kitchen,
      slot: d.time,
      cutoff: d.cutoff,
      capacity: d.capacity,
      peers: d.count,
    })
  for (const d of s.demands)
    await tx.put('demand', {
      id: d.id,
      food: d.food,
      cuisine: d.cuisine,
      max_price: cents(d.maxPrice),
      min_count: d.min,
      max_count: d.max,
      campus: d.campus,
      point: pointId(d.campus, d.point),
      slot: d.time,
      deadline: d.deadline,
      peers: d.count,
      committed: d.confirmed,
      status: 'OPEN',
    })
  for (const b of s.bids)
    await tx.put('bid', {
      ...b,
      kitchen: itemById(s.items, b.item).kitchen,
      price: cents(b.price),
      active: true,
      selected: false,
    })
  for (const o of s.orders) await writeOrder(tx, s, o, 1)
  for (const n of s.notifications.slice().reverse())
    await tx.put('notification', { owner: 1, message: n.text, destination: n.to, seen: false })
}
export const initialize = (db: Database, enabled: boolean, reset = false) =>
  db.transaction((tx) => fixtures(tx, reset, enabled))
