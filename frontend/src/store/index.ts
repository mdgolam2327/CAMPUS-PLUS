import { apiMode, createBackend } from '../services/backend'
import { create } from 'zustand'
import type { Demo } from '../types'
import type { Action, CampusService } from '../services/contracts'
import { seed } from '../services/mock/seed'
import { reduce } from '../services/mock/reduce'
import { matches } from '../services/mock/search'
const key = 'campus.plus.v1'
function restore(): Demo {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (value?.student && value?.orders && value?.shops) return value
  } catch {
    /* Private browsing can disable storage. */
  }
  return seed()
}
export const useDemo = create<Demo>(() => (apiMode ? seed() : restore()))
export const useToast = create<{ message: string }>(() => ({ message: '' }))
let timer: number
export function toast(message: string) {
  useToast.setState({ message })
  clearTimeout(timer)
  timer = window.setTimeout(() => useToast.setState({ message: '' }), 3300)
}
export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const offline: CampusService = {
  async load() {
    await delay(160)
    return useDemo.getState()
  },
  async search(request) {
    await delay(1250)
    return matches(useDemo.getState(), request)
  },
  async execute(action) {
    const state = reduce(useDemo.getState(), action)
    useDemo.setState(state, true)
    if (action.type !== 'tick' || state.now % 5 === 0) persist()
    return state
  },
}
export const api: CampusService = apiMode
  ? createBackend(useDemo.getState, (state) => useDemo.setState(state, true), toast)
  : offline
export function persist() {
  if (apiMode) return
  try {
    localStorage.setItem(key, JSON.stringify(useDemo.getState()))
  } catch {
    toast('Storage unavailable. Changes will last for this tab only.')
  }
}
export async function send(a: Action, message?: string) {
  try {
    const s = await api.execute(a)
    if (message) toast(message)
    return s
  } catch (e) {
    toast(e instanceof Error ? e.message : 'Something went wrong.')
    return undefined
  }
}
