import { art } from '../utils/art'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ArrowRight } from 'lucide-react'
import { Avatar, Field, Page, Section } from '../components/ui'
import { campuses, cuisines, points } from '../data/catalog'
import { send, toast, useDemo } from '../store'
import { money, savings } from '../utils/commerce'
import { KitchenCard, MealCard } from '../features/Explore'
import { useBudgetForm } from '../services/form'
export function Settings({ close }: { close: () => void }) {
  const student = useDemo((s) => s.student),
    [u, set] = useState(student),
    form = useBudgetForm(student.budget)
  const location = campuses[u.campus]
  return (
    <form
      className="stack"
      onSubmit={form.submit(async (budget) => {
        const valid = z.number().int().min(30).max(2000).safeParse(Number(budget))
        if (!valid.success) return toast('Budget must be between ₹30 and ₹2,000.')
        if (
          await send(
            { type: 'profile', student: { ...u, budget: valid.data } },
            'Preferences saved',
          )
        )
          close()
      })}
    >
      <Field label="College">
        <select
          value={location.college}
          onChange={(e) => set({ ...u, campus: e.target.selectedIndex * 2 })}
        >
          {campuses
            .filter((c) => c.id % 2 === 0)
            .map((c) => (
              <option key={c.id}>{c.college}</option>
            ))}
        </select>
      </Field>
      <div className="split">
        <Field label="Campus">
          <select value={u.campus} onChange={(e) => set({ ...u, campus: +e.target.value })}>
            {campuses
              .filter((c) => c.college === location.college)
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Residence">
          <select value={u.residence} onChange={(e) => set({ ...u, residence: e.target.value })}>
            <option>Hostel</option>
            <option>PG</option>
            <option>Day scholar</option>
          </select>
        </Field>
      </div>
      <Field label="Preferred pickup">
        <select
          value={u.point}
          onChange={(e) => set({ ...u, point: points[e.target.selectedIndex] })}
        >
          {points.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </Field>
      <div className="split">
        <Field label="Food preference">
          <select value={u.diet} onChange={(e) => set({ ...u, diet: e.target.value })}>
            <option>Any</option>
            <option>Vegetarian</option>
            <option>Non-veg</option>
          </select>
        </Field>
        <Field label="Preferred language">
          <select value={u.language} onChange={(e) => set({ ...u, language: e.target.value })}>
            <option>English</option>
            <option>Hindi</option>
            <option>Bengali</option>
          </select>
        </Field>
      </div>
      <Field label="Daily food budget (₹)">
        <input type="number" required min="30" max="2000" {...form.input} />
      </Field>
      <b>Favourite cuisines</b>
      <div className="chips">
        {cuisines.map((c) => (
          <button
            key={c}
            type="button"
            className={u.cuisines.includes(c) ? 'selected' : ''}
            onClick={() =>
              set({
                ...u,
                cuisines: u.cuisines.includes(c)
                  ? u.cuisines.filter((v) => v !== c)
                  : [...u.cuisines, c],
              })
            }
          >
            {c}
          </button>
        ))}
      </div>
      {u.campus !== student.campus && (
        <p>Changing campus will clear your current cart and search.</p>
      )}
      <button className="primary">Save preferences</button>
    </form>
  )
}
export function Welcome() {
  const [step, next] = useState(0),
    nav = useNavigate()
  return (
    <div className="narrow panel stack welcome">
      {step === 0 ? (
        <>
          <img src={art('/images/hero.webp')} alt="" className="w-56 mx-auto" />
          <h1>Welcome to Campus+</h1>
          <h3>Your Campus. Your Food. Your Budget.</h3>
          <p>Join campus deliveries, request better prices and find food that feels like home.</p>
          <button className="primary" onClick={() => nav('/')}>
            Continue with Demo Account
          </button>
          <button className="outline" onClick={() => next(1)}>
            Set up student profile
          </button>
        </>
      ) : step === 1 ? (
        <>
          <h2>Verify demo mobile</h2>
          <p>Fictional number · +91 00000 00000</p>
          <p>No message will be sent. Enter the demo code 1234.</p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              next(2)
            }}
          >
            <Field label="Demo code">
              <input required inputMode="numeric" pattern="1234" title="Use 1234" maxLength={4} />
            </Field>
            <button className="primary">Verify demo code</button>
          </form>
        </>
      ) : (
        <>
          <h2>Make it yours</h2>
          <Settings close={() => nav('/')} />
        </>
      )}
    </div>
  )
}
export function Profile() {
  const s = useDemo(),
    u = s.student,
    nav = useNavigate()
  return (
    <Page title="Your profile">
      <div className="split">
        <div className="panel stack">
          <div className="row">
            <Avatar size={68} />
            <div>
              <h2>{u.name}</h2>
              <p>
                {campuses[u.campus].college} · {u.residence}
              </p>
            </div>
          </div>
          <h3>{money(savings(s))} saved this month</h3>
          <p>
            Collected orders in the last 30 days. Includes illustrative history and accounts for the
            cost of credits.
          </p>
          <Link className="outline" to="/pass">
            FoodPass · {s.pass.remaining} credits <ArrowRight size={16} />
          </Link>
          <Link className="soft" to="/welcome">
            View onboarding
          </Link>
        </div>
        <div className="panel stack">
          <h3>Preferences</h3>
          <Settings close={() => nav('/')} />
        </div>
      </div>
      <Section title="Saved meals">
        {s.favorites.length ? (
          <div className="grid4">
            {s.items
              .filter((m) => s.favorites.includes(m.id))
              .map((m) => (
                <MealCard key={m.id} m={m} />
              ))}
          </div>
        ) : (
          <p>Tap a heart on a meal to save it here.</p>
        )}
      </Section>
      <Section title="Following" to="/chefs">
        {s.following.length ? (
          <div className="grid4">
            {s.shops
              .filter((k) => s.following.includes(k.id))
              .map((k) => (
                <KitchenCard key={k.id} k={k} />
              ))}
          </div>
        ) : (
          <p>Follow a chef to hear when dishes return.</p>
        )}
      </Section>
    </Page>
  )
}
