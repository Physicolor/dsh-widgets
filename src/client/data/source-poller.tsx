/**
 * dsh-widgets — the GENERIC source scheduler.
 *
 * One `SourcePoller` per active adapter. It is a component (not a loop inside the
 * collector) because React hooks cannot be counted at runtime: every source keeps
 * its OWN effect, its own dependency signature and its own timer, and its body is
 * the one place the shell interprets an adapter's `schedule`.
 *
 * What the shell does NOT decide: the route, the request shape, the error codes,
 * whether a failed answer means "still loading" or "answered". Those are the
 * adapter's (`data/source-contract.ts`), which is what makes a new data source a
 * single family directory plus a single host module.
 *
 * Two shell-wide rules apply to every source (they were per-source hand-written
 * effects before v1.11):
 *  - a timer never fires on a HIDDEN tab (a background tab has no reader), and
 *    returning to the tab refreshes at once instead of waiting out the interval;
 *  - a tick sets `sources[id]` to `ready` the first time its adapter reports
 *    something renderable, which is what resolves the loading skeleton
 *    (`isSourcePending` in rail/rail-view.tsx).
 */
import * as React from 'react'
import type { BridgeState } from '../runtime/bridge'
import type { Prefs } from '../runtime/prefs'
import type { SourceAdapter, SourceAnswer, TickReason } from './source-contract'
import { makeTick } from './sources'

/** What the poller needs from the composition root that owns the bridge. */
export interface SourcePollerDeps {
  setState: (patch: Partial<BridgeState>) => void
  getState: () => BridgeState
  getPrefs: () => Prefs
}

/** Props one source's scheduler receives from the collector. */
export interface SourcePollerProps {
  adapter: SourceAdapter
  /** Is a turn running? A true → false edge is the `settle` trigger. */
  running: boolean
  /** Is the rail on screen? Read by `schedule.railOpen`. */
  railOpen: boolean
}

/** Per-source status patch, immutable so the bridge snapshot reference moves. */
function statusPatch(state: BridgeState, id: string): Partial<BridgeState> {
  if (state.sources[id]?.status === 'ready') return {}
  return { sources: { ...state.sources, [id]: { status: 'ready' } } }
}

/** Build the scheduler component bound to one bridge. */
export function createSourcePoller(deps: SourcePollerDeps): (props: SourcePollerProps) => null {
  const { setState, getState, getPrefs } = deps
  return function SourcePoller({ adapter, running, railOpen }: SourcePollerProps): null {
    // The retry timer (one pending per source) and the previous turn state, both
    // refs because they must survive re-renders without re-triggering the effect.
    const retryRef = React.useRef<number | null>(null)
    // A turn transition should not cancel an unrelated machine or account
    // request whose schedule does not ask for a new answer at settle.
    const turnRunning = adapter.schedule.settle === true && running
    const prevRunning = React.useRef(turnRunning)
    // The live props for callbacks that outlive this render (timers, retries).
    const live = React.useRef({ running, railOpen })
    live.current = { running, railOpen }
    // Read the configuration ONCE per render: an adapter's `deps` and its timer
    // cadence are both functions of the installed set, so both must be able to
    // re-run the effect (a new refresh interval must take effect at once, and a
    // GitHub repo edit must trigger a pull — both did before v1.11).
    const prefs = getPrefs()
    const state = getState()
    const renderTick = makeTick(adapter, 'mount', prefs, state, railOpen, Date.now())
    const depsSig = adapter.deps ? adapter.deps(renderTick) : ''
    const pollSig = String(adapter.schedule.pollMs ? adapter.schedule.pollMs(renderTick) ?? '' : '')
    // Only a source that gates on the rail re-runs when the rail opens/closes;
    // the deps array length must not change between renders, hence the stable
    // `null` for everyone else.
    const railDep = adapter.schedule.railOpen === true ? railOpen : null

    React.useEffect(() => {
      const currentTick = (reason: TickReason) => makeTick(
        adapter,
        reason,
        getPrefs(),
        getState(),
        live.current.railOpen,
        Date.now(),
      )
      // Each effect owns its requests. On a session/configuration change,
      // abort them and also guard already-resolved responses before applying
      // any adapter side effects (history, retries or ready flags).
      const controller = new AbortController()
      const { signal } = controller
      let sequence = 0
      const accepted = new Map<string, number>()
      const tick = (reason: TickReason): void => {
        if (signal.aborted) return
        const start = currentTick(reason)
        if (adapter.deps && adapter.deps(start) !== depsSig) return
        const request = ++sequence
        for (const pull of adapter.pulls(start)) {
          const apply = (answer: SourceAnswer): void => {
            if (signal.aborted || (accepted.get(pull.url) ?? 0) > request) return
            const now = currentTick(reason)
            if (adapter.deps && adapter.deps(now) !== depsSig) return
            const effect = pull.apply(answer, now)
            if (!effect) return
            accepted.set(pull.url, request)
            const ready = effect.resolved ? statusPatch(getState(), adapter.id) : {}
            if (effect.patch || ready.sources) setState({ ...effect.patch, ...ready })
            if (effect.retryInMs !== undefined && retryRef.current === null) {
              retryRef.current = window.setTimeout(() => {
                retryRef.current = null
                tick('poll')
              }, effect.retryInMs)
            }
          }
          void fetch(pull.url, { signal })
            .then(async res => ({
              ok: res.ok, status: res.status,
              payload: await res.json().catch(() => null) as unknown,
            }))
            .then(apply, () => apply({ ok: false, status: 0, payload: null }))
            .catch(error => console.error(`[dsh-widgets] source ${adapter.id} failed`, error))
        }
      }

      // A true → false edge is a settled turn; anything else (mount, a config
      // edit, the rail opening) is a `mount`-style pull.
      const settled = prevRunning.current && !turnRunning
      prevRunning.current = turnRunning
      const schedule = adapter.schedule
      const allowed = schedule.railOpen !== true || live.current.railOpen
      if (allowed && (settled ? schedule.settle === true : schedule.mount !== false)) {
        tick(settled ? 'settle' : 'mount')
      }

      let timer: number | null = null
      const ms = allowed && schedule.pollMs ? schedule.pollMs(currentTick('poll')) : null
      if (ms !== null && ms !== undefined && ms > 0) {
        timer = window.setInterval(() => {
          if (!document.hidden) tick('poll')
        }, ms)
      }
      // Coming back to the tab refreshes at once instead of waiting out the
      // interval — the reason a hidden tab may safely stop polling.
      const onVisible = (): void => {
        if (!document.hidden && allowed) tick('poll')
      }
      document.addEventListener('visibilitychange', onVisible)
      return () => {
        controller.abort()
        if (timer !== null) window.clearInterval(timer)
        if (retryRef.current !== null) { window.clearTimeout(retryRef.current); retryRef.current = null }
        document.removeEventListener('visibilitychange', onVisible)
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the signatures ARE
      // the dependency list: prefs/state are read live inside the effect.
    }, [adapter, depsSig, pollSig, turnRunning, railDep])
    return null
  }
}
