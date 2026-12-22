// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import Reverse from '../features/Reverse'
import { useDemo } from '../store'

vi.mock('../services/backend', () => ({ apiMode: true, createBackend: () => ({}) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open() {
  render(
    <MemoryRouter initialEntries={['/reverse?q=biryani']}>
      <QueryClientProvider client={new QueryClient()}>
        <Reverse />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  expect(screen.getByRole('button', { name: 'Campus+ Demo' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Match offers')).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Swiggy Discovery'))
}

it('keeps Reverse in demo by default and allows returning when live access is disabled', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'disabled' })))
  open()
  expect(await screen.findByText(/disabled on this backend/)).toBeTruthy()
  fireEvent.click(screen.getByText('Campus+ Demo'))
  expect(screen.getByText('Match offers')).toBeTruthy()
})

it('offers sign-in when discovery is enabled but no authorization exists', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'disconnected' })))
  open()
  expect((await screen.findByRole('button', { name: 'Connect Swiggy' })).disabled).toBe(false)
  expect(screen.queryByText('Find restaurants')).toBeNull()
})

it('distinguishes an offline backend from an unsigned-in student and retries status', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(Error())
    .mockResolvedValueOnce(Response.json({ status: 'disconnected' })))
  open()
  expect((await screen.findByRole('alert')).textContent).toContain('offline or unreachable')
  expect(screen.queryByText('Connect Swiggy')).toBeNull()
  fireEvent.click(screen.getByText('Retry connection'))
  expect(await screen.findByText('Connect Swiggy')).toBeTruthy()
})

it('shows a callback configuration error on the wrong host', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'mismatch' })))
  open()
  expect(await screen.findByText(/Callback address mismatch/)).toBeTruthy()
  expect(screen.queryByText('Connect Swiggy')).toBeNull()
})

it('sends approved coordinates, waits for selection and never mixes live items with demo carts', async () => {
  const previous = useDemo.getState()
  const geo = vi.fn((resolve) => resolve({ coords: { latitude: 12, longitude: 77 } }))
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: geo } })
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json({ status: 'ready' }))
    .mockResolvedValueOnce(Response.json({
      source: 'swiggy', kind: 'restaurants', restaurants: [
        { id: '007', name: 'Sample Cafe', availabilityStatus: 'OPEN', deliveryTimeMinutes: 30 },
        { id: '008', name: 'Second Cafe', availabilityStatus: 'CLOSED' },
      ],
    }))
    .mockResolvedValueOnce(Response.json({
      source: 'swiggy', kind: 'menu', restaurant: { id: '007', name: 'Sample Cafe' },
      categories: [{ title: 'Breakfast', items: [{ id: 'A', name: 'Sample dosa', price: 110.5, inStock: 0 }] }],
    }))
    .mockResolvedValueOnce(Response.json({ source: 'swiggy', kind: 'dishes',
      items: [{ id: 'B', name: 'Sample rice', price: 80, inStock: 1 }] }))
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
  vi.stubGlobal('fetch', send)
  open()
  fireEvent.change(await screen.findByLabelText('Restaurant, cuisine or dish'), { target: { value: 'dosa' } })
  fireEvent.click(screen.getByText('Find restaurants'))
  expect(geo).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByText('Find restaurants'))
  expect(await screen.findByText('Sample Cafe')).toBeTruthy()
  expect(screen.getByText('Powered by Swiggy')).toBeTruthy()
  expect(screen.getAllByText('View menu')).toHaveLength(1)
  expect(send).toHaveBeenCalledTimes(2)
  expect(JSON.parse(send.mock.calls[1][1].body)).toEqual({
    action: 'restaurants', location: { latitude: 12, longitude: 77 }, approved: true, query: 'dosa',
  })
  fireEvent.click(screen.getByText('View menu'))
  expect(await screen.findByText('₹110.5')).toBeTruthy()
  expect(screen.getByText('Out of stock')).toBeTruthy()
  expect(JSON.parse(send.mock.calls[2][1].body)).toEqual({ action: 'menu', restaurantId: '007' })
  fireEvent.change(screen.getByLabelText('Search this menu'), { target: { value: 'rice' } })
  fireEvent.click(screen.getByText('Find dish'))
  expect(await screen.findByText('Sample rice')).toBeTruthy()
  expect(screen.queryByText(/FoodPass|CampusDrop|CampusBid|Review ·/)).toBeNull()
  fireEvent.click(screen.getByText('Find dish'))
  expect((await screen.findByRole('alert')).textContent).toContain('Authorization expired')
  expect(screen.queryByText('Sample rice')).toBeNull()
  expect(screen.queryByText('Match offers')).toBeNull()
  expect(useDemo.getState()).toBe(previous)
  fireEvent.click(screen.getByText('Campus+ Demo'))
  expect(screen.getByText('Match offers')).toBeTruthy()
})
