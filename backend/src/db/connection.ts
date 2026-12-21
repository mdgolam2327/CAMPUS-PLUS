import { models, ormValues, type Delegate } from './models'
import { PGlite } from '@electric-sql/pglite'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, rename } from 'node:fs/promises'
import type { Table } from './tables'
import { requireThat, production } from '../domain/shared'
type Query = (sql: string, values: unknown[], returnRows: boolean) => Promise<unknown[]>
export class Tx {
  constructor(
    private query: Query,
    private client?: PrismaTx,
  ) {}
  async all<T>(sql: string, ...values: unknown[]) {
    return (await this.query(sql, values, true)) as T[]
  }
  async one<T>(sql: string, ...values: unknown[]) {
    return (await this.all<T>(sql, ...values))[0] as T | undefined
  }
  async run(sql: string, ...values: unknown[]) {
    await this.query(sql, values, false)
  }
  async put(table: Table, row: Record<string, unknown>) {
    const keys = Object.keys(row)
    if (!keys.every((k) => /^[a-z_]+$/.test(k))) throw Error('Invalid column')
    if (this.client) {
      const delegate = (this.client as unknown as Record<string, Delegate>)[models[table]]
      const result = await delegate.create({ data: ormValues(row), select: { id: true } })
      return result.id
    }
    const values = Object.values(row).map((x) => (x === undefined ? null : x))
    const result = await this.one<{ id: number }>(
      `insert into ${table} (${keys.join(',')}) values (${keys.map((_, i) => '$' + (i + 1)).join(',')}) returning id`,
      ...values,
    )
    return result!.id
  }
}
export interface Database {
  adapter: 'pglite' | 'prisma'
  readonly ready?: boolean
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>
  close(): Promise<void>
}
interface PrismaTx {
  $executeRawUnsafe: (sql: string, ...values: unknown[]) => Promise<number>
  $queryRawUnsafe: (sql: string, ...values: unknown[]) => Promise<unknown[]>
}
interface Prisma extends PrismaTx {
  $transaction<T>(
    fn: (tx: PrismaTx) => Promise<T>,
    options: { timeout: number; maxWait: number },
  ): Promise<T>
  $disconnect(): Promise<void>
}
const path = 'SET LOCAL search_path TO campus_demo_v1'
export async function connect(mode: 'memory' | 'embedded' | 'postgres' | 'server'): Promise<Database> {
  requireThat(
    mode === 'server' || !production(),
    'The local demonstration database is disabled in production.',
  )
  if (mode === 'postgres') {
    const moduleName = '@prisma/client'
    const { PrismaClient } = (await import(moduleName)) as {
      PrismaClient: new (options: object) => Prisma
    }
    // Fixed loopback database. Never infer a reset target from the environment.
    const client = new PrismaClient({
      datasourceUrl: 'postgresql://campus@127.0.0.1:55432/campus_demo?schema=campus_demo_v1',
    })
    return {
      adapter: 'prisma',
      close: () => client.$disconnect(),
      transaction: (work) =>
        client.$transaction(
          async (db) => {
            await db.$executeRawUnsafe(path)
            // Only application-owned SQL templates reach this adapter. Every value is bound.
            return work(
              new Tx(async (sql, params, returnRows) => {
                if (returnRows) return db.$queryRawUnsafe(sql, ...params)
                await db.$executeRawUnsafe(sql, ...params)
                return []
              }, db),
            )
          },
          { timeout: 60000, maxWait: 15000 },
        ),
    }
  }
  if (mode !== 'memory') await mkdir('.data', { recursive: true })
  const locations = {
    memory: 'memory://',
    embedded: '.data/campus-demo-v1',
    server: '.data/campus-v1',
  }
  if (mode === 'server' && !existsSync(locations.server) && existsSync('dist/empty-db/PG_VERSION')) {
    // Publish the copy only after it is complete. Never replace an existing database.
    const staging = await mkdtemp('.data/bootstrap-')
    await cp('dist/empty-db', staging, { recursive: true })
    await rename(staging, locations.server)
  }
  const pg = new PGlite(locations[mode])
  await pg.waitReady
  return {
    adapter: 'pglite',
    close: () => pg.close(),
    transaction: (work) =>
      pg.transaction(async (db) => {
        await db.query(path)
        return work(new Tx(async (sql, params) => (await db.query(sql, params)).rows))
      }),
  }
}
export async function migrate(db: Database) {
  const sql = await readFile('prisma/migrations/0001_campus/migration.sql', 'utf8')
  await db.transaction(async (tx) => {
    const installed = await tx.one<{ ready: boolean }>(
      "select to_regclass('campus_demo_v1.runtime') is not null as ready",
    )
    if (installed?.ready) return
    for (const statement of sql
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean))
      await tx.run(statement)
  })
}
export interface Clock {
  elapsed: number
  rev: number
  next_id: number
  generation: string
  marker: string
}
export async function clock(tx: Tx, lock = false) {
  const r = await tx.one<Clock>(
    'select * from runtime where id=1' + (lock ? ' for update' : ' for share'),
  )
  requireThat(
    r?.marker === 'CAMPUS_PLUS_FIXTURES_V1',
    'Uninitialized or foreign database.',
    503,
    'NOT_SEEDED',
  )
  return r
}
