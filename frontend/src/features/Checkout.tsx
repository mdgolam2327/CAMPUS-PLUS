import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bike, Trash2 } from 'lucide-react'
import { Empty, Page, Photo, Qty, Field } from '../components/ui'
import { send, useDemo } from '../store'
import { itemById, points } from '../data/catalog'
import {
  compatible,
  eligible,
  fee,
  money,
  quote,
  slots,
  time,
  portions,
  lines,
} from '../utils/commerce'
import type { Cart, Quote } from '../types'
export function Bill({ bill: b }: { bill: Quote }) {
  return (
    <div className="stack bill">
      <div className="between">
        Food subtotal <b>{money(b.subtotal)}</b>
      </div>
      <div className="between">
        Meal discount <b>− {money(b.discount)}</b>
      </div>
      <div className="between">
        {b.count ? 'CampusDrop' : 'Individual delivery'}{' '}
        <b>
          {!!b.count && <s>₹30 </s>}
          {money(b.fee)}
        </b>
      </div>
      {!!b.credit && (
        <div className="between success">
          FoodPass <b>− {money(b.credit)}</b>
        </div>
      )}
      <div className="between total">
        Total payable <b>{money(b.total)}</b>
      </div>
      {!!b.count && (
        <small className="success">CampusDrop saves {money(30 - b.fee)} on delivery</small>
      )}
    </div>
  )
}
export default function Checkout() {
  const s = useDemo(),
    c = s.cart,
    nav = useNavigate(),
    [pending, changePending] = useState(0),
    [busy, set] = useState(false),
    [note, setNote] = useState(c?.note ?? '')
  if (!c) return <Empty title="Your cart is empty" />
  const m = itemById(s.items, c.item),
    k = s.shops[m.kitchen],
    bill = s.serverQuote ?? quote(s, c),
    bid = c.bid !== undefined
  const scheduled = c.scheduleId !== undefined
  const rows = lines(c),
    totalQty = portions(c)
  const menu = s.items.filter(
    (x) => x.kitchen === k.id && x.available && !rows.some((l) => l.item === x.id),
  )
  const drop = compatible(s, k.id, c),
    times = slots(s, k.id, c.point)
  async function edit(changes: Partial<Cart>) {
    changePending((n) => n + 1)
    const result = await send({ type: 'cart', cart: { ...c!, note, ...changes } })
    if (!result && changes.note !== undefined) setNote(c!.note)
    changePending((n) => n - 1)
  }
  async function pay() {
    if (busy || pending || !c) return
    set(true)
    const result = await send({ type: 'pay', id: c.id, total: bill.total })
    if (result) nav('/orders/' + c.id, { replace: true })
    else set(false)
  }
  return (
    <Page title="Review your order" sub="Demo checkout · one kitchen per order · no real payments">
      <div className="checkout">
        <div className="stack">
          <div className="panel stack">
            <div className="between">
              <h3>{k.name}</h3>
              <button
                className="round"
                aria-label="Remove from cart"
                onClick={() => send({ type: 'empty' })}
              >
                <Trash2 size={18} />
              </button>
            </div>
            {rows.map((l, index) => {
              const dish = itemById(s.items, l.item)
              return (
                <div key={l.item} className="row wrap">
                  <Photo id={dish.image} cls="thumb" />
                  <div className="grow">
                    <b>{dish.name}</b>
                    <p>{money(bid ? bill.subtotal - bill.discount : dish.price)} each</p>
                  </div>
                  {bid ? (
                    <b>1 portion</b>
                  ) : (
                    <Qty
                      n={l.quantity}
                      max={10 - totalQty + l.quantity}
                      set={(quantity) =>
                        edit(
                          index
                            ? {
                                extras: c.extras!.map((x) =>
                                  x.item === l.item ? { ...x, quantity } : x,
                                ),
                              }
                            : { quantity },
                        )
                      }
                    />
                  )}
                  {rows.length > 1 && (
                    <button
                      className="round"
                      aria-label={'Remove ' + dish.name}
                      onClick={() => {
                        const [first, ...extras] = rows.filter((x) => x.item !== l.item)
                        edit({ ...first, extras })
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              )
            })}
            {!bid && !c.expires && totalQty < 10 && menu.length > 0 && (
              <Field label="Add another dish">
                <select
                  value=""
                  onChange={(e) =>
                    edit({ extras: [...(c.extras ?? []), { item: +e.target.value, quantity: 1 }] })
                  }
                >
                  <option value="" disabled>
                    More from {k.name}
                  </option>
                  {menu.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {money(x.price)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Special instructions">
              <input
                value={note}
                maxLength={120}
                placeholder="Less spice, extra chutney…"
                onChange={(e) => {
                  setNote(e.target.value)
                  edit({ note: e.target.value })
                }}
              />
            </Field>
          </div>
          <div className="panel stack">
            <h3>Scheduled pickup</h3>
            <div className="split">
              <Field label="Pickup point">
                <select
                  disabled={bid || scheduled}
                  value={c.point}
                  onChange={(e) => {
                    const point = points[e.target.selectedIndex]
                    edit({ point, time: slots(s, k.id, point)[0], drop: undefined })
                  }}
                >
                  {points.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
              <Field label="Time">
                <select
                  disabled={bid || scheduled}
                  value={c.time}
                  onChange={(e) => edit({ time: +e.target.value, drop: undefined })}
                >
                  {[...new Set([c.time, ...times])]
                    .sort((a, b) => a - b)
                    .map((t) => (
                      <option key={t} value={t}>
                        {time(t)}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
            {drop ? (
              <label className="notice row">
                <input
                  type="checkbox"
                  checked={c.drop === drop.id}
                  onChange={(e) => edit({ drop: e.target.checked ? drop.id : undefined })}
                />
                <Bike size={24} />
                CampusDrop · {drop.count} joined · {money(fee(drop.count + Number(!drop.joined)))}{' '}
                delivery
              </label>
            ) : (
              <p>No compatible drop for this slot. Individual delivery is ₹30.</p>
            )}
            {c.drop !== undefined && !drop && (
              <button disabled={bid} className="outline" onClick={() => edit({ drop: undefined })}>
                Remove closed drop
              </button>
            )}
            {!bid && !scheduled && (
              <>
                <div className="flex flex-wrap gap-2">
                  {s.drops
                    .filter(
                      (d) =>
                        d.campus === c.campus &&
                        d.kitchen === k.id &&
                        d.cutoff > s.now &&
                        !d.paid &&
                        (d.count < d.capacity || d.joined) &&
                        d.id !== c.drop,
                    )
                    .map((d) => (
                      <button
                        key={d.id}
                        className="textlink"
                        onClick={() => edit({ drop: d.id, time: d.time, point: d.point })}
                      >
                        Join {d.point} · {time(d.time)} →
                      </button>
                    ))}
                </div>
                {'chef' in k && !scheduled && (
                  <Field label="Recurring meal · confirm each future order separately">
                    <select value={c.repeat} onChange={(e) => edit({ repeat: e.target.value })}>
                      <option>Once</option>
                      <option>Daily</option>
                      <option>Weekdays</option>
                      <option>Weekly</option>
                    </select>
                  </Field>
                )}
              </>
            )}
          </div>
          <div className="panel stack">
            <h3>Payment method</h3>
            {(['FoodPass', 'UPI', 'Demo wallet'] as const).map((method) => (
              <label key={method} className="paymethod">
                <input
                  type="radio"
                  name="pay"
                  checked={c.method === method}
                  disabled={method === 'FoodPass' && !bill.passOK}
                  onChange={() => edit({ method })}
                />
                <div>
                  <b>{method}</b>
                  {method === 'FoodPass' ? (
                    <p>
                      {bill.passOK
                        ? `${totalQty} of ${s.pass.remaining} credits + ${money(bill.fee)} via demo wallet, normally ${money(bill.subtotal - bill.discount + bill.fee)}`
                        : rows.every((l) => eligible(s, itemById(s.items, l.item)))
                          ? 'Check credits or resume your pass'
                          : 'Meal ineligible'}
                    </p>
                  ) : (
                    <p>Simulated payment</p>
                  )}
                </div>
              </label>
            ))}
          </div>
        </div>
        <div className="panel stack summary checkout-summary">
          <h3>Bill details</h3>
          <Bill bill={bill} />
          {c.limit !== undefined && <small>Budget cap · {money(c.limit)}</small>}
          {bill.error && (
            <div role="alert" className="warning">
              {bill.error}{' '}
              <Link className="underline" to={bid ? '/bids' : '/explore'}>
                Browse alternatives
              </Link>
            </div>
          )}
          <small>Simulated only. No money will move.</small>
          <button
            className="primary desktop-confirm"
            disabled={busy || pending > 0 || !!bill.error}
            onClick={pay}
          >
            Confirm & pay {money(bill.total)}
          </button>
        </div>
      </div>
      <div className="phone-confirm">
        <button className="primary" disabled={busy || pending > 0 || !!bill.error} onClick={pay}>
          Confirm & pay {money(bill.total)}
        </button>
      </div>
    </Page>
  )
}
