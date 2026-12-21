import { createHash } from 'node:crypto'
import { clock, type Database } from '../db/connection'
import { snapshot } from '../db/repository'
import { actionInput, requestKey, type Command } from '../domain/validate'
import { allowed, requireThat, partner, type Principal } from '../domain/shared'
import { foodpass } from './foodpass'
import { bids, demand, menu, drop, preferences } from './campus'
import { cart, checkout, lifecycle } from './orders'
import { advanceTime } from './time'
import { discover } from './reverse'
import type { Context } from './context'
async function dispatch(c: Context, a: Command) {
  const { actor, tx } = c
  switch (a.type) {
    case 'tick':
      allowed(c.demo)
      await advanceTime(tx, c.clock, a.seconds)
      return
    case 'planStatus':
      allowed(actor.role === 'ADMIN')
      await tx.run('update plan set active=$1 where id=$2', a.active, a.id)
      return
    case 'bid':
    case 'withdraw':
      return bids(c, a)
    case 'participate':
    case 'cost':
    case 'capacity':
    case 'available':
      return menu(c, a)
    case 'advance':
    case 'review':
    case 'cancel':
    case 'collect':
    case 'refreshProof':
      return lifecycle(c, a)
  }
  allowed(actor.role === 'STUDENT')
  switch (a.type) {
    case 'pay':
      return checkout(c, a)
    case 'cart':
    case 'empty':
      return cart(c, a)
    case 'drop':
      return drop(c, a)
    case 'purchase':
    case 'passToggle':
    case 'transfer':
      return foodpass(c, a)
    case 'request':
    case 'join':
    case 'peers':
    case 'confirmBid':
    case 'cancelDemand':
      return demand(c, a)
    case 'search': {
      const { groups, offers } = await discover(c, a.request, a.prompt)
      // Persist offer identifiers and selections only. Monetary fields stay in the request/offer tables.
      return { matches: { groups, offers: offers.map((o) => ({ ...o, limit: undefined })) } }
    }
    case 'profile':
    case 'follow':
    case 'favorite':
    case 'read':
    case 'removeSchedule':
      return preferences(c, a)
  }
}
export async function execute(
  db: Database,
  actor: Principal,
  input: unknown,
  key: unknown,
  demo: boolean,
  campus = 0,
) {
  const command = actionInput.parse(input),
    idempotency = requestKey.parse(key)
  const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex')
  return db.transaction(async (tx) => {
    // A short, global serialization point keeps capacities and cross-account transfers consistent for this pilot.
    const time = await clock(tx, true)
    const previous = await tx.one<{ fingerprint: string; result: object }>(
      'select fingerprint,result from receipt where owner=$1 and request_key=$2',
      actor.id,
      idempotency,
    )
    const s = await snapshot(tx, actor, time, campus)
    if (previous) {
      requireThat(
        previous.fingerprint === fingerprint,
        'Idempotency key reused for another action.',
        409,
        'KEY_REUSED',
      )
      return { state: s, result: previous.result, replayed: true, event: undefined }
    }
    const context = { tx, actor, s, clock: time, demo: demo && actor.demo }
    const result = (await dispatch(context, command)) ?? {}
    time.rev++
    await tx.run('update runtime set next_id=$1,rev=$2 where id=1', time.next_id, time.rev)
    await tx.put('audit_log', {
      actor: actor.id,
      action: command.type,
      revision: time.rev,
      created: time.elapsed,
    })
    await tx.put('receipt', {
      owner: actor.id,
      request_key: idempotency,
      fingerprint,
      result: JSON.stringify(result),
    })
    const state = await snapshot(tx, actor, time, campus)
    const publicEvent = [
      'bid',
      'withdraw',
      'join',
      'peers',
      'request',
      'cancelDemand',
      'drop',
      'available',
      'capacity',
      'participate',
      'confirmBid',
      'tick',
    ].includes(command.type)
    const orderEvent = ['pay', 'advance', 'collect', 'review', 'cancel'].includes(command.type)
    const routing =
      orderEvent && 'id' in command
        ? await tx.one<{ owner: number; kitchen: number }>(
            'select owner,kitchen from meal_order where id=$1',
            command.id,
          )
        : undefined
    const receiver =
      command.type === 'transfer' ? (command.friend.startsWith('Diya') ? 2 : 3) : undefined
    const event = {
      owner: routing?.owner ?? receiver,
      kind: command.type,
      actor: actor.id,
      rev: time.rev,
      scope: publicEvent ? 'catalog' : orderEvent ? 'order' : 'private',
      kitchen: routing?.kitchen ?? (partner(actor) ? actor.kitchen : undefined),
    }
    return { state, result, replayed: false, event }
  })
}
