import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
await build({
  entryPoints: ['src/server.ts', 'src/db/cli.ts'],
  platform: 'node',
  target: 'node22',
  packages: 'external',
  format: 'esm',
  bundle: true,
  outdir: 'dist',
})

// initdb runs a second WASM instance. Prepare an empty cluster outside the 512 MiB web service.
const template = await PGlite.create('dist/empty-db', {
  initDbStartParams: ['--set=shared_buffers=8MB', '--wal-segsize=1'],
})
await template.close()
