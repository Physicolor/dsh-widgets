/**
 * dsh-widgets — the per-session fold channel.
 *
 * `/api/widgets-cache-turns?session=<id>`: TWO folds over the WHOLE session's event
 * log, both of which the client cannot answer from what it has loaded.
 *
 * 1. the cache hit rate per conversation turn (the 缓存趋势 card);
 * 2. the landed automatic compactions (the 上下文压缩 card's 压缩次数 / 累计回收 /
 *    折叠项数 / 最近).
 *
 * WHY THIS ROUTE EXISTS (owner report, 2026-10-26): the client's transcript is
 * PAGINATED — a session's earlier turns only exist in `useChat().legacy.nodes`
 * after the reader presses 加载更多. A fold over those nodes therefore answers
 * "the cache history of what I scrolled to", and the card silently dropped every
 * turn before the first loaded page (「第 6 轮要点击加载更多他才显示完整折线…应该一开始就
 * 能获取」). The host's `sessions` service holds the session's FULL event log, so one
 * fold here is complete no matter what the client has loaded.
 *
 * The same pagination silently zeroed the 上下文压缩 counter (owner report,
 * 2026-11-23): `session-d5d370f4` folded its history twice (seq 2547 and 5017) and
 * dsh-context's host-side projection read 2, while the card printed 0 — the
 * checkpoints were thousands of events behind the loaded tail page, so the
 * client-side fold over `legacy.nodes` never saw one. The fold below reads the log
 * the same way the client's own `compaction` conversation node defines a fold: one
 * landed AUTOMATIC checkpoint per compaction, its reclaimed tokens and item count
 * taken from the `compaction/summary` that carries them.
 *
 * The answer is a legitimate `available: false` when the deployment has no
 * `sessions` service or this process does not hold the session (a forked/replayed
 * conversation served by another process) — never a fabricated empty list, so the
 * cards can fall back to their own loaded-window fold instead of blanking.
 *
 * Cost: one pass over the session's events, memoized by the log length, so a
 * poll during a long turn re-folds only when that turn appended something.
 */
import { type HostContext, type ReqLike } from './context'

/** The slice of a session event this route reads. */
interface SessionEventLike {
  type?: string
  time?: number
  data?: {
    turn?: unknown
    usage?: Record<string, unknown> | null
    compactionId?: unknown
    shadowedSeqs?: unknown
    shadowedTokenCount?: unknown
    source?: {
      kind?: unknown
      plugin?: unknown
      compactionId?: unknown
      sourceCommandId?: unknown
    } | null
  }
}

/** The slice of the `sessions` store this route reads. */
interface SessionStoreLike {
  get?: (id: string) => { events?: ReadonlyArray<SessionEventLike> } | undefined
}

/** One turn's folded reading (the payload's row). */
interface CacheTurnRow {
  turn: number
  rate: number
  cacheRead: number
  prompt: number
  steps: number
}

/** One landed compaction, in the client contract's own row spelling. */
interface CompactionRow {
  at: number
  reclaimed: number | null
  items: number | null
}

/** The whole-log compaction fold — the 上下文压缩 card's figures. */
export interface SessionCompactions {
  count: number
  reclaimed: number
  items: number
  recent: CompactionRow[]
}

/** History rows the fold keeps; mirrors the client contract's COMPACTION_HISTORY. */
const COMPACTION_HISTORY = 5

/** Manual `/compact` checkpoints belong to the command card, not this fold. */
const COMPACTION_CHECKPOINT_KIND = 'compact-checkpoint'

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * Fold a session's `assistant/message` usages into one row per TURN.
 *
 * Bucket semantics match the client's own fold: an event's `usage.inputTokens` is
 * the UNCACHED part (the harness's buckets are disjoint), so the prompt is
 * uncached + cacheRead + cacheWrite and the rate is cacheRead over that sum.
 *
 * @param events - the session's full event log, in seq order.
 * @returns one row per turn, oldest first.
 */
function foldTurns(events: ReadonlyArray<SessionEventLike>): CacheTurnRow[] {
  const order: number[] = []
  const rows = new Map<number, CacheTurnRow>()
  for (const event of events) {
    if (event?.type !== 'assistant/message') continue
    const usage = event.data?.usage
    if (usage === null || usage === undefined) continue
    const prompt = num(usage.inputTokens) + num(usage.cacheReadTokens) + num(usage.cacheWriteTokens)
    if (prompt <= 0) continue
    const turnRaw = event.data?.turn
    const turn = typeof turnRaw === 'number' && Number.isFinite(turnRaw) ? turnRaw : -1
    let row = rows.get(turn)
    if (row === undefined) {
      row = { turn, rate: 0, cacheRead: 0, prompt: 0, steps: 0 }
      rows.set(turn, row)
      order.push(turn)
    }
    row.cacheRead += num(usage.cacheReadTokens)
    row.prompt += prompt
    row.steps += 1
  }
  return order.map((turn) => {
    const row = rows.get(turn)!
    return { ...row, rate: row.prompt > 0 ? Math.min(1, Math.max(0, row.cacheRead / row.prompt)) : 0 }
  })
}

/**
 * The compaction identity a replacement checkpoint carries, or null.
 *
 * The current builds spell the checkpoint source `compact-checkpoint`; older ones
 * used `{ kind: 'plugin', plugin: 'compact' }`. Both are the same event from the
 * client's point of view (`compactSource`), so both count. A checkpoint carrying
 * `sourceCommandId` is the tail of a manual `/compact`, which the command card
 * already reports — counting it here would double it.
 *
 * @param event - candidate session event.
 * @returns the compaction id, or null when this event is not an automatic
 *   compaction checkpoint.
 */
function automaticCompactionId(event: SessionEventLike): string | null {
  if (event?.type !== 'user/message') return null
  const source = event.data?.source
  if (source === null || typeof source !== 'object') return null
  const checkpoint = source.kind === COMPACTION_CHECKPOINT_KIND
    || (source.kind === 'plugin' && source.plugin === 'compact')
  if (!checkpoint || source.sourceCommandId !== undefined) return null
  const id = source.compactionId
  return typeof id === 'string' && id !== '' ? id : null
}

/**
 * Fold a session's landed automatic compactions into the card's figures.
 *
 * The checkpoint is the evidence a fold LANDED (the replacement user message that
 * rewrote the surface); `compaction/summary` is where its reclaimed tokens and
 * folded item count live, correlated by `compactionId`. A summary that never
 * reached a checkpoint is not counted — nothing was replaced — and a checkpoint
 * whose summary fell outside this log still counts, with null figures so the card
 * can print `—` rather than a fabricated 0. One row per compaction id: a retried
 * checkpoint repeats its id, and the client's own compaction node keeps one.
 *
 * @param events - the session's full event log, in seq order.
 * @returns the count, the two sums (unknown entries contribute 0) and the newest
 *   rows, newest first.
 */
export function foldCompactions(events: ReadonlyArray<SessionEventLike>): SessionCompactions {
  const summaries = new Map<string, { tokens: number | null; items: number | null }>()
  for (const event of events) {
    if (event?.type !== 'compaction/summary') continue
    const id = typeof event.data?.compactionId === 'string' ? event.data.compactionId : null
    if (id === null || id === '') continue
    const tokens = typeof event.data?.shadowedTokenCount === 'number' && Number.isFinite(event.data.shadowedTokenCount)
      ? event.data.shadowedTokenCount
      : null
    const seqs = event.data?.shadowedSeqs
    summaries.set(id, { tokens, items: Array.isArray(seqs) ? seqs.length : null })
  }
  const rows: CompactionRow[] = []
  const counted = new Set<string>()
  let reclaimed = 0
  let items = 0
  for (const event of events) {
    const id = automaticCompactionId(event)
    if (id === null || counted.has(id)) continue
    counted.add(id)
    const summary = summaries.get(id)
    const reclaimedHere = summary?.tokens ?? null
    const itemsHere = summary?.items ?? null
    rows.push({
      at: typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0,
      reclaimed: reclaimedHere,
      items: itemsHere,
    })
    reclaimed += reclaimedHere ?? 0
    items += itemsHere ?? 0
  }
  rows.sort((a, b) => b.at - a.at)
  return { count: rows.length, reclaimed, items, recent: rows.slice(0, COMPACTION_HISTORY) }
}

/** Register the per-session fold routes; returns the disposer `ctx.effect` wants. */
export function registerSessionCache(ctx: HostContext): () => void {
  // Memo by session AND log length: the folds are pure, so a re-fold is only
  // needed when the session appended something (a live turn) or the id changed.
  const cache = new Map<string, { size: number; body: string }>()
  return ctx.webServer.register({
    kind: 'exact',
    path: '/api/widgets-cache-turns',
    handler: (req, res) => {
      let sessionId = ''
      try {
        sessionId = new URL((req as ReqLike | undefined)?.url ?? '', 'http://localhost').searchParams.get('session')?.trim() ?? ''
      } catch {
        sessionId = ''
      }
      const send = (payload: unknown): void => {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(payload))
      }
      if (sessionId.length === 0) {
        send({ available: false, reason: 'session-missing' })
        return
      }
      const store = ctx.get?.('sessions') as SessionStoreLike | undefined
      if (store === undefined || store === null || typeof store.get !== 'function') {
        send({ available: false, reason: 'sessions-unavailable' })
        return
      }
      let events: ReadonlyArray<SessionEventLike>
      try {
        const session = store.get(sessionId)
        events = Array.isArray(session?.events) ? session.events : []
      } catch {
        events = []
      }
      if (events.length === 0) {
        // Not held by this process: an honest miss, not "a session with no usage".
        send({ available: false, reason: 'session-not-loaded' })
        return
      }
      const hit = cache.get(sessionId)
      if (hit !== undefined && hit.size === events.length) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(hit.body)
        return
      }
      const turns = foldTurns(events)
      const compactions = foldCompactions(events)
      const body = JSON.stringify({ available: true, source: 'session-store', turns, compactions })
      cache.set(sessionId, { size: events.length, body })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(body)
    },
  })
}
