import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { normalizeGroupXOrigin, readGroupXSnapshot, sanitizeGroupXSnapshot, sendGroupXMessage, validateCreateMessageInput } from '../lib/groupx-adapter.js'

test('origin is restricted to literal loopback HTTP without credentials or paths', () => {
  assert.equal(normalizeGroupXOrigin(), 'http://127.0.0.1:4310')
  assert.equal(normalizeGroupXOrigin('http://127.0.0.1:5000'), 'http://127.0.0.1:5000')
  for (const value of ['https://127.0.0.1:4310', 'http://localhost:4310', 'http://192.168.1.5:4310', 'http://user:pass@127.0.0.1:4310', 'http://127.0.0.1:4310/private']) {
    assert.throws(() => normalizeGroupXOrigin(value), /groupx-origin/)
  }
})

test('message validation preserves only the GroupX write contract and forbids sender spoofing', () => {
  assert.deepEqual(validateCreateMessageInput({ clientCommandId: 'dsh-1', to: ['agent:kimi', 'agent:codex'], content: '请讨论' }), {
    clientCommandId: 'dsh-1', to: ['agent:codex', 'agent:kimi'], content: '请讨论',
  })
  assert.throws(() => validateCreateMessageInput({ clientCommandId: 'dsh-1', to: ['agent:codex'], content: 'x', from: 'agent:kimi' }), /message-field-not-allowed/)
  assert.throws(() => validateCreateMessageInput({ clientCommandId: 'dsh-1', to: ['codex'], content: 'x' }), /invalid-message-target/)
  assert.throws(() => validateCreateMessageInput({ clientCommandId: 'dsh-1', to: ['agent:codex', 'agent:codex'], content: 'x' }), /duplicate-message-target/)
})

test('snapshot adapter accepts the documented GroupX protocols and strips agent cwd', () => {
  const snapshot = sanitizeGroupXSnapshot(
    { service: 'groupx', protocol: 'groupx.runtime/1', readiness: 'ready', runtimeKey: 'private' },
    { schema: 'groupx.bootstrap/0.1', room: { roomId: 'room:main', throughSeq: 4 }, agents: [{ actorId: 'agent:codex', displayName: 'Builder', status: 'ready', enabled: true, cwd: 'C:/private' }], recentEvents: [], activeTurns: [] },
  )
  assert.equal(snapshot.agents[0].displayName, 'Builder')
  assert.equal('cwd' in snapshot.agents[0], false)
  assert.equal('runtimeKey' in snapshot, false)
  assert.throws(() => sanitizeGroupXSnapshot({ service: 'other', protocol: 'groupx.runtime/1' }, {}), /unsupported-groupx-runtime/)
})

test('HTTP adapter reads the documented room contract and forwards one exact message command', async () => {
  let received = null
  const server = createServer(async (request, response) => {
    if (request.url === '/api/health') {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ service: 'groupx', protocol: 'groupx.runtime/1', readiness: 'ready' }))
      return
    }
    if (request.url === '/api/bootstrap') {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ schema: 'groupx.bootstrap/0.1', room: { roomId: 'room:main', throughSeq: 9 }, agents: [{ actorId: 'agent:codex', displayName: 'Builder', status: 'ready', enabled: true }], recentEvents: [], activeTurns: [] }))
      return
    }
    if (request.url === '/api/messages' && request.method === 'POST') {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      received = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      response.writeHead(202, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ messageEventId: 'event:1', correlationId: 'correlation:1', turns: [{ target: 'agent:codex', turnId: 'turn:1', status: 'queued' }] }))
      return
    }
    response.writeHead(404).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const origin = `http://127.0.0.1:${address.port}`
    const snapshot = await readGroupXSnapshot(origin)
    assert.equal(snapshot.room.throughSeq, 9)
    const accepted = await sendGroupXMessage(origin, { clientCommandId: 'dsh-fixture-1', to: ['agent:codex'], content: '讨论这个问题' })
    assert.equal(accepted.turns[0].status, 'queued')
    assert.deepEqual(received, { clientCommandId: 'dsh-fixture-1', to: ['agent:codex'], content: '讨论这个问题' })
  } finally {
    server.close()
    await once(server, 'close')
  }
})
