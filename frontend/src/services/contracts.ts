import type { Cart, Demo, Student, DemandRequest, ReverseRequest, Role } from '../types'
export type Action =
  | { type: 'tick'; seconds: number }
  | { type: 'role'; role: Role; path: string }
  | {
      type:
        | 'partner'
        | 'drop'
        | 'join'
        | 'follow'
        | 'favorite'
        | 'read'
        | 'available'
        | 'cancel'
        | 'advance'
        | 'removeSchedule'
        | 'peers'
      id: number
    }
  | { type: 'passToggle' | 'empty' | 'participate' | 'reset' }
  | { type: 'profile'; student: Student }
  | { type: 'transfer'; friend: string; version: number }
  | { type: 'purchase'; plan: number; version: number }
  | { type: 'cart'; cart: Cart }
  | { type: 'pay'; id: number; total: number }
  | { type: 'review'; id: number; rating: number; review: string }
  | {
      type: 'request'
      data: Pick<DemandRequest, 'food' | 'point' | 'time' | 'min' | 'max' | 'maxPrice' | 'cuisine'>
    }
  | { type: 'bid'; demand: number; item: number; price: number; minimum: number; portions: number }
  | { type: 'search'; prompt: string; request: ReverseRequest }
  | { type: 'cost' | 'capacity'; value: number }
export interface CampusService {
  load(): Promise<Demo>
  execute(action: Action): Promise<Demo>
  search(request: ReverseRequest, signal?: AbortSignal): Promise<import('./mock/search').Matches>
}
