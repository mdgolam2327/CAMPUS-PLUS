import { afterEach, describe, expect, it, vi } from 'vitest'
import { chooseMode } from '../services/backend'

function visit(search = '', saved?: string) {
  vi.stubGlobal('window', { location: { search } })
  vi.stubGlobal('sessionStorage', {
    getItem: () => saved,
    setItem: (_name: string, value: string) => { saved = value },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('Reverse local discovery startup', () => {
  it('uses API mode on a fresh homepage even after an earlier offline session', () => {
    visit()
    expect(chooseMode(true)).toBe(true)
    visit('', 'mock')
    expect(chooseMode(true)).toBe(true)
    visit('?swiggy=return', 'mock')
    expect(chooseMode(true)).toBe(true)
    visit('?mode=mock', 'api')
    expect(chooseMode(true)).toBe(false)
  })

  it('preserves normal offline, explicit API, stored API and standalone behavior', () => {
    visit()
    expect(chooseMode(false)).toBe(false)
    visit('?mode=api', 'mock')
    expect(chooseMode(false)).toBe(true)
    visit('', 'api')
    expect(chooseMode(false)).toBe(true)
    vi.stubGlobal('window', { campusArt: {}, location: { search: '?mode=api' } })
    expect(chooseMode(true)).toBe(false)
  })

  it('keeps the configured API default without browser storage', () => {
    visit()
    vi.stubGlobal('sessionStorage', undefined)
    expect(chooseMode(true)).toBe(true)
    expect(chooseMode(false)).toBe(false)
  })
})
