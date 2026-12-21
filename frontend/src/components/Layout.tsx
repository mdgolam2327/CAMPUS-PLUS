import { art } from '../utils/art'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  Compass,
  GraduationCap,
  House,
  MapPin,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  UserRound,
  ArrowLeftRight,
  Check,
} from 'lucide-react'
import { Avatar, Sheet } from './ui'
import { campuses } from '../data/catalog'
import { send, useDemo, useToast } from '../store'
import { Settings } from '../pages/Profile'
import { time } from '../utils/commerce'
const navItems = [
  ['Home', '/', House],
  ['Explore', '/explore', Compass],
  ['Campus', '/campus', GraduationCap],
  ['Orders', '/orders', ReceiptText],
  ['Profile', '/profile', UserRound],
] as const
export function Layout({ children }: { children: ReactNode }) {
  const s = useDemo(),
    u = s.student,
    c = campuses[u.campus],
    loc = useLocation(),
    nav = useNavigate(),
    msg = useToast((t) => t.message)
  const [sheet, show] = useState(''),
    close = () => show(''),
    student = s.role === 'Student',
    unread = s.notifications.some((n) => !n.read)
  return (
    <>
      <header>
        <div className="container topbar">
          <Link to={student ? '/' : loc.pathname} className="logo">
            <img src={art('/campus.svg')} alt="" />
            Campus<span>+</span>
          </Link>
          <button className="location" onClick={() => show('Pickup preferences')}>
            <MapPin size={21} fill="#ff5200" color="white" />
            <div>
              <strong>
                <span className="longname">{c.college}</span>
                <span className="shortname">{c.college.split(' ')[0]}</span>
                <ChevronDown size={15} />
              </strong>
              <small>
                {u.point}
                <span className="longname"> · {c.name}</span>
              </small>
            </div>
          </button>
          {student && (
            <nav className="mainnav" aria-label="Main navigation">
              {navItems.map(([name, path, Icon]) => (
                <NavLink
                  to={path}
                  end={path === '/'}
                  key={name}
                  className={({ isActive }) =>
                    (isActive ||
                    (name === 'Campus' && /^\/(pass|bids|drops|chefs|reverse)/.test(loc.pathname))
                      ? 'active '
                      : '') + (name === 'Profile' ? 'mobileProfile' : '')
                  }
                >
                  <Icon size={19} />
                  {name}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="controls">
            <button
              title="Demo mode · all pricing, availability and orders are simulated"
              className="role"
              onClick={() => show('Demo controls')}
              aria-label="Switch demo role"
            >
              <ArrowLeftRight size={15} />
              <span>Demo · {s.role}</span>
              <ChevronDown size={14} />
            </button>
            {student && (
              <>
                <button
                  aria-label="Notifications"
                  className="icon"
                  onClick={() => show('Notifications')}
                >
                  <Bell />
                  {unread && <i />}
                </button>
                <Link to="/checkout" aria-label="Cart" className="icon">
                  <ShoppingBag />
                  {s.cart && <i />}
                </Link>
                <Link className="profile" to="/profile" aria-label="Student profile">
                  <Avatar size={39} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="container">{children}</main>
      <footer className="container">
        <div>
          <b>Campus+ · Your Campus. Your Food. Your Budget.</b>
          <p>An independent student concept for Swiggy Food for Thought 2.0.</p>
          <small>
            Local demo · Fictional kitchens, prices, reviews, availability and transactions.
            {loc.pathname === '/reverse' && ' Only results marked Powered by Swiggy use live data.'}
          </small>
        </div>
        <div className="row wrap">
          {student && (
            <Link className="textlink" to="/welcome">
              Onboarding
            </Link>
          )}
          <button className="soft" onClick={() => show('Demo controls')}>
            Demo · {s.role}
          </button>
          <button className="textlink" onClick={() => show('Reset Demo')}>
            <RotateCcw size={15} />
            Reset Demo
          </button>
        </div>
      </footer>
      {sheet && (
        <Sheet title={sheet} close={close}>
          {sheet === 'Pickup preferences' && <Settings close={close} />}
          {sheet === 'Notifications' && (
            <>
              <button className="textlink" onClick={() => send({ type: 'read', id: -1 })}>
                Mark all as read
              </button>
              {s.notifications.map((n) => (
                <button
                  key={n.id}
                  className={'notification ' + (n.read ? 'read' : '')}
                  onClick={() => {
                    send({ type: 'read', id: n.id })
                    nav(n.to)
                    close()
                  }}
                >
                  {n.text}
                  <small>{n.read ? 'Read' : 'Unread'}</small>
                </button>
              ))}
            </>
          )}
          {sheet === 'Demo controls' && (
            <>
              <h3>Switch demo role</h3>
              {(['Student', 'Partner', 'Operations'] as const).map((role, i) => (
                <button
                  key={role}
                  className="suggest between"
                  onClick={async () => {
                    if (s.role !== role) {
                      if (!(await send({ type: 'role', role, path: loc.pathname + loc.search })))
                        return
                      nav(role === 'Student' ? s.returnPath : '/' + role.toLowerCase())
                    }
                    close()
                  }}
                >
                  {['Student', 'Partner · Restaurant / Home Chef', 'Campus Operations'][i]}
                  {s.role === role && <Check size={19} />}
                </button>
              ))}
              <b>Demo time · {time(s.now)}</b>
              <p>One simulated day. Skip ahead to see live fee changes and cutoffs.</p>
              <div className="row wrap">
                {[60, 600, 1800].map((seconds) => (
                  <button
                    key={seconds}
                    className="soft"
                    onClick={() => send({ type: 'tick', seconds })}
                  >
                    +{seconds / 60} min
                  </button>
                ))}
              </div>
              {student && (
                <Link className="outline" to="/welcome" onClick={close}>
                  Student onboarding
                </Link>
              )}
              <button className="textlink" onClick={() => show('Reset Demo')}>
                <RotateCcw size={16} />
                Reset Demo
              </button>
            </>
          )}
          {sheet === 'Reset Demo' && (
            <>
              <p>
                Restore the sample profile, credits, offers and noon pickup schedule? This removes
                all local demo changes.
              </p>
              <button
                className="primary"
                onClick={async () => {
                  if (!(await send({ type: 'reset' }, 'Demo reset'))) return
                  nav('/', { replace: true })
                  close()
                }}
              >
                Reset Demo
              </button>
            </>
          )}
          {msg && <span role="status">{msg}</span>}
        </Sheet>
      )}
      {msg && !sheet && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  )
}
