export type * from '../../../frontend/src/types'
export type { Action } from '../../../frontend/src/services/contracts'
export { seed } from '../../../frontend/src/services/mock/seed'
export { parse, matches, contains } from '../../../frontend/src/services/mock/search'
export {
  campuses,
  cuisines,
  itemById,
  plans,
  points,
  stages,
} from '../../../frontend/src/data/catalog'
import { tiers as deliveryTiers } from '../../../frontend/src/utils/commerce'
import { feeBandsPaise } from './assumptions'
deliveryTiers.splice(
  0,
  deliveryTiers.length,
  ...feeBandsPaise.map(([n, paise]) => [n, paise / 100]),
)
export {
  quote,
  canJoin,
  lines,
  remaining,
  compatible,
  portions,
  activePass,
  fee,
  tiers,
  eligible,
  forBid,
  demoDay,
} from '../../../frontend/src/utils/commerce'
export type RoleCode = 'STUDENT' | 'HOME_CHEF' | 'RESTAURANT' | 'ADMIN'
export type Principal = { id: number; role: RoleCode; kitchen: number | null; demo: boolean }
export class Fault extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
export function requireThat(
  ok: unknown,
  message: string,
  status = 409,
  code = 'CONFLICT',
): asserts ok {
  if (!ok) throw new Fault(status, code, message)
}
export function allowed(ok: unknown): asserts ok {
  requireThat(ok, 'Access denied for this account.', 403, 'FORBIDDEN')
}
export function found<T>(record: T | undefined, message = 'Record unavailable.'): T {
  requireThat(record != null, message, 404, 'NOT_FOUND')
  return record
}
export const cents = (n: number) => Math.round(100 * n)
export const rupees = (p: number) => p / 100
export const partner = (p: Principal) => p.role === 'RESTAURANT' || p.role === 'HOME_CHEF'
export const production = () => process.env.NODE_ENV === 'production'
export const demoAllowed = (requested: boolean) =>
  requested && !production() && ['development', 'test', undefined].includes(process.env.NODE_ENV)
