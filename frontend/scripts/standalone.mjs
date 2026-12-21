import { build } from 'vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
const withForms = existsSync('node_modules/react-hook-form/package.json')
const bundle = await build({
  configFile: false,
  envDir: false,
  plugins: [tailwind(), react()],
  resolve: { alias: withForms ? { '../services/form': resolve('src/services/form.rhf.js') } : {} },
  build: { write: false, rollupOptions: { output: { inlineDynamicImports: true } } },
})
const code = bundle.output.find((v) => v.type === 'chunk').code
const css = bundle.output.find((v) => v.fileName.endsWith('.css')).source
const art = Object.fromEntries(
  readdirSync('public/images')
    .filter((f) => f.endsWith('.webp'))
    .map((f) => [
      '/images/' + f,
      'data:image/webp;base64,' + readFileSync('public/images/' + f, 'base64'),
    ]),
)
art['/campus.svg'] = 'data:image/svg+xml;base64,' + readFileSync('public/campus.svg', 'base64')
const html =
  '<!doctype html><html lang="en-IN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Campus+ · Private demo</title><link rel="icon" href="' +
  art['/campus.svg'] +
  '"><style>' +
  css +
  '</style></head><body><div id="root"></div><script>window.campusArt=' +
  JSON.stringify(art) +
  '</script><script type="module">' +
  code.replaceAll('</script', '<\\/script') +
  '</script></body></html>'
writeFileSync('CampusPlus.html', html)
