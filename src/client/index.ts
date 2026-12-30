/**
 * Harness Widgets —browser half entry.
 *
 * Registers the right-hand widget rail, the header capsule toggle, and the
 * two settings surfaces (General rows + the component-settings section). One shared bridge
 * holds the persisted prefs, the folded session stats, and the OpenCode usage
 * payload fetched from the Host's same-origin `/api/opencode-usage` route.
 */

import * as React from 'react'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import './styles/tokens.module.css'
import './styles/card.module.css'
import './styles/rail.module.css'
import './styles/panel.module.css'
import './styles/market.module.css'
import './styles/primitives.module.css'
import { WIDGET_LOCALES, subscribeRegistry } from './lib/registry'
import type { CacheTurns, CommandCodeData, DeepSeekBalance, GitHubData, HostOverview, PriceTable, SysInfo, UsageData, UsageMulti } from './lib/contract/types'
import { flushSeen, loadHeatmapStore } from './lib/heatmap-accounting'
import { createCollector } from './data/collector'
import type { RemoteServiceLike } from './data/schedule'
import { type BridgeSnapshot, type BridgeState } from './runtime/bridge'
import { buildLiveStats } from './runtime/live-stats'
import { type Stats } from './data/session-stats'
import { SAVED_AT_KEY, STORAGE_KEY, loadSavedAt, loadState, mergePrefs, normalizePrefs, registeredPrefs, type Prefs } from './runtime/prefs'
import { STORE_API, flushPendingState, putState, saveState } from './runtime/host-sync'
import { WidgetsPage } from './surfaces/Settings'
import { t, installLocale, onLocaleChange } from './i18n'
import { installSettingsNavGlyph } from './surfaces/settings-nav-glyph'
import { widgetsToggleIcon } from './render/icons'
import { readMaxCardSide, readMinCardSide, resolveRailLayout } from './rail/geometry'
import { createRailMeasure } from './rail/measure'
import { installStreamLayout } from './rail/stream-layout'
import { createRailView } from './rail/rail-view'
import { armFoldInset, releaseFoldInset, syncFoldInset } from './rail/fold-inset'

/** Required services: the slot registry (React is a platform module). */
export const inject = ['slots']

/**
 * THIRD-PARTY UNIT REGISTRATION (ARCH-004 / roadmap `widgets-market`).
 *
 * Another client bundle can contribute a widget unit without forking this repo:
 *
 * ```ts
 * import { registerExternalUnit } from 'dsh-widgets/client'
 *
 * ctx.effect(() => registerExternalUnit({ manifest, widget }))
 * ```
 *
 * `registerExternalUnit` validates the unit against the same rules the build
 * pipeline applies to a built-in one (`lib/contract/external.ts`) and THROWS with
 * the full violation list when a rule is broken — an unreviewed bundle must not be
 * able to impersonate a built-in, wait on a data source that does not exist, or
 * list itself in a language nobody can read. `scripts/validate-external-unit.mjs`
 * is the same checklist as a submission gate, so a contributor can pass review
 * before shipping. The returned disposer removes the unit again.
 */
export { registerExternalUnit, externalUnits, knownSources } from './lib/registry'
export { defineWidget } from './lib/contract/helpers'
export { t as widgetText } from './i18n'
export type { Widget, WidgetSize, WidgetStats, WidgetRenderOut } from './lib/contract/types'
export { validateExternalUnit, type ExternalWidgetUnit, type ExternalManifest } from './lib/contract/external'

/**
 * Client plugin body: restore persisted prefs, register the rail and settings
 * surfaces, and wire the live session stats + OpenCode usage into one bridge.
 * @param ctx - client root context (carries the injected `slots` service).
 */
export function apply(ctx: ClientContext): void {
  // i18n: prefer the official locale service (reads the active locale at call
  // time); fall back to the built-in dictionaries when it is absent. Locale
  // switches re-render every always-mounted surface via the bridge.
  ctx.effect(() => {
    const locale = ctx.get('locale') as Parameters<typeof installLocale>[0]
    let disposeLocale = installLocale(locale, WIDGET_LOCALES)
    const disposeRegistry = subscribeRegistry(() => {
      // Release the old namespace and subscription before installing the
      // new dictionaries. Unloaded units must not keep a stale slot.
      disposeLocale()
      disposeLocale = installLocale(locale, WIDGET_LOCALES)
      prefs = registeredPrefs(saved)
      emit()
    })
    const disposeListener = onLocaleChange(() => { emit() })
    return () => { disposeRegistry(); disposeLocale(); disposeListener() }
  })
  // One-time boot cleanup of the fallback heatmap log: older builds wrote
  // fabricated "recovered history" constants into it (see loadHeatmapStore).
  // Independent of any active session/dock, so it runs the moment the bundle
  // loads —and it must never touch live-accumulated days.
  try { loadHeatmapStore() } catch { /* best-effort */ }
  let saved = loadState()
  let prefs = registeredPrefs(saved)
  let state = { open: prefs.railOpen, hasSession: false, stats: null as Stats | null, usageData: null as UsageData | null, usageMulti: null as UsageMulti | null, commandCode: null as CommandCodeData | null, commandCodeError: null as string | null, usageDaily: null as Record<string, number> | null, commandCodeDaily: null as Record<string, number> | null, sysinfo: null as SysInfo | null, host: null as HostOverview | null, hostError: null as string | null, pricing: null as PriceTable | null, sessionId: null as string | null, cacheTurns: null as CacheTurns | null, github: null as GitHubData | null, githubError: null as string | null, deepseekBalance: null as DeepSeekBalance | null, deepseekBalanceError: null as string | null, schedule: null as BridgeState['schedule'], sources: {} as BridgeState['sources'] }

  const listeners = new Set<() => void>()
  /**
   * The bridge snapshot React renders from. Cached per emit because
   * `useSyncExternalStore` compares references: a fresh object per call would
   * re-render forever.
   */
  let bridgeSnapshot: BridgeSnapshot | null = null
  /**
   * The snapshot must be rebuilt inside `emit`, i.e. AFTER the state/`prefs`/
   * `railBudget` updates, so every subscriber (and every late subscriber) reads
   * the same values. `bridgeSnapshot` starts null instead of pre-built because
   * `railBudget` is declared further down: reading it here would throw (TDZ).
   */
  function emit(): void {
    // Host hydration and storage events can arrive well after the first render.
    // Publish the restored rail state and its controls in the same snapshot.
    if (state.open !== prefs.railOpen) state = { ...state, open: prefs.railOpen }
    bridgeSnapshot = { ...state, prefs: { ...prefs }, railBudget }
    for (const fn of listeners) fn()
  }
  function subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn) } }
  function getBridgeSnapshot(): BridgeSnapshot {
    if (bridgeSnapshot === null) bridgeSnapshot = { ...state, prefs: { ...prefs }, railBudget }
    return bridgeSnapshot
  }
  function setState(patch: Partial<typeof state>): void { state = { ...state, ...patch }; emit() }
  function setPrefs(patch: Partial<Prefs>): void {
    saved = mergePrefs(saved, patch)
    prefs = registeredPrefs(saved)
    saveState(saved)
    emit()
  }

  ctx.effect(() => {
    let dispose: (() => void) | undefined
    const followPreference = () => {
      if (prefs.streamLayout) dispose ??= installStreamLayout()
      else if (dispose) { dispose(); dispose = undefined }
    }
    followPreference()
    const unsubscribe = subscribe(followPreference)
    return () => { unsubscribe(); dispose?.() }
  })

  // ---- Boot sync with the authoritative host store. ----
  // localStorage is a fast per-origin cache; the host file (`/api/widgets-state`,
  // under the profile data dir) is ground truth. Whichever side holds the newer
  // savedAt wins, so ANY browser origin (localhost vs 127.0.0.1, a second
  // machine's browser, private mode) converges to the last saved configuration
  // the moment it loads instead of resetting to defaults.
  const syncWithHost = async (): Promise<void> => {
    try {
      const res = await fetch(STORE_API)
      if (!res.ok) return
      const data = (await res.json()) as { savedAt?: number; state?: Partial<Prefs> }
      const hostAt = Number.isFinite(Number(data.savedAt)) ? Number(data.savedAt ?? 0) : 0
      const hostState = data.state !== null && typeof data.state === 'object' ? data.state : null
      const localAt = loadSavedAt()
      if (hostState && hostAt > localAt) {
        // Host is newer (another origin/browser saved it) —adopt + mirror locally.
        saved = normalizePrefs(hostState)
        prefs = registeredPrefs(saved)
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
          localStorage.setItem(SAVED_AT_KEY, String(hostAt))
        } catch { /* ignore */ }
        emit()
      } else if (hostAt < localAt && localAt > 0) {
        // Local is newer (host file absent/stale —e.g. first run after upgrade).
        try { await putState(saved, localAt) } catch { /* best-effort */ }
      }
    } catch { /* host unavailable; stay on localStorage only */ }
  }
  /**
   * Bridge subscription for React entries.
   *
   * `useSyncExternalStore` (not `useState` + a subscribing effect) is what makes
   * a session hand-off reliable: a plain effect misses every emit that lands
   * between the entry's render and its effect flush, and the shell can mount a
   * NEW conversation's composer overlay slot in exactly that window while the
   * old session's dock unmounts —the fresh entry then kept a stale
   * `hasSession: true` snapshot, so the rail stayed painted (and kept capturing
   * pointer events) over the fresh-conversation page until a reload (measured
   * 2026-09-17, 5/5 runs). `useSyncExternalStore` re-reads the snapshot after
   * subscribing and re-renders when it changed, so that emit cannot be lost.
   */
  function useBridge(): BridgeSnapshot {
    return React.useSyncExternalStore(subscribe, getBridgeSnapshot, getBridgeSnapshot)
  }
  // Cross-tab + visibility re-sync, so "every change takes effect immediately"
  // also holds when the same DSH service is open in several tabs/windows:
  //  - `storage` events fire in OTHER tabs of the SAME origin when one saves —
  //    re-read + emit instead of waiting for a reload;
  //  - `visibilitychange` re-pulls the host store, so switching back to a tab
  //    whose origin differs (localhost vs 127.0.0.1) still converges to the
  //    last saved configuration.
  const onStorage = (e: StorageEvent): void => {
    if (e.key !== STORAGE_KEY && e.key !== SAVED_AT_KEY) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw === null) return
      saved = normalizePrefs(JSON.parse(raw) as Partial<Prefs>)
      prefs = registeredPrefs(saved)
      emit()
    } catch { /* malformed concurrent write; the next save wins */ }
  }
  const onVisibility = (): void => {
    if (document.visibilityState === 'visible') void syncWithHost()
    // A hidden tab may never come back (window closed, phone app switched): persist
    // the coalesced heatmap ledger now instead of waiting out its debounce.
    else flushSeen()
  }
  // Flush a pending host-store write the moment the page starts unloading,
  // so desktop shells that close the window shortly after an edit do not
  // lose it (the debounced PUT would be cancelled with the page).
  const onPageHide = (): void => { flushSeen(); flushPendingState() }
  window.addEventListener('storage', onStorage)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onPageHide)
  ctx.effect(() => () => {
    listeners.clear()
    window.removeEventListener('storage', onStorage)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onPageHide)
  })
  void syncWithHost()

  // ---- The host @Remote seam (slash commands + the scheduled-task face). ----
  //
  // A NAMESPACE read (`remote.schedule`, `remote.commands`) is NOT a plain property
  // access: the namespaces are REGISTERED AS THEIR OWN SERVICES (`"remote.schedule"`
  // — verified against the official clients, all 28 of which declare exactly those
  // names in their `inject` lists), and the cordis context proxy refuses a property
  // the reading fiber did not declare:
  //     cannot get property "remote.schedule" without inject
  // Measured on the live GUI (2026-10-14): the schedule read threw inside the
  // collector's effect, and a throwing effect takes the whole
  // `conversation.composer.dock` slot entry — i.e. every card's data — down with it.
  // The same refusal is why `ctx.get('remote').commands.execute` (the one-click
  // Compact action) had been silently dead: it threw on the property read, inside a
  // catch that exists to tolerate a MISSING command seam.
  //
  // The fix is the documented one: a CHILD fiber that declares the dependency
  // (`ctx.inject(names, body)` waits for the services and runs the body with them
  // declared). One fiber PER FACE, so a deployment without the optional schedule
  // bundle still gets the command seam, and this plugin's own `inject` list stays
  // `['slots']` — a face that never arrives simply leaves its getter returning
  // `undefined`, and the affected card degrades instead of the rail failing to load.
  const remoteScope = (deps: string[]): (() => RemoteServiceLike | undefined) => {
    let scoped: ClientContext | null = null
    try {
      ctx.inject(deps, (inner: ClientContext) => {
        scoped = inner
        return () => { scoped = null }
      })
    } catch { /* a shell without `inject` keeps the degraded path */ }
    return () => {
      if (scoped === null) return undefined
      try {
        return (scoped as ClientContext).get('remote') as RemoteServiceLike | undefined
      } catch {
        return undefined
      }
    }
  }
  /** The slash-command seam (`remote.commands`). */
  const getCommands = remoteScope(['remote', 'remote.commands'])
  /** The scheduled-task face (`remote.schedule`). */
  const getRemote = remoteScope(['remote', 'remote.schedule'])
  const runCommand = (line: string): void => {
    void (async () => {
      try {
        const exe = getCommands()?.commands?.execute
        if (!exe) return
        await exe(undefined as unknown, line)
      } catch { /* best-effort: ignore failures on action cards */ }
    })()
  }

  // ---- Rail-top / composer-bottom measurement. ----
  // The anchor probes, the right-bar width tracking, the ResizeObserver fan-out
  // and the yield beat live in rail/measure.ts. The two values the composition
  // root itself owns stay here: `railBudget` is part of the bridge snapshot (emit
  // reads it) and `drawerEl` is written by the rail view’s ref, so the layer reads
  // and writes them through the accessors below.
  /** Space the product’s transcript measure leaves for the rail (px). */
  let railBudget = -1
  /** The drawer wrapper, so the yield can be applied on the shell’s own beat. */
  let drawerEl: HTMLDivElement | null = null
  // Temperature, token totals and trajectory ticks do not move the
  // transcript. Geometry also has native resize and slot observers.
  function subscribeLayout(fn: () => void): () => void {
    let last = prefs, open = state.open, present = state.hasSession, session = state.sessionId, budget = railBudget
    return subscribe(() => {
      if (last === prefs && open === state.open && present === state.hasSession &&
          session === state.sessionId && budget === railBudget) return
      last = prefs
      open = state.open
      present = state.hasSession
      session = state.sessionId
      budget = railBudget
      fn()
    })
  }
  const measure = createRailMeasure({
    getPrefs: () => prefs,
    getRailBudget: () => railBudget,
    setRailBudget: (next: number) => { railBudget = next },
    getDrawerEl: () => drawerEl,
    emit,
    subscribe: subscribeLayout,
  })
  ctx.effect(() => measure.install())

  // ---- Header toggle (icon button). ----
  // ICON-ONLY since 2026-09-30 (the owner's ask): the rail's header control used
  // to be a 52x28 pill reading 组件, and a filled blue pill in a row of quiet
  // 28px icon buttons pulled more attention than a panel toggle deserves. It is
  // now the product's OWN toggle recipe, copied from
  // `@deepseek-ai/dsh-client-ui-sidebar-files/FilesBody.module.css`'s `.tool`:
  // 28x28, radius var(--dsw-radius-sm), no border, transparent background,
  // label-secondary glyph, and `:hover, [aria-pressed=true]` → label-primary
  // glyph + interactive-bg-hover fill. Same size, radius, stroke and idle tone as
  // the 打开右侧边栏 button in the corner seat, so the row reads as one set.
  // Placement in this list slot is decided by `order` alone: the slot core sorts
  // a list slot by (priority, order) and falls back to registration sequence
  // only on a tie. dsh-better-sidebar registers its bottom-panel toggle at
  // order 10, so sharing 10 tied the two entries and the toggle's place
  // followed whichever fiber re-registered last —a reload of this bundle
  // (tsdown/HMR, market toggle) pushed 组件 past the toggle to the row's right
  // end. 5 keeps it right of the official export control (order 0) and
  // open-in-app (order -10), and left of that toggle, independent of load order.
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register(
    { name: 'conversation.session.header.utilities', id: 'widgets-panel-toggle', order: 5 },
    () => {
      const snap = useBridge()
      // The rail yields when the product's transcript measure leaves no margin
      // (see resolveRailLayout). Reflect that on the control instead of leaving
      // a dead toggle: a button that can never show anything is disabled, not
      // pressed-but-empty.
      const unavailable = snap.hasSession && resolveRailLayout(snap.prefs, railBudget, readMinCardSide(snap.prefs.panelPadding), readMaxCardSide(snap.prefs.panelPadding, snap.prefs.cardSide)).constrained
      const toggle = (): void => {
        if (unavailable) return
        setPrefs({ railOpen: !snap.open })
      }
      // An icon-only button owes the user its name twice: `aria-label` for the
      // accessibility tree, `title` for the pointer (the shell turns raw titles
      // into its own tooltip bubble where dsh-ui-harmonizer is installed, and a
      // native one otherwise — the same call the add button makes).
      return React.createElement('button', {
        type: 'button',
        className: 'dsx-stats-capsule',
        'aria-pressed': unavailable ? false : snap.open,
        'aria-disabled': unavailable || undefined,
        'data-space': unavailable ? 'tight' : undefined,
        'aria-label': t('ui.capsule'),
        title: t('ui.capsule'),
        onClick: toggle,
      }, widgetsToggleIcon)
    },
  ))

  // ---- Data collector (session stats + OpenCode usage). ----
  // The component is built INSIDE the inject callback, exactly like the inline
  // arrow it replaces: a re-registration must produce a fresh component identity,
  // because the collector's mount/unmount effects are what signal "a session
  // exists" to the rail.
  ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register(
    { name: 'conversation.composer.dock', id: 'widgets-panel-collector', order: 9999 },
    createCollector({
      useBridge,
      setState,
      getState: () => state,
      getPrefs: () => prefs,
      // The live `remote` face, resolved through the child fiber above (see the
      // resolution note there): reading a namespace off the raw service throws
      // without a declared dependency, so this is the only legal door.
      getRemote,
    }),
  ))

  // ---- Right rail panel. ----
  // Hosted inside the CONVERSATION, not in `shell.overlay`. Two reasons:
  //  1. paint order: everything in `shell.overlay` (z-20) paints ABOVE the right
  //     column's panel (z-10) —a rail there can never be covered by a panel;
  //  2. semantics: the rail is a conversation-scoped utility strip (it tracks the
  //     conversation column's edge), so the conversation's floating-overlay seat
  //     —"floating entries rendered inside the resident composer card" —is its
  //     natural home. Measured 2026-09-17: a fixed layer in any conversation slot
  //     paints below the panel, in `shell.overlay` above it.
  // The SEAT is the registration's; the rail's DOM is PORTALED to <body> by the
  // rail view (`rail/rail-view.tsx`, `drawerLayerHost`): DSH 0.2.2 made the
  // composer seat a containing block for `position: fixed` descendants
  // (`will-change: transform`), which clipped the whole rail into the composer
  // strip. Paint order is unchanged there — the drawer carries no z-index, so the
  // panel (40), the header (21) and the 置顶摘要 card (8) still layer as before.
  ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register(
    { name: 'conversation.input.overlay', id: 'widgets-panel', order: 1000 },
    // The rail view — resting deck, magnify wave, add panel and the sliding
    // drawer — lives in its own module; see rail/rail-view.tsx. Built INSIDE the
    // inject callback so every re-registration gets a fresh component identity
    // (its mount/unmount is the session signal, exactly like the collector).
    createRailView({
      useBridge,
      getPrefs: () => prefs,
      setPrefs,
      getRailBudget: () => railBudget,
      runCommand,
      setDrawerEl: (el: HTMLDivElement | null) => { drawerEl = el },
    }),
  ))

  // ---- Settings section ("component settings" page). ----
  ctx.slots.inject('settings.section', () => ctx.slots.register(
    { name: 'settings.section', id: 'widgets', order: 30, label: () => t('ui.section.label') },
    () => {
      const snap = useBridge()
      // `liveStats` is the same fold the rail renders from (runtime/live-stats),
      // so the 组件配置 preview shows the instance's real numbers whenever a
      // session is running, and the filler data otherwise.
      return React.createElement(WidgetsPage, { controller: { prefs: snap.prefs, setPrefs, liveStats: (key: string) => buildLiveStats(snap, prefs, key) } })
    },
  ))

  // Newer shells select the icon by section id. The old nav adapter only
  // paints on hosts without this slot.
  ctx.slots.inject('settings.section.icon', () => ctx.slots.register(
    { name: 'settings.section.icon', id: 'widgets' },
    () => widgetsToggleIcon,
  ))
  ctx.effect(() => installSettingsNavGlyph())

  // ---- Rail width + stats-line toggle. ----
  ctx.effect(() => {
    let wasActive = false
    /**
     * Arm the fold's transcript inset BEFORE the class that moves it.
     *
     * The inset is the fold's only layout property, and a CSS transition on it
     * re-wraps the whole conversation once per frame — every co-tenant that
     * measures the page then pays for that layout again (measured 2026-10-27:
     * p95 frame interval in the fold window 56ms with the tween, 20ms without).
     * `rail/fold-inset.ts` lands it in one step and rebuilds the visible move as a
     * compositor pan of the transcript; the arming has to happen in THIS task,
     * ahead of the class toggle below, because a transition that has already
     * started outranks anything written afterwards.
     *
     * Only when a fold will really run: the `zoom` shape moves the rail's box and
     * never reports a fold, and reduced-motion jumps the drawer — both keep the
     * shell's own curve.
     */
    const armInset = (): void => {
      const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduceMotion || prefs.openShape === 'zoom' || !state.hasSession) return
      armFoldInset()
    }
    const apply = (): void => {
      const active = state.open && state.hasSession
      if (active !== wasActive) {
        wasActive = active
        armInset()
      }
      document.body.classList.toggle('dsx-stats-active', active)
      // The inset lands on THIS line (the class above). Read it and start the pan in
      // the same task, before any frame can paint the new layout without the offset:
      // one rAF later was a one-frame flash back to the old position at the start of
      // every fold (measured 2026-10-28). A co-tenant's later write is caught by the
      // module's own ResizeObserver, before the frame that paints it.
      syncFoldInset()
      // Session hand-off kill switch. The rail is a set of `position: fixed`
      // layers, so an entry that misses the session-loss emit keeps painting (and
      // capturing pointer events) over the fresh-conversation page —the React
      // half of the fix is `useSyncExternalStore`, this is the belt-and-braces
      // half that cannot be missed: the module-level subscriber above always runs,
      // and the class hides the whole drawer in the same style pass that releases
      // the transcript's yield. It is instant on purpose (the leave glide belongs
      // to a user-initiated close, not to "this conversation is gone").
      document.body.classList.toggle('dsx-stats-no-session', !state.hasSession)
      measure.scheduleMeasure()
    }
    const sub = subscribeLayout(apply)
    apply()
    return () => {
      sub()
      releaseFoldInset()
      document.body.classList.remove('dsx-stats-active')
      document.body.classList.remove('dsx-stats-no-session')
    }
  })

  // ---- Official composer stats-line hide switch (personal preference). ----
  ctx.effect(() => {
    const apply = (): void => { document.body.classList.toggle('dsx-hide-statsline', prefs.hideStatsLine) }
    const sub = subscribeLayout(apply)
    apply()
    return () => { sub(); document.body.classList.remove('dsx-hide-statsline') }
  })
}
