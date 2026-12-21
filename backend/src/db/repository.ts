import { assumptions } from '../domain/assumptions'
import { pickup, pointId } from './seed'
import {
  found,
  partner,
  rupees,
  cents,
  lines,
  quote,
  tiers,
  type Cart,
  type Order,
  type Principal,
  type Demo,
  type MenuItem,
  type Student,
  type Subscription,
  type Kitchen,
  type Bid,
  type CampusDrop,
  type DemandRequest,
  type ReverseRequest,
} from '../domain/shared'
import type { Clock, Tx } from './connection'
import type { Campus } from '../domain/shared'

export async function campusLocations(tx: Tx) {
  return tx.all<Campus>(`select c.id, c.college, c.name, jsonb_agg(p.name order by p.id) as points
 from campus c join pickup_point p on c.id=p.campus group by c.id order by c.id`)
}

export const notify = async (tx: Tx, owner: number, message: string, destination: string) =>
  tx.put('notification', { owner, message, destination, seen: false })
export async function student(tx: Tx, id: number): Promise<Student> {
  const row = found(
    await tx.one<Omit<Student, 'point'> & { point: number }>(
      'select name,campus,point,residence,diet,budget,language from student where owner=$1',
      id,
    ),
  )
  const cuisines = (
    await tx.all<{ cuisine: string }>(
      'select cuisine from preference where owner=$1 order by id',
      id,
    )
  ).map((x) => x.cuisine)
  return { ...row, budget: rupees(row.budget), point: pickup(row.point), cuisines }
}
export async function subscription(tx: Tx, owner: number): Promise<Subscription> {
  const p = found(
    await tx.one<{
      plan: number
      balance: number
      expires: number
      paused: number | null
      version: number
    }>('select * from subscription where owner=$1', owner),
  )
  const history = (
    await tx.all<{ reason: string }>(
      'select reason from ledger where owner=$1 order by id desc',
      owner,
    )
  ).map((x) => x.reason)
  return {
    plan: p.plan,
    remaining: p.balance,
    expires: p.expires,
    pausedAt: p.paused ?? undefined,
    version: p.version,
    history,
  }
}
export async function catalog(tx: Tx) {
  const shops = await tx.all<Kitchen & { cost: number }>(
    'select k.id,k.name,k.cuisine,k.prep,k.capacity,round(((k.rating*10+coalesce(f.stars,0))/(10+coalesce(f.n,0)))::numeric,1)::float8 as rating,k.pass,k.cost,h.chef,h.portrait,h.city,h.story,h.reviews from kitchen k left join home_chef h on h.kitchen=k.id left join (select o.kitchen,count(*) n,sum(r.stars) stars from review r join meal_order o on o.id=r.order_id group by o.kitchen) f on f.kitchen=k.id order by k.id',
  )
  const items = await tx.all<MenuItem>(
    'select id,name,kitchen,price,original,image,ingredients,eligible,veg,allergens,available from menu_item order by id',
  )
  return {
    shops: shops.map((k) => {
      const { id, name, cuisine, capacity, rating, prep, pass } = k
      if ('chef' in k && k.chef)
        return {
          id,
          name,
          cuisine,
          capacity,
          rating,
          prep,
          pass,
          chef: k.chef,
          city: k.city,
          portrait: k.portrait,
          story: k.story,
          reviews: k.reviews,
        }
      return { id, name, cuisine, capacity, rating, prep, pass }
    }),
    costs: shops.map((k) => rupees(k.cost)),
    items: items.map((m) => ({ ...m, price: rupees(m.price), original: rupees(m.original) })),
  }
}
export async function groups(tx: Tx, owner: number, now: number) {
  const drops = await tx.all<Omit<CampusDrop, 'point'> & { point: number }>(
    `select g.id,g.campus,g.point,g.kitchen,g.slot as time,g.cutoff,g.capacity,
 (g.peers+count(p.id))::int as count,coalesce(bool_or(p.owner=$1),false) as joined,coalesce(bool_or(p.owner=$1 and paid),false) as paid
 from drop_group g left join drop_member p on g.id=p.group_id group by g.id order by g.id`,
    owner,
  )
  const demands = await tx.all<
    Omit<DemandRequest, 'point'> & { point: number; winner: number | null }
  >(
    `select d.id,d.campus,d.point,d.food,d.cuisine,d.slot as time,d.min_count as min,d.max_count as max,d.deadline,d.max_price as "maxPrice",
 (d.peers+count(p.id))::int as count,(d.committed+count(p.id) filter(where p.paid))::int as confirmed,
 coalesce(bool_or(p.owner=$1),false) as joined,coalesce(bool_or(p.owner=$1 and p.paid),false) as ordered,
 (select id from bid where demand=d.id and selected) as winner
 from demand d left join demand_member p on d.id=p.demand where d.status<>'CANCELLED'
 group by d.id order by (d.id>=1000) desc,case when d.id>=1000 then -d.id else d.id end`,
    owner,
  )
  const bids = await tx.all<Bid & { promised: number }>(
    `select b.id,b.item,b.demand,b.price,b.minimum,b.portions,b.expires,
 (select count(*)::int from demand_member m where m.bid=b.id and not m.paid and m.owner<>$1) as promised
 from bid b where b.active order by b.id desc`,
    owner,
  )
  return {
    drops: drops.map((d) => ({ ...d, point: pickup(d.point) })),
    demands: demands.map((d) => ({
      ...d,
      point: pickup(d.point),
      maxPrice: rupees(d.maxPrice),
      confirmed:
        d.confirmed +
        Math.max(
          0,
          ...bids.filter((b) => b.demand === d.id && b.expires > now).map((b) => b.promised),
        ),
    })),
    bids: bids
      .filter(
        (b) => !demands.some((d) => d.id === b.demand && d.winner != null && d.winner !== b.id),
      )
      .map((b) => {
        const d = found(demands.find((x) => x.id === b.demand))
        return { ...b, confirmed: d.confirmed + b.promised, price: rupees(b.price) }
      }),
  }
}
type Header = {
  id: number
  campus: number
  point: number
  slot: number
  note: string
  frequency: string
  service: string
  drop_id: number | null
  bid_id: number | null
  method: Cart['method']
  items: Cart['extras']
}
function selection(h: Header): Cart {
  const [main, ...extras] = h.items!
  return {
    id: h.id,
    ...main,
    extras,
    point: pickup(h.point),
    time: h.slot,
    campus: h.campus,
    note: h.note,
    repeat: h.frequency,
    service: h.service,
    method: h.method,
    drop: h.drop_id ?? undefined,
    bid: h.bid_id ?? undefined,
  }
}
export async function readCart(tx: Tx, owner: number) {
  const h = await tx.one<
    Header & { max_total: number | null; expires: number | null; schedule_id: number | null }
  >(
    `select c.*, (select jsonb_agg(jsonb_build_object('item',x.item,'quantity',x.quantity) order by x.id) from cart_item x where x.cart=c.id) as items from cart c where c.owner=$1`,
    owner,
  )
  if (h)
    return {
      ...selection(h),
      limit: h.max_total == null ? undefined : rupees(h.max_total),
      expires: h.expires ?? undefined,
      scheduleId: h.schedule_id ?? undefined,
    }
}
export async function clearCart(tx: Tx, owner: number) {
  await tx.run('delete from cart_item where cart in (select id from cart where owner=$1)', owner)
  await tx.run('delete from cart where owner=$1', owner)
}
export async function saveCart(tx: Tx, c: Cart, owner: number) {
  await clearCart(tx, owner)
  await tx.put('cart', {
    id: c.id,
    owner,
    campus: c.campus,
    point: pointId(c.campus, c.point),
    slot: c.time,
    frequency: c.repeat,
    method: c.method,
    note: c.note,
    service: c.service,
    drop_id: c.drop,
    bid_id: c.bid,
    expires: c.expires,
    schedule_id: c.scheduleId,
    max_total: c.limit === undefined ? null : cents(c.limit),
  })
  for (const l of lines(c)) await tx.put('cart_item', { cart: c.id, ...l })
}
type RecordOrder = Header & {
  stage: number
  placed: number
  updated: number
  sample: boolean
  subtotal: number
  discount: number
  fee: number
  credit: number
  savings: number
  participants: number
  pass_ok: boolean
  total: number
  credits: number
  refunded: boolean
  stars: number | null
  comment: string | null
  proof: string | null
  buyer: number
}
export async function orders(tx: Tx, actor: Principal, now: number): Promise<Order[]> {
  const own = actor.role === 'STUDENT'
  const rows = await tx.all<RecordOrder>(
    `select o.*,p.method,p.total,p.credits,p.refunded,r.stars,r.comment,
 (select jsonb_agg(jsonb_build_object('item',x.item,'quantity',x.quantity) order by x.id) from order_item x where x.order_id=o.id) as items,
 case when o.owner=$1 and t.expires>$2 and not t.used then t.proof end as proof,o.owner as buyer
 from meal_order o join payment p on p.order_id=o.id left join review r on r.order_id=o.id left join pickup_token t on t.order_id=o.id
 where ${own ? 'o.owner=$1' : partner(actor) ? 'o.kitchen=$3' : 'true'} order by o.id desc`,
    actor.id,
    now,
    ...(partner(actor) ? [actor.kitchen] : []),
  )
  return rows.map((h) => {
    const total = rupees(h.total)
    return {
      ...selection(h),
      note: actor.role === 'ADMIN' ? '' : h.note,
      stage: h.stage,
      placed: h.placed,
      updated: h.updated,
      sample: h.sample,
      rating: h.stars ?? undefined,
      review: actor.role === 'ADMIN' ? undefined : (h.comment ?? undefined),
      quote: {
        total,
        subtotal: rupees(h.subtotal),
        discount: rupees(h.discount),
        credit: rupees(h.credit),
        fee: rupees(h.fee),
        saved: rupees(h.savings),
        count: h.participants,
        passOK: h.pass_ok,
      },
      payment: { method: h.method, total, credits: h.credits, refunded: h.refunded },
      ...(actor.role === 'ADMIN' ? { buyer: h.buyer } : {}),
      ...(own && h.proof ? { pickupProof: h.proof } : {}),
    }
  })
}
export type View = Demo & {
  revision: number
  rules: number[][]
  serverQuote?: ReturnType<typeof quote>
  adoption?: number[]
  studentCampuses?: number[]
  projections?: typeof assumptions
}
export async function snapshot(tx: Tx, actor: Principal, clock: Clock, campus = 0): Promise<View> {
  const { shops, costs, items } = await catalog(tx),
    owner = actor.id,
    own = actor.role === 'STUDENT',
    partnerId = actor.kitchen ?? 12
  const s: View = {
    now: clock.elapsed,
    next: clock.next_id,
    revision: clock.rev,
    rules: tiers,
    shops,
    items,
    role: own ? 'Student' : partner(actor) ? 'Partner' : 'Operations',
    partner: partnerId,
    cost: partner(actor) ? costs[partnerId] : 0,
    ...(await groups(tx, owner, clock.elapsed)),
    orders: await orders(tx, actor, clock.elapsed),
    student: own
      ? await student(tx, owner)
      : {
          name: '',
          campus,
          point: 'Main Gate',
          residence: 'Hostel',
          diet: 'Any',
          language: 'English',
          budget: 149,
          cuisines: [],
        },
    pass: own
      ? await subscription(tx, owner)
      : { plan: 0, remaining: 0, expires: 0, history: [], version: 0 },
    cart: own ? await readCart(tx, owner) : undefined,
    schedules: [],
    notifications: [],
    following: [],
    favorites: [],
    prompt: '',
    returnPath: '/',
  }
  if (own) {
    s.following = (
      await tx.all<{ kitchen: number }>('select kitchen from follower where owner=$1', owner)
    ).map((x) => x.kitchen)
    s.favorites = (
      await tx.all<{ item: number }>('select item from favorite where owner=$1', owner)
    ).map((x) => x.item)
    s.notifications = await tx.all(
      'select id,message as text,destination as "to",seen as read from notification where owner=$1 order by id desc limit 100',
      owner,
    )
    for (const r of await tx.all<{ order_id: number; slot: number }>(
      'select order_id,slot from schedule where owner=$1',
      owner,
    )) {
      const order = s.orders.find((o) => o.id === r.order_id)
      if (order)
        s.schedules.push({
          id: r.order_id,
          time: r.slot,
          item: order.item,
          extras: order.extras,
          point: order.point,
          campus: order.campus,
          quantity: order.quantity,
          repeat: order.repeat,
          note: order.note,
          method: order.method,
          service: order.service,
        })
    }
    const draft = await tx.one<{ prompt: string; criteria: ReverseRequest; budget: number }>(
      'select prompt,criteria,budget from reverse_request where owner=$1 and campus=$2 order by id desc limit 1',
      owner,
      s.student.campus,
    )
    if (draft) {
      s.draft = { ...draft.criteria, budget: rupees(draft.budget) }
      s.prompt = draft.prompt
    }
    if (s.cart) {
      // Confirmations are tied to a single offer. The public demand count is only a summary.
      const selected = s.bids.find((b) => b.id === s.cart?.bid)
      const specific =
        selected?.confirmed === undefined
          ? s
          : {
              ...s,
              demands: s.demands.map((d) =>
                d.id === selected.demand ? { ...d, confirmed: selected.confirmed! } : d,
              ),
            }
      s.serverQuote = quote(specific, s.cart)
    }
  }
  if (actor.role === 'ADMIN') {
    s.projections = assumptions
    s.demands.forEach((d) => {
      d.ordered = s.orders.some(
        (o) => o.stage !== 7 && s.bids.some((b) => o.bid === b.id && b.demand === d.id),
      )
    })
  }
  if (actor.role === 'ADMIN')
    s.studentCampuses = (await tx.all<{ campus: number }>('select campus from student')).map(
      (x) => x.campus,
    )
  if (actor.role === 'ADMIN')
    s.adoption = (
      await tx.all<{ campus: number }>(
        'select campus from student join subscription using(owner) where expires>$1 or paused is not null',
        s.now,
      )
    ).map((x) => x.campus)
  return s
}
