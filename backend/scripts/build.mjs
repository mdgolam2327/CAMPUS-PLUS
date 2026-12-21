import { build } from 'esbuild'
await build({
  entryPoints: ['src/server.ts', 'src/db/cli.ts'],
  platform: 'node',
  target: 'node22',
  packages: 'external',
  format: 'esm',
  bundle: true,
  outdir: 'dist',
})
