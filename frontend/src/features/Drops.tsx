import { art } from '../utils/art'
import { Link, useParams } from 'react-router-dom'
import { useState } from 'react'
import { ArrowRight, Clock3, MapPin, Bike } from 'lucide-react'
import type { CampusDrop } from '../types'
import { send, useDemo } from '../store'
import { canJoin, fee, money, tiers, time, unlock } from '../utils/commerce'
import { Avatars, Chips, Empty, Page, Photo, Rating, Section, Timer } from '../components/ui'
import { points, routes, services } from '../data/catalog'
import { MealCard } from './Explore'
export function DropCard({ d }: { d: CampusDrop }) {
  const s = useDemo(),
    k = s.shops[d.kitchen],
    meal =
      s.items.find((m) => m.kitchen === k.id && m.available) ??
      s.items.find((m) => m.kitchen === k.id)!
  return (
    <Link className="card drop" to={'/drops/' + d.id}>
      <div className="cover">
        <Photo id={meal.image} />
        <span className="overlay">
          <Timer end={d.cutoff} /> left
        </span>
        <div className="photoPrice">
          <Bike size={19} />
          {money(fee(d.count))} delivery
        </div>
      </div>
      <div className="cardbody">
        <div className="between">
          <h3>{k.name}</h3>
          <Rating value={k.rating} />
        </div>
        <div className="meta">
          <span>
            <MapPin />
            {d.point}
          </span>
          <i />
          <span>
            <Clock3 />
            {time(d.time)}
          </span>
        </div>
        <div className="between cardfoot">
          <span className="row">
            <Avatars start={d.id} />
            <b>{d.count} joined</b>
          </span>
          <span className="join">
            {d.paid
              ? 'Ordered'
              : !canJoin(d, s.now)
                ? 'Full'
                : d.joined
                  ? 'View drop'
                  : 'Join drop'}{' '}
            <ArrowRight size={16} />
          </span>
        </div>
      </div>
    </Link>
  )
}
export function Drops({ campus = false }: { campus?: boolean }) {
  const s = useDemo(),
    [filter, set] = useState('All points'),
    [shop, choose] = useState('')
  const groups = s.drops.filter(
    (d) =>
      d.campus === s.student.campus &&
      d.cutoff > s.now &&
      (filter === 'All points' || d.point === filter) &&
      (!shop || d.kitchen === Number(shop)),
  )
  return (
    <Page
      title={campus ? 'Campus hub' : 'CampusDrop'}
      sub="Share delivery fees, order and pay individually."
    >
      {campus && (
        <div className="grid3">
          {services.slice(1).map((v, i) => (
            <Link key={v} className="panel row" to={routes[i + 1]}>
              <img width={48} alt="" src={art('/images/service' + (i + 1) + '.webp')} />
              <b>{v}</b>
              <ArrowRight className="ml-auto" />
            </Link>
          ))}
        </div>
      )}
      <Section
        title="Upcoming CampusDrops"
        sub="Fees reflect the current group size. Your price locks at checkout."
      >
        <div className="between wrap mb-5">
          <Chips items={['All points', ...points]} active={filter} choose={set} />
          <select
            className="compact"
            aria-label="Filter kitchen"
            value={shop}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All kitchens</option>
            {s.shops.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
        {groups.length ? (
          <div className="grid3">
            {groups.map((d) => (
              <DropCard key={d.id} d={d} />
            ))}
          </div>
        ) : (
          <Empty title="No live drops for these filters" />
        )}
      </Section>
    </Page>
  )
}
export function Drop() {
  const { id } = useParams(),
    s = useDemo(),
    d = s.drops.find((x) => x.id === Number(id) && x.campus === s.student.campus)
  if (!d) return <Empty title="Drop unavailable at this campus" />
  const k = s.shops[d.kitchen],
    price = fee(d.count),
    open = canJoin(d, s.now)
  return (
    <Page title={k.name} sub={'CampusDrop · ' + d.point + ' · ' + time(d.time)} back="/drops">
      <div className="split">
        <div className="panel stack">
          <div className="between">
            <b>
              {d.count} of {d.capacity} joined
            </b>
            <Timer end={d.cutoff} />
          </div>
          <progress value={d.count} max={d.capacity} />
          <h2>
            {money(price)} delivery <s>₹30</s>
          </h2>
          <p>
            Save {money(30 - price)} on individual delivery · {unlock(d.count)}
          </p>
          <div className="row wrap">
            {tiers
              .slice()
              .reverse()
              .map(([n, c]) => (
                <span key={n} className={price === c ? 'tag green' : 'tag'}>
                  {n}+ · ₹{c}
                </span>
              ))}
          </div>
          <p>
            Demo fees per student · cutoff {time(d.cutoff)}. Joining reserves one spot until cutoff.
            No charge until checkout.
          </p>
          <button
            className={d.joined ? 'outline' : 'primary'}
            disabled={!open}
            onClick={() =>
              send(
                { type: 'drop', id: d.id },
                d.joined ? 'Spot released' : 'Spot reserved · choose a meal',
              )
            }
          >
            {!open
              ? d.paid
                ? 'Order placed'
                : 'Closed or full'
              : d.joined
                ? 'Leave drop'
                : 'Join delivery group'}
          </button>
        </div>
        <Photo cls="banner" id={s.items.find((m) => m.kitchen === k.id)!.image} />
      </div>
      {open && (
        <Section
          title="Choose your meal"
          sub="Choosing a meal also lets you join this drop at checkout."
        >
          <div className="grid3">
            {s.items
              .filter((m) => m.kitchen === k.id)
              .map((m) => (
                <MealCard key={m.id} m={m} drop={d} />
              ))}
          </div>
        </Section>
      )}
    </Page>
  )
}
