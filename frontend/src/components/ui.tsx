import { art } from '../utils/art'
import { useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  Heart,
  Minus,
  Plus,
  Star,
  X,
  Utensils,
  Clock3,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { send, useDemo } from '../store'
import { countdown } from '../utils/commerce'
export const img = (id: number) => art('/images/dish' + id + '.webp')
export function Photo({ id, alt = '', cls = '' }: { id: number; alt?: string; cls?: string }) {
  return (
    <img
      src={img(id)}
      alt={alt}
      className={cls}
      loading="lazy"
      decoding="async"
      onError={(e) => {
        if (e.currentTarget.src !== art('/images/hero.webp'))
          e.currentTarget.src = art('/images/hero.webp')
      }}
    />
  )
}
export function Avatar({ id = 8, size = 36 }: { id?: number; size?: number }) {
  return (
    <img
      src={art('/images/person' + id + '.webp')}
      width={size}
      height={size}
      className="avatar"
      alt=""
    />
  )
}
export function Avatars({ start = 9 }: { start?: number }) {
  return (
    <span className="avatars">
      {[0, 1, 2].map((i) => (
        <Avatar id={9 + ((start + i) % 7)} key={i} size={25} />
      ))}
    </span>
  )
}
export function Rating({ value }: { value: number }) {
  return (
    <span className="rating">
      <Star size={13} fill="currentColor" />
      {value.toFixed(1)}
    </span>
  )
}
export function Timer({ end }: { end: number }) {
  const now = useDemo((s) => s.now)
  return (
    <span className="timer">
      <Clock3 size={14} />
      {countdown(end - now)}
    </span>
  )
}
export function Favorite({ id }: { id: number }) {
  const active = useDemo((s) => s.favorites.includes(id))
  return (
    <button
      aria-label={active ? 'Unsave meal' : 'Save meal'}
      aria-pressed={active}
      className="fav"
      onClick={() =>
        send({ type: 'favorite', id }, active ? 'Removed from saved' : 'Saved to profile')
      }
    >
      <Heart fill={active ? '#ff5200' : 'none'} size={19} />
    </button>
  )
}
export function Section({
  title,
  children,
  to,
  link = 'View all',
  sub,
  live = false,
}: {
  title: string
  children: ReactNode
  to?: string
  link?: string
  sub?: string
  live?: boolean
}) {
  return (
    <section>
      <div className="sectionhead">
        <div>
          <h2>
            {title}
            {live && (
              <span className="live">
                <i />
                LIVE
              </span>
            )}
          </h2>
          {sub && <p>{sub}</p>}
        </div>
        {to && (
          <Link className="textlink" to={to}>
            {link}
            <ArrowRight size={17} />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
export function Page({
  title,
  sub,
  children,
  back = '/',
  action,
}: {
  title: string
  sub?: string
  children: ReactNode
  back?: string
  action?: ReactNode
}) {
  return (
    <div className="page">
      <div className="pagehead">
        <Link to={back} aria-label="Back" className="round">
          <ChevronLeft />
        </Link>
        <div className="grow">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
export function Empty({
  title = 'Nothing here yet',
  children,
}: {
  title?: string
  children?: ReactNode
}) {
  return (
    <div className="empty panel">
      <Utensils size={32} />
      <h3>{title}</h3>
      {children || (
        <Link to="/explore" className="textlink">
          Explore meals <ArrowRight size={15} />
        </Link>
      )}
    </div>
  )
}
export function Qty({ n, set, max = 10 }: { n: number; set: (n: number) => void; max?: number }) {
  return (
    <div className="qty">
      <button disabled={n <= 1} onClick={() => set(n - 1)} aria-label="Decrease quantity">
        <Minus size={16} />
      </button>
      {n}
      <button disabled={n >= max} onClick={() => set(n + 1)} aria-label="Increase quantity">
        <Plus size={16} />
      </button>
    </div>
  )
}
export function Sheet({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <motion.div className="sheet stack" initial={{ y: 24 }} animate={{ y: 0 }}>
        <div className="between">
          <h2>{title}</h2>
          <button className="round" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  )
}
export function Skeleton() {
  return <div role="status" aria-label="Loading" className="skeleton" />
}
export function useCart() {
  const nav = useNavigate()
  return async (cart: import('../types').Cart) => {
    if (await send({ type: 'cart', cart })) nav('/checkout')
  }
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Chips({
  items,
  active,
  choose,
}: {
  items: string[]
  active: string
  choose: (s: string) => void
}) {
  return (
    <div className="chips">
      {items.map((t) => (
        <button
          type="button"
          key={t}
          className={t === active ? 'selected' : ''}
          onClick={() => choose(t)}
        >
          {t}
        </button>
      ))}
    </div>
  )
}
