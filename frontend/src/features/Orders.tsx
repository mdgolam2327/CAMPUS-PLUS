import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMemo } from 'react'
import QRCode from 'qrcode'
import { motion } from 'framer-motion'
import { Bike, Check, MapPin, Store, ChevronRight, Star } from 'lucide-react'
import { send, useDemo } from '../store'
import { itemById, stages } from '../data/catalog'
import { money, time, lineSummary } from '../utils/commerce'
import { Empty, Page, Photo, Section, Sheet, useCart } from '../components/ui'
import { nextOccurrence } from '../utils/commerce'
import { Bill } from './Checkout'
export function Orders() {
  const s = useDemo(),
    cart = useCart()
  return (
    <Page title="Your orders" sub="Track deliveries, manage recurring meals and review orders.">
      {!!s.schedules.length && (
        <Section title="Scheduled meals">
          <div className="grid3">
            {s.schedules.map((c) => (
              <div className="panel stack" key={c.id}>
                <b>{lineSummary(s, c)}</b>
                <p>
                  {c.repeat} · next {time(nextOccurrence(c.time, c.repeat, s.now))} · {c.point}
                </p>
                <button
                  className="outline"
                  onClick={() =>
                    cart({
                      ...c,
                      campus: s.student.campus,
                      drop: undefined,
                      expires: undefined,
                      repeat: 'Once',
                      time: nextOccurrence(c.time, c.repeat, s.now),
                      limit: undefined,
                      method: 'UPI',
                      scheduleId: c.id,
                    })
                  }
                >
                  Review next meal
                </button>
                <button
                  className="textlink"
                  onClick={() => send({ type: 'removeSchedule', id: c.id })}
                >
                  Stop schedule
                </button>
              </div>
            ))}
          </div>
        </Section>
      )}
      <div className="stack">
        {s.orders.map((o) => {
          const m = itemById(s.items, o.item)
          return (
            <Link key={o.id} className="panel row" to={'/orders/' + o.id}>
              <Photo id={m.image} cls="thumb" />
              <div className="grow">
                <b>{lineSummary(s, o)}</b>
                <p>
                  #{o.id} · {o.sample ? 'Previous week' : time(o.time)} · {o.point}
                </p>
                <b className="success">{stages[o.stage]}</b>
              </div>
              <strong>{money(o.payment.total)}</strong>
              <ChevronRight size={16} />
            </Link>
          )
        })}
      </div>
    </Page>
  )
}
export function PickupQR({ id, proof }: { id: number; proof?: string }) {
  const { size, path } = useMemo(() => {
    const matrix = QRCode.create(proof ?? 'campus-demo:pickup:' + id, {
      errorCorrectionLevel: 'M',
    }).modules
    let path = ''
    for (let y = 0; y < matrix.size; y++)
      for (let x = 0; x < matrix.size; x++) {
        if (matrix.get(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'
      }
    return { path, size: matrix.size + 8 }
  }, [id, proof])
  return (
    <svg
      role="img"
      aria-label="Individual pickup QR code"
      width={size * 6}
      height={size * 6}
      viewBox={'0 0 ' + size + ' ' + size}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} />
    </svg>
  )
}
export function Tracking() {
  const { id } = useParams(),
    s = useDemo(),
    o = s.orders.find((x) => x.id === Number(id)),
    [help, set] = useState(''),
    [stars, rate] = useState(0),
    [review, write] = useState('')

  if (!o) return <Empty title="Order unavailable" />
  const m = itemById(s.items, o.item),
    done = o.stage === 6
  return (
    <Page
      title={'Order #' + o.id}
      back="/orders"
      sub={s.shops[m.kitchen].name + ' · ' + o.point + ' · ' + time(o.time)}
      action={
        <button className="outline" onClick={() => set('Choose a topic for simulated assistance.')}>
          Help
        </button>
      }
    >
      <div className="checkout">
        <div className="stack">
          <div className="panel stack">
            <div className="row">
              <motion.div className="check" initial={{ scale: 0.85 }} animate={{ scale: 1 }}>
                <Check />
              </motion.div>
              <div>
                <h2>{stages[o.stage]}</h2>
                <p>
                  {done
                    ? 'Pickup complete'
                    : o.stage === 7
                      ? 'Simulated refund completed'
                      : 'Estimated pickup · ' + time(o.time)}
                </p>
              </div>
            </div>
            {o.stage < 6 && (
              <div className="route">
                <Store />
                <div>
                  <Bike style={{ left: o.stage * 18 + '%' }} />
                </div>
                <MapPin />
              </div>
            )}
            {o.stage === 5 && (
              <div className="stack items-center">
                <b>Show this demo QR at {o.point}</b>
                <PickupQR id={o.id} proof={o.pickupProof} />
                <button
                  className="primary"
                  onClick={() => send({ type: 'advance', id: o.id }, 'Collected · savings updated')}
                >
                  Simulate scan & collect
                </button>
              </div>
            )}
            {done && (
              <div className="notice">
                Net savings {money(o.quote.saved)} ·{' '}
                <Link to="/profile" className="underline">
                  View savings
                </Link>
              </div>
            )}
            {o.stage !== 7 && (
              <ol className="timeline">
                {stages.slice(0, 7).map((name, i) => (
                  <li key={name} className={o.stage >= i ? 'reached' : ''}>
                    <i />
                    {name}
                  </li>
                ))}
              </ol>
            )}
            {o.stage < 5 && (
              <>
                <p>
                  {o.stage < 3
                    ? 'Switch to Partner to update preparation or simulate the next step.'
                    : 'Delivery advances every 20 demo seconds.'}
                </p>
                <button className="outline" onClick={() => send({ type: 'advance', id: o.id })}>
                  Simulate · {stages[o.stage + 1]}
                </button>
              </>
            )}
            {o.stage < 2 && (
              <button className="textlink" onClick={() => send({ type: 'cancel', id: o.id })}>
                Cancel and refund
              </button>
            )}
          </div>
          {done && (
            <div className="panel stack">
              <h3>{o.rating ? 'Your review' : 'How was your meal?'}</h3>
              <div className="row">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    disabled={!!o.rating}
                    aria-label={n + ' stars'}
                    onClick={() => rate(n)}
                  >
                    <Star color="#e38900" fill={(o.rating ?? stars) >= n ? 'orange' : 'none'} />
                  </button>
                ))}
              </div>
              {o.rating ? (
                <p>{o.review}</p>
              ) : (
                <>
                  <input
                    aria-label="Write a review"
                    value={review}
                    onChange={(e) => write(e.target.value)}
                    placeholder="Leave a demo review"
                    maxLength={180}
                  />
                  <button
                    className="primary"
                    disabled={!stars}
                    onClick={() =>
                      send({ type: 'review', id: o.id, rating: stars, review }, 'Review submitted')
                    }
                  >
                    Submit review
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        <div className="panel stack summary">
          <Photo id={m.image} cls="banner" />
          <h3>{lineSummary(s, o)}</h3>
          <p>
            {o.method} · {o.service} · {o.note}
          </p>
          <Bill bill={o.quote} />
        </div>
      </div>
      {help && (
        <Sheet title="Demo support" close={() => set('')}>
          <p>{help}</p>
          <button
            className="soft"
            onClick={() =>
              set(stages[o.stage] + ' · Pickup point is ' + o.point + ' at ' + time(o.time) + '.')
            }
          >
            Where is my order?
          </button>
          <button
            className="soft"
            onClick={() =>
              set(
                'Cancel before preparation to restore your demo payment and credits. No real funds are processed.',
              )
            }
          >
            Refunds
          </button>
        </Sheet>
      )}
    </Page>
  )
}
