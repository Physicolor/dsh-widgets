/**
 * dsh-widgets — the card renderer.
 *
 * Moved verbatim out of components.tsx (Phase 3.5/3.6). `CardBody` is the one place
 * that turns a widget's `WidgetRenderOut` DATA into pixels: the head slots
 * (title / headRight / headAfter / legend / meter), the body (value / sub / chart /
 * rich), the corner button and the whole-card cycle. Charts are drawn by
 * `renderChart` (see render/charts/registry.ts); the loading skeleton and the action
 * buttons live here because they are part of the same layout contract.
 */

import * as React from 'react'
import { BASE_SIDE, HEAD_GAP_PX, cardInnerPad, cardRadius } from './card-geometry'
import { CHART_FILLS_BODY, renderChart } from './charts/registry'
import { Donut } from './charts/donut'
import { CHART_TONES } from './charts/theme'
import { ChevronLeftIcon, databaseIcon, gaugeIcon, githubMarkIcon, hardDriveIcon, performanceIcon, permissionFullAccessIcon, permissionReadOnlyIcon, permissionWorkspaceWriteIcon, powerIcon, refreshIcon } from './icons'
import { ClockFace } from './rich/clock-face'
import { MonthGrid } from './rich/month-grid'
import { TimerFace } from './rich/timer-face'
import { DEFAULT_CORNER_PERCENT } from '../runtime/prefs'
import { t } from '../i18n'
import type { WidgetAction, WidgetRenderOut, WidgetRich } from '../lib/contract/types'

/**
 * Chart kinds that STRETCH to fill the card's leftover height instead of asking for
 * their own. `CHART_FILLS_BODY` (charts/registry.ts) is the same set for the
 * wrapper's `flex: 1`, PLUS `quotas`: the quota rows size themselves from the box
 * they are given (charts/quota-fit.ts), so their wrapper must flex even though the
 * chart does not paint into every pixel like a sparkline does. Keep the two in step.
 */
const ELASTIC_CHARTS: ReadonlySet<NonNullable<WidgetRenderOut['chart']>['kind']> = new Set(['line', 'lanes', 'quotas'])

function ActionsBlock({ actions, onAction, scale }: { actions: WidgetAction[]; onAction?: (id: string) => void; scale: number }): React.ReactElement {
  const btnStyle: React.CSSProperties = {
    flex: 'none', height: Math.round(26 * scale), padding: `0 ${Math.round(10 * scale)}px`,
    borderRadius: Math.round(13 * scale), border: '1px solid var(--dsw-alias-border-l2)',
    background: 'transparent', color: 'var(--dsw-alias-state-business-primary)',
    fontSize: `${Math.round(11 * scale)}px`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center',
  }
  const btnEls = actions.map((a) => {
    const kind = a.kind
    const st = { ...btnStyle }
    if (kind === 'primary') { st.background = 'var(--dsw-alias-state-business-primary)'; st.color = '#fff'; st.borderColor = 'transparent' }
    else if (kind === 'danger') { st.background = 'var(--dsw-alias-state-error-primary)'; st.color = '#fff'; st.borderColor = 'transparent' }
    return React.createElement('button', { key: a.id, type: 'button', title: a.confirmHint, onClick: (e) => { e.stopPropagation(); if (onAction) onAction(a.id) }, 'data-action': a.id, style: st }, a.label)
  })
  return React.createElement('div', { style: { display: 'flex', gap: Math.round(6 * scale), marginTop: Math.round(6 * scale), flexWrap: 'wrap' } }, btnEls)
}

/** The glyphs a head ring may hold (see `HeadRingIcon` in the contract), plus the
 *  bare head accessories (`HeadIconName`) — one table, because both are "the glyph
 *  this card's head shows on its right". */
const HEAD_RING_ICONS: Record<string, React.ReactElement | null> = {
  database: databaseIcon,
  'hard-drive': hardDriveIcon,
  gauge: gaugeIcon,
  performance: performanceIcon,
  'permission-read-only': permissionReadOnlyIcon,
  'permission-workspace-write': permissionWorkspaceWriteIcon,
  'permission-full-access': permissionFullAccessIcon,
  github: githubMarkIcon,
  power: powerIcon,
}

/**
 * The colour a `valueTone` figure wears.
 *
 * The rungs are the product's own semantic aliases, and the widget picks one — the
 * renderer never infers a colour from a number (see `valueTone` in the contract):
 * `danger` = already wrong, `warn` = heading there, `success` = good because SAFE,
 * `business` = an informational active state, `muted` = the big slot holds a lone
 * `—` and a bare dash in the primary colour reads as a redaction bar.
 */
function valueColor(out: WidgetRenderOut): string {
  switch (out.valueTone) {
    case 'warn': return 'var(--dsw-alias-state-warn-primary)'
    case 'success': return 'var(--dsw-alias-state-success-primary)'
    case 'business': return 'var(--dsw-alias-state-business-primary)'
    case 'muted': return 'var(--dsw-alias-label-tertiary)'
    default: return 'var(--dsw-alias-state-error-primary)'
  }
}

/**
 * The rich-block dispatcher: the freeform body a widget can hand over instead of
 * (or beside) a chart.
 *
 * It is a COMPONENT, not a plain function called inline, and that is load-bearing
 * for the two time faces: `ClockFace` owns a 1s interval, so its hooks must belong
 * to its own fibre. Called inline they would land on `CardBody`'s — and `CardBody`
 * returns EARLY for the loading skeleton, so the skeleton pass and the loaded pass
 * would render different hook counts, which React rejects with #310 (the trap
 * `charts/registry.ts` documents at length). The quote/image branches use no hooks
 * and are unaffected by the change.
 */
function RichBlock({ rich, scale, width, onAction }: { rich: WidgetRich; scale: number; width: number; onAction?: (id: string) => void }): React.ReactElement {  if (rich.type === 'quote' && rich.text) {
    const ta = rich.align ?? 'left'
    return React.createElement('div', { style: { fontSize: `${Math.round(12 * scale)}px`, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)', fontStyle: 'italic', marginTop: `${Math.round(6 * scale)}px`, textAlign: ta, whiteSpace: rich.wrap === false ? 'nowrap' : 'pre-wrap', overflow: rich.wrap === false ? 'hidden' : undefined, textOverflow: rich.wrap === false ? 'ellipsis' : undefined } }, rich.text)
  }
  if (rich.type === 'image' && rich.src) {
    return React.createElement('img', { src: rich.src, alt: '', style: { width: '100%', borderRadius: Math.round(6 * scale), marginTop: `${Math.round(6 * scale)}px`, objectFit: 'cover' } })
  }
  if (rich.type === 'clock' && rich.clock) return React.createElement(ClockFace, { clock: rich.clock, scale })
  // `width` is the card's real body width: the two blocks that lay themselves out
  // (the month grid's 2×4 split, the timer's figure) need it, and the widest
  // consumer is the 2×4 calendar, whose agenda column only exists because the
  // renderer can tell a 306px body from a 126px one.
  if (rich.type === 'calendar' && rich.calendar) return React.createElement(MonthGrid, { calendar: rich.calendar, scale, width })
  if (rich.type === 'timer' && rich.timer) return React.createElement(TimerFace, { timer: rich.timer, scale, width, onAction })
  return React.createElement(React.Fragment)
}

/**
 * Loading skeleton: the card frame plus rounded placeholder blocks in the SAME
 * vertical rhythm — and the SAME SILHOUETTE — as the real body, so the card's
 * size, shape AND identity are already correct while the data source is still
 * in flight and nothing re-flows when the real content lands.
 *
 * The TITLE stays real text: it comes from the widget descriptor (its name),
 * not from the data source, so it is already known — and a rail of tiles that
 * still say which widget they are reads as loading, while a rail of nameless
 * grey pills reads as broken. Only the DATA is placeholder.
 *
 * The BODY follows `out.skeletonShape` (declared by the widget's own manifest and
 * surfaced as WIDGET_RUNTIME): a ring card draws N square rounded blocks, a bar chart ONE
 * wide rounded block, a heatmap ONE wide block, a figure row N short blocks and
 * a quota card N stacked bars. A generic stack of thin pills was wrong for all
 * of them — the placeholder has to be recognisable as the card it stands in
 * for, not merely as "some card".
 */
function SkeletonBody({ out, unit, width, squircle, cornerPercent = DEFAULT_CORNER_PERCENT }: { out: WidgetRenderOut; unit: number; width?: number; squircle?: boolean; cornerPercent?: number }): React.ReactElement {
  const scale = unit / BASE_SIDE
  const boxW = width ?? unit
  const rows = Math.max(1, Math.min(4, Math.round(out.skeletonRows ?? 2)))
  const count = Math.max(1, Math.min(6, Math.round(out.skeletonCount ?? 3)))
  // The placeholder card carries the SAME outline and inset as the real one it
  // stands in for: a radius/padding jump at the loading → loaded swap would
  // read as the card resizing itself.
  const radius = cardRadius(unit, cornerPercent)
  const pad = cardInnerPad(unit)
  /** One shimmering rounded block; every silhouette is built from these. */
  const block = (key: string, style: React.CSSProperties): React.ReactElement =>
    React.createElement('div', { key, className: 'dsx-sk', style })
  /** A block that spans the card's content width. */
  const fill = (key: string, h: number, r: number): React.ReactElement =>
    block(key, { width: '100%', flex: 1, minHeight: `${h}px`, borderRadius: `${r}px` })
  /** A row of `n` equal blocks (rings are square, figures are short bars). */
  const row = (key: string, n: number, square: boolean, hm: number, r: string, gap: number): React.ReactElement =>
    React.createElement('div', { key, style: { display: 'flex', alignItems: square ? 'center' : 'flex-end', justifyContent: 'space-between', gap, width: '100%' } },
      ...Array.from({ length: n }, (_, i) => block(`${key}${i}`, square
        ? { flex: 1, minWidth: 0, aspectRatio: '1 / 1', borderRadius: r }
        : { flex: 1, minWidth: 0, height: `${hm}px`, borderRadius: r })))
  const shape = out.skeletonShape ?? 'text'
  let body: React.ReactNode[]
  if (shape === 'rings') {
    // N donuts → N square rounded blocks. Square, because a ring is as tall as
    // it is wide; the row keeps the real chart's spacing so the block count is
    // readable at a glance.
    body = [row('rg', count, true, 0, '30%', Math.round(10 * scale))]
  } else if (shape === 'bars') {
    // A bar chart: ONE wide rounded block standing for the plot area (the user's
    // rule — 一个柱状图就是一个大圆角矩形).
    body = [fill('bar', Math.round(40 * scale), Math.max(6, Math.round(8 * scale)))]
  } else if (shape === 'line') {
    // A sparkline: one wide block, a little taller than the bar block (a line
    // card is elastic and owns the whole remaining height).
    body = [fill('ln', Math.round(48 * scale), Math.max(6, Math.round(8 * scale)))]
  } else if (shape === 'heatmap') {
    // The calendar grid: one wide, nearly square block.
    body = [fill('hm', Math.round(44 * scale), Math.max(6, Math.round(8 * scale)))]
  } else if (shape === 'figures') {
    body = [row('fg', count, false, Math.round(18 * scale), `${Math.max(4, Math.round(6 * scale))}px`, Math.round(8 * scale))]
  } else if (shape === 'quotas') {
    // The segmented quota rows: N stacked bars, same step as the real rows.
    body = [React.createElement('div', { key: 'qt', style: { display: 'flex', flexDirection: 'column', gap: Math.round(8 * scale), width: '100%' } },
      ...Array.from({ length: count }, (_, i) => block(`q${i}`, { width: '100%', height: `${Math.max(6, Math.round(9 * scale))}px`, borderRadius: `${Math.max(4, Math.round(5 * scale))}px` })))]
  } else {
    // Text-only card: the figure pill + its body rows, exactly as before.
    body = [
      block('v', { width: '44%', height: `${Math.round(20 * scale)}px`, borderRadius: `${Math.max(3, Math.round(10 * scale))}px` }),
      ...Array.from({ length: rows }, (_, i) => block(`r${i}`, { width: `${Math.round(92 - i * 26)}%`, height: `${Math.round(10 * scale)}px`, borderRadius: `${Math.max(3, Math.round(5 * scale))}px` })),
    ]
  }
  return React.createElement('div', {
    className: 'dsx-stats-card dsx-sk-card' + (squircle ? ' dsx-squircle' : ''),
    // The placeholder is EXACTLY the tile: a real card is pinned to `unit` × `unit`
    // (see `pinnedByChart`), so a skeleton that only set `minHeight` stood 13% taller
    // than the card it stands in for — measured 2026-09-29 on the rail: 160 × 181.
    // The owner read that as "the cards are not square", and it also made the deck
    // jump the moment the data landed. `border-box` so `unit` is the whole tile.
    style: { position: 'relative', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', width: `${boxW}px`, minHeight: `${unit}px`, height: `${unit}px`, borderRadius: `${radius}px`, padding: `${pad}px` },
  },
    React.createElement('div', { className: 'dsx-stats-card-title', style: { fontSize: `${Math.round(13 * scale)}px`, minWidth: 0 } }, out.title),
    // The body owns the card's remaining height (so a chart block reads as a
    // chart area), and its content sits on the card's floor: the same posture
    // the real cards use.
    React.createElement('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: Math.round(8 * scale), marginTop: Math.round(6 * scale) } }, ...body),
  )
}

export function CardBody({ out, unit, width, squircle, cornerPercent, pinBox, onAction, onCycle }: { out: WidgetRenderOut; unit: number; width?: number; squircle?: boolean; cornerPercent?: number; pinBox?: boolean; onAction?: (id: string) => void; onCycle?: (out: WidgetRenderOut) => void }): React.ReactElement {
  const scale = unit / BASE_SIDE
  const boxW = width ?? unit
  const titlePx = Math.round(13 * scale)
  const valuePx = Math.round(20 * scale)
  const radius = cardRadius(unit, cornerPercent)
  const innerPad = cardInnerPad(unit)
  // Body shape, decided once (both are read by the guard, the chart wrapper and the
  // foot, which are three different places in this file):
  //  - `pinnedByChart`: the card's height is pinned to the tile. Every chart card is
  //    (see the height note at the bottom of this file);
  //  - `elasticBody`: the chart CLAIMS the leftover height instead of asking for its
  //    own (see ELASTIC_CHARTS).
  const pinnedByChart = out.chart !== undefined
  const elasticBody = out.chart !== undefined && ELASTIC_CHARTS.has(out.chart.kind)
  // Whole-card cycle (pooled usage widgets): a press plays a short press-down
  // (scale dip) and, on click, cycles the view; the release springs back.
  const cyclable = out.cycle !== undefined
  const [pressed, setPressed] = React.useState(false)
  const pressTimer = React.useRef<number | undefined>(undefined)
  React.useEffect(() => () => { if (pressTimer.current !== undefined) window.clearTimeout(pressTimer.current) }, [])
  const pressDown = (): void => {
    if (!cyclable) return
    setPressed(true)
    if (pressTimer.current !== undefined) window.clearTimeout(pressTimer.current)
    pressTimer.current = window.setTimeout(() => setPressed(false), 190)
  }
  /**
   * Value-change transition (the owner's ask, 2026-09-28).
   *
   * When a card's BODY figure appears or leaves — 任务 switching between 「暂无任务」
   * and a live count is the case that asked for it — the figure slides down into its
   * new place instead of snapping. It is keyed on a CHANGE OF VALUE inside one mounted
   * card, never on mount: the magnify layer re-creates every card on hover, so a
   * mount-triggered animation would replay the whole rail on every pointer move.
   * `prefers-reduced-motion` is handled in the CSS.
   */
  const lastValue = React.useRef<string | null | undefined>(undefined)
  const [figureDrop, setFigureDrop] = React.useState(false)
  React.useEffect(() => {
    const next = out.value ?? null
    const prev = lastValue.current
    lastValue.current = next
    if (prev === undefined || prev === next) return
    setFigureDrop(true)
    const id = window.setTimeout(() => setFigureDrop(false), 220)
    return () => window.clearTimeout(id)
  }, [out.value])
  /**
   * A chart that ARRIVES under an already-visible head (see `headAfter.dock`).
   *
   * Keyed on a CHANGE, never on mount, for the reason the figure-drop above
   * documents: the magnify layer re-creates every card on hover, so a mount-triggered
   * animation replays the rail under the pointer. `false` is a card that was on
   * screen with no chart at all (缓存趋势's first turn, or a card still on its
   * skeleton); the first chart it gets rises into place.
   */
  const hadChart = React.useRef<boolean | null>(null)
  const [chartEnter, setChartEnter] = React.useState(false)
  React.useEffect(() => {
    const has = out.chart !== undefined
    const prev = hadChart.current
    hadChart.current = has
    if (prev !== false || !has) return
    setChartEnter(true)
    const id = window.setTimeout(() => setChartEnter(false), 520)
    return () => window.clearTimeout(id)
  }, [out.chart])
  /**
   * A head figure DOCKED to the card's floor (`headAfter.dock`, see the contract):
   * `dockable` is the widget's standing request, `docked` is whether it applies
   * RIGHT NOW — the row only waits on the floor while the card has no chart to sit
   * above. `docked === false` once a chart exists.
   *
   * The row keeps its identity (same element, same `key`) across the two states, so
   * the move is a FLIP: the layout effect below paints it at its PREVIOUS position
   * for one frame and lets the CSS transition carry it to the new one. Re-mounting
   * it instead (a second element in the body) would have made the number jump —
   * exactly the 「直接瞬间改变状态」 this change removes.
   */
  const dockable = out.headAfter?.dock === 'bottom' && out.headRing === undefined && out.headIcon === undefined
  const docked = dockable && out.chart === undefined
  const dockRef = React.useRef<HTMLDivElement | null>(null)
  const dockRect = React.useRef<{ x: number; y: number } | null>(null)
  const dockedBefore = React.useRef(docked)
  /**
   * TRUE while the row is travelling (the FLIP is on). The tile-fits guard below
   * must not measure through it: a transform is part of a card's scrollable
   * overflow, and a row deliberately painted at its OLD place for one frame is not
   * a layout defect (the owner's red-frame report of 2026-11-12).
   */
  const [figureMoving, setFigureMoving] = React.useState(false)
  React.useLayoutEffect(() => {
    const wasDocked = dockedBefore.current
    dockedBefore.current = docked
    const el = dockRef.current
    if (el === null) {
      dockRect.current = null
      return
    }
    const rect = el.getBoundingClientRect()
    const prev = dockRect.current
    dockRect.current = { x: rect.left, y: rect.top }
    // Only a real DOCK CHANGE travels. Any other re-render (a value refresh, a
    // resize that re-laid the card out) would otherwise fly the figure around for
    // no stated reason.
    if (prev === null || wasDocked === docked) return
    const dx = prev.x - rect.left
    const dy = prev.y - rect.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    el.classList.remove('dsx-figure-move')
    el.style.transition = 'none'
    el.style.transform = `translate(${dx}px, ${dy}px)`
    void el.offsetWidth // flush the "where it was" frame before letting it travel
    el.classList.add('dsx-figure-move')
    el.style.transition = ''
    el.style.transform = ''
    setFigureMoving(true)
    const id = window.setTimeout(() => {
      el.classList.remove('dsx-figure-move')
      setFigureMoving(false)
    }, 520)
    return () => window.clearTimeout(id)
  }, [out, docked])
  /**
   * Tile-fits guard (rendered level).
   *
   * The two surfaces express the SAME defect differently, and neither the data gate
   * (G4 snapshots `WidgetRenderOut`) nor a screenshot of one surface can see it: the
   * PREVIEW pins the tile to `height: unit` + `overflow: hidden`, so overlong content
   * is silently CLIPPED; the RAIL only sets `min-height`, so the very same content
   * GROWS the card and breaks the grid. A card that renders its figure twice (the
   * 2026-09-28 head-ring bug) therefore looked like "clipped" in review and like
   * "broken height" once installed.
   *
   * So measure the box in whichever mode it is in — clipped (`scrollHeight` past
   * `clientHeight`) or grown (`clientHeight` past the tile) — and say so: a console
   * warning for the log, and a red inset outline on the card so the defect is visible
   * in BOTH surfaces and can never ship silently again.
   */
  const cardRef = React.useRef<HTMLDivElement | null>(null)

  // A short heading shares the first row with the accessory. For a long
  // translation, reserve the full first line and move only the accessory
  // below it. scrollWidth is unscaled even on the magnified surface. This
  // read is keyed to the heading and width, never to the moving pointer,
  // streaming values, arm state or zoom. No layout probes on plain cards.
  const topAction = out.corner !== undefined && out.corner.pos !== 'bottom'
  const actionSize = Math.round(42 * scale)
  const titleReserve = out.headRing ? Math.round(52 * scale) + 8 : topAction ? actionSize + 4 : 0
  const titleRoom = boxW - innerPad * 2 - 2 - titleReserve
  const label = React.useRef<HTMLSpanElement | null>(null)
  const [wide, setWide] = React.useState<{ key: string; spacing: number } | null>(null)
  const headingKey = titleReserve && !out.skeleton ? `${titleRoom}/${titleReserve}/${titlePx}/${out.title}` : ''
  const ownLine = wide !== null && wide.key === headingKey
  React.useLayoutEffect(() => {
    const node = label.current
    if (!node || !headingKey || ownLine) return
    const natural = node.scrollWidth
    if (natural <= titleRoom) return
    // Some fallback fonts run a few pixels wider than the entire first
    // line. Preserve the font size and tighten only the missing advance.
    const excess = Math.max(0, natural - (titleRoom + titleReserve) + 0.5)
    const spacing = Math.min(titlePx * 0.05, excess / Math.max(1, out.title.length - 1))
    setWide({ key: headingKey, spacing })
  }, [headingKey, ownLine, titleRoom, titleReserve, titlePx, out.title])
  const dropAction = topAction && ownLine
  const dropRing = out.headRing !== undefined && ownLine
  /**
   * The guard result of the LAST run, so the attribute is only touched on a FLIP.
   *
   * This is not a micro-optimisation: Blink treats ANY attribute mutation as a
   * local style invalidation even when no rule matches `[data-dsx-overflow]`, so
   * the unconditional `removeAttribute` below re-dirtied the style tree after each
   * card, and the next card's `scrollHeight`/`clientHeight` read then paid a fresh
   * whole-document layout. With 13 cards in the deck that is 13 forced layouts per
   * commit instead of one — measured 2026-10-03 (E1 profile, the sidebar-open
   * frame): this effect's self-time was 44.2ms, the largest own-plugin item of the
   * frame after the cleanup below. Gating on the flip keeps the rendered result
   * identical (the attribute is still present exactly while the card overflows,
   * and the warning still fires once per flip) while leaving the style tree clean.
   */
  const overflowRef = React.useRef(false)
  /**
   * The inputs the last run MEASURED, so an unchanged card never re-measures.
   *
   * The effect below has no dependency array, so it runs on every commit — and a
   * shell commit that has nothing to do with this card (the sidebar's own React
   * work is the case that asked for this) still landed one `scrollHeight`/
   * `clientHeight` read per card, each paying its own whole-document layout. The
   * flip guard above cannot help: it sits AFTER the read it is meant to avoid.
   *
   * So gate on what the measurement DEPENDS on — the rendered out object's
   * identity, the width the card was laid out at, and the two flags that pick the
   * check — and skip the read when none of them moved. This is exact rather than
   * heuristic: the deck hands a card the same `out` until its data changes (the
   * rail caches the render out per widget) and the same `boxW` until the geometry
   * decides otherwise, so an unchanged tuple means an unchanged box and an
   * unchanged verdict. A resize that happens without a commit (the slot's own
   * 0.26s size transition) was never seen by this effect either way, and the
   * commit that TARGETS the new size re-opens the gate with the new `boxW`.
   *
   * ONE HARD CASE REMAINS, and it is the one the sidebar gesture hits: the fold
   * itself hands every card a NEW `boxW`, because the drawer's open shape resolves
   * the deck grid a size class smaller than the resting one (that IS the animation).
   * So during a fold the tuple moves for every card on every commit that re-plans
   * the grid — 19 forced layouts per 3 toggles in the 2026-10-03 sidebar trace —
   * even though each of those reads is what the fold's own transformation is
   * measuring. The gate cannot be widened past that without either guessing (a card
   * that is not flagged may start clipping once the slot narrows, and one that IS
   * flagged must be allowed to clear when the slot widens back) or moving the read
   * out of the commit, which is a separate change: this effect is the plugin's
   * largest remaining own cost of the gesture (41.2ms of the paired V8 CPU
   * profile's sampled CPU) and is left exact on purpose.
   */
  const overflowKey = React.useRef<{ out: WidgetRenderOut; unit: number; boxW: number; pinBox: boolean; pinnedByChart: boolean; motion: boolean; ownLine: boolean } | null>(null)
  React.useLayoutEffect(() => {
    const el = cardRef.current
    if (el === null) return
    // A card that is MID-MOTION has no verdict: the head row can be painted at its
    // old place and a chart's entrance is a transform, and both extend the
    // scrollable overflow for the length of the move. The key stores `motion`, so
    // the moment the move ends the tuple changes and the guard measures the
    // SETTLED box — which is what the red outline is about.
    const motion = chartEnter || figureMoving
    const prev = overflowKey.current
    if (
      prev !== null &&
      Object.is(prev.out, out) &&
      prev.unit === unit &&
      prev.boxW === boxW &&
      prev.pinBox === (pinBox === true) &&
      prev.pinnedByChart === pinnedByChart &&
      prev.ownLine === ownLine &&
      prev.motion === motion
    ) return
    overflowKey.current = { out, unit, boxW, pinBox: pinBox === true, pinnedByChart, motion, ownLine }
    if (motion) return
    // A card whose HEIGHT is already pinned by its own style (every chart card, and
    // every preview tile) can only ever fail the guard by CLIPPING, so the check is
    // the scroll-vs-client one; a card that still lets its content size it is
    // measured against the tile it was asked for.
    const pinned = pinBox === true || pinnedByChart
    const overflow = pinned ? el.scrollHeight > el.clientHeight + 1 : el.clientHeight > unit + 1
    if (overflow === overflowRef.current) return
    overflowRef.current = overflow
    if (!overflow) {
      el.removeAttribute('data-dsx-overflow')
      return
    }
    console.warn(`[dsh-widgets] card content does not fit its tile (${pinned ? 'clipped' : 'grew'}): ${out.title}`)
    el.setAttribute('data-dsx-overflow', '1')
  })
  // Loading skeleton (see SkeletonBody): declared AFTER the hooks so the hook
  // order stays unconditional across the loading → loaded transition.
  if (out.skeleton) return React.createElement(SkeletonBody, { out, unit, width: boxW, squircle, cornerPercent })
  // Head row = two INDEPENDENT slots: the title box (which ellipsizes rather
  // than pushing the figures out) and — when `headRight` is DEFINED, even as ''
  // — a right slot holding the optional big value plus the small caption, hard
  // against the RIGHT edge of the row.
  //
  // The slots are TOP-aligned and INDEPENDENT, never baseline-aligned: baseline
  // alignment puts the whole row on one shared baseline, so a 20px value
  // stretches the line box and PUSHES THE 13px TITLE DOWN by ~5px. Top-aligning
  // restores the title, but the line box would still grow to the value's 25px and
  // leave a gap under the title. The right slot therefore cancels its own extra
  // height with a negative bottom margin: the row stays as tall as the TITLE
  // alone, so a caption (e.g. the billing-period line) sits directly under it,
  // while the value still occupies its width and can never collide with it.
  const hasHeadRight = out.headRight !== undefined
  // `headValueTone` decides whether the figure wears the escalation CLASS (the
  // pulse rule keys off it); the VALUE colour is `valueColor` below, because a
  // warn figure is tinted without being an escalation.
  const headValueTone = out.valueTone !== undefined || out.valuePulse === true
  const titleLine = Math.round(titlePx * 1.2)
  const captionLine = Math.round(10 * scale * 1.2)
  const valueLine = Math.round(valuePx * 1.25)
  const rightLine = hasHeadRight ? Math.max(out.value != null ? valueLine : 0, out.headRight ? captionLine : 0) : 0
  const rightSpill = Math.max(0, rightLine - titleLine)
  // ---- THE HEAD'S TYPE LADDER, DECLARED ONCE ----
  // Every head is the same three rungs: the blue title, the 20px figure, the 10px
  // grey caption. They used to be written out at EVERY call site (the title row, the
  // headAfter row, the legend line, and — worst — a second copy inside the head-ring
  // column), which is exactly how two cards with the same look on paper ended up with
  // visibly different rhythm: the ring column stacked them with a uniform 1px gap
  // while a stacked head spaces them 4px + 2px. The builders below are the ONLY place
  // these three spans are defined. A head then either STACKS them (headAfter +
  // legend), keeps the figure INLINE in the title row (`headRight`), or stacks them
  // beside a head accessory (headRing) — the arrangement varies, the typography and
  // its rhythm do not.
  const FIGURE_GAP = Math.round(HEAD_GAP_PX * scale)
  const CAPTION_GAP = Math.round(2 * scale)
  const titleEl = React.createElement('span', {
    key: 'tt', ref: titleReserve > 0 ? label : undefined,
    className: 'dsx-stats-card-title',
    style: {
      fontSize: `${titlePx}px`, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      ...(ownLine && wide.spacing > 0 ? { letterSpacing: `${-wide.spacing}px` } : {}),
      ...(dropRing ? { width: 'max-content', maxWidth: `${titleRoom + titleReserve}px` } : {}),
    },
  }, out.title)
  const figureEl = (text: string, key: string): React.ReactElement => React.createElement('span', {
    key,
    // The figure keeps the escalation's identity (`dsx-stats-card-value` + the pulse
    // class) wherever a card puts it: the red/breathe rules key off that class.
    className: headValueTone ? 'dsx-stats-card-value' + (out.valuePulse ? ' dsx-value-pulse' : '') : undefined,
    style: {
      fontSize: `${valuePx}px`,
      fontWeight: 600,
      color: headValueTone ? valueColor(out) : 'var(--dsw-alias-label-primary)',
      fontVariantNumeric: 'tabular-nums',
      lineHeight: 1.25,
      whiteSpace: 'nowrap',
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
  }, text)
  const captionEl = (text: string, key: string, style?: React.CSSProperties, extraClass?: string): React.ReactElement => React.createElement('span', {
    key,
    className: 'dsx-stats-card-legend' + (extraClass === undefined ? '' : ` ${extraClass}`),
    style: {
      fontSize: `${Math.round(10 * scale)}px`,
      color: 'var(--dsw-alias-label-tertiary)',
      fontWeight: 500,
      fontVariantNumeric: 'tabular-nums',
      whiteSpace: 'nowrap',
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      ...style,
    },
  }, text)

  const headRing = out.headRing
  // A BARE glyph in the same right-hand slot the ring owns, for a head whose
  // accessory is an IDENTITY rather than a dial (the permission shield, the GitHub
  // mark). It shares the ring's layout — the ladder stacks left, the accessory takes
  // the right — because a card may have exactly one of them, never both.
  const headIcon = out.headIcon

  // Head-with-donut: the ladder's three rungs stack in a LEFT column and the ring
  // owns the right, so the tile's empty middle goes to work instead of leaving a gap
  // between the head and the rows. The ring is a LAYOUT NEIGHBOUR of the ladder, not a
  // second typography for it: the rungs and their 4px/2px rhythm are the shared
  // builders above, identical to a stacked head without a ring.
  //
  // The ring itself carries NO figure: the number is already on the tile at 20px, and
  // a caption inside a 52px circle reads as cramped. It holds the widget's glyph and
  // the precise figure rides its hover text.
  //
  // A RING HEAD'S LADDER HAS A CONSTANT HEIGHT — all three rungs are always there,
  // and a rung the widget has no text for is reserved with a non-breaking space.
  //
  // The ring is CENTRED against the ladder (it is a dial beside the readings), so the
  // ladder's rendered height decides where the title, the figure and the ring sit. A
  // rung that comes and goes therefore moved the whole head: 套餐总览 drops its grey
  // caption whenever the tightest reset is more than a day out (and 额度预测 before its
  // period is known), and measured 2026-09-30 at side 150 the caption-less card drew
  // title 15.7 / figure 35.3 / ring 13 while the identical card WITH a caption drew
  // 13 / 32.6 / 17.3 — two neighbours in the same rail with visibly different heads
  // (the title and the figure fell 2.7px, the ring rose 4.3px). Reserving the rungs
  // makes every ring card's head identical whatever data it has, which is the rule
  // every non-ring card already obeys (its ladder is TOP-aligned, so its title never
  // moves; see the `headIcon` branch, which is top-aligned for the same reason).
  const accessoryHead = headRing !== undefined || headIcon !== undefined
  const ringFigure = out.headAfter?.big ?? null
  const ringHead = headRing !== undefined
  /** The figure rung. A RING head always draws it — reserving the line with a
   *  non-breaking space when the widget has no figure — while a bare-mark head keeps
   *  the old rule (its ladder is top-aligned, so an empty rung there is dead height
   *  above the body, not a fixed axis). */
  const figureRung = (reserve: boolean): React.ReactElement | null => {
    if (ringFigure === null && !reserve) return null
    return React.createElement('span', { key: 'ha', style: { display: 'flex', alignItems: 'baseline', gap: HEAD_GAP_PX, marginTop: `${FIGURE_GAP}px`, minWidth: 0, whiteSpace: 'nowrap' } },
      figureEl(ringFigure ?? '\u00a0', 'fg'),
      out.headAfter?.small != null ? captionEl(out.headAfter.small, 'sm', { lineHeight: 1.25 }) : null,
    )
  }
  /** The caption rung, reserved the same way (a nbsp keeps the identical line box). */
  const captionRung = (reserve: boolean): React.ReactElement | null => {
    const text = out.legend !== undefined && out.legend !== null && out.legend !== '' ? out.legend : null
    if (text === null && !reserve) return null
    return React.createElement('span', { key: 'lg', style: { display: 'flex', marginTop: `${CAPTION_GAP}px`, minWidth: 0 } }, captionEl(text ?? '\u00a0', 'cl'))
  }
  // Head-ring geometry, named once: the stroke, and the daylight its two round caps
  // need so a near-100% value still shows an opening (see `cappedArcInk`). ~1.2× the
  // stroke is what reads as a deliberate gap rather than an accident; the ring is a
  // qualitative dial and the exact figure is printed at 20px beside it.
  const RING_STROKE = Math.max(4, Math.round(5 * scale))
  const RING_CAP_GAP = Math.max(3, Math.round(RING_STROKE * 1.2))
  // A LEADING chevron in the title row (`out.headAction`): the 倒计时 card's way back
  // from its run view to its capsule picker. It is a title-row sibling rather than a
  // `corner` (top-right) or an `actions` pill (card floor) because the owner asked for
  // the reference's top-left back affordance, and the whole chevron+title group is its
  // hit area. The glyph is the SHARED official chevron (`ChevronLeftIcon`), scaled to
  // the title's own size — not a hand-drawn path, so it cannot drift from the
  // product's arrow shape.
  const chevronPx = Math.max(12, Math.round(titlePx * 1.15))
  const headActionEl = out.headAction === undefined ? null : React.createElement('span', {
    key: 'lead',
    // The wrapper's LAYOUT box is the glyph's VISUAL box (`chevronPx` square, grown
    // from the left edge): a bare `transform: scale` on an 18px icon leaves a 18px
    // layout box, so the grown glyph spilled ~4px into the card's padding and the
    // title sat under it (measured 2026-10-14 by the fixture's 285px sweep).
    style: { display: 'flex', flex: 'none', alignItems: 'center', justifyContent: 'flex-start', width: `${chevronPx}px`, height: `${titleLine}px`, color: 'var(--dsw-alias-label-secondary)' },
    'aria-hidden': true,
  }, React.createElement('span', {
    style: { display: 'flex', transform: `scale(${(chevronPx / 18).toFixed(3)})`, transformOrigin: 'left center' },
  }, ChevronLeftIcon()))
  const placeRing = (ring: React.ReactElement) => dropRing
    ? React.createElement('div', { style: { flex: 'none', marginTop: `${titleLine + FIGURE_GAP}px` } }, ring)
    : ring
  const headFlex = accessoryHead
    ? React.createElement('div', {
        key: 't',
        // A RING is centred against the ladder (it is a dial sitting beside the
        // readings); a bare ICON is a corner mark, so it aligns to the TOP and must
        // start where the title starts — centred, it floated ~17px down from the
        // corner and read as a gap above it (the owner's note, 2026-09-29).
        style: { display: 'flex', alignItems: headRing !== undefined && !dropRing ? 'center' : 'flex-start', justifyContent: 'space-between', gap: 8, minWidth: 0 },
      },
        React.createElement('div', { style: { display: 'flex', flexDirection: 'column', minWidth: 0 } },
          titleEl,
          figureRung(ringHead),
          captionRung(ringHead),
        ),
        headRing !== undefined
          ? placeRing(React.createElement(Donut, {
              // 52px at the 150px side (the body ring is 44px) — the owner asked for a
              // bigger circle, and the tile has the room once the figure sits left.
              // `inset` keeps the thicker stroke inside the box: r + stroke/2 ≤ radius.
              radius: 26 * scale,
              ratio: headRing.ratio,
              tone: headRing.tone ?? 'primary',
              stroke: RING_STROKE,
              inset: RING_STROKE / 2 + 0.5,
              // Daylight between the caps, scaled with the stroke: below 100% the ring
              // must show its head and tail as two capped ends (see cappedArcInk).
              capGap: RING_CAP_GAP,
              // A dial whose value can overrun (额度预测's month projection) draws the
              // overrun as a second lap that sweeps over the head (see Donut).
              overshoot: headRing.overshoot === true,
              title: headRing.label,
              center: headRing.icon === undefined
                ? null
                : React.createElement('span', {
                    // A fixed 16px glyph box, scaled visually: the ring's middle is
                    // painted in the ring's own tone, so "green = good" reads twice.
                    style: { display: 'flex', color: CHART_TONES[headRing.tone ?? 'primary'] ?? CHART_TONES.primary, transform: `scale(${((20 * scale) / 16).toFixed(3)})` },
                  }, HEAD_RING_ICONS[headRing.icon] ?? null),
            }))
          // The bare accessory: one glyph, no arc — an identity, not a dial. 30px and
          // top-right aligned: it is a corner MARK, so it reads at the same visual
          // weight as the 20px figure it sits above, and it starts on the title's own
          // top line. (24px centred was the first attempt; the owner read it as small
          // and floating, 2026-09-29.) `primary` unless the widget asked for a tone,
          // because a mark that changes colour for no stated reason is exactly the
          // "why is this yellow?" defect this slot exists to avoid.
          : React.createElement('span', {
              key: 'hi',
              style: {
                display: 'flex',
                flex: 'none',
                color: headIcon === undefined ? undefined : (CHART_TONES[headIcon.tone ?? 'primary'] ?? CHART_TONES.primary),
                transform: `scale(${((30 * scale) / 16).toFixed(3)})`,
                transformOrigin: 'top right',
              },
            }, headIcon === undefined ? null : (HEAD_RING_ICONS[headIcon.name] ?? null)),
      )
    : headActionEl === null
      ? React.createElement('div', {
        key: 't',
        style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, minHeight: `${titleLine}px` },
      },
      titleEl,
      hasHeadRight ? React.createElement('span', { style: { display: 'inline-flex', alignItems: 'baseline', gap: 6, flex: 'none', marginBottom: rightSpill > 0 ? `${-rightSpill}px` : undefined } },
        out.value != null ? figureEl(out.value, 'hv') : null,
        out.headRight ? captionEl(out.headRight, 'hr') : null,
      ) : null,
      )
      // WITH a `headAction` the chevron and the title form ONE left-aligned group:
      // `space-between` would push the title to the RIGHT edge (there is no right
      // slot here), and the owner's reference has 左箭头 + 标题 together top-left.
      // The whole group is the hit area (`role=button`), which is what "点击整个
      // 左上角箭头和标题可以返回" asks for.
      : React.createElement('div', {
        key: 't',
        style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, minHeight: `${titleLine}px` },
      },
      React.createElement('span', {
        role: 'button',
        'aria-label': out.headAction!.label,
        title: out.headAction!.label,
        onClick: (e: React.MouseEvent) => { e.stopPropagation(); if (onAction) onAction(out.headAction!.id) },
        style: { display: 'inline-flex', alignItems: 'center', gap: `${Math.round(3 * scale)}px`, minWidth: 0, cursor: 'pointer' },
      }, headActionEl, titleEl),
      hasHeadRight ? React.createElement('span', { style: { display: 'inline-flex', alignItems: 'baseline', gap: 6, flex: 'none', marginBottom: rightSpill > 0 ? `${-rightSpill}px` : undefined } },
        out.value != null ? figureEl(out.value, 'hv') : null,
        out.headRight ? captionEl(out.headRight, 'hr') : null,
      ) : null,
      )
  /**
   * A TITLE ROW THAT WOULD HOLD NOTHING IS NOT DRAWN.
   *
   * `title: ''` means "this card has no title" — not "print a blank 16px line above
   * the body". The strip only disappears when the row would hold nothing else either:
   * a card with a right-hand figure (`headRight`) or a head accessory (ring/mark) keeps
   * its row, and a card whose remaining head parts are a `legend`/`headAfter`/`meter`
   * keeps THOSE rows — only the empty line goes.
   *
   * See docs/design/CARD-TITLE-STANDARD.md (T1): dropping the title is only correct for
   * a card whose BODY fills the tile (a dial, a month grid) — for a one-figure card the
   * title row is the tile's top weight, and removing it leaves a visibly empty card.
   */
  const titleRowEmpty = out.title === '' && !hasHeadRight && !accessoryHead
  const headEls: Array<React.ReactElement> = titleRowEmpty ? [] : [headFlex]
  if (out.headAfter && !accessoryHead) {
    // Prominent figure + the grey subtitle on their own row under the title.
    //
    // SKIPPED when a headRing is present: the ring head's LEFT COLUMN already renders
    // `headAfter.big` (that is the ladder's single source for the figure — see
    // headRing), so pushing this row too printed the figure TWICE. The defect showed
    // up differently on the two surfaces (the preview pins the tile height, so it
    // CLIPPED; the rail only sets min-height, so the card GREW and broke the grid),
    // which is why the tile-fits guard below now runs on both.
    // nowrap on the ROW (not just the small text): the big figure is a single
    // token ("64%", "12.2K") that must never break, and the whole row is
    // bottom-anchored on several cards, so a wrap would shift the chart up.
    //
    // The subtitle has THREE shapes, all riding the SAME row to the RIGHT of the
    // figure: one grey line on the figure's baseline (`small`, e.g. 上下文水位's
    // "~638K / 1M"), that same line dropped to the row's FLOOR
    // (`small`+`smallAlign: 'bottom'`, e.g. 额度管理's `账期 10-10`), or a stacked
    // grey block (`smallLines`) that is CENTRED on the figure's line box.
    const haLines = Array.isArray(out.headAfter.smallLines) && out.headAfter.smallLines.length > 0 ? out.headAfter.smallLines : []
    headEls.push(React.createElement('div', { key: 'ha', className: 'dsx-stats-card-headafter', ref: dockable ? dockRef : undefined, style: {
      display: 'flex',
      // ONE grey line rides the figure's baseline by default, or sits on the row's
      // floor when it asks to (`smallAlign: 'bottom'` — the line's bottom edge
      // then lines up with the figure's). A STACKED block is CENTRED on the
      // figure's line box instead: baseline-aligning the block put its second
      // line below the figure's floor and left only ~12px to the figures row
      // underneath (measured 2026-09-20 on the live 额度管理 card).
      alignItems: haLines.length > 0 ? 'center' : out.headAfter.smallAlign === 'bottom' ? 'flex-end' : 'baseline',
      gap: HEAD_GAP_PX,
      ...(dropAction ? { paddingRight: `${titleReserve}px` } : {}),
      // DOCKED (`headAfter.dock`): out of the head's flow, on the card's floor at
      // its left content edge — the figure waits there until a chart can carry it.
      ...(docked
        ? { position: 'absolute' as const, left: `${innerPad}px`, bottom: `${innerPad}px`, marginTop: 0 }
        : { marginTop: `${Math.round(HEAD_GAP_PX * scale)}px` }),
      minWidth: 0,
      whiteSpace: 'nowrap',
    } },
      out.headAfter.big != null ? figureEl(out.headAfter.big, 'ha-big') : null,
      haLines.length > 0
        ? React.createElement('span', { className: 'dsx-stats-card-headafter-lines', style: { display: 'flex', flexDirection: 'column', minWidth: 0 } },
          haLines.map((line, i) => captionEl(line, `ha-l${i}`, { lineHeight: 1.25 })))
        // The caption keeps its place while docked and only withholds its ink: a
        // single turn's rate IS the overall rate, so the comparison is not yet
        // meaningful — but the moment it becomes readable the figure beside it must
        // not shift, so the slot is reserved rather than omitted.
        : out.headAfter.small != null ? captionEl(out.headAfter.small, 'ha-sm', { lineHeight: 1.25, whiteSpace: dropAction ? 'normal' : 'nowrap' }, docked ? 'dsx-head-note-hidden' : undefined) : null,
    ))
  }
  if (out.legend && !accessoryHead) {
    // Small caption right under the title; unlike headAfter it does not change the
    // vertical alignment, so a bottom-anchored card (e.g. heatmap) keeps it. One
    // line, ellipsized: a long localized caption must never wrap and push the card's
    // content down. When a headRing is present the caption belongs to that ring head's
    // LEFT column instead — rendered there, by the same builder.
    headEls.push(captionEl(out.legend, 'lg', { marginTop: `${CAPTION_GAP}px`, ...(dropAction ? { paddingRight: `${titleReserve}px` } : {}) }))
  }
  if (out.meter && out.meter.length) {
    // Two-line live meter under the title (e.g. peak-pricing windows): the
    // active row lights up brand-blue and scales up slightly, the idle row
    // keeps the faint legend look. Both use the same font as the token-bar
    // legend so the format stays consistent across cards.
    headEls.push(React.createElement('div', { key: 'mt', className: 'dsx-stats-card-meter', style: { display: 'flex', flexDirection: 'column', gap: 3, marginTop: `${Math.round(4 * scale)}px`, minWidth: 0 } },
      out.meter.map((m, i) => React.createElement('div', { key: i, style: {
        fontSize: `${m.active ? Math.round(12 * scale) : Math.round(10 * scale)}px`,
        fontWeight: m.active ? 600 : 500,
        color: m.active ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-label-tertiary)',
        lineHeight: 1.2,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        transition: 'color 0.25s ease, font-size 0.25s ease, font-weight 0.25s ease',
      } }, m.label)),
    ))
  }
  /**
   * The head row as a whole: empty when NOTHING ended up in it (no title row, no
   * `headAfter`, no `legend`, no `meter`). Read off the assembled list rather than
   * re-derived from `out`, so a future head part cannot silently keep the strip.
   */
  const head = headEls
  const headEmpty = head.length === 0
  const body: React.ReactElement[] = []
  // The line sparkline (sys-gpu-line) is ELASTIC: the card body owns the full
  // remaining height and the chart flexes into it, so the card never bursts
  // its box at any side size or magnification. Other charts keep their fixed
  // footprint and bottom-anchored posture. Declared BEFORE the chart push
  // below (TDZ: the push evaluates it immediately).
  //
  // 对话轨迹 (lanes) is elastic too, by the user's request (2026-09-25): the
  // three lanes are stacked CONTIGUOUSLY (no gap between them) and the whole
  // block takes every pixel between the grey caption and the card's floor —
  // the official 8px/14px vertical strip left a two-thirds-empty card at this
  // tile size. Only the block's WIDTH geometry is the official one.
    const stretchChart = out.chart !== undefined && CHART_FILLS_BODY.has(out.chart.kind)
  // value is shown inline in the header when headRight is present (official meter
  // header: `上下文已用 64% ~638K / 1M`), and in the head's left column when a
  // headRing is (the figure rides the ring, never both). Otherwise it goes to the
  // body.
  // `value` is suppressed by `headRing` ONLY — the ring head carries its figure in
  // `headAfter.big`, so a `value` there would print the same reading twice. A
  // `headIcon` head has no such conflict: the accessory occupies the right slot and
  // renders no figure at all, so suppressing `value` for it made the field silently
  // unusable on any icon-bearing card (found by the guard card's builder,
  // 2026-09-29 — its name rendered nowhere until it moved to `sub`).
  if (out.value != null && out.headRight === undefined && out.headRing === undefined) body.push(React.createElement('div', { key: 'v', className: 'dsx-stats-card-value' + (out.valuePulse ? ' dsx-value-pulse' : '') + (figureDrop ? ' dsx-figure-drop' : ''), style: { fontSize: `${valuePx}px`, color: out.valueTone === undefined ? undefined : valueColor(out) } }, out.value))
  if (out.sub) body.push(React.createElement('div', { key: 's', className: 'dsx-stats-card-sub', style: { fontSize: `${Math.round(10 * scale)}px` } }, out.sub))
  if (out.chart) {
      const c = renderChart({ chart: out.chart, side: unit, width: boxW, pad: innerPad, scale: unit / BASE_SIDE })
    if (c) body.push(React.createElement('div', {
      key: 'c',
      // A chart that arrived under an already-visible head rises the last few pixels
      // into place (`dsx-chart-enter`, armed by the `chartEnter` effect above).
      className: chartEnter ? 'dsx-chart-enter' : undefined,
      // The stretch wrapper owns the card's remaining height so an elastic chart
      // (line sparkline, quotas) can fill it; fixed-footprint charts ignore it.
      // `minHeight: 0` matters: without it the flex item keeps its content's
      // automatic minimum size and the elastic chart could push the card taller.
      style: stretchChart || elasticBody ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined,
    }, c))
  }
  if (out.rich) body.push(React.createElement('div', { key: 'r' }, React.createElement(RichBlock, { rich: out.rich, scale, width: boxW, onAction })))
  // Bottom-left value sits in the normal foot; the corner button is absolutely
  // positioned top-right: a brand-blue filled round button with the official
  // refresh/rotate icon; when armed it widens into a「确认」capsule.
  // The corner action is a 42px DISC (the owner's call, 2026-09-28, after seeing it
  // at 52): the cache card's head ring is 52px but it is an OUTLINE — a filled disc
  // of the same diameter carries far more ink, so it reads oversized next to it.
  // The inset is the card's own inner padding, not a fixed 8px, so the disc's right
  // edge lines up with the head text column (and with the ring above it) instead of
  // hugging the corner. Set inline (the class keeps its own fallback), and the ARMED
  // state keeps the SAME disc: growing into a capsule would reach left under the
  // title, while 「确认」/“Confirm” fit inside this circle at the smaller type size.
  const cornerPos = out.corner?.pos === 'bottom'
    ? { bottom: `${innerPad}px`, right: `${innerPad}px` }
    : { top: `${innerPad + (dropAction ? titleLine + FIGURE_GAP : 0)}px`, right: `${innerPad}px` }
  // The shared 16px glyph, scaled to the corner disc's own 18px-at-scale-1 size — the
  // same wrapper trick the head marks use, so the icon stays crisp at every scale.
  const cornerIcon = React.createElement('span', {
    style: { display: 'flex', transform: `scale(${((18 * scale) / 16).toFixed(3)})` },
  }, refreshIcon)
  const corner = out.corner
    ? React.createElement('button', {
        key: 'corner', type: 'button', className: 'dsx-stats-card-corner' + (out.corner.armed ? ' armed' : ''),
        style: { ...cornerPos, width: `${actionSize}px`, height: `${actionSize}px`, borderRadius: `${Math.round(actionSize / 2)}px`, fontSize: `${Math.round(10 * scale)}px` },
        title: out.corner.armed ? out.corner.armedLabel : out.corner.label,
        onClick: (e) => { e.stopPropagation(); if (onAction) onAction(out.corner!.id) },
      }, out.corner.armed ? out.corner.armedLabel : cornerIcon)
    : null
  // When the card carries a rich block with a vertical placement (valign), the
  // body owns the full remaining height so the block can sit top/center/bottom;
  // otherwise default to pushing content to the bottom of the card.
  const vj = out.rich?.valign === 'bottom' ? 'flex-end' : out.rich?.valign === 'center' ? 'center' : undefined
  // (stretchChart is declared above with the body assembly — it is read here
  // AND by the chart push, which precedes this line.)
  //
  // A headAfter row normally means "the body starts right under the head"
  // (elastic charts and rich blocks need that). `bodyAnchor: 'bottom'` opts a
  // card back into the EVERY-OTHER-CARD posture: the short figure row stays on
  // the card's floor with the head above it (measured on the live 额度管理 card:
  // top-aligned, its two figures sat 12px under the 账期 line, leaving 55px of
  // empty tile below them).
  const headAnchorsTop = out.headAfter !== undefined && out.bodyAnchor !== 'bottom'
  // `topAligned` is about WHERE the body sits when the body is only as tall as its
  // content. An ELASTIC chart takes the card's whole leftover height instead, so the
  // body flexes in both cases and only `justifyContent` differs.
  //
  // `headEmpty` joins the set because a card with NO head owns that height: without
  // it the freed strip stayed above the body (`marginTop: auto` pinned the body to
  // the floor), which is exactly the dead band the empty title used to draw.
  const topAligned = vj || headAnchorsTop || stretchChart || headEmpty
  const footStyle: React.CSSProperties = topAligned || elasticBody
    ? {
        flex: '1 1 0',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        justifyContent: vj ?? (elasticBody && !topAligned ? 'flex-end' : 'flex-start'),
      }
    : { marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }
  return React.createElement('div', {
    ref: cardRef,
    className: 'dsx-stats-card' + (squircle ? ' dsx-squircle' : '') + (cyclable ? (pressed ? ' dsx-cyclable dsx-cycle-pressed' : ' dsx-cyclable') : ''),
    // minHeight is the resting contract for every card; the ELASTIC line card
    // (sys-gpu-line) additionally pins a FIXED height so its flex body (chart
    // eats the leftover space) compresses inside the box instead of letting
    // content drive the card taller than the slot (the old card swelled to
    // ≈178px and burst the 150px box on hover magnification).
    //
    // `pinBox` is what a PREVIEW passes: the card is pinned to the unit square
    // (and its own overflow:hidden clips the rest), so the market/组件配置 stage
    // shows the tile the rail actually seats instead of whatever height the
    // content asks for — measured 2026-09-20: the credits card rendered 200×250
    // in the market and read as a non-square rounded rectangle.
    //
    // A CHART card is pinned even in the RAIL (`pinnedByChart`): the slot the rail
    // seats it in is already exactly `unit` tall, so a card that let its content
    // size it grew OUT of that slot — measured 2026-09-29, the Command Code 额度
    // card boxed 172.8px in a 160px slot (and the tile-fits guard drew its red
    // outline). Pinned, the card is exactly the tile and its elastic body gets the
    // leftover height to draw in.
    //
    // `border-box` so `height: unit` means the TILE, padding included: with
    // `content-box` the box would be `unit + 2 * padding` and the pin would add
    // 26px instead of removing the overflow.
    style: { position: 'relative', boxSizing: 'border-box', width: `${boxW}px`, minHeight: `${unit}px`, height: pinBox || pinnedByChart || stretchChart ? `${unit}px` : undefined, borderRadius: `${radius}px`, padding: `${innerPad}px` },
    title: out.cardHint ?? out.cycle?.hint,
    onClick: cyclable ? () => { pressDown(); if (onCycle) onCycle(out) } : undefined,
    onPointerDown: cyclable ? pressDown : undefined,
  },
    corner,
    // The HEAD keeps its own height, always: the card is a fixed box, and without
    // this the flex algorithm solved an over-tall card by SHRINKING the head's tail
    // instead of the body — measured 2026-09-29 on the 额度 card, whose `AllUser`
    // caption was squeezed from 15px to 6.3px (clipped) while the chart below it
    // still overflowed by 10px and covered it. The body is the only part that
    // absorbs a shortfall (it measures itself for exactly that).
    //
    // A card with NO head (titleRowEmpty and nothing else in it) renders no head box
    // at all: a zero-height `flex: none` row would still be a node in the flex column
    // and it is the strip this change exists to remove (docs/design/CARD-TITLE-STANDARD.md).
    head.length === 0
      ? null
      : React.createElement('div', { key: 'head', style: { flex: 'none', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 0 } }, head),
    React.createElement('div', { key: 'foot', style: footStyle }, body),
    out.actions ? ActionsBlock({ actions: out.actions, onAction, scale }) : null,
  )
}
