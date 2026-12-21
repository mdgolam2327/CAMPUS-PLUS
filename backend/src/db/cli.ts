import { connect, migrate } from './connection'
import { initialize } from './seed'
const args = process.argv.slice(2)
const db = await connect(args.includes('--postgres') ? 'postgres' : 'embedded')
try {
  if (args[0] === 'migrate') await migrate(db)
  else if (['seed', 'reset'].includes(args[0]))
    await initialize(db, args.includes('--demo'), args[0] === 'reset')
  else throw Error('Expected migrate, seed or reset')
  console.log('Campus+ ' + args[0] + ' succeeded · ' + db.adapter)
} finally {
  await db.close()
}
