import { useState } from 'react'
import { send, useDemo } from '../store'
import type { DemandRequest } from '../types'
import { itemById, stages } from '../data/catalog'
import { compatible, fee, money, remaining, time, lineSummary } from '../utils/commerce'
import { Chips, Empty, Field, Photo, Section, Sheet, Timer } from '../components/ui'
function Offer({ d, close }: { d: DemandRequest; close: () => void }) {
  const s = useDemo(),
    k = s.shops[s.partner],
    menu = s.items.filter((m) => m.kitchen === k.id && m.available)
  const old = s.bids.find((b) => b.demand === d.id && menu.some((m) => m.id === b.item))
  const [item, pick] = useState(
      old?.item ?? menu.find((m) => m.name === d.food)?.id ?? menu[0]?.id,
    ),
    [price, set] = useState(old?.price ?? Math.min(89, d.maxPrice - 10)),
    [min, setMin] = useState(old?.minimum ?? d.min),
    [n, portions] = useState(old?.portions ?? Math.min(d.max, remaining(s, k.id)))
  const drop = compatible(s, k.id, d),
    charge = drop ? fee(drop.count + Number(!drop.joined)) : 30
  return (
    <Sheet title={old ? 'Edit offer' : 'Submit offer'} close={close}>
      <b>
        {d.food} · {money(d.maxPrice)} all-in cap
      </b>
      <Field label="Offered dish">
        <select value={item} onChange={(e) => pick(+e.target.value)}>
          {menu.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Meal price per student (₹)">
        <input type="number" value={price || ''} onChange={(e) => set(+e.target.value)} />
      </Field>
      <div className="split">
        <Field label="Minimum orders">
          <input type="number" value={min || ''} onChange={(e) => setMin(+e.target.value)} />
        </Field>
        <Field label="Available portions">
          <input type="number" value={n || ''} onChange={(e) => portions(+e.target.value)} />
        </Field>
      </div>
      <Field label="Estimated cost per portion (₹)">
        <input
          type="number"
          min="1"
          max="500"
          defaultValue={s.cost}
          onBlur={(e) => send({ type: 'cost', value: +e.target.value })}
        />
      </Field>
      <div className="notice stack">
        <b>
          {money(price + charge)} total · {drop ? 'CampusDrop' : 'delivery'} {money(charge)}
        </b>
        <p>
          Projected margin at minimum · {money((price - s.cost) * min)} before overhead.
          Illustrative projections based on demo assumptions.
        </p>
      </div>
      {price + charge > d.maxPrice && (
        <p className="warning">Lower your price to fit delivery within the budget.</p>
      )}
      <button
        className="primary"
        disabled={!menu.length || price + charge > d.maxPrice}
        onClick={async () => {
          if (
            await send(
              { type: 'bid', demand: d.id, item, price, minimum: min, portions: n },
              'Offer posted to CampusBid',
            )
          )
            close()
        }}
      >
        {old ? 'Save changes' : 'Submit offer'}
      </button>
    </Sheet>
  )
}
export default function Partner() {
  const s = useDemo(),
    k = s.shops[s.partner],
    orders = s.orders.filter((o) => !o.sample && itemById(s.items, o.item).kitchen === k.id),
    active = orders.filter((o) => o.stage < 6)
  const [tab, select] = useState(active.length ? 'Orders' : 'Requests'),
    [d, choose] = useState<DemandRequest>()
  const demands = s.demands.filter(
    (d) => d.campus === s.student.campus && d.deadline > s.now && !d.ordered,
  )
  const drops = s.drops.filter((d) => d.kitchen === k.id && d.campus === s.student.campus)
  const revenue = orders
    .filter((o) => o.stage >= 1 && o.stage <= 6)
    .reduce((n, o) => n + o.quote.subtotal - o.quote.discount, 0)
  return (
    <div className="stack page">
      <div className="between wrap">
        <div>
          <p>Partner demo · {'chef' in k ? 'Home chef' : 'Restaurant'}</p>
          <h1>{k.name}</h1>
        </div>
        <select
          aria-label="Choose partner"
          className="compact"
          value={s.partner}
          onChange={(e) => send({ type: 'partner', id: +e.target.value })}
        >
          {s.shops.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid4">
        {[
          ['Today’s meal revenue', money(revenue)],
          ['Incoming orders', active.length],
          ['Available portions', remaining(s, k.id) + ' / ' + k.capacity],
          ['Campus requests', demands.length],
        ].map(([n, v]) => (
          <div className="panel stack" key={n}>
            <p>{n}</p>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <Chips
        active={tab}
        choose={select}
        items={['Requests', 'Orders', 'Menu', 'Batches', 'Feedback']}
      />
      {tab === 'Requests' && (
        <>
          <h2>Bidding opportunities</h2>
          {!demands.length && (
            <Empty title="No open requests">
              <p>New requests from your campus will appear here.</p>
            </Empty>
          )}
          <div className="grid3">
            {demands.map((x) => (
              <article key={x.id} className="panel stack">
                <div className="between">
                  <b>{x.cuisine}</b>
                  <Timer end={x.deadline} />
                </div>
                <h3>{x.food}</h3>
                <p>
                  {x.point} · {time(x.time)}
                </p>
                <b>
                  {x.count} joined · {money(x.maxPrice)} cap
                </b>
                <progress max={x.max} value={x.count} />
                <button className="outline" onClick={() => choose(x)}>
                  {s.bids.some(
                    (b) => b.demand === x.id && itemById(s.items, b.item).kitchen === k.id,
                  )
                    ? 'Edit offer'
                    : 'Make offer'}
                </button>
              </article>
            ))}
          </div>
          <Section title="Demand by dish" sub="Students in active campus requests">
            <div className="panel stack">
              {demands
                .slice()
                .sort((a, b) => b.count - a.count)
                .map((x) => (
                  <div key={x.id}>
                    <div className="between">
                      <b>{x.food}</b>
                      {x.count}
                    </div>
                    <progress max={Math.max(...demands.map((v) => v.count))} value={x.count} />
                  </div>
                ))}
            </div>
          </Section>
        </>
      )}
      {tab === 'Orders' && (
        <>
          {!orders.length && (
            <Empty title="No incoming orders">
              <p>Place an order in the student demo to start preparation.</p>
            </Empty>
          )}
          {orders.map((o) => (
            <div key={o.id} className="panel between wrap">
              <div>
                <p>
                  #{o.id} · {o.point} · {time(o.time)}
                </p>
                <h3>{lineSummary(s, o)}</h3>
                <b>{stages[o.stage]}</b>
                <p>{o.note}</p>
              </div>
              {o.stage < 3 && (
                <div className="row wrap">
                  {o.stage === 0 && (
                    <button className="soft" onClick={() => send({ type: 'cancel', id: o.id })}>
                      Decline & refund
                    </button>
                  )}
                  <button className="primary" onClick={() => send({ type: 'advance', id: o.id })}>
                    {['Accept order', 'Start preparing', 'Mark ready'][o.stage]}
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
      {tab === 'Menu' && (
        <>
          <div className="panel between wrap">
            <Field label="Daily capacity">
              <input
                type="number"
                min={1}
                max={500}
                key={k.id}
                defaultValue={k.capacity}
                onBlur={(e) => send({ type: 'capacity', value: +e.target.value })}
              />
            </Field>
            <label className="row">
              <input
                type="checkbox"
                checked={k.pass}
                onChange={() => send({ type: 'participate' })}
              />
              FoodPass participation
            </label>
          </div>
          {s.items
            .filter((m) => m.kitchen === k.id)
            .map((m) => (
              <div key={m.id} className="panel row wrap">
                <Photo id={m.image} cls="thumb" />
                <div className="grow">
                  <h3>{m.name}</h3>
                  {money(m.price)}
                </div>
                <button className="outline" onClick={() => send({ type: 'available', id: m.id })}>
                  {m.available ? 'Mark sold out' : 'Make available'}
                </button>
              </div>
            ))}
        </>
      )}
      {tab === 'Batches' &&
        (drops.length ? (
          drops.map((x) => (
            <div key={x.id} className="panel stack">
              <h3>
                {x.point} · {time(x.time)}
              </h3>
              <p>
                {x.count} of {x.capacity} students · {money(fee(x.count))} each
              </p>
              <progress value={x.count} max={x.capacity} />
            </div>
          ))
        ) : (
          <p>No scheduled batches.</p>
        ))}
      {tab === 'Feedback' && (
        <>
          {!orders.some((o) => o.rating) && <p>Collected orders with feedback will appear here.</p>}
          {orders
            .filter((o) => o.rating)
            .map((o) => (
              <div key={o.id} className="panel">
                <b>
                  #{o.id} · {o.rating} stars
                </b>
                <p>{o.review}</p>
              </div>
            ))}
        </>
      )}
      {d && <Offer d={d} close={() => choose(undefined)} />}
    </div>
  )
}
