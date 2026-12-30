#!/usr/bin/env node
/**
 * G7 — the host-route contract gate.
 *
 * G4 covers the widget render outputs and G5 the stylesheet, but the HOST half had
 * no offline regression of its own: `docs/verify-sysinfo.mjs` asserts one route's
 * contract, and everything else was only ever exercised by a live service. This
 * script drives the REAL built host bundle (`lib/index.js`) with a mock webServer,
 * stubbed credentials/fetch and a throwaway `DSH_HOME`, hits every registered route
 * with fixed fixtures, and reduces each answer to a STRUCTURAL fingerprint (keys
 * kept, numbers -> 0, strings -> "s", status codes kept).
 *
 * Live values move; the shape must not. `sysinfo` is compared by its top-level keys
 * only — its deep contract (first-sample null util, the ~1 s cache, the history ring)
 * is asserted by `docs/verify-sysinfo.mjs`, and its numbers depend on the host machine.
 *
 * Usage:
 *   node scripts/snapshot-host-routes.mjs                 # compare vs the baseline
 *   node scripts/snapshot-host-routes.mjs --write         # record the baseline
 *   node scripts/snapshot-host-routes.mjs --print         # dump the fingerprint as JSON
 *   HOST_BUNDLE=.tmp-host-old.mjs node scripts/snapshot-host-routes.mjs --print
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
void require
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BASELINE = join(ROOT, 'docs', 'architecture', 'baseline', 'host-routes.json')
const BUNDLE = resolve(ROOT, process.env.HOST_BUNDLE ?? 'lib/index.js')
const WRITE = process.argv.includes('--write')
const PRINT = process.argv.includes('--print')

if (!existsSync(BUNDLE)) { console.error(`[host-routes] no ${BUNDLE} — build first`); process.exit(1) }
// The state route resolves its file from DSH_HOME, so point it at a throwaway dir
// BEFORE the bundle is imported (the path is read per request, but never risk the real one).
process.env.DSH_HOME = mkdtempSync(join(tmpdir(), 'dsh-widgets-host-'))

const json = (value) => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(value),
  json: async () => value,
})

/** Fixed upstream answers, so the same fixture drives the same code path every run. */
function stubFetch(url) {
  const u = String(url)
  if (u === 'https://opencode.ai/zen/go/v1/usage') {
    return json({
      usage: {
        rolling: { percent: 41.5, status: 'ok', resetsAt: '2026-01-01T00:00:00.000Z' },
        weekly: { percent: 22, status: 'ok', resetsAt: '2026-01-02T00:00:00.000Z' },
        monthly: { percent: 9, status: 'ok', resetsAt: '2026-02-01T00:00:00.000Z' },
      },
    })
  }
  if (u.includes('api.commandcode.ai/alpha/whoami')) return json({ name: 'Test Account', email: 't@example.com' })
  if (u.includes('api.commandcode.ai/alpha/usage/summary')) return json({ usage: { percent: 20.2, periodStart: '2026-01-01', plan: 'pro' } })
  if (u.includes('api.commandcode.ai/alpha/billing/credits')) return json({ credits: 645, currency: 'usd' })
  if (u.includes('api.commandcode.ai/alpha/billing/subscriptions')) return json({ subscriptions: [{ id: 's1', status: 'active' }] })
  if (u === 'https://api.github.com/graphql') {
    return json({
      data: {
        user: {
          contributionsCollection: {
            contributionCalendar: {
              totalContributions: 3,
              weeks: [
                { contributionDays: [{ date: '2026-01-01', contributionCount: 1, contributionLevel: 'FIRST_QUARTILE' }] },
                { contributionDays: [{ date: '2026-01-02', contributionCount: 2, contributionLevel: 'THIRD_QUARTILE' }] },
              ],
            },
          },
        },
      },
    })
  }
  if (u === 'https://api.github.com/user') return json({ login: 'testuser' })
  if (u.startsWith('https://api.github.com/user/repos')) return json([{ full_name: 'acme/widgets' }, { full_name: 'acme/tools' }])
  if (/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+\/issues/.test(u)) {
    return json([{ number: 7, title: 'broken', comments: 0, updated_at: '2026-01-03T00:00:00Z' }, { number: 8, title: 'pull', comments: 1, pull_request: {}, updated_at: '2026-01-04T00:00:00Z' }])
  }
  if (/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+\/releases\/latest$/.test(u)) {
    return json({ tag_name: 'v1.0.0', name: 'First', published_at: '2026-01-05T00:00:00Z' })
  }
  if (/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+$/.test(u)) {
    return json({ full_name: 'acme/widgets', stargazers_count: 12, forks_count: 3, pushed_at: '2026-01-06T00:00:00Z' })
  }
  if (u.startsWith('https://api.github.com/search/issues')) return json({ total_count: 2 })
  if (u === 'https://api.deepseek.com/user/balance') {
    return json({
      is_available: true,
      balance_infos: [{ currency: 'CNY', total_balance: '110.00', granted_balance: '10.00', topped_up_balance: '100.00' }],
    })
  }
  return { ok: false, status: 404, text: async () => '{"error":"unmocked"}', json: async () => ({ error: 'unmocked' }) }
}

globalThis.fetch = async (url) => {
  const res = stubFetch(url)
  if (typeof url === 'object' && url !== null && 'signal' in url) { /* AbortSignal: the stub answers instantly */ }
  return res
}

// ---- Mock the host services the plugin injects ----
/**
 * A usage-center STAND-IN that keeps its memo cache on `this`, like the real
 * service does.
 *
 * WHY A CLASS AND NOT AN OBJECT LITERAL (regression, 2026-12-02): the previous
 * fixture's methods closed over nothing, so extracting `const read = svc.getActivity`
 * still worked here while it threw in production (`Cannot read properties of
 * undefined (reading 'memo')`, dsh-usage-center's `@Remote` methods memo through
 * `this`). The gate stayed green over a route that answered `available: false` for
 * every scope. This class reproduces the receiver dependency, so an unbound call
 * fails HERE instead of only on the owner's machine.
 */
class FakeUsageCenter {
  /** The memo cache the real service reads through `this`. */
  cache = new Map()

  /** Real service semantics: memoized per key, read through the receiver. */
  memo(key, build) {
    const hit = this.cache.get(key)
    if (hit !== undefined) return hit
    const value = build()
    this.cache.set(key, value)
    return value
  }

  /** The provider/model vocabulary behind the route-family scope. */
  getFilters() {
    return this.memo('filters', () => ({
      models: [
        { value: 'commandcode/deepseek/deepseek-v4.1-flash', provider: 'magpie', requests: 2, totalTokens: 500 },
        { value: 'deepseek/deepseek-v4.1-flash', provider: 'commandcode', requests: 1, totalTokens: 700 },
        { value: 'deepseek-v4-flash', provider: 'opencode-go', requests: 1, totalTokens: 9999 },
      ],
    }))
  }

  /**
   * Exact provider+model matching, like usage-center's `only` mode. The values are
   * chosen so a wrong scope shows up in the totals: the family is 500+700, the
   * foreign plan is 9999 on the same day.
   */
  getActivity(provider, model) {
    return this.memo(`activity:${provider ?? '*'}:${model ?? '*'}`, () => {
      if (provider === 'magpie' && model === 'commandcode/deepseek/deepseek-v4.1-flash') {
        return { activity: [{ date: '2026-01-02', totalTokens: 500 }] }
      }
      if (provider === 'commandcode' && model === 'deepseek/deepseek-v4.1-flash') {
        return { activity: [{ date: '2026-01-02', totalTokens: 700 }] }
      }
      if (provider === 'opencode-go' && model === 'deepseek-v4-flash') {
        return { activity: [{ date: '2026-01-02', totalTokens: 9999 }] }
      }
      return { activity: provider === undefined
        ? [{ date: '2026-01-01', totalTokens: 1000 }, { date: '2026-01-02', totalTokens: 2000 }]
        : [{ date: '2026-01-02', totalTokens: 500 }] }
    })
  }

  refresh = async () => ({ ok: true })
}

const routes = new Map()
const disposers = []
const ctx = {
  credentials: { resolve: async (ref) => ({ value: `test-key-${ref}`, source: 'fixture' }) },
  webServer: {
    register(route) {
      routes.set(route.path, route.handler)
      return () => { routes.delete(route.path) }
    },
  },
  get(name) {
    // The per-session fold route reads the STORED log through `sessionPersistence`
    // (the same service `/export` uses) — one fixed session exercises the real
    // folds: the cache fold (two requests in turn 1, one that missed in turn 2),
    // the compaction fold (two automatic folds, one of each checkpoint spelling,
    // plus a MANUAL /compact tail that must stay out of it), and the tool fold.
    //
    // The legacy `sessions` store is ALSO provided, holding the empty `.events`
    // array the current host actually exposes (a Session has `snapshotEvents()`,
    // not `events`). Its figures are therefore 0: if the route ever goes back to
    // reading that shape — the bug fixed on 2026-12-12 — these assertions fail
    // instead of silently green-lighting a channel that answers nothing.
    const sessionEvents = [
      { type: 'assistant/message', data: { turn: 1, usage: { inputTokens: 1000, outputTokens: 10, cacheReadTokens: 9000, cacheWriteTokens: 0 } } },
      { type: 'assistant/message', data: { turn: 1, usage: { inputTokens: 500, outputTokens: 10, cacheReadTokens: 5000, cacheWriteTokens: 0 } } },
      { type: 'assistant/message', data: { turn: 2, usage: { inputTokens: 9000, outputTokens: 10, cacheReadTokens: 500, cacheWriteTokens: 0 } } },
      { type: 'tool/call', data: { callId: 'call-1', name: 'read' } },
      { type: 'tool/result', data: { isError: false, message: { isError: false } } },
      { type: 'tool/call', data: { callId: 'call-2', name: 'bash' } },
      { type: 'tool/result', data: { isError: true, message: { isError: true } } },
      { type: 'tool/call', data: { callId: 'call-3', name: 'read' } },
      { type: 'tool/result', data: { isError: false, message: { isError: false } } },
      // Automatic fold #1 — the current checkpoint spelling.
      { type: 'compaction/summary', time: 1000, data: { compactionId: 'c1', shadowedSeqs: [1, 2, 3], shadowedTokenCount: 700 } },
      { type: 'user/message', time: 1100, data: { source: { kind: 'compact-checkpoint', compactionId: 'c1' } } },
      // Automatic fold #2 — the older `plugin: compact` spelling.
      { type: 'compaction/summary', time: 2000, data: { compactionId: 'c2', shadowedSeqs: [4, 5], shadowedTokenCount: 300 } },
      { type: 'user/message', time: 2100, data: { source: { kind: 'plugin', plugin: 'compact', compactionId: 'c2' } } },
      // A MANUAL `/compact`: its checkpoint names the command, the command card
      // owns it, and this fold must not count it again.
      { type: 'compaction/summary', time: 3000, data: { compactionId: 'c3', shadowedSeqs: [6], shadowedTokenCount: 50 } },
      { type: 'user/message', time: 3100, data: { source: { kind: 'compact-checkpoint', compactionId: 'c3', sourceCommandId: 'cmd-1' } } },
    ].map((event, seq) => (typeof event.seq === 'number' ? event : { ...event, seq }))
    if (name === 'sessionPersistence') {
      return {
        stat: async (id) => (id === 'session-fixture' ? { eventCount: sessionEvents.length, revision: 'rev-1' } : undefined),
        open: async (id) => {
          if (id !== 'session-fixture') return undefined
          return {
            read: async (offset = 0, length = sessionEvents.length) => ({ events: sessionEvents.slice(offset, offset + length) }),
            close: async () => {},
          }
        },
      }
    }
    if (name === 'sessions') {
      return { get: (id) => (id === 'session-fixture' ? { events: [] } : undefined) }
    }
    if (name !== 'usageCenter') return undefined
    return new FakeUsageCenter()
  },
  effect(fn) { disposers.push(fn()) },
}

const pkg = await import(pathToFileURL(BUNDLE).href)
try { pkg.apply(ctx) } catch (error) {
  console.error(`[host-routes] apply() threw: ${error.message}`)
  process.exit(1)
}

function invoke(handler, req) {
  const captured = { status: 0, body: '' }
  const res = { writeHead(s) { captured.status = s }, end(b) { captured.body = String(b ?? '') } }
  return Promise.resolve(handler(req, res)).then(() => captured)
}

const putBody = (value) => ({
  method: 'PUT',
  url: '/api/widgets-state',
  async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(value), 'utf8') },
})

const CASES = [
  ['/api/opencode-usage', { method: 'GET', url: '/api/opencode-usage' }],
  ['/api/opencode-usage-multi', { method: 'GET', url: '/api/opencode-usage-multi' }],
  ['/api/commandcode-usage', { method: 'GET', url: '/api/commandcode-usage' }],
  ['/api/widgets-usage-daily', { method: 'GET', url: '/api/widgets-usage-daily' }],
  ['/api/widgets-usage-daily?provider=commandcode', { method: 'GET', url: '/api/widgets-usage-daily?provider=commandcode' }],
  ['/api/widgets-usage-daily?refresh=1', { method: 'GET', url: '/api/widgets-usage-daily?provider=commandcode&refresh=1' }],
  // The plan's ROUTE FAMILY (direct `commandcode*` routes + pool models spelled
  // `commandcode/…`): the scope the 额度预测 card reads for 今日用量.
  ['/api/widgets-usage-daily?family=commandcode', { method: 'GET', url: '/api/widgets-usage-daily?family=commandcode' }],
  ['/api/github (empty request)', { method: 'GET', url: '/api/github' }],
  ['/api/github?user=acme&repos=acme/widgets', { method: 'GET', url: '/api/github?user=acme&repos=acme/widgets' }],
  ['/api/github?user=acme&notif=1', { method: 'GET', url: '/api/github?user=acme&notif=1' }],
  // DeepSeek balance: the official account read PLUS the day's observed spend the
  // host derives by sampling it (the ledger lands in the throwaway DSH_HOME).
  ['/api/deepseek-balance', { method: 'GET', url: '/api/deepseek-balance' }],
  ['/api/widgets-state GET (fresh dir)', { method: 'GET', url: '/api/widgets-state' }],
  ['/api/widgets-state PUT', putBody({ savedAt: 1, state: { railOpen: true, order: ['sys-cpu@1x1'] } })],
  ['/api/widgets-state GET (after PUT)', { method: 'GET', url: '/api/widgets-state' }],
  ['/api/widgets-state DELETE (405)', { method: 'DELETE', url: '/api/widgets-state' }],
  ['/api/sysinfo (first sample)', { method: 'GET', url: '/api/sysinfo' }],
  ['/api/sysinfo (cache hit)', { method: 'GET', url: '/api/sysinfo' }],
  ['/api/host/overview (first sample)', { method: 'GET', url: '/api/host/overview' }],
  // The pricing channel reads `$DSH_HOME/storages/usage-center/pricing.json`, and
  // this harness points DSH_HOME at a throwaway dir — so the case pins the
  // "no table" contract deterministically (available:false, empty rules). The
  // REAL table's shape is asserted by the module's own run against the live home.
  ['/api/widgets-pricing (no table)', { method: 'GET', url: '/api/widgets-pricing' }],
  // The per-turn cache channel: one held session (real fold) and one this process
  // does not hold (the honest "fall back to the loaded window" answer).
  ['/api/widgets-cache-turns?session=session-fixture', { method: 'GET', url: '/api/widgets-cache-turns?session=session-fixture' }],
  ['/api/widgets-cache-turns?session=unknown', { method: 'GET', url: '/api/widgets-cache-turns?session=unknown' }],
]

/** Routes whose readings come from THIS machine, so only their top-level keys are
 *  compared (see the `shape` fold below). */
const MACHINE_DEPENDENT = new Set(['/api/sysinfo', '/api/host/overview'])

/** Keys kept, numbers -> 0, strings -> "s". Arrays keep the shape of their first item. */
function fingerprint(value) {
  if (value === null) return null
  if (typeof value === 'number') return 0
  if (typeof value === 'string') return 's'
  if (typeof value === 'boolean') return value
  if (Array.isArray(value)) return value.length === 0 ? [] : [fingerprint(value[0])]
  if (typeof value === 'object') {
    const out = {}
    for (const key of Object.keys(value).sort()) out[key] = fingerprint(value[key])
    return out
  }
  return typeof value
}

const snapshot = {}
// A new route must not be able to land without gate coverage.
const covered = new Set(CASES.map(([, req]) => String(req.url).split('?')[0]))
const uncovered = [...routes.keys()].filter((path) => !covered.has(path))
if (uncovered.length > 0) {
  console.error(`[host-routes] FAIL — registered route(s) with no case: ${uncovered.join(', ')}`)
  process.exit(1)
}
for (const [name, req] of CASES) {
  const path = String(req.url).split('?')[0]
  const handler = routes.get(path)
  if (typeof handler !== 'function') {
    snapshot[name] = { error: `no route registered for ${path}` }
    continue
  }
  const captured = await invoke(handler, req)
  let parsed
  try { parsed = JSON.parse(captured.body) } catch { parsed = captured.body.slice(0, 200) }
  // Some routes read THIS machine (hardware, listening ports, power source) and
  // their deep shape is asserted by their own probes — `docs/verify-sysinfo.mjs`
  // for the hardware half, `docs/research/HOST-DEVICE-AUDIT.md` for the rest. What
  // this gate protects is that the CONTRACT's top-level keys did not move.
  const shape = MACHINE_DEPENDENT.has(path) ? { keys: Object.keys(parsed ?? {}).sort() } : fingerprint(parsed)
  snapshot[name] = { status: captured.status, shape }
}

const sorted = {}
for (const key of Object.keys(snapshot)) sorted[key] = snapshot[key]

if (PRINT) {
  console.log(JSON.stringify(sorted, null, 1))
  process.exit(0)
}

for (const [name, entry] of Object.entries(sorted)) console.log(`${String(entry.status ?? '-').padStart(3)}  ${name}`)

if (WRITE || !existsSync(BASELINE)) {
  mkdirSync(dirname(BASELINE), { recursive: true })
  writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 1)}\n`, 'utf8')
  console.log(`[host-routes] wrote baseline -> ${BASELINE} (${Object.keys(sorted).length} case(s))`)
  process.exit(0)
}

const base = JSON.parse(readFileSync(BASELINE, 'utf8'))
let bad = 0
for (const [name, entry] of Object.entries(sorted)) {
  const a = JSON.stringify(base[name] ?? null)
  const b = JSON.stringify(entry)
  if (a !== b) {
    bad += 1
    console.log(`\nCHANGED ${name}\n  baseline ${a.slice(0, 500)}\n  current  ${b.slice(0, 500)}`)
  }
}
for (const name of Object.keys(base)) if (sorted[name] === undefined) { bad += 1; console.log(`REMOVED ${name}`) }

// ---- value assertions for the two folds whose whole point is a NUMBER --------
// The fingerprint above keeps shapes only. These two fixes are about values the
// client cannot compute — a fold over the WHOLE session log (the transcript is
// paginated, so the loaded window answers 0) and a total over the plan's ROUTE
// FAMILY (one plan can be billed through several provider routes) — so the
// fixtures above pin both numbers here.
const problems = []
const check = (label, ok, detail) => { if (!ok) problems.push(`${label} — ${detail}`) }
const answer = async (url) => {
  const captured = await invoke(routes.get(String(url).split('?')[0]), { method: 'GET', url })
  try { return JSON.parse(captured.body) } catch { return null }
}

const folds = await (async () => {
  // The fold keeps a durable journal under $DSH_HOME; point it at a throwaway
  // directory so a gate run never touches the user's real record.
  const os = await import('node:os')
  const fs = await import('node:fs/promises')
  const path = await import('node:path')
  const home = path.join(os.tmpdir(), `dsh-widgets-gate-${process.pid}`)
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    return await answer('/api/widgets-cache-turns?session=session-fixture')
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
    await fs.rm(home, { recursive: true, force: true })
  }
})()
check('compaction count', folds?.compactions?.count === 2, `count=${String(folds?.compactions?.count)}`)
check('compaction reclaimed', folds?.compactions?.reclaimed === 1000, `reclaimed=${String(folds?.compactions?.reclaimed)}`)
check('compaction items', folds?.compactions?.items === 5, `items=${String(folds?.compactions?.items)}`)
check('compaction rows newest first', folds?.compactions?.recent?.[0]?.at === 2100 && folds?.compactions?.recent?.[1]?.at === 1100,
  `recent=${JSON.stringify(folds?.compactions?.recent)}`)
check('manual /compact excluded', (folds?.compactions?.recent ?? []).every((row) => row.at !== 3100),
  `recent=${JSON.stringify(folds?.compactions?.recent)}`)
check('tool fold calls', folds?.tools?.calls === 3, `calls=${String(folds?.tools?.calls)}`)
check('tool fold distinct names', folds?.tools?.tools === 2, `tools=${String(folds?.tools?.tools)}`)
check('tool fold failures', folds?.tools?.failures === 1, `failures=${String(folds?.tools?.failures)}`)
check('fold source is the stored log', folds?.source === 'session-persistence', `source=${String(folds?.source)}`)

const family = await answer('/api/widgets-usage-daily?family=commandcode')
check('family scope available', family?.available === true, JSON.stringify(family))
check('family scope sums its routes', family?.daily?.['2026-01-02'] === 1200, `daily=${JSON.stringify(family?.daily)}`)
check('family scope excludes other plans', family?.daily?.['2026-01-02'] !== 9999 && family?.routes === 2, `routes=${String(family?.routes)}`)

if (problems.length > 0) {
  bad += problems.length
  for (const problem of problems) console.log(`FAIL ${problem}`)
}
console.log(bad === 0
  ? `[host-routes] PASS — ${Object.keys(sorted).length} route case(s) keep their status and shape, and both whole-log folds answer their numbers`
  : `[host-routes] FAIL — ${bad} case(s) differ`)

process.exit(bad === 0 ? 0 : 1)
