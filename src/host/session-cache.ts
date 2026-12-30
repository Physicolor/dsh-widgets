/**
 * dsh-widgets — the per-session fold channel.
 *
 * `/api/widgets-cache-turns?session=<id>`: the WHOLE session's event log folded
 * for the cards that cannot answer from what the browser has loaded:
 *
 * 1. the cache hit rate per conversation turn (the 缓存趋势 card);
 * 2. the landed automatic compactions (the 上下文压缩 card's 压缩次数 / 累计回收 /
 *    折叠项数 / 最近);
 * 3. the settled tool calls (the 工具调用 card's 调用次数 / 去重工具 / 失败).
 *
 * WHY THIS ROUTE EXISTS (owner report, 2026-10-26): the client's transcript is
 * PAGINATED — a session's earlier turns only exist in `useChat().legacy.nodes`
 * after the reader presses 加载更多. A fold over those nodes therefore answers
 * "the cache history of what I scrolled to", and the card silently dropped every
 * turn before the first loaded page (「第 6 轮要点击加载更多他才显示完整折线…应该一开始就
 * 能获取」).
 *
 * WHY IT READ THE WRONG SOURCE UNTIL 2026-12-12 (owner report: the count is still
 * partial, 「压缩次数无论对话是否被完整加载都应该被记录下来」): the first host
 * implementation folded `ctx.get('sessions').get(id).events`. In the current host
 * that service is `@deepseek-ai/dsh-session`'s SessionRegistry: `get(id)` only
 * answers for a session this process holds IN MEMORY, and a `Session` exposes its
 * log as `snapshotEvents()` — there is no `events` property at all. The route
 * therefore answered `session-not-loaded` for every session, including the one on
 * screen (verified 2026-12-12: every probe returned that code while the stored log
 * held 3 and 4 compactions), and every card fell back to its loaded-window fold —
 * the exact bug this channel was supposed to fix.
 *
 * THE SOURCE NOW: `ctx.get('sessionPersistence')` (see `@deepseek-ai/dsh-session-
 * persistence`), the same service the harness's own `/export` command reads. It
 * opens a stored session WITHOUT owning it and returns the contiguous validated
 * log from seq 0, whether or not any browser ever loaded it. Reads are chunked so
 * a 95 MB / 9.4k-event log never has to be materialized at once, and the fold is
 * kept in a durable journal keyed by session so a poll answers from disk instead
 * of re-decoding the log: a compaction that has landed stays counted across
 * reloads, restarts and "only the tail is loaded" forever.
 *
 * The answer is a legitimate `available: false` when this deployment has no
 * persistence service and no legacy `sessions` store, or the session is not
 * stored on this machine — never a fabricated empty list, so the cards can fall
 * back to their own loaded-window fold instead of blanking.
 */
import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { type HostContext, type ReqLike } from './context'

/** The slice of a session event this route reads. */
interface SessionEventLike {
  type?: string
  seq?: number
  time?: number
  data?: {
    turn?: unknown
    usage?: Record<string, unknown> | null
    compactionId?: unknown
    shadowedSeqs?: unknown
    shadowedTokenCount?: unknown
    isError?: unknown
    name?: unknown
    callId?: unknown
    message?: { isError?: unknown; source?: { callId?: unknown } | null } | null
    source?: {
      kind?: unknown
      plugin?: unknown
      compactionId?: unknown
      sourceCommandId?: unknown
    } | null
  }
}

/** The slice of the `sessionPersistence` service this route reads. */
interface SessionPersistenceLike {
  stat?: (id: string) => Promise<{ eventCount?: number; revision?: unknown } | undefined>
  open?: (id: string, access: 'read', options?: { signal?: AbortSignal }) => Promise<SessionReadHandle | undefined>
}

/** One read handle onto a stored session log. */
interface SessionReadHandle {
  read?: (offset?: number, length?: number, options?: { signal?: AbortSignal }) => Promise<{ events?: ReadonlyArray<SessionEventLike> }>
  close?: () => Promise<void>
}

/** The slice of the legacy in-memory `sessions` store this route still accepts. */
interface LegacySessionLike {
  events?: unknown
  snapshotEvents?: () => ReadonlyArray<SessionEventLike>
}

interface SessionStoreLike {
  get?: (id: string) => LegacySessionLike | undefined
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

/** The whole-log tool fold — the 工具调用 card's cumulative figures. */
export interface SessionToolCalls {
  calls: number
  tools: number
  failures: number
}

/** One session's accumulated whole-log fold, also the journal record. */
interface SessionFold {
  /** Next event seq this fold has not seen yet. */
  lastSeq: number
  /** Last time this record changed (pruning order; diagnostics). */
  updatedAt: number
  turns: CacheTurnRow[]
  compactions: {
    ids: string[]
    reclaimed: number
    items: number
    recent: CompactionRow[]
    /** Summaries seen before their checkpoint; small, persisted so order never loses figures. */
    pending: Record<string, { tokens: number | null; items: number | null }>
    /** Checkpoint time per counted id, so a late summary can still find its row. */
    at: Record<string, number>
  }
  tools: { calls: number; failures: number; names: string[] }
}

/** History rows the fold keeps; mirrors the client contract's COMPACTION_HISTORY. */
const COMPACTION_HISTORY = 5

/** Events read per chunk: bounds peak memory while the backend decodes the log. */
const READ_CHUNK = 2500

/** Sessions the journal keeps before the coldest are pruned. */
const JOURNAL_LIMIT = 400

/** Manual `/compact` checkpoints belong to the command card, not this fold. */
const COMPACTION_CHECKPOINT_KIND = 'compact-checkpoint'

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** A fresh, empty fold for a session seen for the first time. */
function emptyFold(): SessionFold {
  return {
    lastSeq: 0,
    updatedAt: Date.now(),
    turns: [],
    compactions: { ids: [], reclaimed: 0, items: 0, recent: [], pending: {}, at: {} },
    tools: { calls: 0, failures: 0, names: [] },
  }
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
 * Apply a slice of events onto one session's fold.
 *
 * Order inside a log is seq order, so a checkpoint normally follows its
 * `compaction/summary`. A summary that arrives later (a resumed log, a re-read
 * after a crash) still patches the row it belongs to instead of being dropped:
 * the compaction was counted already, only its figures were unknown.
 *
 * @param fold - the mutable accumulator (mutated in place).
 * @param events - events in seq order, all newer than `fold.lastSeq`.
 */
function applyEvents(fold: SessionFold, events: ReadonlyArray<SessionEventLike>): void {
  const turns = new Map<number, CacheTurnRow>()
  for (const row of fold.turns) turns.set(row.turn, row)
  for (const event of events) {
    if (event?.type === 'assistant/message') {
      const usage = event.data?.usage
      if (usage !== null && usage !== undefined) {
        const prompt = num(usage.inputTokens) + num(usage.cacheReadTokens) + num(usage.cacheWriteTokens)
        if (prompt > 0) {
          const turnRaw = event.data?.turn
          const turn = typeof turnRaw === 'number' && Number.isFinite(turnRaw) ? turnRaw : -1
          let row = turns.get(turn)
          if (row === undefined) {
            row = { turn, rate: 0, cacheRead: 0, prompt: 0, steps: 0 }
            turns.set(turn, row)
            fold.turns.push(row)
          }
          row.cacheRead += num(usage.cacheReadTokens)
          row.prompt += prompt
          row.steps += 1
          row.rate = row.prompt > 0 ? Math.min(1, Math.max(0, row.cacheRead / row.prompt)) : 0
        }
      }
      continue
    }
    if (event?.type === 'tool/call') {
      fold.tools.calls += 1
      const name = event.data?.name
      if (typeof name === 'string' && name !== '' && !fold.tools.names.includes(name)) fold.tools.names.push(name)
      continue
    }
    if (event?.type === 'tool/result') {
      if (event.data?.isError === true || event.data?.message?.isError === true) fold.tools.failures += 1
      continue
    }
    if (event?.type === 'compaction/summary') {
      const id = typeof event.data?.compactionId === 'string' ? event.data.compactionId : null
      if (id === null || id === '') continue
      const tokens = typeof event.data?.shadowedTokenCount === 'number' && Number.isFinite(event.data.shadowedTokenCount)
        ? event.data.shadowedTokenCount
        : null
      const seqs = event.data?.shadowedSeqs
      const figures = { tokens, items: Array.isArray(seqs) ? seqs.length : null }
      fold.compactions.pending[id] = figures
      // A checkpoint counted before its summary (a resumed/rewritten log) gets its
      // figures now: the count is already right, only the sums move.
      const at = fold.compactions.at[id]
      if (at !== undefined) {
        const row = fold.compactions.recent.find(candidate => candidate.at === at && candidate.reclaimed === null && candidate.items === null)
        if (row !== undefined) {
          row.reclaimed = figures.tokens
          row.items = figures.items
          fold.compactions.reclaimed += figures.tokens ?? 0
          fold.compactions.items += figures.items ?? 0
        }
      }
      continue
    }
    const id = automaticCompactionId(event)
    if (id === null || fold.compactions.ids.includes(id)) continue
    fold.compactions.ids.push(id)
    const summary = fold.compactions.pending[id]
    const reclaimedHere = summary?.tokens ?? null
    const itemsHere = summary?.items ?? null
    const at = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0
    fold.compactions.at[id] = at
    fold.compactions.recent.unshift({ at, reclaimed: reclaimedHere, items: itemsHere })
    if (fold.compactions.recent.length > COMPACTION_HISTORY) fold.compactions.recent.length = COMPACTION_HISTORY
    fold.compactions.reclaimed += reclaimedHere ?? 0
    fold.compactions.items += itemsHere ?? 0
  }
}

/** Render the payload fields from one fold record. */
function payloadOf(fold: SessionFold): {
  turns: CacheTurnRow[]
  compactions: SessionCompactions
  tools: SessionToolCalls
} {
  return {
    turns: fold.turns.map(row => ({ ...row })),
    compactions: {
      count: fold.compactions.ids.length,
      reclaimed: fold.compactions.reclaimed,
      items: fold.compactions.items,
      recent: fold.compactions.recent.map(row => ({ ...row })),
    },
    tools: { calls: fold.tools.calls, tools: fold.tools.names.length, failures: fold.tools.failures },
  }
}

/** The journal file: one durable record per session, under the DSH data dir. */
function journalPath(): string {
  const home = process.env.DSH_HOME
  const base = home !== undefined && home.length > 0 ? home : join(homedir(), '.dsh')
  return join(base, 'dsh-widgets-session-fold.json')
}

/**
 * Register the per-session fold routes; returns the disposer `ctx.effect` wants.
 *
 * @param ctx - host context (web server + optional service lookups).
 */
export function registerSessionCache(ctx: HostContext): () => void {
  /** In-memory mirror of the journal, loaded lazily once. */
  const folds = new Map<string, SessionFold>()
  let load: Promise<void> | undefined
  /** One fold per session at a time: a second poll joins the first. */
  const inFlight = new Map<string, Promise<'ok' | 'missing'>>()
  /** Refresh throttle for hosts whose `stat` cannot report an event count. */
  const lastRefresh = new Map<string, number>()
  /** `stat().revision` per session: equal tokens mean the log cannot have changed. */
  const lastRevision = new Map<string, string>()
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let dirty = false

  const loadJournal = async (): Promise<void> => {
    if (load !== undefined) return load
    load = (async () => {
      try {
        const text = await fs.readFile(journalPath(), 'utf8')
        const parsed = JSON.parse(text) as { sessions?: Record<string, SessionFold> }
        for (const [id, fold] of Object.entries(parsed.sessions ?? {})) {
          if (fold === null || typeof fold !== 'object') continue
          folds.set(id, {
            lastSeq: num(fold.lastSeq),
            updatedAt: num(fold.updatedAt),
            turns: Array.isArray(fold.turns) ? fold.turns : [],
            compactions: {
              ids: Array.isArray(fold.compactions?.ids) ? fold.compactions.ids : [],
              reclaimed: num(fold.compactions?.reclaimed),
              items: num(fold.compactions?.items),
              recent: Array.isArray(fold.compactions?.recent) ? fold.compactions.recent : [],
              pending: fold.compactions?.pending ?? {},
              at: fold.compactions?.at ?? {},
            },
            tools: {
              calls: num(fold.tools?.calls),
              failures: num(fold.tools?.failures),
              names: Array.isArray(fold.tools?.names) ? fold.tools.names : [],
            },
          })
        }
      } catch { /* absent or unreadable → start empty; every session re-seeds from its log */ }
    })()
    return load
  }

  const writeJournal = async (): Promise<void> => {
    dirty = false
    const keep = [...folds.entries()].sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, JOURNAL_LIMIT)
    folds.clear()
    for (const [id, fold] of keep) folds.set(id, fold)
    const file = journalPath()
    const body = JSON.stringify({ version: 1, sessions: Object.fromEntries(keep) })
    try {
      await fs.mkdir(dirname(file), { recursive: true })
      const tmp = `${file}.tmp`
      await fs.writeFile(tmp, body, 'utf8')
      await fs.rename(tmp, file)
    } catch { /* a lost cache write costs one re-read, never a wrong count */ }
  }

  // Coalesce a burst of per-session refreshes into one atomic write.
  const scheduleSave = (): void => {
    dirty = true
    if (saveTimer !== undefined) return
    saveTimer = setTimeout(() => {
      saveTimer = undefined
      if (dirty) void writeJournal()
    }, 1500)
    saveTimer.unref?.()
  }

  /**
   * Advance one session's fold to the stored log's current end.
   *
   * @param persistence - the `sessionPersistence` service.
   * @param id - stored session id.
   * @returns 'missing' when nothing is stored under that id.
   */
  const refresh = async (persistence: SessionPersistenceLike, id: string): Promise<'ok' | 'missing'> => {
    const running = inFlight.get(id)
    if (running !== undefined) return running
    const task = (async (): Promise<'ok' | 'missing'> => {
      let handle: SessionReadHandle | undefined
      try {
        handle = await persistence.open?.(id, 'read')
      } catch { /* not stored here / unreadable */ }
      if (handle === undefined) return 'missing'
      try {
        const fold = folds.get(id) ?? emptyFold()
        folds.set(id, fold)
        let offset = fold.lastSeq
        for (;;) {
          let read: { events?: ReadonlyArray<SessionEventLike> } | undefined
          try {
            read = await handle.read?.(offset, READ_CHUNK)
          } catch { break }
          const events = Array.isArray(read?.events) ? read.events : []
          if (events.length === 0) break
          applyEvents(fold, events)
          // Trust the log's own numbering when it is present; fall back to the
          // contiguous slice length (the storage contract guarantees contiguity).
          const last = events[events.length - 1]
          offset = typeof last?.seq === 'number' && Number.isFinite(last.seq) ? last.seq + 1 : offset + events.length
          fold.lastSeq = offset
          fold.updatedAt = Date.now()
          if (events.length < READ_CHUNK) break
        }
        scheduleSave()
        return 'ok'
      } finally {
        try { await handle.close?.() } catch { /* a closed handle leaks nothing */ }
      }
    })()
    inFlight.set(id, task)
    try { return await task } finally { inFlight.delete(id) }
  }

  /** The legacy in-memory store, for hosts that predate `sessionPersistence`. */
  const legacyEvents = (store: SessionStoreLike, id: string): ReadonlyArray<SessionEventLike> | undefined => {
    let session: LegacySessionLike | undefined
    try { session = store.get?.(id) } catch { session = undefined }
    if (session === null || session === undefined) return undefined
    if (typeof session.snapshotEvents === 'function') {
      const events = session.snapshotEvents()
      if (Array.isArray(events)) return events
    }
    if (Array.isArray(session.events)) return session.events as ReadonlyArray<SessionEventLike>
    if (typeof session.events === 'function') {
      const events = (session.events as () => unknown)()
      if (Array.isArray(events)) return events as ReadonlyArray<SessionEventLike>
    }
    return undefined
  }

  return ctx.webServer.register({
    kind: 'exact',
    path: '/api/widgets-cache-turns',
    handler: async (req, res) => {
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
      await loadJournal()
      const persistence = ctx.get?.('sessionPersistence') as SessionPersistenceLike | undefined
      if (persistence !== undefined && persistence !== null && typeof persistence.open === 'function') {
        let eventCount: number | undefined
        let revision: string | undefined
        try {
          const snap = await persistence.stat?.(sessionId)
          if (typeof snap?.eventCount === 'number' && Number.isFinite(snap.eventCount)) eventCount = snap.eventCount
          // The service documents `revision` as an opaque change token for derived
          // read-model caches: equal tokens may be treated as an unchanged log.
          const raw = snap?.revision
          if (typeof raw === 'string') revision = raw
          else if (raw !== undefined && raw !== null) revision = JSON.stringify(raw)
        } catch { eventCount = undefined; revision = undefined }
        const known = folds.get(sessionId)
        // Either token proves the fold is current: the log's event count is the
        // cheaper one, the revision covers backends that publish no count.
        const settled = known !== undefined
          && ((revision !== undefined && lastRevision.get(sessionId) === revision)
            || (eventCount !== undefined && known.lastSeq === eventCount))
        // With neither token, re-read at most once a minute instead of decoding
        // the log on every 15 s poll.
        const last = lastRefresh.get(sessionId) ?? 0
        const due = revision === undefined && eventCount === undefined ? Date.now() - last >= 60_000 : !settled
        if (due) {
          lastRefresh.set(sessionId, Date.now())
          if (revision !== undefined) lastRevision.set(sessionId, revision)
          const state = await refresh(persistence, sessionId).catch(() => 'missing' as const)
          if (state === 'missing' && folds.get(sessionId) === undefined) {
            send({ available: false, reason: 'session-not-found' })
            return
          }
        }
        const fold = folds.get(sessionId)
        if (fold === undefined) {
          send({ available: false, reason: 'session-not-found' })
          return
        }
        send({ available: true, source: 'session-persistence', ...payloadOf(fold) })
        return
      }
      // Legacy host: the in-memory store, read through the Session's real accessor.
      const store = ctx.get?.('sessions') as SessionStoreLike | undefined
      if (store === undefined || store === null || typeof store.get !== 'function') {
        send({ available: false, reason: 'sessions-unavailable' })
        return
      }
      const events = legacyEvents(store, sessionId)
      if (events === undefined) {
        send({ available: false, reason: 'session-not-found' })
        return
      }
      const fold = emptyFold()
      applyEvents(fold, events)
      send({ available: true, source: 'sessions', ...payloadOf(fold) })
    },
  })
}
