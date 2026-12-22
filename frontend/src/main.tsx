import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { apiMode } from './services/backend'
import { hosted } from './services/swiggy'
import StudentAccess from './features/StudentAccess'
import App from './App'
import { api, persist, send } from './store'
import { Skeleton } from './components/ui'
import './styles/app.css'
import './styles/responsive.css'
const standalone = Boolean(window.campusArt)
const Router = standalone ? HashRouter : BrowserRouter
const home = standalone ? location.href.split('#')[0] + '#/' : '/'
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <div className="narrow stack panel">
        <h2>We couldn’t open this view.</h2>
        <a href={home} className="outline">
          Back home
        </a>
        <button
          className="soft"
          onClick={async () => {
            await send({ type: 'reset' })
            window.location.assign(home)
            window.location.reload()
          }}
        >
          Reset Demo
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})
function Boot() {
  const location = useLocation()
  const query = useQuery({ queryKey: ['demo'], queryFn: api.load, staleTime: Infinity })
  if (query.isError)
    return (
      <div className="container panel stack" role="alert">
        <h2>Couldn’t connect to Campus+</h2>
        <p>{query.error.message}</p>
        <button className="outline" onClick={() => query.refetch()}>
          Retry connection
        </button>
        <a href="/?mode=mock" className="textlink">
          Open offline demo
        </a>
      </div>
    )
  return query.isLoading ? (
    <div className="container">
      <Skeleton />
    </div>
  ) : hosted && location.pathname !== '/reverse' && new URLSearchParams(location.search).get('mode') === 'api' ? (
    <StudentAccess entry><App /></StudentAccess>
  ) : (
    <App />
  )
}
window.addEventListener('pagehide', persist)
setInterval(() => {
  if (!apiMode && !document.hidden) send({ type: 'tick', seconds: 1 })
}, 1000)
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <QueryClientProvider client={client}>
      <Router>
        <Boot />
      </Router>
    </QueryClientProvider>
  </Boundary>,
)
