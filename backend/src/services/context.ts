import type { Principal } from '../domain/shared'
import type { Clock, Tx } from '../db/connection'
import type { View } from '../db/repository'
export type Context = { tx: Tx; actor: Principal; s: View; clock: Clock; demo: boolean }
export const next = (ctx: Context) => ctx.clock.next_id++
