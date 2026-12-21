// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Qty } from '../components/ui'
it('disables the minimum and requests one extra portion', () => {
  const set = vi.fn()
  render(<Qty n={1} set={set} />)
  expect(screen.getByRole('button', { name: 'Decrease quantity' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
  expect(set).toHaveBeenCalledWith(2)
})
