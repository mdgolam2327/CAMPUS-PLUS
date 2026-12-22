import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Sparkles, Check, ArrowRight } from 'lucide-react'
import { api, send, useDemo } from '../store'
import { cuisines, points, prompts, itemById } from '../data/catalog'
import { parse } from '../services/mock/search'
import type { ReverseRequest } from '../types'
import { eligible, money, quote, time } from '../utils/commerce'
import { Page, Field, Empty, Photo, Rating, Section, Timer, useCart } from '../components/ui'
import { SearchBar } from '../components/Search'
import { DemandCard } from './Bids'
import SwiggyDiscovery from './SwiggyDiscovery'
import { hosted, swiggyDev } from '../services/swiggy'
import StudentAccess from './StudentAccess'
import { apiMode } from '../services/backend'
function Sequence() {
  const [step, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((i) => i + 1), 225)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="panel stack mt-5" role="status">
      {[
        'Understand your request',
        'Search available menus',
        'Match kitchens',
        'Check campus demand',
        'Prepare offers',
      ].map((t, i) => (
        <span key={t} className={'row ' + (step < i ? 'opacity-40' : 'success')}>
          <Check size={17} />
          {t}
        </span>
      ))}
    </div>
  )
}
export default function Reverse() {
  const s = useDemo(),
    [params, setParams] = useSearchParams(),
    q = params.get('q')
  const returned = params.get('swiggy')
  const [live, setLive] = useState(() => {
    // A budget prompt from Home always belongs to the existing Campus+ matching flow.
    if (returned && (hosted || apiMode)) return true
    if ((!apiMode && !hosted) || q) return false
    if (hosted && params.get('mode') === 'api') return true
    try {
      return (swiggyDev || hosted) && sessionStorage.getItem('campus.reverse.discovery') === 'swiggy'
    } catch { return false }
  })
  function selectDiscovery(next: boolean) {
    if ((swiggyDev && apiMode) || hosted) {
      try {
        sessionStorage.setItem('campus.reverse.discovery', next ? 'swiggy' : 'demo')
      } catch { /* The view still works without browser storage. */ }
    }
    if (!next && (returned || (hosted && params.get('mode') === 'api'))) {
      const clean = new URLSearchParams(params)
      clean.delete('swiggy')
      if (hosted) clean.delete('mode')
      setParams(clean, { replace: true })
    }
    setLive(next)
  }
  const [prompt, setPrompt] = useState(q ?? s.prompt),
    [r, set] = useState<ReverseRequest | undefined>(() => (q ? parse(q, s) : s.draft))
  const [run, start] = useState(0),
    buy = useCart()
  const { data, isFetching, error } = useQuery({
    queryKey: ['offers', run, r],
    enabled: !!r && run > 0,
    queryFn: ({ signal }) => api.search(r!, signal),
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  function interpret(v: string) {
    if (!v.trim()) {
      set(parse('', s))
      setPrompt('')
      start(0)
      return
    }
    setPrompt(v)
    set(parse(v, s))
    start(0)
  }
  function edit(v: Partial<ReverseRequest>) {
    set({ ...r!, ...v })
    start(0)
  }
  const modes = (
    <div className="chips" role="group" aria-label="Discovery mode">
      <button className={live ? '' : 'selected'} aria-pressed={!live} onClick={() => selectDiscovery(false)}>
        Campus+ Demo
      </button>
      <button className={live ? 'selected' : ''} aria-pressed={live} onClick={() => selectDiscovery(true)}>
        Swiggy Discovery
      </button>
    </div>
  )
  if (live)
    return (
      <Page title="Reverse" sub="Browse nearby restaurants and menus. Discovery only.">
        {modes}
        {hosted ? (
          <StudentAccess><SwiggyDiscovery returned={returned} /></StudentAccess>
        ) : <SwiggyDiscovery returned={returned} />}
      </Page>
    )
  return (
    <Page
      title="Reverse"
      sub="Describe your meal and set a total budget. Matching is simulated locally."
    >
      {modes}
      <div className="conversation stack">
        <div className="bubble row">
          <Sparkles size={21} />
          What would you like to eat today?
        </div>
        {error && (
          <p role="alert" className="warning">
            {error.message}
          </p>
        )}
        <SearchBar key={prompt} initial={prompt} submit={interpret} />
        <details open={!prompt}>
          <summary>Try a sample request</summary>
          <div className="stack mt-3">
            {prompts.map((p) => (
              <button key={p} onClick={() => interpret(p)} className="suggest">
                {p}
              </button>
            ))}
          </div>
        </details>
        {r && (
          <>
            <div className="bubble mine">{prompt}</div>
            <form
              className="panel stack"
              onSubmit={async (e) => {
                e.preventDefault()
                if (!(await send({ type: 'search', request: r, prompt }))) return
                start(Date.now())
              }}
            >
              <h3>Here’s what I understood</h3>
              <div className="grid3 fields">
                <Field label="Food item">
                  <input
                    placeholder="Any meal"
                    value={r.food}
                    onChange={(e) => edit({ food: e.target.value })}
                  />
                </Field>
                <Field label="Cuisine">
                  <select value={r.cuisine} onChange={(e) => edit({ cuisine: e.target.value })}>
                    <option value="">All cuisines</option>
                    {cuisines.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Diet">
                  <select value={r.diet} onChange={(e) => edit({ diet: e.target.value })}>
                    {['Any', 'Vegetarian', 'Non-veg'].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Max total (₹)">
                  <input
                    type="number"
                    min={1}
                    required
                    max={10000}
                    value={r.budget || ''}
                    onChange={(e) => edit({ budget: +e.target.value })}
                  />
                </Field>
                <Field label="Quantity">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    required
                    value={r.quantity || ''}
                    onChange={(e) => edit({ quantity: +e.target.value })}
                  />
                </Field>
                <Field label="Pickup">
                  <select
                    value={r.point}
                    onChange={(e) => edit({ point: points[e.target.selectedIndex] })}
                  >
                    {points.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Pickup time">
                  <select value={r.time} onChange={(e) => edit({ time: +e.target.value })}>
                    {[...new Set([r.time, ...Array.from({ length: 26 }, (_, i) => 2700 + i * 900)])]
                      .sort((a, b) => a - b)
                      .map((t) => (
                        <option key={t} value={t}>
                          {time(t)}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
              <div className="between wrap">
                <label className="row">
                  <input
                    type="checkbox"
                    checked={r.home}
                    onChange={(e) => edit({ home: e.target.checked })}
                  />
                  Homemade only
                </label>
                <button className="primary" disabled={isFetching}>
                  Match offers <ArrowRight size={18} />
                </button>
              </div>
            </form>
          </>
        )}
      </div>
      {isFetching && <Sequence />}
      {run > 0 && data && r && (
        <>
          {data.groups.length > 0 && (
            <Section
              title="Join a matching CampusBid"
              sub="Confirm individually once your group reaches its minimum."
            >
              <div className="grid3">
                {s.demands
                  .filter((d) => data.groups.includes(d.id))
                  .map((d) => (
                    <DemandCard key={d.id} d={d} />
                  ))}
              </div>
            </Section>
          )}
          <Section
            title={'Offers within ' + money(r.budget)}
            sub="Prices include delivery. Check your final total before confirming."
          >
            {data.offers.length ? (
              <div className="grid3">
                {data.offers.map((c) => {
                  const m = itemById(s.items, c.item),
                    k = s.shops[m.kitchen],
                    bill = quote(s, c)
                  return (
                    <article key={m.id} className="card">
                      <div className="cover">
                        <Photo id={m.image} />
                        <span className="overlay">
                          <Timer end={c.expires!} />
                        </span>
                      </div>
                      <div className="cardbody stack">
                        <div className="between">
                          <h3>{m.name}</h3>
                          <Rating value={k.rating} />
                        </div>
                        <Link to={'/kitchen/' + k.id} className="textlink">
                          {k.name} →
                        </Link>
                        <p>
                          {'chef' in k ? 'GharKaKhana · ' : ''}
                          {k.prep} min prep · {time(c.time)}
                        </p>
                        <b>
                          {m.name} × {c.quantity} · <s>{money(bill.subtotal)}</s>{' '}
                          {money(bill.subtotal - bill.discount)}
                        </b>
                        <p>
                          {c.drop !== undefined ? 'CampusDrop' : 'Delivery'} {money(bill.fee)} ·{' '}
                          {eligible(s, m) ? 'FoodPass eligible' : 'No FoodPass'}
                        </p>
                        {bill.error ? (
                          <p>{bill.error}</p>
                        ) : (
                          <button className="primary" onClick={() => buy(c)}>
                            Review · {money(bill.total)} total
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <Empty title="No direct offers within your limit">
                <p>Try a different pickup time, remove a filter, or ask kitchens to bid.</p>
                <Link
                  className="outline"
                  to={'/bids/new?food=' + encodeURIComponent(r.food) + '&budget=' + r.budget}
                >
                  Create CampusBid
                </Link>
              </Empty>
            )}
          </Section>
        </>
      )}
    </Page>
  )
}
