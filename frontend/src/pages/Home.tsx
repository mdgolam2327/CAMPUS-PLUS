import { art } from '../utils/art'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronRight, Clock3, MapPin, Wallet, TicketPercent } from 'lucide-react'
import { routes, services } from '../data/catalog'
import { useDemo } from '../store'
import { activePass, canJoin, money, savings, time } from '../utils/commerce'
import { Section, Empty } from '../components/ui'
import { SearchBar } from '../components/Search'
import { MealCard, KitchenCard } from '../features/Explore'
import { DropCard } from '../features/Drops'
import { DemandCard } from '../features/Bids'
export default function Home() {
  const s = useDemo(),
    u = s.student
  const drops = s.drops.filter((d) => d.campus === u.campus && canJoin(d, s.now))
  const bids = s.demands.filter((d) => d.campus === u.campus && !d.ordered && d.deadline > s.now)
  const meals = s.items
    .filter((m) => m.available && (u.diet === 'Any' || m.veg === (u.diet === 'Vegetarian')))
    .sort(
      (a, b) =>
        Number(u.cuisines.includes(s.shops[b.kitchen].cuisine)) -
        Number(u.cuisines.includes(s.shops[a.kitchen].cuisine)),
    )
  const active = s.orders.find((o) => o.stage < 6)
  return (
    <>
      {active && (
        <Link className="notice between" to={'/orders/' + active.id}>
          Order #{active.id} · {active.point}
          <b>Track order →</b>
        </Link>
      )}
      <div className="hero">
        <svg className="orbit" viewBox="0 0 500 300" aria-hidden="true">
          <circle cx="286" cy="175" r="209" />
          <circle cx="286" cy="175" r="226" strokeDasharray="6 8" />
          <path
            strokeWidth="4"
            strokeLinecap="round"
            d="m46 77 14 10m-20 6 14 3m10-29 5 14M445 219l15-4m-12 15 16 4m-19 7 12 10"
          />
        </svg>
        <img
          className="herofood"
          src={art('/images/hero.webp')}
          alt="Chicken biryani with lime, mint and raita"
        />
        <div className="herocopy">
          <div className="greet">
            Hey, {u.name.split(' ')[0]}! <span>👋</span>
          </div>
          <h1>
            What would you like to <em>eat today?</em>
          </h1>
          <SearchBar />
          <div className="budgets">
            {[79, 99, 149, 199].map((b) => (
              <Link to={'/explore?budget=' + b} key={b}>
                Under ₹{b}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <nav aria-label="Campus services" className="services">
        {services.map((name, i) => (
          <Link key={name} to={routes[i]}>
            <img alt="" src={art('/images/service' + i + '.webp')} />
            <div>
              <strong>{name}</strong>
              <small>
                {
                  [
                    'Share delivery',
                    activePass(s) ? s.pass.remaining + ' meals left' : 'View plans',
                    'Bid together',
                    'Homemade food',
                    'Name your price',
                  ][i]
                }
              </small>
            </div>
            <ChevronRight size={16} />
          </Link>
        ))}
      </nav>
      <Section title="CampusDrops near you" live to="/drops">
        {drops.length ? (
          <div className="grid3 rail">
            {drops.slice(0, 3).map((d) => (
              <DropCard d={d} key={d.id} />
            ))}
          </div>
        ) : (
          <Empty title="Today’s shared slots have closed" />
        )}
      </Section>
      <div className="benefits">
        <Link to="/pass">
          <TicketPercent />
          <div>
            FoodPass <b>{s.pass.remaining} meal credits</b>
          </div>
          <ChevronRight />
        </Link>
        <Link to="/profile">
          <Wallet />
          <div>
            Your savings <b>{money(savings(s))} this month</b>
          </div>
          <ChevronRight />
        </Link>
      </div>
      <Section title="Budget bites" sub="Meal prices before delivery" to="/explore?budget=99">
        <div className="grid4 rail">
          {meals
            .filter((m) => m.price <= 99)
            .slice(0, 4)
            .map((m) => (
              <MealCard key={m.id} m={m} />
            ))}
        </div>
      </Section>
      <Section title="Live CampusBids" to="/bids">
        {bids.length ? (
          <div className="grid3 rail">
            {bids.slice(0, 3).map((d) => (
              <DemandCard key={d.id} d={d} />
            ))}
          </div>
        ) : (
          <Link to="/bids/new" className="outline">
            Start a demand
          </Link>
        )}
      </Section>
      <Section title="A taste of home" to="/chefs">
        <div className="grid4 rail">
          {meals
            .filter((m) => m.kitchen >= 12)
            .slice(0, 4)
            .map((m) => (
              <MealCard key={m.id} m={m} />
            ))}
        </div>
      </Section>
      <Section title="Popular restaurants" to="/explore?restaurants=1">
        <div className="grid4 rail">
          {s.shops.slice(0, 4).map((k) => (
            <KitchenCard key={k.id} k={k} />
          ))}
        </div>
      </Section>
      <Section title="Upcoming pickup slots" to="/campus">
        <div className="grid3 rail">
          {drops
            .slice()
            .sort((a, b) => a.time - b.time)
            .slice(0, 3)
            .map((d) => (
              <Link key={d.id} className="panel stack" to={'/drops/' + d.id}>
                <b className="row">
                  <MapPin size={18} />
                  {d.point}
                </b>
                <p className="row">
                  <Clock3 size={16} />
                  {time(d.time)} · {s.shops[d.kitchen].name}
                  <ArrowRight className="ml-auto" size={16} />
                </p>
              </Link>
            ))}
        </div>
      </Section>
    </>
  )
}
