import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Heart, Plus, Star } from 'lucide-react'
import { send, useDemo } from '../store'
import { cuisines } from '../data/catalog'
import { eligible, money, remaining, slots, time } from '../utils/commerce'
import { contains } from '../services/mock/search'
import type { CampusDrop, Kitchen, MenuItem } from '../types'
import {
  Avatar,
  Chips,
  Empty,
  Favorite,
  Page,
  Photo,
  Rating,
  Section,
  Sheet,
  useCart,
} from '../components/ui'
export function MealCard({ m, drop, limit }: { m: MenuItem; drop?: CampusDrop; limit?: number }) {
  const s = useDemo(),
    k = s.shops[m.kitchen],
    buy = useCart(),
    [details, set] = useState(false)
  const unavailable = !m.available || remaining(s, k.id) <= 0
  function order() {
    const point = drop?.point ?? s.student.point
    buy({
      item: m.id,
      id: 0,
      point,
      time: drop?.time ?? slots(s, k.id, point)[0],
      campus: s.student.campus,
      drop: drop?.id,
      quantity: 1,
      method: 'UPI',
      note: '',
      repeat: 'Once',
      service: drop ? 'CampusDrop' : 'chef' in k ? 'GharKaKhana' : 'Explore',
      limit,
    })
  }
  return (
    <article className="card meal">
      <div className="cover">
        <button className="size-full" aria-label={'View ' + m.name} onClick={() => set(true)}>
          <Photo id={m.image} alt={m.name} />
        </button>
        <Favorite id={m.id} />
        {eligible(s, m) && <b className="overlay">FoodPass</b>}
      </div>
      <div className="cardbody">
        <button className="foodname" onClick={() => set(true)}>
          <i className={m.veg ? 'veg' : 'veg meat'} />
          {m.name}
        </button>
        <Link className="muted" to={'/kitchen/' + k.id}>
          {k.name} · ★ {k.rating}
        </Link>
        <div className="between mt-3">
          <strong>
            {money(m.price)} <s>{money(m.original)}</s>
          </strong>
          <button className="outline small" disabled={unavailable} onClick={order}>
            {unavailable ? (
              'Sold out'
            ) : (
              <>
                Add <Plus size={15} />
              </>
            )}
          </button>
        </div>
      </div>
      {details && (
        <Sheet title={m.name} close={() => set(false)}>
          <Photo id={m.image} cls="banner" />
          <Link className="textlink" to={'/kitchen/' + k.id}>
            {k.name} <ArrowRight size={16} />
          </Link>
          <p>
            {m.veg ? 'Vegetarian' : 'Non-vegetarian'} · {k.prep} min prep
          </p>
          <h3>Ingredients</h3>
          <p>{m.ingredients}</p>
          <b>Sample allergens · {m.allergens}</b>
          <p>Illustrative menu only. Delivery and credit options are shown at checkout.</p>
          <button className="primary" disabled={unavailable} onClick={order}>
            Add for {money(m.price)}
          </button>
        </Sheet>
      )}
    </article>
  )
}
export function KitchenCard({ k }: { k: Kitchen }) {
  const s = useDemo(),
    first = s.items.find((m) => m.kitchen === k.id && m.available)
  return (
    <Link className="card" to={'/kitchen/' + k.id}>
      <div className="cover">
        <Photo id={(first ?? s.items.find((m) => m.kitchen === k.id)!).image} />
        {'chef' in k && (
          <div className="portrait">
            <Avatar size={58} id={k.portrait} />
          </div>
        )}
      </div>
      <div className="cardbody">
        <div className="between">
          <h3>{k.name}</h3>
          <Rating value={k.rating} />
        </div>
        <p>
          {k.cuisine} · {'chef' in k ? k.city + ' · ' : ''}
          {first ? k.prep + ' min' : 'Sold out'}
        </p>
      </div>
    </Link>
  )
}
export function Explore({ chefs = false }: { chefs?: boolean }) {
  const s = useDemo(),
    [params] = useSearchParams(),
    [category, change] = useState(params.has('restaurants') ? 'Restaurants' : 'Meals')
  const [term, set] = useState(''),
    [diet, pick] = useState(s.student.diet),
    [cuisine, choose] = useState('All regions'),
    [budget, price] = useState(Number(params.get('budget')) || 0)
  const shops = s.shops.filter((k) =>
    chefs
      ? 'chef' in k && (cuisine === 'All regions' || k.cuisine === cuisine)
      : category === 'Meals' || !('chef' in k),
  )
  const menu = s.items
    .filter(
      (m) =>
        shops.includes(s.shops[m.kitchen]) &&
        (diet === 'Any' || m.veg === (diet === 'Vegetarian')) &&
        (!budget || m.price <= budget),
    )
    .filter((m) => {
      const k = s.shops[m.kitchen]
      return contains(
        [m.name, k.cuisine, k.name, 'chef' in k ? k.city + ' ' + k.chef : ''].join(' '),
        term,
      )
    })
  const list = shops.filter((k) => menu.some((m) => m.kitchen === k.id))
  const request = (
    <Link
      className="outline"
      to={'/bids/new?food=' + encodeURIComponent(term) + '&cuisine=' + encodeURIComponent(cuisine)}
    >
      Request a dish
    </Link>
  )
  return (
    <Page
      title={chefs ? 'GharKaKhana' : 'Explore'}
      sub={
        chefs
          ? 'Regional meals from fictional home chefs. Preorder or schedule in checkout.'
          : 'Search the demo menu or try Reverse to find an all-inclusive price.'
      }
      action={
        chefs ? (
          request
        ) : (
          <Link className="outline" to="/reverse">
            Try Reverse
          </Link>
        )
      }
    >
      <div className="stack">
        <input
          type="search"
          aria-label="Search menu"
          value={term}
          onChange={(e) => set(e.target.value)}
          placeholder={
            chefs ? 'Search by dish, hometown or cuisine' : 'Search dishes, cuisines and kitchens'
          }
        />
        {chefs ? (
          <Chips items={['All regions', ...cuisines]} choose={choose} active={cuisine} />
        ) : (
          <Chips items={['Meals', 'Restaurants']} active={category} choose={change} />
        )}
        <div className="row wrap">
          <Chips items={['Any', 'Vegetarian', 'Non-veg']} active={diet} choose={pick} />
          <select
            aria-label="Meal price cap"
            className="compact"
            value={budget}
            onChange={(e) => price(Number(e.target.value))}
          >
            {[0, 79, 99, 149, 199].map((b) => (
              <option key={b} value={b}>
                {b ? 'Under ₹' + b : 'Any budget'}
              </option>
            ))}
          </select>
        </div>
      </div>
      {!menu.length ? (
        <Empty title="No matches yet">{request}</Empty>
      ) : (
        <>
          {(chefs || category === 'Restaurants') && (
            <Section title={chefs ? 'Meet your home chefs' : 'Restaurants'}>
              <div className="grid4">
                {list.map((k) => (
                  <KitchenCard k={k} key={k.id} />
                ))}
              </div>
            </Section>
          )}
          {category === 'Meals' && (
            <Section
              title={chefs ? 'Homemade meals' : 'On the menu'}
              sub="Meal prices exclude delivery. View a meal for ingredients and allergens."
            >
              <div className="grid4">
                {menu.map((m) => (
                  <MealCard key={m.id} m={m} />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </Page>
  )
}
export function KitchenPage() {
  const { id } = useParams(),
    s = useDemo(),
    k = s.shops[Number(id)]
  if (!k) return <Empty title="Kitchen unavailable" />
  const chef = 'chef' in k,
    following = s.following.includes(k.id)
  const menu = s.items.filter((m) => m.kitchen === k.id)
  return (
    <Page
      title={k.name}
      sub={k.cuisine + ' · ' + k.prep + ' min preparation'}
      back={chef ? '/chefs' : '/explore'}
    >
      <div className="panel stack">
        <div className="row wrap">
          {chef && <Avatar id={k.portrait} size={78} />}
          <div className="grow">
            <h3>{chef ? k.chef + ' · ' + k.city : k.name}</h3>
            <p>
              {remaining(s, k.id)} of {k.capacity} portions left today
            </p>
          </div>
          <Rating value={k.rating} />
          {chef && (
            <button
              className="outline"
              onClick={() =>
                send({ type: 'follow', id: k.id }, following ? 'Unfollowed' : 'Following ' + k.chef)
              }
            >
              <Heart size={16} fill={following ? 'currentColor' : 'none'} />
              {following ? 'Following' : 'Follow'}
            </button>
          )}
        </div>
        {chef && (
          <>
            <p>{k.story}</p>
            <b>Fictional chef · sample verification only</b>
          </>
        )}
        <div className="row wrap">
          Pickup slots{' '}
          {slots(s, k.id)
            .slice(0, 5)
            .map((t) => (
              <span className="tag" key={t}>
                {time(t)}
              </span>
            ))}
        </div>
      </div>
      <Section title="Menu" sub="Select a dish for ingredients, allergens and preparation details.">
        <div className="grid4">
          {menu.map((m) => (
            <MealCard key={m.id} m={m} />
          ))}
        </div>
      </Section>
      {chef && (
        <Section title="Fictional reviews">
          <div className="grid3">
            {k.reviews.map((r) => (
              <div className="panel stack" key={r}>
                <Star size={17} color="orange" />
                {r}
              </div>
            ))}
          </div>
        </Section>
      )}
    </Page>
  )
}
