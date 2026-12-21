import { useState } from 'react'
import { Pause, Play, Send, TicketCheck } from 'lucide-react'
import { send, useDemo } from '../store'
import { plans } from '../data/catalog'
import { activePass, eligible, money } from '../utils/commerce'
import { Empty, Field, Page, Section, Sheet } from '../components/ui'
import { MealCard } from './Explore'
export default function Pass() {
  const s = useDemo(),
    p = s.pass,
    [sheet, set] = useState(-1),
    [friend, pick] = useState('Diya · Room 12'),
    [price, change] = useState(110)
  const paused = p.pausedAt !== undefined,
    days = Math.max(0, Math.ceil((p.expires - (p.pausedAt ?? s.now)) / 86400)),
    food = s.items.filter((m) => eligible(s, m) && m.available)
  return (
    <Page
      title="FoodPass"
      sub="Simulated plans · Each credit covers one eligible portion. Delivery is extra."
    >
      <div className="split">
        <div className="membership stack">
          <div className="between">
            <b>Campus+ / {plans[p.plan].name}</b>
            <TicketCheck />
          </div>
          <div>
            <h1>
              {p.remaining} <small>of {plans[p.plan].meals} meals</small>
            </h1>
            <progress max={plans[p.plan].meals} value={p.remaining} />
          </div>
          <div className="between">
            <b>{s.student.name}</b>
            <span>
              {paused ? 'Paused · ' : ''}
              {days} days left
            </span>
          </div>
        </div>
        <div className="panel stack">
          <h3>
            {paused
              ? 'Membership paused'
              : days <= 5
                ? 'Your pass expires soon'
                : 'Manage your pass'}
          </h3>
          <p>
            {days} days remaining. Pause to freeze validity. A transfer moves one unused credit to a
            fictional friend.
          </p>
          <div className="row wrap">
            <button
              className="outline"
              disabled={!days}
              onClick={() => send({ type: 'passToggle' })}
            >
              {paused ? (
                <>
                  <Play size={16} />
                  Resume
                </>
              ) : (
                <>
                  <Pause size={16} />
                  Pause
                </>
              )}
            </button>
            <button
              className="outline"
              disabled={!activePass(s) || !p.remaining}
              onClick={() => set(3)}
            >
              <Send size={15} />
              Transfer credit
            </button>
          </div>
          <details>
            <summary>Usage history</summary>
            {p.history.map((h, i) => (
              <p className="mt-2" key={i}>
                {h}
              </p>
            ))}
          </details>
        </div>
      </div>
      <Section
        title="Compare 30-day plans"
        sub="Projected savings assume you use all credits. Delivery fees are unchanged."
      >
        <div className="row wrap mb-5">
          <label htmlFor="average">Your usual meal · {money(price)}</label>
          <input
            id="average"
            type="range"
            min={50}
            max={200}
            value={price}
            onChange={(e) => change(+e.target.value)}
          />
        </div>
        <div className="grid3">
          {plans.map((plan, i) => (
            <div key={i} className="panel stack">
              <h3>{plan.name}</h3>
              <h2>
                {money(plan.price)} <small>· {plan.meals} meals</small>
              </h2>
              <p>
                Normally {money(price * plan.meals)} ·{' '}
                {price * plan.meals >= plan.price ? 'Save ' : 'Extra '}
                {money(Math.abs(price * plan.meals - plan.price))}
              </p>
              <button className="outline" onClick={() => set(i)}>
                Buy plan
              </button>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Redeem a meal" sub="Select FoodPass during checkout.">
        {food.length ? (
          <div className="grid4">
            {food.map((m) => (
              <MealCard key={m.id} m={m} />
            ))}
          </div>
        ) : (
          <Empty />
        )}
      </Section>
      {sheet >= 0 && (
        <Sheet title={sheet === 3 ? 'Transfer a meal' : plans[sheet].name} close={() => set(-1)}>
          {sheet === 3 ? (
            <>
              <Field label="Demo friend">
                <select value={friend} onChange={(e) => pick(e.target.value)}>
                  <option>Diya · Room 12</option>
                  <option>Kabir · Room 24</option>
                </select>
              </Field>
              <button
                className="primary"
                onClick={async () => {
                  if (
                    await send(
                      { type: 'transfer', friend, version: p.version },
                      'One meal sent to ' + friend,
                    )
                  )
                    set(-1)
                }}
              >
                Send 1 credit
              </button>
            </>
          ) : (
            <>
              <p>
                This replaces your current plan and its {p.remaining} unused credits.{' '}
                {plans[sheet].meals} new credits will be valid for 30 demo days.
              </p>
              <button
                className="primary"
                onClick={async () => {
                  if (
                    await send(
                      { type: 'purchase', plan: sheet, version: p.version },
                      'New FoodPass activated',
                    )
                  )
                    set(-1)
                }}
              >
                Pay {money(plans[sheet].price)} · demo wallet
              </button>
            </>
          )}
        </Sheet>
      )}
    </Page>
  )
}
