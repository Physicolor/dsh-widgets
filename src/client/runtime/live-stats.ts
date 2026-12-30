/**
 * dsh-widgets — the ONE live-stats assembly.
 *
 * Both the rail and the preview surfaces must render a widget from the SAME
 * record, because "the preview shows what the card will show" is a promise the
 * market and 组件配置 make to the user: the cards are reviewed there INSTEAD of
 * being installed on a rail in use. So the bridge snapshot → `WidgetStats` fold
 * lives here once, and the rail no longer assembles it inline (it did, at
 * rail-view.tsx:319-330, before the preview surfaces could read it).
 *
 * The fold is exactly what the rail used to do:
 *   1. the collector's session stats, with the heatmap day map FALLING BACK to the
 *      persisted log only when live stats carry no heatmap fields (first paint
 *      before the collector's effect runs) — never overriding live values;
 *   2. the payload slices the collector keeps in the bridge (usage / pool /
 *      Command Code / hardware / GitHub) plus their error codes;
 *   3. the pooled views the usage cards cycle through (`total` first);
 *   4. the instance's own saved config LAST, so a config-driven card
 *      (peak-pricing's windows, the heatmap's timezone, 会话概览's metrics) renders
 *      the instance's real settings rather than the defaults.
 */

import { DEFAULT_TZ, buildHeatmapGrid, dateKey, loadHeatmapStore } from '../lib/heatmap-accounting'
import type { WidgetStats } from '../lib/contract/types'
import { normalizeCompactions, normalizeToolFold } from '../data/session-stats'
import type { BridgeSnapshot } from './bridge'
import type { Prefs } from './prefs'

/** Zeroed session stats for the first paint, before the collector's first pass. */
const ZERO_STATS = {
  turns: 0, steps: 0, llmMs: 0, toolMs: 0, ttftMs: 0, ttftSteps: 0, decodeMs: 0, decodeTokens: 0, usage: null,
} as const

/**
 * Fold one bridge snapshot into the stats record a widget instance renders from.
 *
 * @param snap - the live bridge snapshot.
 * @param prefs - the live prefs (heatmap fallback config + this instance's config).
 * @param key - the instance key (`widget@size`), for `cardConfigs` lookup.
 * @param armedAction - the rail's armed-action id (transient UI state; previews pass null).
 * @returns the exact record the rail passes to `Widget.render`.
 */
export function buildLiveStats(snap: BridgeSnapshot, prefs: Prefs, key: string, armedAction: string | null = null): WidgetStats {
  return statsForSnapshot(snap, prefs, armedAction)(key)
}

/** Scoped to a single render. Never cache across sessions, days or preference changes. */
export function statsForSnapshot(snap: BridgeSnapshot, prefs: Prefs, armedAction: string | null = null) {
  const statsHeat = snap.stats as (WidgetStats & { heatmapRaw?: Record<string, number>; heatmapGrid?: unknown }) | null
  const fallbackRaw = statsHeat?.heatmapRaw && Object.keys(statsHeat.heatmapRaw).length > 0
    ? statsHeat.heatmapRaw
    : (snap.usageDaily ?? loadHeatmapStore())
  const base = {
    ...(snap.stats ?? ZERO_STATS),
    // Only inject the fallback when live stats lacks heatmap fields.
    ...(statsHeat?.heatmapRaw ? {} : { heatmapRaw: { ...fallbackRaw } }),
    ...(statsHeat?.heatmapGrid ? {} : {
      heatmapGrid: buildHeatmapGrid(
        fallbackRaw,
        (prefs.cardConfigs?.heatmap?.monthMode as 'rolling' | 'quarter') || 'rolling',
        (prefs.cardConfigs?.heatmap?.timeZone as string) || DEFAULT_TZ,
      ),
    }),
  }
  // Pooled usage views: ['total', 'Key 1', …] when the pool has more than one key;
  // otherwise the usage cards fall back to single-key data.
  const poolModes = (snap.usageMulti?.keys.length ?? 0) > 1
    ? ['total', ...snap.usageMulti!.keys.map((entry, i) => entry.label || `Key ${i + 1}`)]
    : undefined
  // The WHOLE session's compaction fold (same host answer as `cacheTurns`).
  // `snap.stats.compactions` only knows what the client has paged in, and the
  // 上下文压缩 counter has to read 2 for a session that folded twice whether or
  // not 加载更多 was pressed — so the host's fold wins whenever it is present.
  const hostCompactions = normalizeCompactions(snap.cacheTurns?.compactions)
  // The same rule for the 工具调用 card's cumulative numbers: `snap.stats.tools`
  // counts the tool results inside the loaded window, so a session whose earlier
  // turns were never paged in printed a fraction of its real call count. The
  // host's whole-log fold supplies calls / distinct names / failures; `slowest`
  // and `running` stay live, because they describe what is happening or visible
  // now, not what the log has ever contained.
  const hostTools = normalizeToolFold(snap.cacheTurns?.tools)
  const liveTools = (snap.stats as WidgetStats | null)?.tools
  // The plan family's day map, with TODAY aligned to the machine-wide one.
  //
  // Two cards print "today's tokens" from two host folds: the heatmap reads the
  // machine-wide map, 「额度预测」/「套餐总览」read the Command Code family's. Both lag
  // usage-center's scan by the same amount, but only the machine-wide map is topped
  // up from the browser's live per-step counter (`mergeToday` in the collector), so
  // during and right after a turn the two printed DIFFERENT numbers for the SAME
  // traffic — the owner's 「每个池子的数值也对不上」 (2026-12-02).
  //
  // The family figure may only be lowered to the machine's total, never raised
  // past it: the pool is the plan's own traffic, so the family can legitimately be
  // a subset of the machine (another provider ran that day) and the local counter
  // — which is machine-wide — must not inflate it. `Math.min` of the two therefore
  // makes them agree exactly when the family IS the machine, and leaves a genuine
  // subset untouched.
  const heatTodayKey = dateKey(new Date(), (prefs.cardConfigs?.heatmap?.timeZone as string) || DEFAULT_TZ)
  const machineToday = base.heatmapRaw?.[heatTodayKey]
  const hostFamilyToday = snap.commandCodeDaily?.[heatTodayKey]
  const commandCodeDaily =
    snap.commandCodeDaily === null || snap.commandCodeDaily === undefined
      ? snap.commandCodeDaily
      : typeof machineToday === 'number' && typeof hostFamilyToday === 'number' && hostFamilyToday > machineToday
        ? { ...snap.commandCodeDaily, [heatTodayKey]: machineToday }
        : snap.commandCodeDaily
  const shared = {
    ...base,
    usageData: snap.usageData,
    usageMulti: snap.usageMulti,
    commandCode: snap.commandCode,
    commandCodeError: snap.commandCodeError,
    commandCodeDaily,
    sysinfo: snap.sysinfo,
    host: snap.host,
    hostError: snap.hostError,
    pricing: snap.pricing,
    // The WHOLE session's per-turn cache reading (host route). Copied ahead of
    // `snap.stats`'s own loaded-window fold, which the card only falls back to.
    cacheTurns: snap.cacheTurns,
    ...(hostCompactions !== null ? { compactions: hostCompactions } : {}),
    ...(hostTools !== null
      ? { tools: { calls: hostTools.calls, tools: hostTools.tools, failures: hostTools.failures, slowest: liveTools?.slowest ?? null, running: liveTools?.running ?? null } }
      : {}),
    github: snap.github,
    githubError: snap.githubError,
    deepseekBalance: snap.deepseekBalance,
    deepseekBalanceError: snap.deepseekBalanceError,
    poolModes,
    armedAction,
    // The DSH scheduled tasks: a bridge SLICE, not part of `snap.stats`, so it is
    // copied explicitly like the other live sources above. `null` = never read (no
    // schedule-aware card installed), which the cards render as `—`.
    schedule: snap.schedule,
  }
  return (key: string) => ({ ...shared, ...(prefs.cardConfigs?.[key] ?? {}) } as WidgetStats)
}
