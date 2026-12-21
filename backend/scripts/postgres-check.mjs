import { strict as assert } from 'node:assert'
import { connect, clock } from '../src/db/connection.ts'
import { snapshot } from '../src/db/repository.ts'
import { randomUUID } from 'node:crypto'

// Exercise Prisma delegates, parameterized SQL and rollback against the seeded loopback database.
const db = await connect('postgres')
const rollback = new Error('expected rollback')
const message = 'Campus+ transaction probe ' + randomUUID()
try {
  await assert.rejects(
    db.transaction(async (tx) => {
      const t = await clock(tx, true)
      const actor = await tx.one(
        "select id,role,kitchen,demo from account where demo and handle='aarav'",
      )
      assert.ok(actor)
      const view = await snapshot(tx, actor, t)
      assert.equal(view.role, 'Student')
      assert.ok(view.shops.length >= 20 && view.items.length >= 50)
      const id = await tx.put('notification', {
        owner: actor.id,
        message,
        destination: '/',
        seen: false,
      })
      assert.equal(
        (await tx.one('select message from notification where id=$1', id)).message,
        message,
      )
      throw rollback
    }),
    (error) => error === rollback,
  )
  await db.transaction(async (tx) => {
    assert.equal(await tx.one('select id from notification where message=$1', message), undefined)
  })
  console.log('PostgreSQL schema, Prisma read, insert and rollback passed.')
} finally {
  await db.close()
}
