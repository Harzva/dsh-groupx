export const GROUPX_RUNTIME_PROTOCOL = 'groupx.runtime/1'
export const GROUPX_BOOTSTRAP_SCHEMA = 'groupx.bootstrap/0.1'
export const DEFAULT_GROUPX_ORIGIN = 'http://127.0.0.1:4310'
export const MAX_MESSAGE_LENGTH = 32_768
export const MAX_TARGETS = 32

export interface GroupXAgent {
  actorId: string
  displayName: string
  status: string
  enabled?: boolean
  capabilities?: unknown
}

export interface GroupXEvent {
  eventId: string
  seq: number | null
  type: string
  occurredAt: string
  actor: { actorId: string, displayName: string, kind: string }
  to: string[]
  body: unknown
  correlationId: string
  durability: 'durable' | 'transient'
}

export interface GroupXSnapshot {
  service: 'groupx'
  protocol: typeof GROUPX_RUNTIME_PROTOCOL
  readiness: string
  room: { roomId: string, throughSeq: number }
  agents: GroupXAgent[]
  recentEvents: GroupXEvent[]
  activeTurns: Array<{ turnId: string, targetActorId: string, status: string, sourceEventId: string }>
}

export interface CreateMessageInput {
  clientCommandId: string
  to: string[]
  content: string
  replyToEventId?: string
}

type JsonRecord = Record<string, unknown>

function record(value: unknown, label: string): JsonRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`invalid-${label}`)
  return value as JsonRecord
}

function string(value: unknown, label: string, max = 256): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) throw new Error(`invalid-${label}`)
  return value
}

function integer(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error(`invalid-${label}`)
  return value as number
}

export function normalizeGroupXOrigin(value?: string): string {
  const candidate = value?.trim() || DEFAULT_GROUPX_ORIGIN
  let url: URL
  try { url = new URL(candidate) } catch { throw new Error('invalid-groupx-origin') }
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('groupx-origin-must-be-loopback-http')
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '' || (url.pathname !== '/' && url.pathname !== '')) throw new Error('groupx-origin-must-not-contain-credentials-or-path')
  return url.origin
}

export function validateCreateMessageInput(value: unknown): CreateMessageInput {
  const input = record(value, 'message')
  const allowed = new Set(['clientCommandId', 'to', 'content', 'replyToEventId'])
  if (Object.keys(input).some(key => !allowed.has(key))) throw new Error('message-field-not-allowed')
  const clientCommandId = string(input.clientCommandId, 'client-command-id', 128)
  const content = string(input.content, 'message-content', MAX_MESSAGE_LENGTH)
  if (!Array.isArray(input.to) || input.to.length === 0 || input.to.length > MAX_TARGETS) throw new Error('invalid-message-targets')
  const to = input.to.map((target, index) => {
    const actorId = string(target, `message-target-${index}`)
    if (!/^agent:[A-Za-z0-9](?:[A-Za-z0-9._/-]*[A-Za-z0-9])?$/.test(actorId)) throw new Error('invalid-message-target')
    return actorId
  })
  if (new Set(to).size !== to.length) throw new Error('duplicate-message-target')
  const replyToEventId = input.replyToEventId === undefined ? undefined : string(input.replyToEventId, 'reply-event-id')
  return { clientCommandId, to: [...to].sort(), content, ...(replyToEventId === undefined ? {} : { replyToEventId }) }
}

function sanitizeAgent(value: unknown): GroupXAgent {
  const agent = record(value, 'agent')
  const actorId = string(agent.actorId, 'agent-id')
  if (!actorId.startsWith('agent:')) throw new Error('invalid-agent-id')
  return {
    actorId,
    displayName: string(agent.displayName, 'agent-display-name', 128),
    status: string(agent.status, 'agent-status', 64),
    ...(typeof agent.enabled === 'boolean' ? { enabled: agent.enabled } : {}),
    ...(agent.capabilities === undefined ? {} : { capabilities: agent.capabilities }),
  }
}

function sanitizeEvent(value: unknown): GroupXEvent {
  const event = record(value, 'event')
  const actor = record(event.actor, 'event-actor')
  return {
    eventId: string(event.eventId, 'event-id'),
    seq: event.seq === null ? null : integer(event.seq, 'event-seq'),
    type: string(event.type, 'event-type', 128),
    occurredAt: string(event.occurredAt, 'event-time', 64),
    actor: {
      actorId: string(actor.actorId, 'event-actor-id'),
      displayName: string(actor.displayName, 'event-actor-name', 128),
      kind: string(actor.kind, 'event-actor-kind', 16),
    },
    to: Array.isArray(event.to) ? event.to.map((target, index) => string(target, `event-target-${index}`)) : [],
    body: event.body,
    correlationId: string(event.correlationId, 'event-correlation-id'),
    durability: event.durability === 'transient' ? 'transient' : 'durable',
  }
}

export function sanitizeGroupXSnapshot(healthValue: unknown, bootstrapValue: unknown): GroupXSnapshot {
  const health = record(healthValue, 'health')
  if (health.service !== 'groupx' || health.protocol !== GROUPX_RUNTIME_PROTOCOL) throw new Error('unsupported-groupx-runtime')
  const bootstrap = record(bootstrapValue, 'bootstrap')
  if (bootstrap.schema !== GROUPX_BOOTSTRAP_SCHEMA) throw new Error('unsupported-groupx-bootstrap')
  const room = record(bootstrap.room, 'room')
  if (!Array.isArray(bootstrap.agents) || !Array.isArray(bootstrap.recentEvents) || !Array.isArray(bootstrap.activeTurns)) throw new Error('invalid-groupx-bootstrap-collections')
  return {
    service: 'groupx',
    protocol: GROUPX_RUNTIME_PROTOCOL,
    readiness: typeof health.readiness === 'string' ? health.readiness : 'unknown',
    room: { roomId: string(room.roomId, 'room-id'), throughSeq: integer(room.throughSeq, 'room-seq') },
    agents: bootstrap.agents.map(sanitizeAgent),
    recentEvents: bootstrap.recentEvents.map(sanitizeEvent),
    activeTurns: bootstrap.activeTurns.map(value => {
      const turn = record(value, 'turn')
      return {
        turnId: string(turn.turnId, 'turn-id'),
        targetActorId: string(turn.targetActorId, 'turn-target'),
        status: string(turn.status, 'turn-status', 64),
        sourceEventId: string(turn.sourceEventId, 'turn-source-event'),
      }
    }),
  }
}

async function requestJson(origin: string, path: string, init: RequestInit, timeoutMs = 4_000): Promise<unknown> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${origin}${path}`, { ...init, signal: controller.signal, headers: { accept: 'application/json', ...(init.headers ?? {}) } })
    const body = await response.json().catch(() => null) as unknown
    if (!response.ok) throw new Error(`groupx-http-${response.status}`)
    return body
  } finally { clearTimeout(timeout) }
}

export async function readGroupXSnapshot(originValue?: string): Promise<GroupXSnapshot> {
  const origin = normalizeGroupXOrigin(originValue)
  const [health, bootstrap] = await Promise.all([
    requestJson(origin, '/api/health', { method: 'GET' }),
    requestJson(origin, '/api/bootstrap', { method: 'GET' }),
  ])
  return sanitizeGroupXSnapshot(health, bootstrap)
}

export async function sendGroupXMessage(originValue: string | undefined, inputValue: unknown): Promise<unknown> {
  const origin = normalizeGroupXOrigin(originValue)
  const input = validateCreateMessageInput(inputValue)
  return requestJson(origin, '/api/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  }, 10_000)
}

