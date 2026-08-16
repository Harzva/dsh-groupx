import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('package is a native DSH bundle and excludes the unlicensed reference tree', async () => {
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  assert.equal(pkg.name, '@harness-flow/dsh-groupx')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.ok(pkg.keywords.includes('dsh'))
  assert.ok(pkg.keywords.includes('groupx'))
  assert.equal(pkg.files.some(path => path.includes('vendor-reference')), false)
})

test('client uses the official additive DSH settings slot and local bridge only', async () => {
  const source = await readFile('src/client.tsx', 'utf8')
  assert.match(source, /settings\.plugins\.tab/)
  assert.match(source, /\/dsh-groupx\/api\/bootstrap/)
  assert.match(source, /\/dsh-groupx\/api\/messages/)
  assert.match(source, /min-height:44px/)
  assert.match(source, /aria-pressed=/)
  assert.match(source, /role="status"/)
  assert.match(source, /prefers-reduced-motion/)
  assert.doesNotMatch(source, /fetch\(['"]https?:|window\.open|iframe/i)
})
