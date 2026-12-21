import type { Action } from '../contracts'
import type { Demo, Order } from '../../types'
import { itemById, plans, stages } from '../../data/catalog'
import { activePass, canJoin, fee, quote, remaining, portions } from '../../utils/commerce'
import { seed } from './seed'
import { z } from 'zod'
export const demandForm = z
  .object({
    food: z.string().trim().min(2).max(60),
    cuisine: z.string(),
    maxPrice: z.number().int().min(30).max(2000),
    min: z.number().int().min(2),
    max: z.number().int().max(100),
    time: z.number().int(),
    point: z.enum(['Main Gate', 'Hostel Block A', 'Central Library', 'Sports Complex']),
  })
  .refine((v) => v.min <= v.max, { message: 'Minimum must fit the maximum.' })
function check(valid: unknown, msg: string): asserts valid {
  if (!valid) throw Error(msg)
}
function notify(s: Demo, text: string, to: string) {
  s.notifications.unshift({ id: s.next++, text, to, read: false })
}
function step(s: Demo, o: Order) {
  check(o.stage < 6, 'Order already closed.')
  o.stage++
  o.updated = s.now
  notify(
    s,
    o.stage === 5
      ? `Your meal arrived at ${o.point}. Pickup QR ready!`
      : `${itemById(s.items, o.item).name} · ${stages[o.stage]}`,
    '/orders/' + o.id,
  )
}
function toggle(list: number[], id: number) {
  return list.includes(id) ? list.filter((n) => n !== id) : [...list, id]
}
export function reduce(state: Demo, a: Action): Demo {
  if (a.type === 'reset') return seed()
  if (
    a.type === 'tick' &&
    a.seconds === 1 &&
    state.now !== 599 &&
    !state.orders.some((o) => o.stage >= 3 && o.stage < 5 && state.now + 1 >= o.updated + 20) &&
    !state.demands.some((d) => d.joined && d.deadline === state.now + 1)
  )
    return { ...state, now: state.now + 1 }
  const s = structuredClone(state),
    p = s.pass,
    k = s.shops[s.partner]
  switch (a.type) {
    case 'tick': {
      const old = s.now
      s.now += a.seconds
      if (old < 600 && s.now >= 600)
        for (const d of s.drops.filter((x) => x.id % 20 === 0 && x.count + 2 <= x.capacity)) {
          d.count += 2
          if (d.campus === s.student.campus)
            notify(
              s,
              `Two more students joined Biryani House. Delivery is now ₹${fee(d.count)} for new checkouts.`,
              '/drops/' + d.id,
            )
        }
      for (const o of s.orders)
        if (o.stage >= 3 && o.stage < 5 && s.now >= o.updated + 20) step(s, o)
      for (const d of s.demands)
        if (d.joined && !d.ordered && old < d.deadline && s.now >= d.deadline)
          notify(s, d.food + ' closed without your order. No charge.', '/bids/' + d.id)
      break
    }
    case 'profile':
      if (s.student.campus !== a.student.campus) {
        s.cart = undefined
        s.draft = undefined
        s.prompt = ''
      }
      s.student = a.student
      break
    case 'role':
      if (s.role === 'Student') s.returnPath = a.path
      s.role = a.role
      break
    case 'partner':
      s.partner = a.id
      break
    case 'read':
      s.notifications.forEach((n) => {
        if (a.id === -1 || n.id === a.id) n.read = true
      })
      break
    case 'follow':
      s.following = toggle(s.following, a.id)
      break
    case 'favorite':
      s.favorites = toggle(s.favorites, a.id)
      break
    case 'available': {
      const m = itemById(s.items, a.id)
      check(m.kitchen === k.id, 'Select this partner first.')
      m.available = !m.available
      if (m.available && s.following.includes(k.id))
        notify(s, k.name + ' is accepting orders for ' + m.name, '/kitchen/' + k.id)
      break
    }
    case 'cost':
    case 'capacity':
      check(
        Number.isInteger(a.value) && a.value >= 1 && a.value <= 500,
        'Enter a value from 1 to 500.',
      )
      if (a.type === 'cost') s.cost = a.value
      else {
        check(a.value >= k.capacity - remaining(s, k.id), 'Existing orders exceed that limit.')
        k.capacity = a.value
      }
      break
    case 'participate':
      k.pass = !k.pass
      break
    case 'drop': {
      const d = s.drops.find((x) => x.id === a.id)!
      check(d.campus === s.student.campus && canJoin(d, s.now), 'This group is closed or full.')
      d.joined = !d.joined
      d.count += d.joined ? 1 : -1
      if (!d.joined && s.cart?.drop === d.id) s.cart = undefined
      break
    }
    case 'request': {
      const result = demandForm.safeParse(a.data)
      check(
        result.success && a.data.time >= s.now + 1800,
        'Check the dish, participant limits, budget and pickup time.',
      )
      s.demands.unshift({
        ...result.data,
        id: s.next++,
        campus: s.student.campus,
        joined: true,
        ordered: false,
        count: 1,
        confirmed: 0,
        deadline: a.data.time - 1500,
      })
      break
    }
    case 'join':
    case 'peers': {
      const d = s.demands.find((x) => x.id === a.id)!
      check(d.campus === s.student.campus && !d.ordered && d.deadline > s.now, 'Request is closed.')
      if (a.type === 'peers') {
        check(d.joined, 'Join first.')
        d.count = Math.min(d.max, Math.max(d.count, d.min))
        d.confirmed = d.count - 1
        break
      }
      check(d.joined || d.count < d.max, 'This group is full.')
      d.joined = !d.joined
      d.count += d.joined ? 1 : -1
      if (!d.joined && s.bids.some((b) => b.id === s.cart?.bid && b.demand === d.id))
        s.cart = undefined
      break
    }
    case 'bid': {
      const d = s.demands.find((x) => x.id === a.demand)!,
        m = itemById(s.items, a.item)
      check(
        d.deadline > s.now && !d.ordered && d.time >= s.now + k.prep * 60,
        'Request is closed or too soon.',
      )
      check(m.available && m.kitchen === k.id, 'Meal is unavailable.')
      check(
        [a.price, a.minimum, a.portions].every(Number.isInteger) &&
          a.price >= 1 &&
          a.price <= d.maxPrice &&
          a.minimum >= 1 &&
          a.minimum <= a.portions &&
          a.portions >= d.min &&
          a.portions <= remaining(s, k.id) &&
          a.minimum <= d.max,
        'Check the budget, minimum and available portions.',
      )
      const old = s.bids.find(
        (b) => b.demand === d.id && itemById(s.items, b.item).kitchen === k.id,
      )
      if (old) s.bids = s.bids.filter((b) => b.id !== old.id)
      const bid = {
        id: s.next++,
        demand: d.id,
        item: m.id,
        price: a.price,
        minimum: a.minimum,
        portions: a.portions,
        expires: Math.min(d.deadline, s.now + 1200),
      }
      s.bids.unshift(bid)
      notify(
        s,
        `${k.name} ${old ? 'updated' : 'submitted'} an offer for ${d.food}.`,
        '/bids/' + d.id,
      )
      break
    }
    case 'passToggle':
      check(p.expires > s.now || p.pausedAt !== undefined, 'Pass expired.')
      if (p.pausedAt !== undefined) {
        p.expires += s.now - p.pausedAt
        delete p.pausedAt
      } else p.pausedAt = s.now
      p.version++
      break
    case 'purchase': {
      check(
        !s.orders.some((o) => o.stage < 2 && o.payment.credits),
        'Wait for any FoodPass orders to start preparation before replacing your plan.',
      )
      check(p.version === a.version && plans[a.plan], 'Purchase already processed.')
      s.pass = {
        plan: a.plan,
        remaining: plans[a.plan].meals,
        expires: s.now + 30 * 86400,
        version: p.version + 1,
        history: ['Purchased ' + plans[a.plan].name + ' · demo wallet', ...p.history],
      }
      s.notifications = s.notifications.filter((n) => !n.text.startsWith('Your FoodPass expires'))
      break
    }
    case 'transfer':
      check(p.version === a.version && activePass(s) && p.remaining > 0, 'No transferable credits.')
      p.remaining--
      p.version++
      p.history.unshift('Sent 1 meal to ' + a.friend)
      break
    case 'cart':
      s.cart = { ...a.cart, id: s.next++ }
      break
    case 'empty':
      delete s.cart
      break
    case 'removeSchedule':
      s.schedules = s.schedules.filter((c) => c.id !== a.id)
      break
    case 'pay': {
      const c = s.cart
      check(
        c && c.id === a.id && !s.orders.some((o) => o.id === a.id),
        'Checkout already processed or changed.',
      )
      const bill = quote(s, c)
      check(!bill.error, bill.error ?? 'Invalid cart.')
      check(bill.total === a.total, 'Price changed. Review the updated total.')
      if (c.drop !== undefined) {
        const d = s.drops.find((x) => x.id === c.drop)!
        if (!d.joined) d.count++
        d.joined = d.paid = true
      }
      if (c.bid !== undefined) {
        const d = s.demands.find((x) => x.id === s.bids.find((b) => b.id === c.bid)!.demand)!
        d.ordered = true
        d.confirmed++
      }
      const credits = bill.credit ? portions(c) : 0
      if (credits) {
        p.remaining -= credits
        p.version++
        p.history.unshift(`Used ${credits} · ${itemById(s.items, c.item).name} · #${c.id}`)
      }
      s.orders.unshift({
        ...c,
        payment: { total: bill.total, credits, refunded: false, method: c.method },
        quote: bill,
        placed: s.now,
        updated: s.now,
        stage: 0,
      })
      if (c.repeat !== 'Once') s.schedules.unshift(c)
      if (c.scheduleId !== undefined) {
        const schedule = s.schedules.find((x) => x.id === c.scheduleId)
        check(schedule && schedule.time < c.time, 'Schedule changed. Review your next meal.')
        schedule.time = c.time
      }
      s.partner = itemById(s.items, c.item).kitchen
      delete s.cart
      notify(s, 'Order placed · awaiting kitchen confirmation', '/orders/' + a.id)
      break
    }
    case 'advance':
    case 'cancel':
    case 'review': {
      const o = s.orders.find((x) => x.id === a.id)!
      if (a.type === 'advance') step(s, o)
      if (a.type === 'review') {
        check(o.stage === 6 && !o.rating && a.rating >= 1 && a.rating <= 5, 'Review unavailable.')
        o.rating = a.rating
        o.review = a.review
      }
      if (a.type === 'cancel') {
        check(o.stage < 2, 'Preparation already started.')
        o.stage = 7
        o.payment.refunded = true
        if (o.payment.credits) {
          p.remaining += o.payment.credits
          p.version++
          p.history.unshift('Returned ' + o.payment.credits + ' credits · #' + o.id)
        }
        if (o.drop !== undefined) {
          const d = s.drops.find((x) => x.id === o.drop)!
          d.paid = d.joined = false
          d.count--
        }
        if (o.bid !== undefined) {
          const d = s.demands.find((x) => x.id === s.bids.find((b) => b.id === o.bid)?.demand)!
          d.ordered = false
          d.confirmed--
        }
        s.schedules = s.schedules.filter((c) => c.id !== o.id)
        notify(s, 'Cancelled · simulated refund issued', '/orders/' + o.id)
      }
      break
    }
    case 'search':
      s.draft = a.request
      s.prompt = a.prompt
      break
  }
  return s
}
