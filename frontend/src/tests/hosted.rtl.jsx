// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import StudentAccess, { accessKey } from '../features/StudentAccess'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const health = () => Response.json({ ok: true, demo: false })
const state = (status) => Response.json({ origin: window.location.origin, status, invites: true })
function open(send) {
  vi.stubGlobal('fetch', send)
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <StudentAccess><p>Discovery authorized</p></StudentAccess>
    </QueryClientProvider>,
  )
  return client
}

it('restores an authenticated hosted student and removes discovery on session expiry', async () => {
  const send = vi.fn().mockResolvedValueOnce(health()).mockResolvedValueOnce(state('authenticated'))
    .mockResolvedValueOnce(health()).mockResolvedValueOnce(state('signin'))
  const client = open(send)
  expect(await screen.findByText('Discovery authorized')).toBeTruthy()
  await act(() => client.invalidateQueries({ queryKey: accessKey }))
  expect(await screen.findByText(/session ended/)).toBeTruthy()
  expect(screen.queryByText('Discovery authorized')).toBeNull()
  expect(send.mock.calls.map(([path]) => path)).toEqual([
    '/health', '/v1/swiggy/access', '/health', '/v1/swiggy/access',
  ])
})

it('submits an invitation only to the access endpoint and checks the cookie before continuing', async () => {
  const send = vi.fn().mockResolvedValueOnce(health()).mockResolvedValueOnce(state('signin'))
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(health()).mockResolvedValueOnce(state('authenticated'))
  open(send)
  fireEvent.change(await screen.findByLabelText('Private Campus+ invitation'), {
    target: { value: 'a'.repeat(64) },
  })
  fireEvent.click(screen.getByText('Use invitation'))
  expect(await screen.findByText('Discovery authorized')).toBeTruthy()
  expect(send.mock.calls[2][0]).toBe('/v1/swiggy/access')
  expect(send.mock.calls[2][1].method).toBe('POST')
  expect(send.mock.calls[2][1].credentials).toBe('same-origin')
  expect(send.mock.calls.some(([path]) => path.includes('/demo/'))).toBe(false)
})

it.each([
  ['disabled', /disabled on this backend/],
  ['mismatch', /Callback address mismatch/],
])('keeps %s separate from student authentication', async (status, message) => {
  open(vi.fn().mockResolvedValueOnce(health()).mockResolvedValueOnce(state(status)))
  expect((await screen.findByRole('alert')).textContent).toMatch(message)
  expect(screen.queryByText('Discovery authorized')).toBeNull()
  expect(screen.queryByText(/localhost|dev:swiggy/)).toBeNull()
})

it('does not show a login form when the backend is offline', async () => {
  open(vi.fn().mockRejectedValue(Error()))
  expect((await screen.findByRole('alert')).textContent).toContain('offline or unreachable')
  expect(screen.queryByText('Use invitation')).toBeNull()
})
