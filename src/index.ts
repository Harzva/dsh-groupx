import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { normalizeGroupXOrigin, readGroupXSnapshot, sendGroupXMessage } from './groupx-adapter.js'

export const inject = ['webServer']

export interface Config { origin?: string }

const API_PATH = '/dsh-groupx/api'
const MAX_BODY_BYTES = 40 * 1024

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  res.end(JSON.stringify(body))
}

function isLoopback(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? ''
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  const host = req.headers.host
  if (origin === undefined) return true
  if (host === undefined) return false
  try { return new URL(origin).host === host } catch { return false }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.byteLength
    if (size > MAX_BODY_BYTES) throw new Error('request-too-large')
    chunks.push(buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
}

function safeError(error: unknown): string {
  if (!(error instanceof Error)) return 'groupx-unavailable'
  if (error.name === 'AbortError') return 'groupx-timeout'
  return error.message.startsWith('groupx-http-') ? error.message : error.message.startsWith('invalid-') || error.message.startsWith('unsupported-') || error.message.startsWith('groupx-origin-') ? error.message : 'groupx-unavailable'
}

export function apply(ctx: Context, config: Config = {}): void {
  const origin = normalizeGroupXOrigin(config.origin)
  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const pathname = new URL(req.url ?? '/', 'http://local').pathname
    if (pathname === `${API_PATH}/bootstrap` && req.method === 'GET') {
      try {
        json(res, 200, { ok: true, connection: 'ready', origin: 'loopback', snapshot: await readGroupXSnapshot(origin) })
      } catch (error) {
        json(res, 503, { ok: false, connection: 'offline', origin: 'loopback', error: safeError(error) })
      }
      return
    }
    if (pathname !== `${API_PATH}/messages` || req.method !== 'POST') {
      json(res, 404, { ok: false, error: 'not-found' })
      return
    }
    if (!isLoopback(req) || !sameOrigin(req)) {
      json(res, 403, { ok: false, error: 'local-same-origin-required' })
      return
    }
    try {
      const accepted = await sendGroupXMessage(origin, await readJson(req))
      json(res, 202, { ok: true, accepted })
    } catch (error) {
      const message = safeError(error)
      json(res, message.startsWith('invalid-') || message.includes('not-allowed') || message.includes('duplicate-') ? 400 : 502, { ok: false, error: message })
    }
  }
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: API_PATH, handler }),
    'dsh-groupx: loopback GroupX bridge',
  )
}

