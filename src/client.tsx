import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'

export const inject = ['slots']

interface Agent { actorId: string, displayName: string, status: string, enabled?: boolean }
interface TimelineEvent { eventId: string, seq: number | null, type: string, occurredAt: string, actor: { actorId: string, displayName: string }, body: unknown }
interface Snapshot { readiness: string, room: { roomId: string, throughSeq: number }, agents: Agent[], recentEvents: TimelineEvent[], activeTurns: unknown[] }
interface Bootstrap { ok: boolean, connection: 'ready' | 'offline', snapshot?: Snapshot, error?: string }

function eventText(body: unknown): string {
  if (typeof body === 'string') return body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return ''
  const value = body as Record<string, unknown>
  for (const key of ['content', 'text', 'message', 'response']) if (typeof value[key] === 'string') return value[key] as string
  return ''
}

function GroupXPanel(): ReactNode {
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [content, setContent] = useState('')
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/dsh-groupx/api/bootstrap', { cache: 'no-store' })
      const body = await response.json() as Bootstrap
      setBootstrap(body)
      if (body.ok && selected.length === 0) setSelected(body.snapshot?.agents.filter(agent => agent.enabled !== false).map(agent => agent.actorId).slice(0, 1) ?? [])
    } catch { setBootstrap({ ok: false, connection: 'offline', error: 'dsh-groupx-bridge-unavailable' }) }
  }, [selected.length])
  useEffect(() => { void refresh() }, [refresh])
  const events = useMemo(() => (bootstrap?.snapshot?.recentEvents ?? []).filter(event => eventText(event.body) !== '').slice(-30), [bootstrap])
  const toggle = (actorId: string) => setSelected(current => current.includes(actorId) ? current.filter(item => item !== actorId) : [...current, actorId])
  const send = async () => {
    if (content.trim() === '' || selected.length === 0 || sending) return
    setSending(true); setStatus('正在交给 GroupX…')
    try {
      const response = await fetch('/dsh-groupx/api/messages', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clientCommandId: `dsh-${crypto.randomUUID()}`, to: selected, content: content.trim() }),
      })
      const body = await response.json() as { ok?: boolean, error?: string }
      if (!response.ok || !body.ok) throw new Error(body.error ?? `http-${response.status}`)
      setContent(''); setStatus('已进入 GroupX 队列'); await refresh()
    } catch (error) { setStatus(`发送失败：${error instanceof Error ? error.message : 'unknown'}`) }
    finally { setSending(false) }
  }
  const ready = bootstrap?.ok === true
  return <section className="dshGroupX">
    <style>{`
      .dshGroupX{--gx:#65d48a;--line:color-mix(in srgb,currentColor 14%,transparent);min-height:520px;padding:22px;border:1px solid var(--line);border-radius:18px;background:radial-gradient(circle at 90% 0,color-mix(in srgb,var(--gx) 12%,transparent),transparent 34%);font-family:"Aptos","Noto Sans SC",sans-serif}.dshGroupX *{box-sizing:border-box}.dshGroupX header{display:flex;justify-content:space-between;gap:18px;align-items:flex-start}.dshGroupX h2{margin:3px 0;font-size:28px}.dshGroupX p{line-height:1.6}.gxKicker{margin:0;font:700 10px/1.2 ui-monospace,monospace;letter-spacing:.16em;color:var(--gx)}.gxState{display:inline-flex;align-items:center;gap:7px;padding:7px 10px;border:1px solid var(--line);border-radius:999px;font-size:12px}.gxState i{width:8px;height:8px;border-radius:50%;background:${ready ? 'var(--gx)' : '#d66'}}.gxGrid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(260px,.8fr);gap:16px;margin-top:18px}.gxTimeline,.gxComposer{border:1px solid var(--line);border-radius:14px;padding:14px}.gxTimeline{min-height:330px;max-height:480px;overflow:auto}.gxEvent{padding:10px 0;border-bottom:1px solid var(--line)}.gxEvent:last-child{border:0}.gxEvent b{font-size:12px}.gxEvent small{margin-left:8px;opacity:.5}.gxEvent p{margin:5px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.gxAgents{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.gxAgents button,.gxRefresh,.gxSend{min-height:40px;border:1px solid var(--line);border-radius:9px;background:transparent;color:inherit;padding:7px 11px;cursor:pointer}.gxAgents button[aria-pressed="true"],.gxSend{background:var(--gx);color:#102016;border-color:transparent}.gxComposer textarea{width:100%;min-height:130px;resize:vertical;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit;padding:11px;font:inherit}.gxSend{width:100%;margin-top:10px;font-weight:700}.gxSend:disabled{opacity:.45;cursor:not-allowed}.gxHint{font-size:12px;opacity:.65}.gxStatus{min-height:20px;font-size:12px}.dshGroupX :focus-visible{outline:3px solid color-mix(in srgb,var(--gx) 78%,white);outline-offset:2px}@media(max-width:760px){.gxGrid{grid-template-columns:1fr}.dshGroupX header{display:block}.gxState{margin-top:10px}}@media(prefers-reduced-motion:reduce){.dshGroupX *{scroll-behavior:auto!important}}
    `}</style>
    <header><div><p className="gxKicker">DSH / GROUPX LOCAL ROOM</p><h2>Agent 协作室</h2><p>DSH 提供入口，GroupX 负责透明路由、共享时间线与本地记忆。</p></div><span className="gxState"><i />{ready ? `${bootstrap.snapshot?.readiness ?? 'ready'} · loopback` : 'GroupX 未连接'}</span></header>
    <div className="gxGrid"><div className="gxTimeline" aria-live="polite">{events.length === 0 ? <p className="gxHint">{ready ? '房间还没有可展示的消息。' : '先在本机启动 GroupX：groupx start --no-open'}</p> : events.map(event => <article className="gxEvent" key={event.eventId}><b>{event.actor.displayName}</b><small>{event.type}</small><p>{eventText(event.body)}</p></article>)}</div>
    <aside className="gxComposer"><b>发送给</b><div className="gxAgents">{bootstrap?.snapshot?.agents.map(agent => <button type="button" key={agent.actorId} aria-pressed={selected.includes(agent.actorId)} disabled={agent.enabled === false} onClick={() => toggle(agent.actorId)}>{agent.displayName} · {agent.status}</button>)}</div><textarea aria-label="发送给 GroupX Agent 的消息" value={content} maxLength={32768} placeholder="描述问题；GroupX 会按所选 Agent 建立独立 Turn。" onChange={event => setContent(event.target.value)} /><button className="gxSend" type="button" disabled={!ready || selected.length === 0 || content.trim() === '' || sending} onClick={() => void send()}>{sending ? '发送中…' : '发送到 GroupX'}</button><p className="gxStatus" role="status">{status}</p><button className="gxRefresh" type="button" onClick={() => void refresh()}>刷新房间</button><p className="gxHint">只连接 127.0.0.1；不会把 GroupX 数据上传到 Registry 或 GitHub Pages。</p></aside></div>
  </section>
}

export function apply(ctx: ClientContext): void {
  ctx.slots.inject('settings.plugins.tab', () => ctx.slots.register({ name: 'settings.plugins.tab', id: 'dsh-groupx', order: 30, label: () => 'GroupX' }, GroupXPanel))
}

