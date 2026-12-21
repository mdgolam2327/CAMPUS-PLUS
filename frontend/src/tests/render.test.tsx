import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { PickupQR } from '../features/Orders'
import { StudentRoutes } from '../App'
import { Layout } from '../components/Layout'
import { seed } from '../services/mock/seed'
import { useDemo } from '../store'
describe('React view rendering', () => {
  it.each([
    '/',
    '/welcome',
    '/explore',
    '/bids',
    '/bids/0',
    '/drops',
    '/drops/0',
    '/kitchen/12',
    '/profile',
    '/campus',
    '/chefs',
  ])('renders %s with a labelled demo and navigation', (url) => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={[url]}>
        <Layout>
          <StudentRoutes />
        </Layout>
      </MemoryRouter>,
    )
    expect(html).toContain('Switch demo role')
    expect(html).toContain('An independent student concept for Swiggy Food for Thought 2.0.')
    expect(html).toContain('<h1')
  })
  it('generates distinct individual QR codes locally', () => {
    const a = renderToStaticMarkup(<PickupQR id={1000} />)
    expect(a).toContain('Individual pickup QR')
    expect(a).not.toBe(renderToStaticMarkup(<PickupQR id={1001} />))
  })
  it('restores demo state from storage across module reload', async () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key),
      setItem: (key: string, v: string) => values.set(key, v),
    })
    try {
      const { api } = await import('../store')
      await api.execute({ type: 'drop', id: 0 })
      await api.execute({ type: 'role', role: 'Partner', path: '/drops/0' })
      vi.resetModules()
      const next = await import('../store')
      expect(next.useDemo.getState().role).toBe('Partner')
      expect(next.useDemo.getState().drops[0].joined).toBe(true)
      await next.api.execute({ type: 'reset' })
      expect(next.useDemo.getState()).toEqual(seed())
    } finally {
      useDemo.setState(seed(), true)
      vi.unstubAllGlobals()
    }
  })
})
