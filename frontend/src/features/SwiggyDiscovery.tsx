import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { accessKey } from './StudentAccess'
import { Field } from '../components/ui'
import { apiMode } from '../services/backend'
import {
  DiscoveryError, hosted, messages, problem, swiggy, type Connection, type Dish, type Restaurant, type SwiggyResult,
} from '../services/swiggy'

const explain = (e: unknown) => e instanceof DiscoveryError ? e.message : messages.API
const disconnected = 'Connect your Swiggy account to browse nearby restaurants. Sign in only on Swiggy’s website.'
const estimate = (range?: string, minutes?: number) =>
  range || (minutes === undefined ? undefined : minutes + ' min')

function Dishes({ items }: { items: Dish[] }) {
  return items.length ? items.map((item, index) => (
    <div className="between wrap" key={index}>
      <div>
        <b>{item.name}</b>
        <p>
          {item.inStock === 1 || item.inStock === true ? 'In stock'
            : item.inStock === 0 || item.inStock === false ? 'Out of stock' : 'Stock unknown'}
          {item.isVeg !== undefined && (item.isVeg ? ' · Veg' : ' · Non-veg')}
        </p>
      </div>
      <strong>{item.price === undefined ? 'Price unavailable' : '₹' + item.price}</strong>
    </div>
  )) : <p>No matching dishes found.</p>
}

export default function SwiggyDiscovery({ returned }: { returned: string | null }) {
  const client = useQueryClient()
  const [status, setStatus] = useState<Connection | 'checking' | 'mock' | 'failed'>(
    apiMode || hosted ? 'checking' : 'mock',
  )
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [dish, setDish] = useState('')
  const [selected, choose] = useState<Restaurant>()
  const [searchTime, setSearchTime] = useState(0)
  const [results, show] = useState<SwiggyResult>()
  const [lifetime] = useState(() => new AbortController())
  const { signal } = lifetime

  useEffect(() => {
    if (hosted && message === messages.SESSION)
      void client.invalidateQueries({ queryKey: accessKey })
  }, [client, message])
  useEffect(() => () => lifetime.abort(), [lifetime])
  useEffect(() => {
    if (!searchTime) return
    const timer = window.setTimeout(() => {
      show(undefined)
      choose(undefined)
      setMessage('These results have expired. Search again for current availability.')
    }, 300000)
    return () => clearTimeout(timer)
  }, [searchTime])
  useEffect(() => {
    if (status !== 'checking' && status !== 'pending') return
    let cancelled = false
    let timer: number
    async function check() {
      try {
        const result = await swiggy<{ status: Connection; reason?: string }>('status', signal)
        if (cancelled) return
        if (result.status === 'disconnected') {
          if (result.reason) setMessage(problem(result.reason))
          else if (status === 'pending' || returned === 'return') setMessage(messages.SWIGGY_EXPIRED)
          else if (returned) setMessage(problem(returned))
        } else if (result.status === 'pending' && returned === 'SWIGGY_CALLBACK') {
          setMessage(messages.SWIGGY_CALLBACK)
        }
        setStatus(result.status)
        if (result.status === 'pending') timer = window.setTimeout(check, 2500)
      } catch (error) {
        if (!cancelled) {
          setMessage(explain(error))
          setStatus('failed')
        }
      }
    }
    void check()
    return () => { cancelled = true; clearTimeout(timer) }
  }, [status, signal, returned])

  async function connect() {
    setMessage('')
    setLoading(true)
    try {
      const { url } = await swiggy<{ url: string }>('connect', signal, {})
      const destination = new URL(url)
      if (destination.origin !== 'https://mcp.swiggy.com' || destination.pathname !== '/auth/authorize' ||
          destination.searchParams.get('redirect_uri') !== window.location.origin + '/v1/swiggy/callback')
        throw new DiscoveryError(400, 'SWIGGY_CALLBACK')
      window.location.assign(destination.href)
    } catch (error) {
      setMessage(explain(error))
      if (error instanceof DiscoveryError && ['SESSION', 'OFFLINE', 'API'].includes(error.code))
        setStatus('failed')
    } finally { setLoading(false) }
  }

  async function disconnect() {
    setSearchTime(0)
    show(undefined)
    choose(undefined)
    setLoading(true)
    setMessage('')
    try {
      await swiggy('disconnect', signal, {})
      setStatus('disconnected')
    } catch (error) {
      setMessage(explain(error))
    } finally { setLoading(false) }
  }

  async function request(body: object) {
    setMessage('')
    setLoading(true)
    show(undefined)
    try {
      const data = await swiggy<SwiggyResult>('discover', signal, body)
      if (data.kind === 'restaurants') setSearchTime(Date.now())
      show(data)
    } catch (e) {
      if (e instanceof DiscoveryError && e.status === 401) {
        setSearchTime(0)
        choose(undefined)
        setStatus(e.code === 'SESSION' ? 'failed' : 'disconnected')
        setMessage(explain(e))
      } else if (e instanceof DiscoveryError && e.status === 409) {
        choose(undefined)
        setMessage('Search again and select an open restaurant.')
      } else setMessage(explain(e))
    } finally { setLoading(false) }
  }

  function search() {
    setSearchTime(0)
    setMessage('')
    show(undefined)
    choose(undefined)
    setDish('')
    const denied = (error?: GeolocationPositionError) => {
      setMessage(error?.code === 1
        ? 'Location permission denied. Allow location for this site in your browser settings, then retry.'
        : 'Location unavailable. Check location services and try again or choose Campus+ Demo.')
      setLoading(false)
    }
    if (!navigator.geolocation) return denied()
    setLoading(true)
    navigator.geolocation.getCurrentPosition(({ coords: { latitude, longitude } }) => {
      if (!signal.aborted)
        void request({ action: 'restaurants', query, approved: true, location: { latitude, longitude } })
    }, denied, { timeout: 10000 })
  }

  const ready = status === 'ready'
  const menu = results?.kind === 'menu' ? results : undefined
  return (
    <div className="conversation stack mt-5" style={{ overflowWrap: 'anywhere' }}>
      {message && <p className="warning" role="alert">{message}</p>}
      {status === 'mock' && (
        <p className="panel" role="status">
          You’re using the offline demo. Open the discovery-enabled Campus+ site to connect Swiggy.
        </p>
      )}
      {status === 'disabled' && <p className="panel" role="status">{messages.SWIGGY_DISABLED}</p>}
      {status === 'mismatch' && <p className="panel" role="status">{messages.SWIGGY_CALLBACK}</p>}
      {status === 'failed' && (
        <button className="outline" onClick={() => { setMessage(''); setStatus('checking') }}>
          Retry connection
        </button>
      )}
      {status === 'checking' && <p role="status">Checking Swiggy access…</p>}
      {status === 'disconnected' && (
        <div className="panel stack">
          <p>{disconnected}</p>
          <button className="primary" disabled={loading} onClick={connect}>Connect Swiggy</button>
        </div>
      )}
      {status === 'pending' && <p role="status">Authorization is pending. Cancel to start again.</p>}
      {ready && (
        <form className="panel stack" onSubmit={(e) => { e.preventDefault(); search() }}>
          <Field label="Restaurant, cuisine or dish">
            <input required maxLength={120} value={query} placeholder="Try biryani"
              onChange={(e) => setQuery(e.target.value)} />
          </Field>
          <label className="row">
            <input type="checkbox" required disabled={loading} onChange={(e) => {
              if (!e.target.checked) {
                setSearchTime(0)
                show(undefined)
                choose(undefined)
              }
            }} />
            Share my current location with Swiggy for this restaurant and menu search.
          </label>
          <button className="primary" disabled={loading || !query.trim()}>Find restaurants</button>
        </form>
      )}
      {loading && <p role="status">Connecting to Swiggy…</p>}
      {ready && (results || selected) && (
        <div className="row" style={{ padding: 8, gap: 8, fontSize: 16 }}>
          <img src="/swiggy-square.jpg" alt="" width="32" height="32" style={{ borderRadius: '20%' }} />
          Powered by Swiggy
        </div>
      )}
      {results?.kind === 'restaurants' && (
        results.restaurants.length ? results.restaurants.map((r, index) => {
          const eta = estimate(r.deliveryTimeRange, r.deliveryTimeMinutes)
          return (
            <article key={index} className="panel stack">
              <h3>{r.name}</h3>
              <p>{[r.areaName, r.cuisines?.join(', ')].filter(Boolean).join(' · ')}</p>
              <p>{r.availabilityStatus ?? 'Availability unknown'}{eta && ' · Estimated delivery ' + eta}</p>
              {r.id && r.availabilityStatus === 'OPEN' && (
                <button className="outline" disabled={loading} onClick={() => {
                  choose(r)
                  void request({ action: 'menu', restaurantId: r.id })
                }}>View menu</button>
              )}
            </article>
          )
        }) : <p>No restaurants found for this search.</p>
      )}
      {selected && ready && (
        <div className="panel stack">
          <h3>{selected.name}</h3>
          {menu?.restaurant.isOpen === false ? <p>Restaurant closed. Choose another restaurant.</p> : (
            <>
              {menu && estimate(menu.restaurant.slaString, menu.restaurant.deliveryTime) && (
                <p>Estimated delivery {estimate(menu.restaurant.slaString, menu.restaurant.deliveryTime)}</p>
              )}
              <p>Menu prices only. Final charges, taxes and delivery fees may vary.</p>
              <form className="stack" onSubmit={(e) => {
                e.preventDefault()
                void request({ action: 'dish', query: dish, restaurantId: selected.id })
              }}>
                <Field label="Search this menu">
                  <input required maxLength={120} value={dish} onChange={(e) => setDish(e.target.value)} />
                </Field>
                <div className="row wrap">
                  <button className="outline" disabled={loading || !dish.trim()}>Find dish</button>
                  {!menu && <button type="button" className="textlink" disabled={loading}
                    onClick={() => request({ action: 'menu', restaurantId: selected.id })}>Browse menu</button>}
                </div>
              </form>
              {menu?.categories.map((c, i) => (
                <section className="stack" key={i}>
                  <h3>{c.title}</h3>
                  <Dishes items={c.items} />
                  {c.hasMoreItems && <small>Search this menu for more dishes.</small>}
                </section>
              ))}
              {menu && !menu.categories.length && <p>No menu items returned.</p>}
              {menu?.hasMore && <button className="outline" disabled={loading}
                onClick={() => request({ action: 'menu', restaurantId: selected.id, page: menu.page + 1 })}>
                Next menu page
              </button>}
              {results?.kind === 'dishes' && (
                <>
                  <Dishes items={results.items} />
                  {results.hasMore && <small>More matches available. Refine your dish search.</small>}
                </>
              )}
            </>
          )}
        </div>
      )}
      {(ready || status === 'pending') && (
        <button className="textlink" disabled={loading} onClick={disconnect}>
          {ready ? 'Disconnect Swiggy' : 'Cancel connection'}
        </button>
      )}
    </div>
  )
}
