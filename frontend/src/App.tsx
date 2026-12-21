import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { motion, MotionConfig } from 'framer-motion'
import { Layout } from './components/Layout'
import { Skeleton, Empty } from './components/ui'
import { useDemo } from './store'
import Home from './pages/Home'
import { Profile, Welcome } from './pages/Profile'
import { Drop, Drops } from './features/Drops'
import { Explore, KitchenPage } from './features/Explore'
import { Bids, Demand, Request } from './features/Bids'
import Checkout from './features/Checkout'
const Pass = lazy(() => import('./features/Pass'))
const Reverse = lazy(() => import('./features/Reverse'))
const Orders = lazy(() => import('./features/Orders').then((m) => ({ default: m.Orders })))
const Tracking = lazy(() => import('./features/Orders').then((m) => ({ default: m.Tracking })))
const Partner = lazy(() => import('./pages/Partner'))
const Operations = lazy(() => import('./pages/Operations'))
export function StudentRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/explore" element={<Explore />} />
      <Route path="/campus" element={<Drops campus />} />
      <Route path="/drops" element={<Drops />} />
      <Route path="/drops/:id" element={<Drop />} />
      <Route path="/pass" element={<Pass />} />
      <Route path="/chefs" element={<Explore chefs />} />
      <Route path="/kitchen/:id" element={<KitchenPage />} />
      <Route path="/bids" element={<Bids />} />
      <Route path="/bids/new" element={<Request />} />
      <Route path="/bids/:id" element={<Demand />} />
      <Route path="/reverse" element={<Reverse />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/orders/:id" element={<Tracking />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route path="*" element={<Empty title="Page unavailable" />} />
    </Routes>
  )
}
export default function App() {
  const role = useDemo((s) => s.role),
    loc = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.key])
  return (
    <MotionConfig reducedMotion="user">
      <Layout>
        <Suspense fallback={<Skeleton />}>
          <motion.div
            key={loc.key}
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
            {role === 'Partner' ? (
              <Partner />
            ) : role === 'Operations' ? (
              <Operations />
            ) : (
              <StudentRoutes />
            )}
          </motion.div>
        </Suspense>
      </Layout>
    </MotionConfig>
  )
}
