import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const packagePath = require.resolve('@deepseek-ai/dsh/package.json')
const dshPackage = JSON.parse(await readFile(packagePath, 'utf8'))
const cli = resolve(dirname(packagePath), typeof dshPackage.bin === 'string' ? dshPackage.bin : dshPackage.bin.dsh)
const artifact = resolve(process.argv[2] ?? 'artifacts/harness-flow-dsh-groupx-0.1.0-alpha.0.tgz')
const tempRoot = resolve('../../work/dsh-groupx-offline-verification')

function run(home, args) {
  return spawnSync(process.execPath, [cli, ...args], { env: { ...process.env, DSH_HOME: home }, encoding: 'utf8', windowsHide: true })
}

function requireSuccess(result, label) {
  if (result.status !== 0) throw new Error(`${label} failed: ${result.stderr || result.stdout}`)
  return result
}

async function freePort() {
  const server = createServer()
  await new Promise((resolveListen, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolveListen))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  await new Promise(resolveClose => server.close(resolveClose))
  return port
}

async function stop(child) {
  if (child.exitCode !== null) return
  child.kill('SIGTERM')
  const result = await Promise.race([new Promise(resolveExit => child.once('exit', resolveExit)), new Promise(resolveTimeout => setTimeout(() => resolveTimeout('timeout'), 10_000))])
  if (result === 'timeout') child.kill('SIGKILL')
}

await mkdir(tempRoot, { recursive: true })
const home = await mkdtemp(join(tempRoot, 'run-'))
let child
try {
  requireSuccess(run(home, ['--profile', 'web', '--dump-default-config']), 'profile bootstrap')
  requireSuccess(run(home, ['plugin', '--profile', 'web', 'add', artifact, '--save-exact', '--ignore-scripts', '--reporter=silent']), 'plugin install')
  requireSuccess(run(home, ['--profile', 'web', '--dump-config']), 'dump-config')
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  child = spawn(process.execPath, [cli, '--profile', 'web', '--host', '127.0.0.1', '--port', String(port)], { env: { ...process.env, DSH_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  let stderr = ''
  child.stderr.on('data', chunk => { stderr = `${stderr}${String(chunk)}`.slice(-8_000) })
  const deadline = Date.now() + 60_000
  let bootstrap
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`DSH Web exited: ${child.exitCode}; ${stderr}`)
    try {
      const response = await fetch(`${origin}/dsh-groupx/api/bootstrap`, { signal: AbortSignal.timeout(2_000) })
      bootstrap = { status: response.status, body: await response.json() }
      break
    } catch {}
    await new Promise(resolveWait => setTimeout(resolveWait, 250))
  }
  if (bootstrap?.status !== 503 || bootstrap.body?.connection !== 'offline') throw new Error(`unexpected offline bootstrap: ${JSON.stringify(bootstrap)}`)
  const client = await fetch(`${origin}/plugins/@harness-flow/dsh-groupx/client.js`, { signal: AbortSignal.timeout(10_000) })
  const clientText = await client.text()
  if (client.status !== 200 || !clientText.includes('@harness-flow/dsh-groupx')) throw new Error('DSH client module did not load')
  process.stdout.write(`${JSON.stringify({ ok: true, dshVersion: dshPackage.version, web: 200, groupxOffline: 503, clientModule: 200, userProfileTouched: false })}\n`)
} finally {
  if (child) await stop(child)
  await rm(home, { recursive: true, force: true })
}
