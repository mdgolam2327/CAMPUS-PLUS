import { allowed, activePass, cents, found, plans, requireThat } from '../domain/shared'
import type { CommandOf } from '../domain/validate'
import { notify, subscription } from '../db/repository'
import type { Context } from './context'

export async function ledger(
  c: Context,
  owner: number,
  delta: number,
  reason: string,
  refs: { order_id?: number; transfer_id?: number; purchase_price?: number } = {},
) {
  const { tx, s } = c
  const row = await tx.one<{ balance: number }>(
    'update subscription set balance=balance+$1,version=version+1 where owner=$2 and balance+$1>=0 returning balance',
    delta,
    owner,
  )
  requireThat(row, 'Insufficient meal credits.', 409, 'CREDITS')
  await tx.put('ledger', { owner, delta, balance: row.balance, reason, created: s.now, ...refs })
}
export async function foodpass(c: Context, a: CommandOf<'purchase' | 'transfer' | 'passToggle'>) {
  const { tx, s, actor } = c,
    p = s.pass
  allowed(actor.role === 'STUDENT')
  requireThat(a.version === p.version, 'This balance has changed. Refresh your pass.')
  if (a.type === 'purchase') {
    const plan = plans[a.plan]
    requireThat(
      await tx.one(
        'select id from plan where id=$1 and active and price=$2 and meals=$3',
        a.plan,
        cents(plan.price),
        plan.meals,
      ),
      'This plan is unavailable.',
    )
    requireThat(
      !s.orders.some((o) => o.stage < 2 && o.payment.credits),
      'Wait for active redemptions to start preparation.',
    )
    await tx.run(
      'update subscription set plan=$1,expires=$2,paused=null where owner=$3',
      a.plan,
      s.now + 30 * 86400,
      actor.id,
    )
    await ledger(
      c,
      actor.id,
      plan.meals - p.remaining,
      'Purchased ' + plan.name + ' · demo wallet',
      { purchase_price: cents(plan.price) },
    )
    await tx.run(
      "delete from notification where owner=$1 and destination='/pass' and message like 'Your FoodPass expires%'",
      actor.id,
    )
  } else if (a.type === 'passToggle') {
    requireThat(activePass(s) || p.pausedAt !== undefined, 'Pass expired.')
    if (p.pausedAt === undefined)
      await tx.run(
        'update subscription set paused=$1,version=version+1 where owner=$2',
        s.now,
        actor.id,
      )
    else
      await tx.run(
        'update subscription set expires=expires+$1-paused,paused=null,version=version+1 where owner=$2',
        s.now,
        actor.id,
      )
  } else {
    const recipient = a.friend.startsWith('Diya') ? 2 : 3
    requireThat(
      activePass(s) && recipient !== actor.id && p.remaining > 0,
      'No transferable credit or invalid friend.',
    )
    const r = found(
      await tx.one<{ campus: number }>('select campus from student where owner=$1', recipient),
    )
    const dest = await subscription(tx, recipient)
    requireThat(
      r.campus === s.student.campus &&
        dest.pausedAt === undefined &&
        dest.expires > s.now &&
        dest.remaining < plans[dest.plan].meals,
      'Friend must have a valid same-campus pass with space.',
    )
    const transfer_id = await tx.put('transfer', { sender: actor.id, recipient, created: s.now })
    await ledger(c, actor.id, -1, 'Sent 1 meal to ' + a.friend, { transfer_id })
    await ledger(c, recipient, 1, 'Received 1 meal from a student', { transfer_id })
    await notify(tx, recipient, 'A meal credit was transferred to you.', '/pass')
  }
}
