import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Plus, MapPin, Users } from 'lucide-react'
import { send, useDemo, toast } from '../store'
import { forBid, quote, money, time, eligible } from '../utils/commerce'
import { cuisines, itemById, points } from '../data/catalog'
import type { DemandRequest } from '../types'
import {
  Avatars,
  Empty,
  Field,
  Page,
  Photo,
  Rating,
  Section,
  Timer,
  useCart,
} from '../components/ui'
export function DemandCard({ d }: { d: DemandRequest }) {
  const s = useDemo(),
    n = s.bids.filter((b) => b.demand === d.id && b.expires > s.now).length
  return (
    <Link className="panel stack demand" to={'/bids/' + d.id}>
      <div className="between">
        <span className="tag">{d.joined ? 'Joined' : n + (n === 1 ? ' offer' : ' offers')}</span>
        <Timer end={d.deadline} />
      </div>
      <h3>{d.food}</h3>
      <b>Up to {money(d.maxPrice)} per person</b>
      <p className="row">
        <MapPin size={15} />
        {d.point} · {time(d.time)}
      </p>
      <progress max={d.min} value={d.count} />
      <div className="between">
        <div className="row">
          <Avatars start={d.id} />
          <small>
            {d.count} joined · min {d.min}
          </small>
        </div>
        <ArrowRight color="#ff5200" size={18} />
      </div>
    </Link>
  )
}
export function Bids() {
  const s = useDemo(),
    groups = s.demands.filter(
      (d) => d.campus === s.student.campus && !d.ordered && d.deadline > s.now,
    )
  return (
    <Page
      title="CampusBid"
      sub="Pool demand and compare kitchen offers. Everyone pays individually."
      action={
        <Link className="primary" to="/bids/new">
          <Plus size={16} />
          New request
        </Link>
      }
    >
      {groups.length ? (
        <div className="grid3">
          {groups.map((d) => (
            <DemandCard key={d.id} d={d} />
          ))}
        </div>
      ) : (
        <Empty title="No open requests" />
      )}
    </Page>
  )
}
export function Request() {
  const [params] = useSearchParams(),
    s = useDemo(),
    nav = useNavigate()
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = new FormData(e.currentTarget),
      str = (n: string) => String(values.get(n))
    const result = await send({
      type: 'request',
      data: {
        food: str('food'),
        maxPrice: +str('budget'),
        max: +str('max'),
        min: +str('min'),
        time: +str('time'),
        cuisine: str('cuisine'),
        point: points[+str('point')],
      },
    })
    if (result) nav('/bids/' + result.demands[0].id, { replace: true })
  }
  return (
    <Page
      title="Create a request"
      sub="Open to students at your campus. Joining is free."
      back="/bids"
    >
      <form className="panel stack narrow" onSubmit={submit}>
        <Field label="Dish">
          <input
            name="food"
            required
            minLength={2}
            maxLength={60}
            defaultValue={params.get('food') ?? ''}
            placeholder="Chicken Biryani"
          />
        </Field>
        <Field label="Cuisine">
          <select name="cuisine" defaultValue={params.get('cuisine') ?? 'Any'}>
            {['Any', ...cuisines].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Maximum per person including delivery (₹)">
          <input
            type="number"
            name="budget"
            min={30}
            max={2000}
            required
            defaultValue={params.get('budget') || 120}
          />
        </Field>
        <div className="split">
          <Field label="Minimum students">
            <input name="min" type="number" min={2} max={100} required defaultValue={10} />
          </Field>
          <Field label="Maximum students">
            <input name="max" type="number" min={2} max={100} required defaultValue={50} />
          </Field>
        </div>
        <Field label="Pickup location">
          <select name="point" defaultValue={points.indexOf(s.student.point)}>
            {points.map((p, i) => (
              <option key={p} value={i}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Pickup time">
          <select name="time">
            {Array.from(
              { length: 12 },
              (_, i) => Math.ceil((s.now + 2400) / 900) * 900 + i * 900,
            ).map((t) => (
              <option key={t} value={t}>
                {time(t)}
              </option>
            ))}
          </select>
        </Field>
        <button className="primary">Create and join</button>
      </form>
    </Page>
  )
}
export function Demand() {
  const { id } = useParams(),
    s = useDemo(),
    buy = useCart(),
    [sort, set] = useState('Total price')
  const d = s.demands.find((x) => x.id === Number(id) && x.campus === s.student.campus)
  if (!d) return <Empty title="Request unavailable at this campus" />
  const open = d.deadline > s.now && !d.ordered
  const offers = s.bids
    .filter((b) => b.demand === d.id)
    .map((b) => {
      const cart = forBid(s, b),
        bill = quote(
          b.confirmed === undefined ? s : { ...s, demands: [{ ...d, confirmed: b.confirmed }] },
          cart,
        ),
        m = itemById(s.items, b.item),
        k = s.shops[m.kitchen]
      return {
        b,
        cart,
        bill,
        m,
        k,
        score:
          sort === 'Rating'
            ? -k.rating
            : sort === 'Prep time'
              ? k.prep
              : sort === 'Capacity'
                ? -b.portions
                : sort === 'Cuisine fit'
                  ? -Number(s.student.cuisines.includes(k.cuisine))
                  : bill.total,
      }
    })
    .sort((a, b) => a.score - b.score)
  return (
    <Page title={d.food} sub={d.cuisine + ' · ' + d.point + ' · ' + time(d.time)} back="/bids">
      <div className="panel stack">
        <div className="between">
          <h2>Up to {money(d.maxPrice)} each</h2>
          <Timer end={d.deadline} />
        </div>
        <progress max={d.min} value={d.count} />
        <div className="row wrap">
          <Users size={17} />
          <b>{d.count} joined</b>
          <p>
            Min {d.min} · max {d.max} · {d.confirmed} confirmed
          </p>
        </div>
        {open ? (
          <>
            <p>
              Demo only. Joining is free. Compare prices including delivery, then confirm one
              portion at checkout. If the minimum isn’t reached by cutoff, the request closes
              without a charge.
            </p>
            <div className="row wrap">
              <button
                className={d.joined ? 'outline' : 'primary'}
                disabled={!d.joined && d.count === d.max}
                onClick={() =>
                  send(
                    { type: 'join', id: d.id },
                    d.joined ? 'Left request' : 'Joined · no payment taken',
                  )
                }
              >
                {d.joined ? 'Leave request' : 'Join request'}
              </button>
              <button
                className="soft"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      window.campusArt ? 'Campus+ demo · ' + location.hash : location.href,
                    )
                    toast('Local demo invite copied')
                  } catch {
                    toast('Local invite · ' + location.pathname)
                  }
                }}
              >
                Copy local invite
              </button>
              {d.joined && (d.confirmed < d.count - 1 || d.count < d.min) && (
                <button className="textlink" onClick={() => send({ type: 'peers', id: d.id })}>
                  Simulate confirmations
                </button>
              )}
            </div>
          </>
        ) : d.ordered ? (
          <Link to="/orders" className="textlink">
            Order placed · track it →
          </Link>
        ) : (
          <>
            <b>Request closed · no charge</b>
            <Link className="textlink" to={'/bids/new?food=' + encodeURIComponent(d.food)}>
              Request another slot →
            </Link>
          </>
        )}
      </div>
      <Section title="Kitchen offers" sub="You choose the offer. No automatic selection.">
        <select
          className="compact mb-5"
          value={sort}
          aria-label="Sort offers"
          onChange={(e) => set(e.target.value)}
        >
          {['Total price', 'Rating', 'Prep time', 'Capacity', 'Cuisine fit'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        {!offers.length ? (
          <Empty title="Waiting for kitchen offers">
            <p>Switch to Partner in the demo menu to submit a bid.</p>
          </Empty>
        ) : (
          <div className="grid3">
            {offers.map(({ b, cart, bill, m, k }) => (
              <div key={b.id} className="card">
                <div className="cover">
                  <Photo id={m.image} />
                  <span className="overlay">
                    <Timer end={b.expires} />
                  </span>
                </div>
                <div className="cardbody stack">
                  <div className="between">
                    <h3>{k.name}</h3>
                    <Rating value={k.rating} />
                  </div>
                  <strong>{m.name}</strong>
                  <p>
                    {k.cuisine} · {k.prep} min prep · {b.minimum}–{b.portions} portions
                  </p>
                  <h2>
                    {money(bill.total)} <small>per student</small>
                  </h2>
                  <p>
                    Meal {money(b.price)} + {cart.drop !== undefined ? 'CampusDrop' : 'delivery'}{' '}
                    {money(bill.fee)}
                  </p>
                  <div className="row wrap">
                    {eligible(s, m) && <span className="tag green">FoodPass</span>}
                    {cart.drop !== undefined && <span className="tag">CampusDrop</span>}
                  </div>
                  {d.joined && bill.error && <p className="warning">{bill.error}</p>}
                  <button
                    disabled={!!bill.error || !open}
                    className="primary"
                    onClick={() => buy(cart)}
                  >
                    {b.expires <= s.now ? 'Expired' : !d.joined ? 'Join to select' : 'Select offer'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </Page>
  )
}
