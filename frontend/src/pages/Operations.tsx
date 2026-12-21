import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { campuses, itemById, services } from '../data/catalog'
import { useDemo } from '../store'
import { money, time, demoDay } from '../utils/commerce'
import { Section, Field } from '../components/ui'
function Chart({ values }: { values: string[] }) {
  const data = [...new Set(values)].map((name) => ({
    name,
    orders: values.filter((v) => v === name).length,
  }))
  return data.length ? (
    <div className="panel chart">
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ left: -25, bottom: 15 }}>
          <CartesianGrid vertical={false} stroke="#eee" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="orders" fill="#ff6825" radius={[6, 6, 0, 0]} maxBarSize={70} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <p>No orders in this selection.</p>
  )
}
export default function Operations() {
  const s = useDemo(),
    [campus, set] = useState(-1),
    [period, filter] = useState('Last 30 days'),
    [service, pick] = useState('All services')
  const all = s.orders.filter(
    (o) =>
      o.stage !== 7 &&
      (campus === -1 || o.campus === campus) &&
      (period === 'Today'
        ? demoDay(o.placed) === demoDay(s.now)
        : s.now - o.placed < 86400 * (period === 'Last 7 days' ? 7 : 30)) &&
      (service === 'All services' ||
        o.service === service ||
        (service === 'CampusDrop' && o.drop !== undefined) ||
        (service === 'FoodPass' && o.method === 'FoodPass') ||
        (service === 'GharKaKhana' && itemById(s.items, o.item).kitchen >= 12)),
  )
  const total = all.length,
    done = all.filter((o) => o.stage === 6)
  const aov = all.reduce((n, o) => n + o.payment.total, 0) / (total || 1)
  const saved = done.reduce((n, o) => n + o.quote.saved, 0) / (done.length || 1)
  const drops = s.drops.filter((d) => (campus < 0 || d.campus === campus) && d.cutoff > s.now)
  const requests = s.demands.filter((d) => campus < 0 || campus === d.campus)
  const submitted = requests.filter((d) => s.bids.some((b) => b.demand === d.id))
  const rate = (n: number, d: number) => (d ? Math.round((100 * n) / d) + '%' : '—')
  const shared = (s.projections?.sharedTripPaise ?? 9000) / 100,
    solo = (s.projections?.soloTripPaise ?? 3000) / 100,
    commission = (s.projections?.commissionBps ?? 1800) / 100
  const cost =
    all.reduce((n, o) => n + (o.quote.count ? shared / o.quote.count : solo), 0) / (total || 1)
  const contribution =
    all.reduce(
      (n, o) => n + ((o.quote.subtotal - o.quote.discount) * commission) / 100 + o.quote.fee,
      0,
    ) /
      (total || 1) -
    cost
  return (
    <div className="page stack">
      <h1>Campus operations</h1>
      <p>
        Fictional orders and local demo activity only.
        {!s.adoption && ' One student profile per demo.'}
      </p>
      <div className="grid3 fields">
        <Field label="Campus">
          <select value={campus} onChange={(e) => set(+e.target.value)}>
            <option value={-1}>All campuses</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.college} · {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <select value={period} onChange={(e) => filter(e.target.value)}>
            <option>Today</option>
            <option>Last 7 days</option>
            <option>Last 30 days</option>
          </select>
        </Field>
        <Field label="Service">
          <select value={service} onChange={(e) => pick(e.target.value)}>
            {['All services', 'Explore', ...services].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
      </div>
      <Section
        title="Order activity"
        sub={
          all.filter((o) => o.sample).length +
          ' sample orders · ' +
          all.filter((o) => !o.sample).length +
          ' demo checkouts · cancellations excluded'
        }
      >
        <div className="grid4">
          {[
            ['Active students', new Set(all.map((o) => o.buyer ?? 0)).size],
            ['Total orders', total],
            ['Avg. amount paid', money(aov)],
            ['Avg. savings per collection', money(saved)],
            [
              'Participating kitchens',
              new Set(all.map((o) => itemById(s.items, o.item).kitchen)).size,
            ],
            ['Collected', done.length],
            ['Shared deliveries', all.filter((o) => o.quote.count).length],
            ['Meals via FoodPass', all.reduce((n, o) => n + o.payment.credits, 0)],
          ].map(([label, val]) => (
            <div key={label} className="panel stack">
              <p>{label}</p>
              <h2>{val}</h2>
            </div>
          ))}
        </div>
      </Section>
      <div className="split">
        <Section title="Ordering hours">
          <Chart values={all.map((o) => time(Math.floor(o.placed / 3600) * 3600))} />
        </Section>
        <Section title="Cuisine demand">
          <Chart values={all.map((o) => s.shops[itemById(s.items, o.item).kitchen].cuisine)} />
        </Section>
      </div>
      <Section
        title="Live campus snapshot"
        sub="Current state for the selected campus, independent of order date and service."
      >
        <div className="grid4">
          {[
            ['Open campus deliveries', drops.length],
            [
              'FoodPass subscriptions',
              s.adoption?.filter((id) => campus < 0 || id === campus).length ??
                ((campus < 0 || s.student.campus === campus) && s.pass.expires > s.now ? 1 : 0),
            ],
            ['Demand conversion', rate(requests.filter((d) => d.ordered).length, requests.length)],
            [
              'CampusBid success',
              rate(submitted.filter((d) => d.ordered).length, submitted.length),
            ],
          ].map(([l, v]) => (
            <div className="panel stack" key={l}>
              <p>{l}</p>
              <h2>{v}</h2>
            </div>
          ))}
        </div>
        <p className="mt-3">
          Conversion counts checked-out requests among all requests. Success uses requests with
          offers.
        </p>
      </Section>
      <Section
        title="Illustrative projections based on demo assumptions."
        sub={`Assume ₹${shared} per group trip shared by its participants, ₹${solo} per solo trip and an ${commission}% meal commission. Contribution includes delivery fees less trip costs, before overhead and pass subsidies.`}
      >
        <div className="split">
          <div className="panel stack">
            Estimated delivery cost per order<h2>{money(cost)}</h2>
          </div>
          <div className="panel stack">
            Estimated contribution per order<h2>{money(contribution)}</h2>
          </div>
        </div>
      </Section>
    </div>
  )
}
