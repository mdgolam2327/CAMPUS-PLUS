import type { Action, CampusService } from './contracts'
import type { Demo, Quote, ReverseRequest } from '../types'
import type { Matches } from './mock/search'
import { tiers } from '../utils/commerce'
import { itemById } from '../data/catalog'
import { hosted, swiggyDev } from './swiggy'

type State = Demo & { revision: number; rules: number[][]; serverQuote?: Quote }
type Socket = {
  on: (name: string, fn: () => void) => void
  onAny: (fn: () => void) => void
  disconnect: () => void
}
type Loader = Window & { io?: () => Socket }
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export function chooseMode(configured = swiggyDev) {
  if (typeof window === 'undefined' || ('campusArt' in window && window.campusArt)) return false
  // This transport drives the fictional commerce store, including role switches and demo login.
  // Hosted discovery authenticates separately and never loads or writes that store.
  if (hosted) return false
  const mode = new URLSearchParams(window.location.search).get('mode')
  // This launcher has its own default. Never inherit an earlier offline tab's preference.
  if (configured) return mode !== 'mock'
  try {
    if (mode === 'api' || mode === 'mock') sessionStorage.setItem('campus.transport', mode)
    return sessionStorage.getItem('campus.transport') === 'api'
  } catch {
    return mode === 'api'
  }
}
export const apiMode = chooseMode()

// The application never uses mock state to recover a failed network operation.
export function createBackend(
  current: () => Demo,
  replace: (state: Demo) => void,
  report: (message: string) => void,
  transport: typeof fetch = fetch,
) {
  let kitchen = 12,
    campus = 0,
    returnPath = '/',
    account = 'aarav',
    revision = -1,
    queue = Promise.resolve(),
    pending = 0
  let socket: Socket | undefined,
    interval: ReturnType<typeof setInterval> | undefined,
    busy = false,
    offline = false
  let activeRead: AbortController | undefined
  let latest: { key: string; matches: Matches } | undefined
  async function request<T>(
    path: string,
    body?: object,
    signal?: AbortSignal,
    key?: string,
  ): Promise<T> {
    const retryable = !body || !!key
    for (let n = 0; ; n++) {
      const timer = AbortSignal.timeout(12000)
      try {
        const response = await transport(path, {
          method: body ? 'POST' : 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            'X-Campus-Client': 'campus-plus',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(key ? { 'Idempotency-Key': key } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: signal ? AbortSignal.any([timer, signal]) : timer,
        })
        const data = await response.json().catch(() => null)
        if (!response.ok)
          throw new HttpError(response.status, data?.message ?? 'Campus API unavailable.')
        if (!data) throw new HttpError(502, 'Invalid API response.')
        return data
      } catch (e) {
        if (signal?.aborted) throw e
        if (!retryable || n > 0 || (e instanceof HttpError && e.status < 500))
          throw e instanceof HttpError
            ? e
            : Error('Campus API is unreachable. Check your local server.')
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
    }
  }
  async function login(name: string) {
    socket?.disconnect()
    socket = undefined
    latest = undefined
    const actor = await request<{ id: number }>('/v1/demo/login', { account: name })
    account = name
    try {
      sessionStorage.setItem('campus.demo.account', name)
      sessionStorage.setItem('campus.demo.actor', String(actor.id))
    } catch {
      /* Session-only use. */
    }
  }
  function commit(s: State) {
    revision = s.revision
    if (s.role === 'Student') campus = s.student.campus
    if (s.role === 'Partner') kitchen = s.partner
    tiers.splice(0, tiers.length, ...s.rules)
    const state = { ...s, partner: kitchen, returnPath }
    replace(state)
    return state
  }
  const path = () => '?campus=' + campus
  async function read(signal?: AbortSignal) {
    const s = await request<State>('/v1/state' + path(), undefined, signal)
    if (signal?.aborted) throw new Error('Read cancelled')
    return commit(s)
  }
  async function sync() {
    if (pending || busy || document.hidden) return
    busy = true
    const controller = new AbortController()
    activeRead = controller
    try {
      const result = await request<{ revision: number; now: number }>(
        '/v1/sync',
        undefined,
        controller.signal,
      )
      if (
        !controller.signal.aborted &&
        (result.revision !== revision || (current().cart && result.now !== current().now))
      )
        await read(controller.signal)
      else if (!controller.signal.aborted) replace({ ...current(), now: result.now })
      offline = false
    } catch (error) {
      if (!controller.signal.aborted && !offline) {
        report(
          error instanceof HttpError && error.status === 401
            ? 'Session ended. Reload to sign in again.'
            : 'Live sync paused. Retrying the Campus API.',
        )
        offline = true
      }
    } finally {
      busy = false
    }
  }
  function listen() {
    if (typeof window === 'undefined') return
    if (!interval) {
      interval = setInterval(sync, 3000)
      window.addEventListener('online', sync)
      document.addEventListener('visibilitychange', sync)
    }
    const start = () => {
      if (socket || !(window as Loader).io) return
      socket = (window as Loader).io!()
      socket.on('connect', sync)
      socket.onAny(sync)
    }
    if ((window as Loader).io) start()
    else if (!document.querySelector('script[data-campus-io]')) {
      const script = document.createElement('script')
      script.dataset.campusIo = '1'
      script.src = '/socket.io/socket.io.js'
      script.onload = start
      script.onerror = () => report('Real-time connection unavailable. Using API refresh.')
      document.head.appendChild(script)
    }
  }
  let hasSockets = false
  async function boot() {
    const health = await request<{ demo: boolean; realtime: string }>('/health').catch((error) => {
      if (!swiggyDev) throw error
      if (error instanceof HttpError && error.status === 503)
        throw Error('The Campus+ backend is starting. Wait for Campus+ ready, then retry.')
      throw Error('The Campus+ backend is offline or unreachable on port 4174. Restart npm run dev:swiggy and retry.')
    })
    if (!health.demo) throw Error('This API requires a Campus+ student session. Open Reverse on the hosted site.')
    hasSockets = health.realtime === 'socket.io'
    let previous: string | null = null
    try {
      account = sessionStorage.getItem('campus.demo.account') ?? account
      previous = sessionStorage.getItem('campus.demo.actor')
      returnPath = sessionStorage.getItem('campus.return') ?? '/'
      kitchen = Number(sessionStorage.getItem('campus.partner') ?? 12)
      campus = Number(sessionStorage.getItem('campus.campus') ?? 0)
    } catch {
      /* No browser storage. */
    }
    // A new demo login revokes the previous Campus+ session and its pending or active OAuth grant.
    // Only resume a server-verified demo student from this tab. Role changes still go through login.
    let resume = false
    if (previous && account === 'aarav' &&
        (swiggyDev || new URLSearchParams(window.location.search).has('swiggy'))) {
      const actor = await request<{ id: number; demo: boolean; role: string }>('/v1/session')
        .catch((error) => {
          if (error instanceof HttpError && error.status === 401) return undefined
          throw error
        })
      resume = !!actor?.demo && actor.role === 'STUDENT' && String(actor.id) === previous
    }
    if (!resume) await login(account)
    const s = await read()
    if (typeof window !== 'undefined') {
      if (hasSockets) listen()
      else if (!interval) interval = setInterval(sync, 2000)
    }
    return s
  }
  async function command(a: object, criteria?: ReverseRequest) {
    const response = await request<{
      state: State
      result: { kitchen?: number; matches?: Matches }
    }>('/v1/actions' + path(), a, undefined, crypto.randomUUID())
    if (response.result.kitchen !== undefined) kitchen = response.result.kitchen
    if (criteria && response.result.matches)
      latest = { key: JSON.stringify(criteria), matches: response.result.matches }
    return response.state
  }
  async function change(action: Action, initial: Demo) {
    if (action.type === 'role' || action.type === 'partner') {
      if (initial.role === 'Student' && action.type === 'role') returnPath = action.path
      if (action.type === 'partner') kitchen = action.id
      const next =
        !('role' in action) || action.role === 'Partner'
          ? 'kitchen-' + kitchen
          : action.role === 'Operations'
            ? 'operations'
            : 'aarav'
      await login(next)
      return read()
    }
    if (action.type === 'reset') {
      await login('operations')
      await request('/v1/demo/reset', {})
      campus = 0
      kitchen = 12
      returnPath = '/'
      await login('aarav')
      return read()
    }
    if (action.type === 'tick' && action.seconds === 1) return current()
    let body: object = action
    if (action.type === 'advance') {
      const order = initial.orders.find((o) => o.id === action.id) as
        (Demo['orders'][number] & { pickupProof?: string }) | undefined
      if (!order) throw Error('Order is unavailable.')
      if (order.stage === 5) {
        if (!order.pickupProof) {
          await read()
          throw Error('Pickup code renewed. Review and scan again.')
        }
        body = { type: 'collect', id: order.id, proof: order.pickupProof }
      } else {
        body = { ...action, expected: order.stage }
        if (order.stage < 3 && initial.role === 'Student') {
          // An explicit "Simulate" click uses the assigned kitchen's own demo session.
          await login('kitchen-' + itemById(initial.items, order.item).kitchen)
          try {
            await command(body)
          } finally {
            await login('aarav')
          }
          return read()
        }
      }
    }
    if (action.type === 'profile' && initial.role !== 'Student') {
      campus = action.student.campus
      return read()
    }
    if (action.type === 'passToggle') body = { ...action, version: initial.pass.version }
    if (action.type === 'drop')
      body = { ...action, join: !initial.drops.find((d) => d.id === action.id)?.joined }
    if (action.type === 'join')
      body = { ...action, join: !initial.demands.find((d) => d.id === action.id)?.joined }
    return commit(await command(body, action.type === 'search' ? action.request : undefined))
  }
  function execute(a: Action) {
    const initial = current()
    pending++
    activeRead?.abort()
    const task = queue.then(async () => {
      try {
        return await change(a, initial)
      } catch (e) {
        if (e instanceof HttpError && [404, 409, 410].includes(e.status))
          await read().catch(() => undefined)
        throw e
      } finally {
        pending--
        try {
          sessionStorage.setItem('campus.return', returnPath)
          sessionStorage.setItem('campus.partner', String(kitchen))
          sessionStorage.setItem('campus.campus', String(campus))
        } catch {
          /* No browser storage. */
        }
        if (hasSockets) listen()
      }
    })
    queue = task.then(
      () => undefined,
      () => undefined,
    )
    return task
  }
  async function search(requestData: ReverseRequest, signal?: AbortSignal) {
    await queue
    signal?.throwIfAborted()
    // The search action already returned its committed offers. Consume them once.
    if (latest?.key === JSON.stringify(requestData)) {
      const { offers, groups } = latest.matches
      latest = undefined
      // Keep the existing matching sequence visible when a local API responds immediately.
      if (typeof window !== 'undefined')
        await new Promise<void>((resolve, reject) => {
          const done = () => {
            signal?.removeEventListener('abort', cancel)
            resolve()
          }
          const timer = window.setTimeout(done, 1250)
          function cancel() {
            window.clearTimeout(timer)
            reject(signal?.reason)
          }
          signal?.addEventListener('abort', cancel, { once: true })
        })
      return { groups, offers: offers.map((o) => ({ ...o, limit: requestData.budget })) }
    }
    return request<Matches>('/v1/discovery', requestData, signal)
  }
  return { load: boot, execute, search } satisfies CampusService
}
