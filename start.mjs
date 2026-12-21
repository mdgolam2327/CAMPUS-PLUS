import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url))
const run = (dir, args) => spawn('npm', args, { cwd: root + dir, stdio: 'inherit' })
const api = run('backend', [
  'start',
  ...(process.argv.includes('--postgres') ? ['--', '--postgres'] : []),
])
const web = run('frontend', ['run', 'dev', '--', '--port', '5173', '--strictPort'])
console.log(
  'Campus+ · API http://localhost:5173/?mode=api · Offline http://localhost:5173/?mode=mock',
)
let closing = false
function stop(code = 0) {
  if (closing) return
  closing = true
  for (const child of [api, web]) child.kill('SIGTERM')
  process.exitCode = code
}
for (const child of [api, web]) {
  child.on('error', () => stop(1))
  child.on('exit', (code) => stop(code ?? 1))
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop())
