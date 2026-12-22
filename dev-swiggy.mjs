import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const site = 'http://localhost:5173'
const api = 'http://127.0.0.1:4174'
const children = new Set()
let stopping = false

function stop(reason) {
  if (stopping) return
  stopping = true
  if (reason) {
    console.error('Campus+ · ' + reason)
    process.exitCode = 1
  }
  for (const child of children) child.kill('SIGTERM')
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop())

function checkPort(host, port) {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', (error) => {
      if (host === '::1' && ['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(error.code)) return resolve()
      reject(Error(error.code === 'EADDRINUSE'
        ? `Port ${port} is occupied. Check lsof -nP -iTCP:${port} -sTCP:LISTEN and stop your earlier server in its own terminal. Then retry npm run dev:swiggy.`
        : `Cannot bind ${host} on port ${port} (${error.code}).`))
    })
    probe.listen({ host, port, exclusive: true }, () => probe.close(resolve))
  })
}

function start(name, args, overrides = {}) {
  const child = spawn(process.execPath, args, {
    cwd: fileURLToPath(new URL('./' + name + '/', import.meta.url)),
    env: { ...process.env, ...overrides },
    stdio: 'inherit',
  })
  children.add(child)
  child.once('error', () => stop('Could not launch ' + name + '. Check Node 24 and npm run setup.'))
  child.once('exit', () => {
    children.delete(child)
    stop(name + ' stopped. Check the startup output above and retry npm run dev:swiggy.')
  })
}

async function waitUntilReady(url, backend) {
  const deadline = Date.now() + (backend ? 120000 : 30000)
  while (!stopping && Date.now() < deadline) {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500), redirect: 'error' })
      .catch(() => undefined)
    if (response?.ok && backend) {
      const health = await response.json()
      if (!health.demo) throw Error('The API on port 4174 is not the local demo backend.')
      if (health.ok) return
    } else {
      await response?.body?.cancel()
      if (response?.ok) return
    }
    await delay(250)
  }
  if (!stopping) throw Error('Timed out waiting for ' + url + '. Check the startup output above.')
}

try {
  if (process.env.RENDER || ![undefined, 'development', 'test'].includes(process.env.NODE_ENV))
    throw Error('Swiggy discovery requires local development mode.')
  await checkPort('127.0.0.1', 4174)
  await checkPort('127.0.0.1', 5173)
  await checkPort('::1', 5173)
  if (!stopping) {
    start('backend', ['--no-wasm-dynamic-tiering', '--no-wasm-tier-up', 'scripts/start.mjs', '--demo'],
      { PORT: '4174', CAMPUS_SWIGGY_DISCOVERY: '1' })
    await waitUntilReady(api + '/health', true)
  }
  if (!stopping) {
    start('frontend', ['node_modules/vite/bin/vite.js', '--host', 'localhost', '--port', '5173',
      '--strictPort', '--mode', 'swiggy'])
    await waitUntilReady(site, false)
    if (!stopping) console.log('Campus+ ready · ' + site + '\nSwiggy OAuth callback · ' + site + '/v1/swiggy/callback')
  }
} catch (error) {
  stop(error.message)
}
