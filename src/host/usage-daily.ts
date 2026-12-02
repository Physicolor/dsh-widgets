/**
 * dsh-widgets — the authoritative daily-token channel.
 *
 * `/api/widgets-usage-daily`: re-serves dsh-usage-center's own per-day fold (the
 * heatmap cards' one source of truth), optionally narrowed to one provider or to
 * the Command Code ROUTE FAMILY, and optionally forced to rescan now. Split out of
 * `src/index.ts` (Phase H4).
 */
import { memoTtl, ROUTE_CACHE_MS } from './http'
import { type HostContext, type ReqLike } from './context'

/**
 * The slice of the `usageCenter` service (dsh-usage-center) this plugin reads.
 *
 * The heatmap cards need authoritative per-day token totals, and that plugin
 * already computes them by folding the session logs — so this plugin CONSUMES
 * its result instead of re-deriving it. The lookup is optional by design:
 * dsh-widgets is a standalone, published plugin, so `usageCenter` must never be
 * a hard dependency (see the client's fallback to its own live accounting).
 */
interface UsageCenterLike {
  getActivity?: (provider?: string, model?: string, mode?: string) => {
    activity?: ReadonlyArray<{ date?: unknown; totalTokens?: unknown }>
  } | null
  /** The provider/model vocabulary (`FiltersPayload`). Read to discover which
   *  (provider, model) pairs belong to one plan's route family; absent on an
   *  older usage-center, which then falls back to the exact-provider scope. */
  getFilters?: () => { models?: unknown } | null
  /** Present on the real service: forces an index rescan now instead of waiting
   *  for its periodic pass. Read through the OPTIONAL seam — dsh-widgets must
   *  keep working where dsh-usage-center is not installed. */
  refresh?: () => Promise<unknown>
}

/** Minimum gap between two on-demand rescans (ms). The card asks for a refresh
 *  when a turn settles; a handful of cards/browsers settling together must not
 *  queue a scan each. */
const REFRESH_THROTTLE_MS = 5000

/** The provider route a Command Code record may carry directly (`commandcode`,
 *  `commandcode2` — the two subscription routes this machine has used). */
const COMMANDCODE_PROVIDER_PREFIX = 'commandcode'

/** The model-id prefix a POOL provider uses to name the Command Code upstream:
 *  the multikey pool reports `provider: 'magpie'` with models spelled
 *  `commandcode/deepseek/deepseek-v4.1-flash`. */
const COMMANDCODE_MODEL_PREFIX = 'commandcode/'

/** One (provider, model) pair that belongs to a plan's route family. */
export interface RoutePair {
  provider: string
  model: string
}

/**
 * The (provider, model) pairs that are Command Code traffic.
 *
 * WHY THIS EXISTS (owner report, 2026-11-23): the 额度预测 card scoped its token
 * figures to `provider=commandcode`, which is right for a direct route and blind
 * to the pool. Since the multikey pool took over on 2026-11-18 every Command Code
 * request is recorded as `provider: 'magpie'` + `model: 'commandcode/…'`, so the
 * scoped map came back empty, the client kept its last good copy
 * (stale-while-error), and 今日用量 froze while the machine kept spending. Both
 * spellings are one plan, so the scope has to be the FAMILY, exactly as
 * dsh-usage-center's own Command Code pace already treats `commandcode*` as one
 * subscription family.
 *
 * @param models - the `models` vocabulary from `getFilters()` (untrusted wire).
 * @returns the matching pairs, de-duplicated; empty when the vocabulary is
 *   unreadable or carries no Command Code model.
 */
export function commandCodePairs(models: unknown): RoutePair[] {
  if (!Array.isArray(models)) return []
  const pairs: RoutePair[] = []
  const seen = new Set<string>()
  for (const raw of models) {
    if (raw === null || typeof raw !== 'object') continue
    const row = raw as Record<string, unknown>
    const provider = typeof row.provider === 'string' ? row.provider : null
    // `value` is the field name usage-center's filter vocabulary publishes today;
    // `model` is what its RECORDS call the same thing. Accepting both keeps a
    // rename from silently degrading the family scope back to one provider route.
    const model = typeof row.value === 'string'
      ? row.value
      : (typeof row.model === 'string' ? row.model : null)
    if (provider === null || model === null || model === '') continue
    if (!provider.startsWith(COMMANDCODE_PROVIDER_PREFIX) && !model.startsWith(COMMANDCODE_MODEL_PREFIX)) continue
    const key = `${provider}\u0000${model}`
    if (seen.has(key)) continue
    seen.add(key)
    pairs.push({ provider, model })
  }
  return pairs
}

/** One `getActivity` answer (the day rows this route folds). */
type ActivityAnswer = { activity?: ReadonlyArray<{ date?: unknown; totalTokens?: unknown }> } | null

type ActivityReader = (provider?: string, model?: string, mode?: string) => ActivityAnswer

/**
 * Daily token totals from the optional usage-center service.
 *
 * `provider` narrows the fold to ONE route. This is not cosmetic: the map feeds
 * 「额度管理」's credit→token rate and 今日用量, and the machine-wide map mixes every
 * provider the harness talked to that day into a plan that only bills one of them
 * (measured 2026-09-20: 758M for the day against 474M actually served by Command
 * Code). The mode must be `only` — usage-center's `all`/`merge` modes keep the
 * whole window on purpose and would hand a named route the machine-wide map back.
 *
 * `family` narrows by ROUTE FAMILY instead (see {@link commandCodePairs}): one
 * plan can be billed through a direct provider route and through a pool, and its
 * daily figure is the sum over every pair in the family. When the vocabulary that
 * discovers the family is missing (older usage-center) the exact-provider scope is
 * used — the pre-existing behaviour, never a machine-wide number.
 *
 * @param ctx - host context.
 * @param provider - provider route to scope to, or undefined for every route.
 * @param family - route family to scope to, or undefined for no family scope.
 * @returns `{ available: false, reason }` when the service is absent or the scope
 *   matched nothing, else the date → tokens map plus the day count the service
 *   reported.
 */
export function readAuthoritativeDaily(
  ctx: { get?: (name: string) => unknown },
  provider?: string,
  family?: string,
): Record<string, unknown> {
  const service = ctx.get?.('usageCenter') as UsageCenterLike | undefined
  if (service === undefined || service === null || typeof service.getActivity !== 'function') {
    return { available: false, reason: 'usage-center-unavailable' }
  }
  // MUST stay BOUND to the service. `usageCenter` is a real class instance and
  // `getActivity` reads its own memo cache through `this`; extracting the method
  // into a bare reference drops the receiver, so every call threw
  // `Cannot read properties of undefined (reading 'memo')` and this route
  // answered `available: false` for EVERY scope — the heatmap cards' day map and
  // 额度预测's 今日用量 both went blank while the index was healthy (reported
  // 2026-12-02; the previous build called `service.getActivity(...)` inline and
  // never had the problem, which is why only the scoped/family rewrite regressed).
  const readActivity = (service.getActivity as ActivityReader).bind(service)
  const scoped = typeof provider === 'string' && provider.length > 0
  try {
    if (family === 'commandcode') {
      const pairs = commandCodePairs(service.getFilters?.()?.models)
      if (pairs.length > 0) {
        const daily: Record<string, number> = {}
        let days = 0
        for (const pair of pairs) {
          const answer = readActivity(pair.provider, pair.model, 'only')
          const rows = Array.isArray(answer?.activity) ? answer.activity : []
          if (rows.length > days) days = rows.length
          for (const row of rows) {
            const date = typeof row?.date === 'string' ? row.date : null
            const total = typeof row?.totalTokens === 'number' && Number.isFinite(row.totalTokens) ? row.totalTokens : null
            if (date === null || total === null) continue
            daily[date] = (daily[date] ?? 0) + total
          }
        }
        if (Object.keys(daily).length === 0) return { available: false, reason: 'usage-center-empty' }
        return { available: true, source: 'usage-center', family, routes: pairs.length, days, daily }
      }
    }
    const answer = scoped ? readActivity(provider, undefined, 'only') : readActivity()
    const rows = Array.isArray(answer?.activity) ? answer.activity : []
    const daily: Record<string, number> = {}
    for (const row of rows) {
      const date = typeof row?.date === 'string' ? row.date : null
      const total = typeof row?.totalTokens === 'number' && Number.isFinite(row.totalTokens) ? row.totalTokens : null
      if (date !== null && total !== null) daily[date] = total
    }
    if (Object.keys(daily).length === 0) return { available: false, reason: 'usage-center-empty' }
    return { available: true, source: 'usage-center', ...(scoped ? { provider } : {}), days: rows.length, daily }
  } catch (error) {
    return { available: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

/** Register the daily-token route; returns the disposer `ctx.effect` wants. */
export function registerUsageDaily(ctx: HostContext): () => void {
  // Authoritative daily token totals for the heatmap cards.
  //
  // The heatmap used to be a browser-local accumulator: it credited steps only
  // while a page was open and carried a baked-in history table, so its "window
  // total" drifted far from the real usage (measured 2026-09-12: 7.72G shown vs
  // 6.28G real, +23%). dsh-usage-center already folds the session logs into
  // exact per-day totals, so this route re-serves THAT result — one number, one
  // source of truth. When usage-center is not installed the client falls back to
  // its own live accounting, so the widget still works standalone.
  //
  // `?refresh=1` additionally asks usage-center to fold the logs RIGHT NOW: its
  // periodic pass runs every ~30 s, so a turn that just settled would otherwise
  // keep showing the previous figure. Throttled, and optional throughout — the
  // route still answers the last known map when the service is absent or slow.
  // `?provider=<route>` narrows the map to ONE provider; `?family=commandcode`
  // narrows it to that plan's whole route family (direct routes + the pool), which
  // is what the 额度管理 card asks for so its 今日用量 and credit→token rate describe
  // its own plan instead of every provider the machine used that day; absent =
  // machine-wide, which is what the heatmap cards want.
  let lastRefreshAt = 0
  // The day maps are computed from usage-center's index and the PROVIDER-SCOPED
  // variant is genuinely expensive: its filter is a memo key nothing else asks
  // for, so a cold call re-folds the session logs (measured 2026-09-23: 10.6 s
  // and 21.2 s against 34 ms warm). The memo means a burst — several tabs, the
  // retry after a degradation, the two scopes a settling turn asks for — folds
  // ONCE, and `refresh=1` still gets its fresh number.
  const dailyBody = memoTtl<string>(ROUTE_CACHE_MS)
  const off = ctx.webServer.register({
    kind: 'exact',
    path: '/api/widgets-usage-daily',
    handler: async (req, res) => {
      const url = (req as ReqLike | undefined)?.url ?? ''
      let provider: string | undefined
      let family: string | undefined
      try {
        const params = new URL(url, 'http://localhost').searchParams
        provider = params.get('provider')?.trim() || undefined
        family = params.get('family')?.trim() || undefined
      } catch {
        provider = undefined
        family = undefined
      }
      const force = url.includes('refresh=1')
      if (force && Date.now() - lastRefreshAt >= REFRESH_THROTTLE_MS) {
        lastRefreshAt = Date.now()
        const service = ctx.get?.('usageCenter') as UsageCenterLike | undefined
        try {
          await service?.refresh?.()
        } catch { /* a stale number beats no number */ }
      }
      const body = await dailyBody(
        `${provider ?? '*'}|${family ?? '-'}`,
        () => JSON.stringify(readAuthoritativeDaily(ctx, provider, family)),
        force,
      )
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(body)
    },
  })
  return off
}
