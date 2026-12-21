// SQL table to generated Prisma Client delegate mapping for inserts.
export const models = {
  runtime: 'runtime',
  campus: 'campus',
  pickup_point: 'pickupPoint',
  kitchen: 'restaurant',
  home_chef: 'homeChef',
  category: 'foodCategory',
  menu_item: 'menuItem',
  account: 'user',
  student: 'studentProfile',
  preference: 'foodPreference',
  favorite: 'favorite',
  follower: 'follower',
  plan: 'subscriptionPlan',
  subscription: 'subscription',
  drop_group: 'campusDropGroup',
  drop_member: 'campusDropParticipant',
  demand: 'demandRequest',
  bid: 'restaurantBid',
  demand_member: 'demandParticipant',
  reverse_request: 'reverseRequest',
  reverse_offer: 'reverseOffer',
  cart: 'cart',
  cart_item: 'cartItem',
  meal_order: 'order',
  order_item: 'orderItem',
  payment: 'payment',
  schedule: 'mealSchedule',
  batch: 'deliveryBatch',
  pickup_token: 'pickupToken',
  transfer: 'mealTransfer',
  ledger: 'mealCreditLedger',
  notification: 'notification',
  review: 'review',
  audit_log: 'auditLog',
  receipt: 'receipt',
} as const
export type Delegate = {
  create(opts: { data: Record<string, unknown>; select: { id: true } }): Promise<{ id: number }>
}
export function ormValues(row: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(row)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [
        k,
        ['criteria', 'result', 'reviews'].includes(k) && typeof v === 'string' ? JSON.parse(v) : v,
      ]),
  )
}
