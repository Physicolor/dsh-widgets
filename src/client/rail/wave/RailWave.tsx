/**
 * dsh-widgets — the rail magnification wave.
 *
 * RailWave owns hit testing, scrolling and the two layers. useWaveMotion
 * updates transforms from the latest pointer sample without rendering the
 * React tree for each mouse event.
 *
 * Motion model: ONE spring drives every slot — `displayed = 1 + (target - 1) * p`
 * where `target` is the pointer-live scale array and `p` the spring progress. Both
 * are continuous, so entering, following and leaving are one uninterrupted curve.
 */

import * as React from 'react'
import { createPortal } from 'react-dom'
import { useWaveMotion } from './use-wave-motion'
import { createSummaryMotion } from './summary-motion'
import type { WidgetRenderOut, WidgetSize } from '../../lib/contract/types'
import { ANCHOR_FOLLOW, RAIL_ROW_SEAT, type WavePlace } from '../geometry'
import { settingsGearIcon } from '../../render/icons'
import { t } from '../../i18n'

/* The overlay retains the 2026-09-20 transform hints. On a cold GPU
 * profile layer promotion alone still left a first-raster stall. The
 * continuous mode prepares one mounted tile per idle period. See
 * docs/FIX-2026-12-26-motion.md for the controls and measurements. */

/**
 * Right inset shared by the rail and its magnify overlay (must stay identical).
 *
 * The anchor form carries a FALLBACK on purpose: while the drawer wrapper plays
 * its enter/leave slide it has a `transform`, which makes that wrapper the
 * containing block of the fixed rail —and an anchor outside the containing
 * block chain is not acceptable, so `anchor()` silently falls back (measured:
 * without a fallback the property turns into `auto` and the rail paints at the
 * wrapper's LEFT edge for the whole 0.3s slide, i.e. "components flash over the
 * left sidebar on every refresh"). With the fallback the rail glides in from
 * the right edge like the rest of the drawer, then snaps onto the anchor once
 * the transform is gone.
 */
/** Every rail-owned fixed layer reads this one variable (default set in the CSS). */
const RAIL_RIGHT_VAR = 'var(--dsx-rail-right)'
// Deck and body-level magnifier share a live origin below the summary.
const RAIL_TOP = ANCHOR_FOLLOW
  ? 'max(var(--dsx-rail-top, 0px), calc(anchor(--dsx-summary bottom, -10px) + 10px))'
  : 'max(var(--dsx-rail-top, 0px), var(--dsx-summary-bottom, 0px))'

/**
 * The class that hides a card the rail's viewport would cut in half
 * (prefs.wholeCards — see `syncWholeCards` in the component). Declared here
 * because BOTH decks use it: the resting one through a DOM write, the magnify
 * overlay through its render — and the deck's fold, which drops a card the moment
 * this class lands on it (`rail-view`'s prune effect, so the fold stops writing
 * transforms to a card nobody can see). Exported for that third reader.
 */
export const SLOT_CUT_CLASS = 'dsx-slot-cut'

/**
 * The surfaces this plugin PAINTS the rail with, for the paint-ownership test in
 * `onCard`.
 *
 * The hover oracle is arithmetic (it maps the pointer into the rail's content box
 * and tests the tile boxes), so it answers "would a tile be here" and not "is a
 * tile the thing under the pointer". Anything painted over the rail by someone
 * else — a shell overlay, a modal, the official right panel on its way in — is
 * invisible to it, which is how a covered rail stayed hoverable (see the owner's
 * report in the `onScreen` note). `document.elementFromPoint` is the DOM's own
 * answer to that second question, and it already excludes what the user cannot
 * touch (`pointer-events: none`, `visibility: hidden`), so a yielded or retired
 * rail simply drops out of the chain.
 *
 * Deliberately NOT in the list: `.dsx-stats-addpanel`. The settings drawer is
 * portaled to <body> at z-index 30 and overlaps the rail's column while it is
 * open, so pointing at the drawer must release the wave instead of keeping it
 * armed behind the panel.
 */
const OWN_PAINT = '.dsx-stats-rail, .dsx-magnify-layer'

/* ── The wave's morph is a SPRING, computed per frame (see RailWave) ──
 *
 * It used to be a CSS transition on the overlay slots, in two phases: a 200ms
 * `settle` tween, then an untweened `follow`. That structure could not survive a
 * MOVING target, and the two failures below are why it is gone:
 *
 *  1. Writing a new focus on every pointer frame RETARGETS a CSS transition, so it
 *     restarts from the current value each time and never gets past the slow start
 *     of the ease curve. Measured frame by frame (scripts/diag-morph-frames.cjs,
 *     real GPU): walking the pointer onto a card gave 0.02–1.1 scale/s while a
 *     single jump gave 3.5 — the enter animated at whatever speed the mouse was
 *     moved at.
 *  2. Freezing the target instead (so the tween could finish) fixed the curve but
 *     left the geometry stale while the pointer kept moving, so the moment the
 *     freeze ended the card SNAPPED to the live position — the reported "wrong
 *     position as soon as I move over the widgets".
 *
 * So the progress is now an explicit factor written every frame:
 *
 *     displayed[i] = 1 + (target[i] − 1) · p
 *
 * `target` is the live pointer geometry (always current, never a reason to restart
 * anything) and `p` is `WAVE_SPRING`'s value between rest (`0`) and engaged (`1`).
 * Both are continuous, so their product is, and enter/follow/leave become one
 * uninterrupted motion on one curve in both directions.
 */
/**
 * The card SIZE/COLUMN spring, as a CSS transition value.
 *
 * Size moves in CARD_SIZE_STEP tiers and the column count in discrete steps, so
 * each hop is animated as one small rebound. The SAME curve is applied to the
 * rail's own width and to the transcript's inset while a width handle is held:
 * a tier/column change must move the container, the cards and the conversation
 * inset on ONE curve, or the cards glide inside a box that has already jumped
 * (the official layout README lists that co-motion as an island-level invariant,
 * and its absence is what read as "the component area changes abruptly, with no
 * smooth animation").
 */
const SLOT_SPRING = '0.26s cubic-bezier(0.34, 1.36, 0.52, 1)'

/**
 * Row-detent wheel scrolling (see RailWave's wheel effect): how many pixels of a
 * PIXEL-mode wheel delta step one ROW, how long a pause ends a gesture, and the
 * tolerance used when asking whether the pointer is still on the surface. LINE and
 * PAGE mode events are discrete and are each worth exactly one step (see the
 * normalisation in the handler).
 */
const WHEEL_STEP_PX = 90
const WHEEL_GESTURE_GAP_MS = 280

/**
 * How long the pointer may sit off a tile before the wave is released. One frame of
 * grace: enough to cross the gap between two magnified tiles (they float ~12px apart)
 * without the wave blinking, short enough that a genuine leave reads as instant.
 */
const POINTER_LEAVE_MS = 60

/**
 * Duration of one wheel detent (a full row), and the rail content's top inset —
 * the one number the deck, the magnify overlay, the scroll tail and the detents
 * must all agree on (see the rowTops / tailH notes in RailWave).
 */
const RAIL_SCROLL_MS = 240
/**
 * The inset the rail AUTHORS (`padding: '4px …'` in the rail element below).
 *
 * It is a fallback, not the truth: the rail's `padding-top` is not ours alone, and
 * every geometric test in this file needs the inset the rail actually HAS. Read it
 * with `readTopInset`, never from this constant (see the note there).
 */
export const RAIL_TOP_INSET = 4

/**
 * ── THE RAIL'S TOP CONTENT INSET IS MEASURED, NOT ASSUMED ──
 *
 * The deck does not necessarily start 4px below the rail's box. A co-tenant may push
 * the widgets down inside the rail to seat its own band above them, and it must do so
 * with `!important`, because the rail's padding is an inline style:
 *
 *   dsh-pinned-summary: `html[data-dsh-pinned-summary="rail"] .dsx-stats-rail {
 *     padding-top: calc(var(--dps-rail-pad, 4px) + var(--dsh-pinned-summary-push, 0px))
 *       !important; }`
 *
 * Measured on the owner's GUI (2026-10-08): `padding-top: 135px` = its own 4px plus a
 * 131px push. BOTH halves of the pointer→deck mapping subtracted the CONSTANT, so every
 * pointer position resolved exactly one row away (a 140px pitch): the hit oracle armed on
 * the tile BELOW the pointer and the peak was centred on it too, which is why the wave
 * magnified the wrong card — verified card by card: hovered #0 → focused #3, #1 → #4, …
 * — and wherever the shifted point fell into an inter-card gap the wave released a hover
 * that had just engaged, the owner's 「组件区域偶发：鼠标悬浮后组件进入悬浮态又立刻停止」
 * (2026-10-08).
 *
 * ── THE WHOLE-CARD BAND READS THAT MEASURED INSET TOO (owner, 2026-10-14) ──
 *
 * The band (`bandOf` / `syncWholeCards` / `overlayBand`) was deliberately LEFT on the
 * authored 4px while the oracle was corrected, because correcting it alone hid the deck's
 * last card for good: the wheel's cap (`lastRow` in rail-view) was built from the same 4px,
 * so it concluded "no scrolling needed" and the card could never be scrolled back into view
 * (measured 2026-10-08 on the owner's GUI: `padding-top: 135px`, `maxScroll: 147`, wheel
 * 0 → 0). The price was the mirror-image defect the owner hit once the pushed rail was full
 * of cards: the band sat `push` px BELOW the rail's real floor, so a card cut by the bottom
 * edge — up to a whole row's worth of it — was judged whole and PAINTED half off screen.
 *
 * `topInset` (the measured padding-top, handed down by rail-view) now feeds all three bands
 * AND the cap's `lastRow`, so paint, hit test and reachability agree by construction: a card
 * the band calls cut is exactly one the wheel can still scroll to.
 *
 * The inset the ORACLE and the PEAK use is therefore read off the rail. `padding-top` is
 * the LAYOUT value (unscaled, in the same frame as `rail.getBoundingClientRect()` and
 * `rail.clientWidth`, which this oracle already mixes), and it costs nothing extra on the
 * hot path: `onCard` has already forced layout with its own `getBoundingClientRect` before
 * this is read. A missing or unparseable value (a detached rail) falls back to the authored
 * inset. 4px — the unpushed case — still resolves to 4px, so this is a no-op without a
 * co-tenant's push.
 */
const readTopInset = (rail: HTMLDivElement): number => {
  const v = Number.parseFloat(getComputedStyle(rail).paddingTop)
  return Number.isFinite(v) ? v : RAIL_TOP_INSET
}

/**
 * Everything the pointer oracle needs from the rail, read in ONE pass.
 *
 * ── WHY THIS EXISTS (2026-10-18) ──
 * `moveRailFocus` and the `onCard` it calls each measured the rail on their own:
 * `getBoundingClientRect()` twice, `getComputedStyle().paddingTop` twice (both
 * forced style+layout reads, because the same frame has already written slot
 * transforms) plus `scrollTop`/`clientHeight`. With the window `mousemove`
 * listener AND both React `onMouseMove` handlers mounted, one pointer move ran
 * that whole chain three times — instrumented on the owner's GUI, 15.4 s of
 * hovering made ~12 layout reads per move and the Long Animation Frame observer
 * attributed every long frame to `forcedStyleAndLayoutDuration` (1.2 s of forced
 * layout over 39 long frames, p95 93 ms) — the reported 「鼠标指针悬浮过程和动画
 * 效果均卡顿」.
 *
 * Measuring once per pointer event and handing the record down collapses that to
 * a single pair of reads per move. It is the SAME numbers (`left`/`top` from the
 * one rect, `clientWidth` rather than the rect's width — the oracle has always
 * used the scrollbar-excluding `clientWidth`), so every hit test resolves exactly
 * as before.
 */
interface RailMeasure {
  left: number
  top: number
  clientWidth: number
  clientHeight: number
  scrollTop: number
  inset: number
}

const measureRail = (rail: HTMLDivElement, moving: boolean): RailMeasure => {
  const box = rail.getBoundingClientRect()
  const inset = readTopInset(rail)
  const scrollTop = rail.scrollTop
  // During the summary glide the viewport has its final position already.
  // Hit-test the moving track, including the current wheel detent.
  const deck = moving && rail.firstElementChild
  const top = deck ? deck.getBoundingClientRect().top + scrollTop - inset : box.top
  return {
    left: box.left,
    top,
    clientWidth: rail.clientWidth,
    clientHeight: rail.clientHeight,
    scrollTop,
    inset,
  }
}

/** Honour the OS "reduce motion" preference for the scroll animation too. */
const REDUCE_MOTION = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The prebuilt deck and card bodies retain their React identity while
 * useWaveMotion updates the slot transforms. Scaling from the top right
 * keeps the right edge aligned with the resting rail.
 */
interface RailWaveProps {
  /** Prebuilt resting deck (identity-stable between pointer frames). */
  deck: React.ReactNode
  /**
   * Card bodies for the OVERLAY, built by the parent at the resting unit with the
   * real interaction handlers (action / cycle / resize). Same length and order as
   * `items`; identity is stable across hover frames (the parent does not re-render
   * on pointer moves), which is what keeps a follow frame down to slot styles.
   */
  cardBodies: ReadonlyArray<React.ReactNode>
  /** The rail element, used as the coordinate reference for overlay pointer events. */
  railElRef: { current: HTMLDivElement | null }
  /** Toggle the add panel (the overlay mirrors the deck's add button). */
  onAddClick: () => void
  items: ReadonlyArray<{ key: string; size: WidgetSize; baseW: number; out: WidgetRenderOut; w: { id: string } }>
  side: number
  pad: number
  railW: number
  stackHeight: number
  /**
   * Number of card rows the deck seats (see `rows` in the parent). The scroll
   * geometry needs it —the detents ARE the rows.
   */
  rows: number
  /**
   * Scroll geometry, owned by the PARENT because it decides the deck's rendered
   * height (the parent builds the deck element) and the overlay must mirror it
   * exactly so the two decks stay pixel-identical at rest:
   *
   *   deckH = max(rows · pitch, stackHeight) + paneH
   *
   * where `paneH` is the rail's measured clientHeight — the reservation that
   * makes the LAST row reachable (see the parent's note).
   */
  deckH: number
  /**
   * The rail's measured viewport height (clientHeight). RailWave needs it to size the
   * scroll TAIL: the tail turns `deckH` into the rail's scrollable content, and the
   * content must exceed the deck by exactly one detent-range — enough for the last row
   * to top out, and not a pixel more (see the tail element's note).
   */
  paneH: number
  /**
   * The rail's live top content inset (`padding-top`, px): 4 authored, more when a co-tenant
   * seats its band above the deck (see `readTopInset`). ALL whole-card bands and the scroll
   * cap are built on it, and rail-view re-measures it whenever the rail's style attribute
   * changes — a co-tenant tween writes the push there, and nothing else would notice, because
   * `padding-top` moves the content without changing the rail's clientHeight.
   */
  topInset: number
  /**
   * Highest row that may top out (see the parent's scroll-geometry note): the last row
   * whose CARDS still reach into the viewport. The wheel stops there instead of
   * scrolling the deck past its own content into blank space.
   */
  lastRow: number
  addRadius: number
  /** true = the peak follows the pointer every frame; false = quantized wave. */
  active: boolean
  placeCards: (sc: number[]) => WavePlace[]
  layoutAt: (x: number, y: number, progress: number, out?: WavePlace[]) => WavePlace[]
  scaleFor: (x: number, y: number) => number[]
  nearest: (v: number, pts: number[]) => number
  stepScale: (d: number) => number
  xPts: number[]
  yPts: number[]
  addSlotFor: (layout: WavePlace[]) => { top: number; right: number }
  /**
   * Resting deck layout (content coordinates), the same array the static deck
   * renders from. The wave hit-tests the pointer against THIS when no overlay is
   * painted, and against its own live `placeCards` layout once one is —testing
   * the resting geometry while the magnified deck is the painted and interactive
   * surface is what let the wave stay armed after the pointer had left a
   * magnified card sideways (see `onCard` in RailWave).
   */
  restLayout: ReadonlyArray<WavePlace>
  /** Resting add-button slot (content coordinates). */
  restAdd: { top: number; right: number }
  /** The rail is mounted on a live session (state is dropped when it is not). */
  live: boolean
  /**
   * ── IS ANY OF THE RAIL ACTUALLY ON SCREEN? ──
   *
   * False while the drawer is RETIRED (closed but kept mounted — see rail-view.tsx), has no
   * room to draw, or is COVERED by the official right panel. It MUST gate the hover path,
   * because this file's "is the pointer on a tile" oracle is ARITHMETIC, not hit-testing: it
   * reads the tile boxes, and a retired drawer still has them (`visibility: hidden` keeps
   * layout). Without this gate, moving the pointer over the collapsed rail's band resolves a
   * tile nobody can see and lights the rail up over an empty patch of the conversation — the
   * owner's report on 2026-10-03: 「收起组件区域后，鼠标指针悬浮到右侧区域会异常激活组件区域悬浮状态」.
   *
   * A prop, not a DOM read: the window-level `mousemove` listener below is mounted ONCE and
   * reads refs, and the drawer's own attributes belong to the parent's state.
   */
  onScreen: boolean
  /**
   * Is the official right panel sitting ON TOP of the rail? (rail/geometry.ts `RailSpace.swallowed`.)
   *
   * Kept SEPARATE from `onScreen` because the two are different facts. `onScreen` is about the
   * drawer itself (closed / no room); `covered` means the drawer is open and laid out, but the
   * shell's right column owns the space — geometry.ts resolves exactly that: the rail is pinned
   * `right: 0px` and shifted by `shiftX` so the panel covers it COMPLETELY. The rail is then not
   * the surface under the pointer anywhere, so no pointer position may arm or keep armed the
   * wave. This is what the arithmetic oracle cannot see on its own: the tile boxes are all still
   * there, under the panel — the owner's report on 2026-10-03: 「右侧打开右侧边栏时也会激活悬浮显示」.
   *
   * The magnify layer is PORTALED to <body> (so the drawer's own `[data-yielded]` pointer-events
   * rule cannot reach it) and carries z-index 26, which out-stacks the panel's un-z-indexed
   * column: once armed, its cards paint OVER the sidebar. Gating on this prop is therefore what
   * stops the overlay from being drawn on top of the panel in the first place.
   */
  covered: boolean
  /** Rightward shift (px) so a narrower panel still covers the rail completely. */
  shiftX: number
  /**
   * Resolved column count of the static deck. The wave only uses it to restart
   * the "pop" spring when the deck changes shape (2 ⇄3 ⇄4 columns) while the
   * user drags the conversation width.
   */
  columns: number
  /**
   * Draw WHOLE cards only (prefs.wholeCards): a card the rail's viewport would
   * cut in half — at the bottom of the visible band, since the row-snap scroll
   * already guarantees the TOP row tops out exactly — is not painted and not
   * hit-testable. See `partialAt` for why this is a per-card hide rather than a
   * clip of the band.
   */
  wholeCards: boolean
}

export function RailWave(props: RailWaveProps): React.ReactElement {
  const { deck, cardBodies, railElRef, onAddClick, items, side, pad, railW, deckH, paneH, topInset, lastRow, addRadius, restLayout, restAdd, live, onScreen, covered, shiftX, columns, wholeCards } = props
  /**
   * The rail's scroll content = the deck + the TAIL (see the tail element's note).
   *
   * The tail sizes the browser's own scroll range to the LAST detent the wheel may
   * reach, so a trackpad flick cannot fly past it into blank space. `deckH` is the
   * deck's own box (the deepest card or the settings tile, plus the bottom pad);
   * the max() keeps the content at least as tall as that box, and the detent term
   * makes the cap reachable — the two differ by only the deck's bottom pad.
   */
  const scrollPitch = Math.max(1, side + pad)
  /**
   * `lastRow` is the SMALLEST detent that shows the deepest component (the parent
   * computes it — see the note there), not the last row that reaches into the
   * viewport. So the content is sized for THAT detent and no taller: at the old
   * `contentBottom + paneH` the range ran hundreds of px past the cap, and the
   * wheel handler's clamp never sees a flick (the browser's own range is what a
   * flick obeys).
   */
  const scrollContentH = Math.max(deckH, RAIL_ROW_SEAT + lastRow * scrollPitch + paneH)
  const tailH = Math.max(0, scrollContentH - deckH)
  /**
   * Highest row that may top out, from the parent: the last row whose CARDS still
   * reach into the viewport. Beyond it the wheel has nothing left to reveal — the
   * reported "keep scrolling and it is just blank" — so both the handler and the row
   * guard stop there. Kept in a ref because the wheel effect reads it at event time.
   */
  const lastRowRef = React.useRef(lastRow)
  lastRowRef.current = lastRow
  const wave = useWaveMotion(props, REDUCE_MOTION)
  const { layerRef: magnifyLayerRef, state: motion, deckRef: deckWrapRef } = wave
  const surfaceRef = React.useRef<HTMLDivElement | null>(null)
  const setSurfaceHover = (over: boolean) => {
    surfaceRef.current?.classList.toggle('dsx-surface-hover', over && onScreen && !covered)
  }
  // Rail content scroll offset (px), synced to the fixed magnify overlay so it
  // tracks the scrolled deck instead of sitting at the rail's viewport top.
  const [railScrollTop, setRailScrollTop] = React.useState(0)
  // Last pointer position in rail-content coordinates, kept so a rail scroll
  // (which moves cards but not the mouse) re-targets the peak correctly.
  const lastClientXYRef = React.useRef<{ x: number; y: number } | null>(null)
  /**
   * The rail element, resolved from the ref with a DOM fallback.
   *
   * The fallback is cheap and makes every wheel/hit-test path immune to a ref
   * that has not been written yet (first paint after the drawer mounts): the
   * surface element is the rail's parent and contains exactly one rail.
   */
  const railElement = (): HTMLDivElement | null => {
    const el = railElRef.current
    if (el !== null && el.isConnected) return el
    const surface = surfaceRef.current
    const found = surface === null ? null : surface.querySelector<HTMLDivElement>('.dsx-stats-rail')
    if (found !== null) railElRef.current = found
    return found
  }
  /**
   * ── THE RAIL MEASUREMENT, KEPT BETWEEN POINTER EVENTS ──
   *
   * `measureRail` is a FORCED style+layout read: the frame has usually already
   * written slot transforms, so every call after a write pays a synchronous
   * re-layout. It used to run on EVERY pointer move — twice per move before the
   * 2026-10-18 consolidation — whether or not the pointer was anywhere near the
   * rail. Measured 2026-10-20 (`scripts/probe-emit-cost.cjs`): 2 rail-owned
   * layout reads per move across the transcript, i.e. ~250/s on a 125 Hz mouse.
   *
   * The rail's box only moves when something TELLS it to, and every one of those
   * signals is reachable from this component: its own scroll, a window resize, a
   * transition on the rail/drawer (the drawer slide, the swallow, the co-tenant's
   * padding push), a style/class flip on the rail, a ResizeObserver report, or a
   * prop that re-seats the deck. `forgetRailMeasure` runs on each of them; a
   * pointer move then costs arithmetic instead of layout.
   *
   * It is only READ where a fresh box could not change the answer: the peak and
   * the paint test within one event (they always shared one record), and the
   * idle-region rejection below. Nothing writes a decision from it while the
   * geometry is in flight — a transition re-arms measurement for its whole run.
   */
  const summaryRef = React.useRef<ReturnType<typeof createSummaryMotion> | null>(null)
  const railMeasureRef = React.useRef<RailMeasure | null>(null)
  const railMeasure = (rail: HTMLDivElement): RailMeasure => {
    const cached = railMeasureRef.current
    if (cached !== null) return cached
    const next = measureRail(rail, !!summaryRef.current?.moving())
    railMeasureRef.current = next
    return next
  }
  /**
   * Is the pointer on a card (or the add tile) right now? —the wave's
   * arm/disarm oracle, and the ONLY question that decides whether a pointer
   * position counts as "on the widgets".
   *
   * It must test the geometry the user actually SEES and TOUCHES: once the morph
   * is live that is the overlay deck (magnified, pushed around), while the resting
   * deck is `visibility: hidden`. Testing the resting rects reported a card up to
   * 60px away from the painted one —which, combined with the layer's inflated
   * padding box in `nearSurface`, is exactly why the leftmost card stayed
   * magnified after the pointer had gone back over the transcript.
   *
   * The conversion is arithmetic (content coordinates −client): `placeCards`
   * yields `{top, right}` in rail-content space, so the only live quantities are
   * the rail's own box and its scrollTop. Cards of a row are right-anchored, hence
   * `contentW –right –w —contentW –right`. Defined after the wave geometry
   * because it reads the LIVE layout (see `onCard` below).
   *
   * The tolerance-free twin of this test (`hitLayout`) that used to sit here had
   * NO caller and is deleted (2026-10-01): the whole-card rule below has to live
   * in exactly one oracle, and a dead second copy is precisely where it would get
   * forgotten.
   */
  /**
   * How far outside its own box a tile still counts as hovered.
   *
   * Cards are separated by `pad` (24px at the default tier), so this covers the
   * inter-card gap WITHOUT swallowing the rail's blank areas: the reported failure was
   * "hovering in the gap / above the first row / right of the last card keeps the wave
   * alive", which is what a whole-rail hit zone produces. With this tolerance a card
   * owns its box plus 7px — and after magnification neighbours float ~12px apart, so
   * crossing a gap never blinks the wave off.
   */
  const TILE_TOLERANCE = 7
  /**
   * Is the pointer really over OUR paint?
   *
   * The arithmetic below answers "would a tile be here". This answers the other half of the
   * question the user is asking — "is that tile what I am pointing at" — which arithmetic
   * cannot: the tile boxes stay where they are when somebody else paints over the rail (the
   * official right panel, a shell overlay, a modal). `elementFromPoint` is the DOM's own
   * answer, and it already skips whatever the user cannot touch (`pointer-events: none`,
   * `visibility: hidden`), so a yielded or retired rail drops out of it by itself.
   *
   * `null` means "outside the viewport / nothing there": treated as ours so the guard can
   * never invent a refusal it cannot justify.
   */
  const ownsPoint = (clientX: number, clientY: number): boolean => {
    const hit = document.elementFromPoint(clientX, clientY)
    if (hit === null) return true
    return hit.closest(OWN_PAINT) !== null
  }
  /**
   * Tighter variant of `hitLayout`: tests `TILE_TOLERANCE` around the PAINTED tiles
   * instead of the bare boxes. This is the oracle for "is the pointer still on the
   * widgets" once the wave is armed.
   */
  const onCard = (clientX: number, clientY: number, measured?: RailMeasure): boolean => {
    // Nothing of the rail is on screen (retired / no room): every box below is a leftover.
    // This is also what makes the ARMED release path correct — `nearSurface` is `onCard`, so a
    // drawer retired while the wave was live releases it on the next pointer move.
    if (!onScreenRef.current) return false
    // The rail is open and laid out but the official right panel owns the space (and covers it
    // completely — see the `covered` prop). Same leftover-boxes situation, same answer.
    if (coveredRef.current) return false
    const rail = railElement()
    if (rail === null) return false
    // The overlay is the painted surface while the wave is visible:  at rest it is
    // fully transparent and the static deck is what the user sees and touches.
    const layout = motion.current.visible ? motion.current.layout : restLayout
    const add = motion.current.visible ? motion.current.add : restAdd
    // ONE measurement per pointer event when the caller has one (see `measureRail`).
    const m = measured ?? railMeasure(rail)
    const contentW = m.clientWidth - 2 * pad
    const cx = clientX - m.left - pad
    const cy = clientY - m.top - m.inset + m.scrollTop
    const t = TILE_TOLERANCE
    // A card the viewport cuts is not drawn (see `syncWholeCards`), so it must not
    // be hoverable either: its area is empty band, and treating it as a tile would
    // arm the wave — and hold it armed — over a card nobody can see. Tested at the
    // RESTING seat, the geometry the rule is defined on; a magnified card is
    // allowed to reach past the band, that is the wave itself. The band is the SAME
    // measured one `syncWholeCards` paints from (`inset`, read above), so a card the
    // rule hides is a card the oracle refuses to arm on — and vice versa.
    const band = wholeCards ? { lo: m.scrollTop - m.inset, hi: m.scrollTop - m.inset + m.clientHeight } : null
    for (let i = 0; i < layout.length; i++) {
      const c = layout[i]
      const rest = restLayout[i]
      if (band !== null && rest !== undefined && cutBy(band, rest)) continue
      const left = contentW - c.right - c.w
      const right = contentW - c.right
      // Geometric hit only means "a tile would occupy this point". The paint test is what
      // makes it real, and it runs LAST so the common path — the pointer over the
      // conversation, no tile anywhere near — never pays for a hit test.
      if (cx >= left - t && cx <= right + t && cy >= c.top - t && cy <= c.top + c.h + t) return ownsPoint(clientX, clientY)
    }
    if (add !== null && !(band !== null && cutBy(band, { top: restAdd.top, h: side }))) {
      const size = motion.current.visible ? side * motion.current.addScale : side
      const left = contentW - add.right - size
      const right = contentW - add.right
      if (cx >= left - t && cx <= right + t && cy >= add.top - t && cy <= add.top + size + t) return ownsPoint(clientX, clientY)
    }
    return false
  }
  const moveRailFocus = (clientX: number, clientY: number, el: HTMLDivElement): void => {
    lastClientXYRef.current = { x: clientX, y: clientY }
    // ── A RETIRED RAIL IS NOT HOVERABLE ──
    // The pointer position is remembered above (the scroll re-target reads it), but no focus is
    // resolved and any that was live is dropped: without this the geometric oracle in `onCard`
    // finds a tile in the collapsed drawer's leftover boxes and the rail lights up over the
    // conversation. See the `onScreen` prop.
    if (!live || !onScreenRef.current || coveredRef.current) {
      if (motion.current.armed) wave.release()
      return
    }
    // ONE measurement for the whole pointer event: the peak's coordinate frame and
    // the `onCard` oracle below read the SAME record (see `measureRail`).
    const m = railMeasure(el)
    // ── THE IDLE WAVE IS NOT ARMED BY A POINTER THAT IS NOWHERE NEAR THE RAIL ──
    // To arm, the pointer has to be over a resting tile, and every resting tile
    // lives inside the rail's box (the magnified overhang only exists while the
    // wave is already live). So a pointer outside the box + `TILE_TOLERANCE` can
    // only ever answer "no card" — and answering it with arithmetic instead of
    // the per-card oracle is what keeps an idle rail off the pointer path.
    // Deliberately NOT applied while armed, while a focus is live, or while the
    // spring is still returning: in those states the painted tiles are the MAGNIFIED
    // ones, which can reach past this box (the overlay's left overhang).
    if (!motion.current.armed && !motion.current.visible
      && (clientX < m.left - TILE_TOLERANCE - 1 || clientX > m.left + m.clientWidth + TILE_TOLERANCE + 1
        || clientY < m.top - TILE_TOLERANCE - 1 || clientY > m.top + m.clientHeight + TILE_TOLERANCE + 1)) {
      return
    }
    // Only arming needs hit-testing. Once armed, crossing a gap must keep
    // following. Leave/occlusion and the idle timer revalidate the position.
    if (!motion.current.armed && !onCard(clientX, clientY, m)) return
    wave.aim(clientX - m.left - pad, clientY - m.top - m.inset + m.scrollTop - RAIL_ROW_SEAT)
  }
  // Re-target the peak when the rail scrolls without the pointer moving.
  const railScrollSync = (el: HTMLDivElement): void => {
    if (lastClientXYRef.current === null) return
    moveRailFocus(lastClientXYRef.current.x, lastClientXYRef.current.y, el)
  }
  /**
   * The freshest `moveRailFocus`, for the once-mounted window listener.
   *
   * That listener cannot close over it directly: its effect has `[]` on purpose
   * (see below), so the closure it captured was built on the FIRST render — with
   * the rail's initial `pad`/`side`/`railW` — and would arm the wave against a
   * layout the window no longer has. Writing the ref during render is the same
   * pattern `lastRowRef` uses.
   */
  const moveFocusRef = React.useRef(moveRailFocus)
  moveFocusRef.current = moveRailFocus
  /**
   * The freshest `onScreen`, for the same once-mounted window listener, and for `onCard` (which
   * is called from the pointer-leave timer and from the scroll re-target, not only from a render).
   */
  const onScreenRef = React.useRef(onScreen)
  onScreenRef.current = onScreen
  /** The freshest `covered`, for the same three callers. */
  const coveredRef = React.useRef(covered)
  coveredRef.current = covered
  /**
   * Drop the wave outright — focus, arming, surface hover and the morph spring.
   *
   * Every "the rail is not the surface under the pointer any more" transition goes through
   * here, including the two that NO pointer event reports: the drawer retiring under a
   * stationary pointer, and the official right panel opening over it (the owner's report of
   * 2026-10-03). In both, the pointer never moves, so no `mousemove` ever reaches the oracle
   * and the armed state would simply stay lit — and because the magnify layer is portaled to
   * <body> at z-index 26, a lit wave paints its cards OVER the panel that just opened.
   */
  const standDown = (): void => {
    wave.reset()
    setSurfaceHover(false)
  }
  const standDownRef = React.useRef(standDown)
  standDownRef.current = standDown
  React.useEffect(() => {
    // The rail must be open AND on screen AND not covered for the wave to exist at all.
    if (live && onScreen && !covered) return
    standDownRef.current()
  }, [live, onScreen, covered])
  // Summary growth can replace the card under a stationary pointer. Re-aim
  // only an existing wave, or release it if the pointer is now on the panel.
  // Never arm on a layout event alone.
  const revalidate = (): void => {
    if (!motion.current.armed) return
    const p = lastClientXYRef.current
    if (p === null) return
    const rail = railElement()
    if (!rail || !onCard(p.x, p.y)) {
      wave.release()
      return
    }
    moveRailFocus(p.x, p.y, rail)
  }
  const revalidateRef = React.useRef(revalidate)
  revalidateRef.current = revalidate
  // Invalidate before checking, including when only the content inset moves.
  React.useEffect(() => {
    railMeasureRef.current = null
    revalidateRef.current()
  }, [onScreen, covered, side, pad, columns, railW, shiftX, topInset])
  /**
   * A transition is the one layout change that moves the rail box WITHOUT a React render:
   * the swallow/anchor slide animates `.dsx-stats-rail` via `right`/`transform` (see
   * rail.module.css), so no prop changes while it runs and the deps effect above never
   * fires. The tiles genuinely travel under a stationary pointer for its whole duration, so
   * the release has to be hooked to the transition, not polled — a per-frame
   * `getBoundingClientRect` in the middle of the spring's writes is exactly what the
   * transform-based slot style exists to avoid.
   */
  React.useEffect(() => {
    const onLayout = (): void => {
      // The rail's box moved under a stationary pointer: the cached record is void
      // (see `railMeasure`), and the armed wave must answer for the NEW geometry.
      railMeasureRef.current = null
      revalidateRef.current()
    }
    const onTransition = (e: TransitionEvent): void => {
      const el = e.target
      if (!(el instanceof Element)) return
      // Descendant glow transitions have no bearing on the rail's box.
      if (el.matches('.dsx-stats-rail, .dsx-stats-drawer, .dsx-stats-drawer-zoom')) onLayout()
    }
    window.addEventListener('resize', onLayout, { passive: true })
    window.addEventListener('transitionrun', onTransition, true)
    window.addEventListener('transitionend', onTransition, true)
    window.addEventListener('transitioncancel', onTransition, true)
    return () => {
      window.removeEventListener('resize', onLayout)
      window.removeEventListener('transitionrun', onTransition, true)
      window.removeEventListener('transitionend', onTransition, true)
      window.removeEventListener('transitioncancel', onTransition, true)
    }
  }, [])
  /**
   * The rail's own box can also change with no event of its own: the shell swaps the
   * header, the right column opens, a stylesheet flips. A ResizeObserver on the rail
   * plus a MutationObserver on its style/class covers both without polling.
   */
  React.useEffect(() => {
    const rail = railElement()
    if (rail === null) return
    const forget = (): void => { railMeasureRef.current = null }
    const motion = createSummaryMotion(rail, () => magnifyLayerRef.current,
      () => onScreenRef.current && !coveredRef.current, forget, () => revalidateRef.current())
    summaryRef.current = motion
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        forget()
        if (!motion.resize()) revalidateRef.current()
      })
      ro.observe(rail)
    }
    let mo: MutationObserver | null = null
    if (typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(forget)
      mo.observe(rail, { attributes: true, attributeFilter: ['style', 'class'] })
    }
    return () => {
      summaryRef.current = null
      motion.dispose()
      if (ro !== null) ro.disconnect()
      if (mo !== null) mo.disconnect()
    }
  }, [])
  // Keep the rail's scroll ROW-ALIGNED across a layout change (a card-size tier
  // or a column step): the detents are `row · (side + gap)`, so after the pitch
  // moves the current offset must be pulled onto the new grid —otherwise the
  // top row would be left half-cut, which is exactly what the detents exist to
  // prevent.
  React.useEffect(() => {
    const rail = railElement()
    if (rail === null) return
    const pitch = Math.max(1, side + pad)
    const max = Math.max(0, rail.scrollHeight - rail.clientHeight)
    const top = Math.min(max, Math.round(rail.scrollTop / pitch) * pitch)
    if (Math.abs(top - rail.scrollTop) <= 0.5) return
    if (typeof rail.scrollTo === 'function') rail.scrollTo({ top, behavior: 'auto' })
    else rail.scrollTop = top
  }, [side, pad, columns])
  // The scroll offset belongs only to the overlay. Updating a custom property
  // on :root on every scroll used to invalidate the conversation as well.
  const trackRef = React.useRef<HTMLDivElement | null>(null)
  // ---- Draw WHOLE cards only (prefs.wholeCards) -----------------------------
  /**
   * The rail's visible band, in DECK coordinates — the scrollport, exactly.
   *
   * The deck sits inside the rail's content box, whose top edge is the rail's
   * border-box top plus its top padding (`inset`), minus `scrollTop`; so a deck point
   * `d` is painted at `boxTop + inset − scrollTop + d` and the band the rail clips to
   * is `[scrollTop − inset, scrollTop − inset + clientHeight]`.
   *
   * `inset` is MEASURED (see `readTopInset`), never the authored constant: a co-tenant's
   * push moves the deck without moving the rail's box, so the old 4px put the band's floor
   * `push` px below the rail's real one and the bottom row was painted half cut (owner,
   * 2026-10-14, with dsh-pinned-summary docking above the deck). The cap's `lastRow` reads
   * the same number, so hiding that row never strands it.
   *
   * It is an EXPRESSION, not a helper, since 2026-10-18: `onCard` builds it from the
   * `RailMeasure` record it was already handed (`{ lo: m.scrollTop − m.inset, hi: … +
   * m.clientHeight }`), and a helper would have to re-read `scrollTop`/`clientHeight`
   * off the rail — three more forced layout reads per pointer move for numbers that
   * were just measured (see `measureRail`).
   */
  /** Would the rail's viewport cut this resting box — top or bottom? */
  const cutBy = (band: { lo: number; hi: number }, box: { top: number; h: number }): boolean =>
    box.top < band.lo - 0.5 || box.top + box.h > band.hi + 0.5
  /**
   * Apply the rule to the RESTING deck, which the parent builds once and hands
   * over as a stable element (so it cannot be re-rendered per scroll frame).
   *
   * A CLASS is toggled rather than an inline `visibility`: those same slots are
   * hidden by `.dsx-wave-deck.dsx-wave-on` while the magnify overlay paints, and
   * an inline style would outrank that rule — the resting deck would then paint
   * straight through the overlay, i.e. two decks at two geometries at once.
   *
   * WHY HIDE THE CARD INSTEAD OF CLIPPING THE BAND: the band's bottom edge falls
   * only `pad` (24px by default) below the last whole card, while that card's
   * drop shadow reaches ~28px past its own box — so a clip (or an opaque mask)
   * would shave the shadow of the last card you can see. Hiding the partial card
   * itself leaves the band intact but unpainted, and every visible card keeps its
   * whole shadow.
   */
  const syncWholeCards = (): void => {
    const wrap = deckWrapRef.current
    if (wrap === null) return
    if (paneH <= 0) return
    const band = { lo: railScrollTop - topInset, hi: railScrollTop - topInset + paneH }
    const slots = wrap.querySelectorAll<HTMLElement>('.dsx-stats-card-slot')
    for (let i = 0; i < slots.length; i++) {
      const c = restLayout[i]
      if (c === undefined) continue
      const cut = wholeCards && cutBy(band, c)
      if (cut !== slots[i].classList.contains(SLOT_CUT_CLASS)) slots[i].classList.toggle(SLOT_CUT_CLASS, cut)
    }
    // The bottom tile is a component too (it is the 设置 entry point), so it obeys
    // the same rule: a half tile is not painted. It is the LAST element of the
    // deck and the scroll cap is computed from its bottom (see the parent's
    // `lastRow`), which is what keeps it reachable instead of hidden for good.
    const tile = wrap.querySelector<HTMLElement>('.dsx-stats-add')
    if (tile !== null) {
      const cut = wholeCards && cutBy(band, { top: restAdd.top, h: side })
      if (cut !== tile.classList.contains(SLOT_CUT_CLASS)) tile.classList.toggle(SLOT_CUT_CLASS, cut)
    }
  }
  /** Fingerprint the whole-card cut was last computed from (see the effect below). */
  const lastCutKeyRef = React.useRef<number[]>([])
  /**
   * Keep the whole-card cut in step with the rail, on every render rather than
   * on a dependency list: the rail can scroll (and therefore re-cut the bottom
   * row) without anything this component receives changing — a scroll only
   * moves `railScrollTop`.
   *
   * The band is built from RENDER STATE (`railScrollTop` + `paneH`), NOT from
   * `rail.scrollTop` / `rail.clientHeight`. Reading those two here forced a
   * layout flush on every single render of the wave, and this component renders
   * on EVERY hover-follow frame — the 2026-10-03 devtools.timeline trace at the
   * owner's stage (`--what=fold --reps=5`, 1707×1067 @ DSF 1.5, headful) put
   * `bandOf ← syncWholeCards` at 9 forced layouts and 14 forced styles across the
   * five fold cycles, and it is gone from both stacks afterwards. `paneH` is the
   * parent's measure of that same `clientHeight`, and the overlay slots below
   * already cut from this very same render-state band, so both decks now agree by
   * construction. (The fold itself ran at 52.2 fps before and 49.7 fps after —
   * unchanged within noise. This fix removes synchronous layout from the
   * animation frame; it does not raise the frame rate.)
   *
   * The fingerprint is the second half of the fix. The verdict depends on the
   * band and on each resting shape's top/height — nothing else — so a render that
   * leaves all of them alone (every hover-follow frame) skips the deck walk.
   * `topInset` is part of the band and therefore of the fingerprint: a co-tenant's push
   * re-cuts the bottom row without moving any other input we hold.
   * Compared numerically, not by object identity: the parent REBUILDS
   * `staticLayout` on every render (wave-geometry's `placeCards`), so identity
   * would never match and the guard would be dead weight.
   *
   * `paneH <= 0` means the pane observer has not measured the rail yet: cut
   * nothing rather than everything, and CLEAR the fingerprint so the first real
   * measure always runs instead of matching a stale one.
   */
  React.useLayoutEffect(() => {
    if (paneH <= 0) {
      lastCutKeyRef.current.length = 0
      return
    }
    const key = lastCutKeyRef.current
    const next: number[] = [wholeCards ? 1 : 0, railScrollTop, paneH, topInset, side, restAdd.top]
    for (let i = 0; i < restLayout.length; i++) next.push(restLayout[i].top, restLayout[i].h)
    let same = key.length === next.length
    for (let i = 0; same && i < next.length; i++) if (key[i] !== next[i]) same = false
    if (same) return
    lastCutKeyRef.current = next
    syncWholeCards()
  })
  // The overlay's own slots carry the same class. It uses the RENDER state
  // (`railScrollTop` + the `paneH` prop) rather than reading the rail element:
  // this runs during render, where `railElement()` would touch refs declared
  // further down the component (and get a TDZ ReferenceError). `paneH <= 0` means
  // the pane observer has not run yet — cut nothing rather than everything.
  const overlayBand = paneH > 0 ? { lo: railScrollTop - topInset, hi: railScrollTop - topInset + paneH } : null
  /** The settings tile's own whole-card verdict, shared by both decks. */
  const tileCut = wholeCards && overlayBand !== null && cutBy(overlayBand, { top: restAdd.top, h: side })
  // ---- Deck rearrangement wave on a column-count change ---------------------
  // The column count is the one DISCRETE step of a live width drag. The slots
  // already glide to their new geometry (their spring transition), so this only
  // adds a small staggered settle: a 1.6%-amplitude bob travelling through the
  // deck (per-slot delay via the CSS :nth-child stagger). The old whole-deck
  // `scale(0.93 −1.035)` jelly moved the entire rail as one block, which is
  // exactly what was rejected.
  //
  // STAND DOWN WHILE A DECK CASCADE IS LIVE (`data-deck-anim` on the deck, the
  // 'stagger' shape's open/close fold): the bob is a CSS ANIMATION on `transform`,
  // and an animation outranks the composited transform the fold runs — the two
  // would fight over the same property and the fold would freeze for the bob's
  // whole life. A column change during an open is the NORMAL case (the rail
  // mounts before the pane observer has measured it), so this is not a corner.
  //
  // The marker is read OFF THE DOM rather than passed down as a prop: publishing it
  // through React state cost TWO extra renders of the whole rail per fold (see the
  // note on `markDeck` in rail-view.tsx). A MutationObserver is enough — the one
  // consumer here only needs to notice, not to render.
  const lastColumnsRef = React.useRef(columns)
  const deckPhaseRef = React.useRef<'in' | 'out' | null>(null)
  React.useEffect(() => {
    const wrap = deckWrapRef.current
    const deckEl = wrap === null ? null : (wrap.firstElementChild as HTMLElement | null)
    if (wrap === null || deckEl === null) return
    const read = (): void => {
      const v = deckEl.getAttribute('data-deck-anim')
      deckPhaseRef.current = v === 'in' || v === 'out' ? v : null
      // A fold that STARTS while the bob is still armed takes the property over:
      // drop the class now instead of letting the bob's tail overwrite the first
      // frames.
      if (deckPhaseRef.current !== null) wrap.classList.remove('dsx-wave-run')
    }
    read()
    const mo = new MutationObserver(read)
    mo.observe(deckEl, { attributes: true, attributeFilter: ['data-deck-anim'] })
    return () => mo.disconnect()
  }, [])
  React.useEffect(() => {
    if (lastColumnsRef.current === columns) return
    lastColumnsRef.current = columns
    const el = deckWrapRef.current
    if (el === null) return
    if (deckPhaseRef.current !== null) return
    // Restart the wave: drop the class, force a style flush, re-add it.
    el.classList.remove('dsx-wave-run')
    void el.offsetWidth
    el.classList.add('dsx-wave-run')
    const timer = window.setTimeout(() => el.classList.remove('dsx-wave-run'), 900)
    return () => window.clearTimeout(timer)
  }, [columns])
  /**
   * The overlay slots carry NO transition: every frame of the morph is written
   * by useWaveMotion (spring progress × live target). `none` is also load-bearing
   * — the overlay's slots share the `.dsx-stats-card-slot` class, whose CSS
   * transition belongs to the STATIC deck's re-seating, so leaving it in place
   * would re-introduce exactly the retargeting this design removes.
   */
  /**
   * SCROLL GEOMETRY: the one place that decides how far the rail can travel.
   *
   * The deck's rows are seated at `rowTop(r) = 2 + r · pitch` (see placeCards), and
   * the rail's scroll range is `scrollContentH –clientH`. For every row to be
   * able to TOP OUT the viewport, the range must reach `rowTop(rows –1) + 2`,
   * i.e. the content needs `rows · pitch` of height —one extra row-pitch worth of
   * padding under the last row. Without it the browser CLAMPS the last detents
   * and the deck simply stops moving (see the tail element's note).
   *
   * So: contentH = max(rows · pitch, deckBottom) + clientH, and `clientH` is
   * measured live (the rail is viewport-tall, so it changes with the window).
   */
  const rail = React.createElement('div', {
    ref: railElRef,
    className: 'dsx-stats-rail', style: { position: 'fixed', top: RAIL_TOP, right: RAIL_RIGHT_VAR, bottom: 0, width: `${railW}px`, overflowY: 'auto', overflowX: 'visible', boxSizing: 'border-box', padding: `4px ${pad}px ${pad}px ${pad}px`, background: 'transparent', pointerEvents: 'auto', transform: `translateX(${shiftX}px)`, // Anchor mode must NOT ease `right`: the anchored value is re-resolved every
      // layout pass, and a `transition: right` would spend the whole animation
      // interpolating toward a target that keeps moving (measured: the rail
      // trailed the column by up to 600px for ~0.5s). `transform` IS eased: it
      // carries the swallow shift (panel narrower than the rail) on the shell's
      // own curve. The fallback path eases `right` too.
      ...(ANCHOR_FOLLOW
        ? { transition: `transform var(--ds-transition-duration-slow) var(--ds-ease-in-out), width ${SLOT_SPRING}` }
        : { transition: `right var(--ds-transition-duration-slow) var(--ds-ease-in-out), transform var(--ds-transition-duration-slow) var(--ds-ease-in-out), width ${SLOT_SPRING}` }) },
    // NO onMouseMove and NO onMouseLeave here: the pointer surface is owned by the
    // wrapper below (the rail and the overlay are siblings, so the rail's own leave
    // fires the moment the pointer moves onto a magnified card —the bug the wrapper
    // exists to remove), and the FOCUS is driven by the once-mounted window listener
    // (see its note), which already runs `moveRailFocus` for every pointer move.
    // A React handler here was a third identical call per move: three forced
    // rect+computed-style reads where one is enough (see `measureRail`).
    onScroll: (e: React.UIEvent<HTMLDivElement>) => {
      const top = e.currentTarget.scrollTop
      const track = trackRef.current
      if (track) track.style.transform = `translateY(${-top}px)`
      railMeasureRef.current = null
      setRailScrollTop(top)
      railScrollSync(e.currentTarget)
    },
  },
    // The deck hides through a class (not a re-render): its element identity is
    // stable, so engaging the wave never reconciles the card DOM. The hide/show
    // itself has no transition —see the CSS note: the swap is invisible only
    // because both decks agree on the geometry at that instant.
    // The static deck hides only while the morph is REAL: at rest the deck is the
    // painted surface and keeps its interactive affordances (they live on the
    // real cards), while the transparent overlay only stays composited.
    //
    // `deckPhase` is NOT a class here any more: the open/close fold is driven per
    // frame from rail-view (inline `transform`, its own clock — see
    // deck-cascade.ts), so the deck only needs the state for the reflow gate
    // above, which reads it through `deckPhaseRef`.
    React.createElement('div', { ref: deckWrapRef, className: 'dsx-wave-deck' }, deck),
    // ── SCROLL TAIL: the room the LAST row needs in order to top out ──
    //
    // The rail's scroll range is `contentH − clientH`. `deckH` is the deck's own box
    // (its rows plus the tail padding), so the content is short of what the last row's
    // detent needs: without this spacer the browser CLAMPS the last detents and the
    // deck stops moving (measured 1578×1000: range 750 with 8 rows × pitch 184, so
    // rows 5–8 could never top out — the reported "a row stays half hidden and further
    // scrolling does nothing at all").
    //
    // ONE pitch of extra content is enough: with `contentH = deckH + tailH` the range is
    // `rows · pitch`, i.e. exactly `RAIL_ROW_SEAT + (rows − 1) · pitch` is reachable and
    // NOTHING beyond it — the wheel has nothing left to scroll into, so the deck stops
    // where the last row tops out (the user's "no need to keep scrolling into an empty
    // area"). A spacer rather than a taller deck: the deck's box is the OVERLAY's box
    // too, and both decks must stay pixel-identical while the wave is live.
    React.createElement('div', { key: '__tail', 'aria-hidden': true, style: { height: `${tailH}px`, pointerEvents: 'none' } }),
  )
  // Magnify overlay: a FIXED layer that paints the live reflow while a card is
  // magnified —its leftward growth shows over the conversation edge instead of
  // being cut at the rail's left boundary, and the rail width (hence the
  // conversation column) never changes.
  //
  // The viewport clips vertically. The track holds the wheel translation
  // and the independent summary shift. The overlay inherits pointer events
  // as one surface, so magnified children stay actionable beyond the left edge.
  /**
   * The rail and the magnify overlay form ONE pointer surface, owned by a common
   * wrapper (below) —never by either child alone.
   *
   * The two are SIBLINGS of necessity (the overlay must escape the rail's
   * scroll-clip box), so while the overlay was interactive, moving the pointer
   * from the rail onto a magnified card fired the RAIL's mouseleave —the event
   * target left the rail's subtree even though the pointer never left the widgets
   * (measured 2026-09-19). That single flaw produced two reported bugs:
   *   - moving between two cards (or through the gap between them) disengaged the
   *     wave on the way and re-engaged it on arrival, so the deck flickered
   *     big −small −big;
   *   - leaving the LEFTMOST magnified card outwards fired no leave at all (the
   *     rail had already left), so the card stayed magnified for good.
   * Both disappear once the wrapper —the union of the two boxes —owns
   * mousemove/mouseleave. Its children are both `position: fixed`, so the wrapper
   * adds no layout box of its own.
   */
  /**
   * Is (x, y) still on the widget surface? — the wave's disarm oracle.
   *
   * "On the surface" means ON A TILE (`onCard`, with its 7px halo), not "inside the
   * rail". The rail's box is 372 × 936 and mostly empty: its padding, the 24px gaps
   * between cards and every blank run below the last row are all inside it, so a
   * box test kept the wave alive while the pointer sat over nothing — which is exactly
   * the report that survived the first fix ("the gap between the tiles, above the first
   * row, right of the last card — it stays magnified").
   *
   * The one thing the rail DOES own is the ADD tile's slot, and that is part of
   * `onCard` already. Both are positions where leaving must NOT be inferred from a
   * `mouseleave`: the wrapper's tree still contains the pointer while it crosses a gap,
   * so the geometric test is the only thing that distinguishes "between two cards" from
   * "in the empty band below them".
   */
  const nearSurface = (x: number, y: number): boolean => onCard(x, y)
  const leaveRail = (x?: number, y?: number): void => {
    if (typeof x === 'number' && typeof y === 'number' && nearSurface(x, y)) return
    wave.release()
  }
  /**
   * ── POINTER WATCHER: the wave can never outlive the hover ──
   *
   * The geometric tests above run on events that arrive INSIDE the surface subtree,
   * so they can only react to events they are given: a pointer that leaves without the
   * subtree ever seeing a final move (a covered surface, a synthesised enter, a
   * stationary pointer whose tile moved away under it) left the wave engaged for good.
   * This listener sits on the WINDOW — it therefore sees the pointer whatever is under
   * it — and ends the wave as soon as the position is no longer over a tile of the
   * rail. That is the user's own prescription ("listen to the pointer and restore once
   * it is really over nothing").
   *
   * It only ARMS the release, so the cost is one bounds test per move event, and it
   * stops entirely while the wave is idle. A short debounce absorbs the single frame
   * between two magnified tiles, so crossing a gap never blinks the wave.
   */
  React.useEffect(() => {
    let timer = 0
    const check = (): void => revalidateRef.current()
    const onMove = (e: MouseEvent): void => {
      const { clientX: x, clientY: y } = e
      lastClientXYRef.current = { x, y }
      // The FOCUS is driven from here too, not only from the surface's own
      // `onMouseMove`: the magnify overlay is portaled to <body> (see the layer's
      // note), so a pointer over a magnified card never reaches the surface's
      // subtree — its moves would have been invisible to the wave, which would
      // then freeze while the pointer is on the very card it is magnifying.
      // `moveRailFocus` is a no-op unless the pointer is on a tile.
      const rail = railElRef.current
      if (rail !== null) moveFocusRef.current(x, y, rail)
      if (!motion.current.armed) return
      // Debounce: the pointer pushes the release into the future by resetting the
      // timer, and the release always happens once it stops.
      window.clearTimeout(timer)
      timer = window.setTimeout(check, POINTER_LEAVE_MS)
    }
    window.addEventListener('mousemove', onMove, { capture: true, passive: true })
    const blur = (): void => standDownRef.current()
    window.addEventListener('blur', blur)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('mousemove', onMove, { capture: true })
      window.removeEventListener('blur', blur)
    }
  }, [])
  /**
   * Wheel −ROW-DETENT scrolling.
   *
   * Two requirements met by one path (2026-09-19):
   *  - the rail scrolls in ROW steps, never in pixels: the visible top row is
   *    never cut, one notch pulls the next row up to where the first row was, and
   *    the deck may overflow at the bottom (by design). Scroll positions are
   *    therefore always `row · (side + gap)`, which is also why the first frame
   *    (offset 0) shows whole rows with the next one peeking;
   *  - it is ALWAYS animated. The previous `scrollTop += deltaY` per wheel event
   *    was an instant jump per notch —the "sometimes it scrolls harshly instead
   *    of smoothly" report —and it only worked when the pointer was not over a
   *    magnified card (the overlay lives outside the scroller). Intercepting the
   *    wheel for both surfaces and running ONE tween of our own makes the motion
   *    identical wherever the pointer is, and guarantees the landing.
   *
   * React's onWheel is registered PASSIVE at the root (preventDefault is ignored),
   * hence the native listener; the deltaMode conversion keeps line/page deltas
   * from other platforms sane.
   *
   * The deps are `[side, pad]` ONLY. `railElRef` is a plain `{ current }` object
   * re-created on every render of the parent, so listing it made this effect tear
   * down and re-run on every parent render —and its cleanup (`stopTween`)
   * CANCELLED the row tween mid-flight. Measured: the deck came to rest at 120 /
   * 304 / 424 —instead of a detent, i.e. rows a third of the way up, which is the
   * reported "a row is always half hidden and further scrolling does nothing".
   * The ref's identity is irrelevant (only `.current` matters) and the rail's box
   * is resolved per event.
   */
  React.useEffect(() => {
    const el = surfaceRef.current
    if (el === null) return
    let accum = 0
    let baseRow = 0
    let lastAt = 0
    /** True from the moment a row step starts until its tween has finished. */
    let stepping = false
    let tween = 0
    let from = 0
    let to = 0
    let t0 = 0
    const pitch = Math.max(1, side + pad)
    const stopTween = (): void => {
      if (tween !== 0) { cancelAnimationFrame(tween); tween = 0 }
      stepping = false
    }
    /**
     * ROW-ALIGNMENT GUARD — the deck may never REST off the detent grid.
     *
     * The wheel's own native scroll still lands (measured: Chromium applies the full
     * 120px delta on the compositor before the handler's `preventDefault` can matter,
     * because the event has to travel to the main thread first). Our tween then takes
     * over and ends on the detent, but if anything cancels it — a second wheel event,
     * a layout change, a busy frame — the deck can come to rest a third of a row up:
     * exactly the reported "the row is either half hidden or will not move at all".
     * So the rail watches its own scroll offset: while a tween is running it ignores
     * the value, and once the motion has stopped for a moment it snaps any off-grid
     * position onto the nearest row. Nothing else in the product writes this offset,
     * and a drag of the rail's own scrollbar ends the same way — on a row.
     */
    let guardTimer = 0
    const onScrollGuard = (): void => {
      // The scroll offset is part of every hit test (`scrollTop`) and of the
      // whole-card band: a cached record from before this event is stale.
      railMeasureRef.current = null
      const rail = railElement()
      if (rail === null) return
      if (tween !== 0 || stepping) return
      window.clearTimeout(guardTimer)
      guardTimer = window.setTimeout(() => {
        const r = railElement()
        if (r === null || tween !== 0 || stepping) return
        // Snap onto the detent grid `RAIL_ROW_SEAT + row · pitch`, clamped to the rows
        // the coordinator allows — the guard must never push the deck past the content
        // (that would recreate the "scrolls into blank space" report in reverse).
        const row = Math.max(0, Math.min(lastRowRef.current, Math.round((r.scrollTop - RAIL_ROW_SEAT) / pitch)))
        const top = RAIL_ROW_SEAT + row * pitch
        if (Math.abs(r.scrollTop - top) > 1) r.scrollTop = top
      }, RAIL_SCROLL_MS + 60)
    }
    // Same for the tween's own END: land exactly on the target, then clear the lock.
    /**
     * The tween the browser CANNOT get wrong.
     *
     * `scrollTo({ behavior: 'smooth' })` is asynchronous and INTERRUPTIBLE, and
     * the next wheel event always arrives while the previous animation is still
     * in flight (measured: a 120px notch takes ~450ms, a wheel event lands every
     * 5—6ms). Two things followed from that, both reported:
     *   - the previous implementation recomputed the target row from
     *     `rail.scrollTop`, i.e. from a MID-ANIMATION position, so consecutive
     *     notches recomputed the same row and the deck stuck while the wheel kept
     *     turning (measured 8 notches in a row all settling on 184);
     *   - an interrupted native smooth scroll stops anywhere, so the deck could
     *     come to rest half a row up —"the row is either half hidden or will not
     *     move at all".
     * This tween is driven by our own frame loop and ALWAYS ends exactly on the
     * detent, and it retargets smoothly (it eases from wherever the deck is NOW
     * to the newest detent) instead of restarting from the top.
     */
    const ease = (p: number): number => 0.5 - Math.cos(Math.PI * p) / 2
    const step = (now: number): void => {
      const rail = railElement()
      if (rail === null) { tween = 0; stepping = false; return }
      const p = Math.min(1, (now - t0) / RAIL_SCROLL_MS)
      const v = from + (to - from) * ease(p)
      rail.scrollTop = p >= 1 ? to : v
      if (p >= 1) { tween = 0; stepping = false } else tween = requestAnimationFrame(step)
    }
    const scrollToDetent = (top: number): void => {
      const rail = railElement()
      if (rail === null) return
      if (REDUCE_MOTION) { stopTween(); rail.scrollTop = top; return }
      from = rail.scrollTop
      to = top
      if (Math.abs(to - from) < 0.5) { stepping = false; return }
      t0 = performance.now()
      stepping = true
      if (tween === 0) tween = requestAnimationFrame(step)
    }
    const onWheel = (e: WheelEvent): void => {
      const rail = railElement()
      if (rail === null) return
      const now = performance.now()
      /**
       * Normalise the three delta units before stepping (see the matrix probe
       * scripts/verify-rail-wheel-matrix.cjs):
       *  - PIXEL (0): raw pixels. One Windows notch reports ~100—20px, one line
       *    of a trackpad a few —hence the threshold.
       *  - LINE (1) / PAGE (2): these units are DISCRETE. Exactly one event is one
       *    physical notch, whatever its magnitude, so it is worth exactly one
       *    detent. Scaling by a guessed pixels-per-line instead made a standard
       *    3-line event 30—8px, i.e. BELOW the pixel threshold: a line-mode wheel
       *    (Firefox, some drivers) scrolled nothing at all, and a page-mode event
       *    (raw `clientHeight` = 936px) jumped NINE rows in one click.
       */
      const delta = e.deltaMode === 0 ? e.deltaY : (e.deltaY > 0 ? WHEEL_STEP_PX : -WHEEL_STEP_PX)
      if (delta === 0) return
      /**
       * THE STOP: once the last row of cards is fully in view there is nothing left to
       * reveal, so the wheel does nothing at all (the event is still swallowed, so the
       * gesture can never leak into the transcript behind the rail). `lastRowRef` is the
       * coordinator's cap — the highest row whose cards still reach into the viewport.
       */
      const topRow = lastRowRef.current
      if (now - lastAt > WHEEL_GESTURE_GAP_MS) {
        // A NEW gesture re-anchors on the row the deck is closest to. The anchor
        // is a row INDEX, not an offset, and it is never re-read while the
        // gesture is alive: recomputing the target from `rail.scrollTop` mid-flight
        // was what made consecutive notches recompute the same row and stick.
        accum = 0
        baseRow = Math.max(0, Math.min(topRow, Math.round((rail.scrollTop - RAIL_ROW_SEAT) / pitch)))
      }
      lastAt = now
      accum += delta
      // STEPS come from the raw accumulated input of THIS gesture, never from the
      // clamped scroll position: at the ends of the range the clamp eats part of a
      // step, and a position-derived step count then re-reads a shorter distance
      // and drifts off the grid (measured: a 94px step where 184 or 0 was due).
      const steps = accum > 0 ? Math.floor(accum / WHEEL_STEP_PX) : Math.ceil(accum / WHEEL_STEP_PX)
      /**
       * ONE STEP AT A TIME —the rule that keeps the deck on the grid under load.
       *
       * A wheel fires every 5—6ms while a row transition takes 240ms, so the next
       * event almost always arrives mid-tween. Two things then go wrong at once:
       * the gesture re-anchors on a HALF-SCROLLED offset (its own 280ms gap is
       * shorter than a slow frame), and the retarget discards the row the deck was
       * heading for. Measured on a busy page: 12 notches resting at 120, 304, 424,
       * 552 ——i.e. rows a third of the way up, which is exactly the reported
       * "a row is always half hidden and further scrolling does nothing".
       * While a step is in flight the input is therefore IGNORED (and its
       * accumulation dropped with it), so every step starts from a landed detent.
       */
      if (stepping) {
        accum = 0
        e.preventDefault()
        e.stopPropagation()
        return
      }
      if (steps !== 0) {
        accum -= steps * WHEEL_STEP_PX
        const row = Math.max(0, Math.min(topRow, baseRow + steps))
        if (row !== baseRow) {
          baseRow = row
          scrollToDetent(RAIL_ROW_SEAT + row * pitch)
        }
      }
      e.preventDefault()
      e.stopPropagation()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    /**
     * The MAGNIFY OVERLAY needs the same listener, because it is portaled to
     * <body> (see its z-index note) and, while the wave is live, its own box
     * covers the rail's with `pointer-events: auto` — so a wheel over a magnified
     * card, over a gap between two of them, or over the overhang now targets the
     * LAYER and would never reach the rail. That is the documented "the wheel over
     * a magnified card still scrolls the rail" (measured 2026-10-01: without this
     * the wheel did nothing at all while hovering).
     */
    const magnifyLayerEl = magnifyLayerRef.current
    if (magnifyLayerEl !== null) magnifyLayerEl.addEventListener('wheel', onWheel, { passive: false })
    /**
     * The guard listens to the rail's OWN scroll events: any offset that settles off
     * the row grid (a stray native scroll, an interrupted tween, a rail scrollbar
     * drag) is snapped back onto the nearest row. See `onScrollGuard`.
     */
    const guardTarget = ((): HTMLElement | null => {
      const rail = railElement()
      return rail
    })()
    if (guardTarget !== null) guardTarget.addEventListener('scroll', onScrollGuard, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      if (magnifyLayerEl !== null) magnifyLayerEl.removeEventListener('wheel', onWheel)
      if (guardTarget !== null) guardTarget.removeEventListener('scroll', onScrollGuard)
      window.clearTimeout(guardTimer)
      stopTween()
    }
  }, [side, pad])
  const magnifyLayer = React.createElement('div', { key: '__magnify', ref: magnifyLayerRef,
    // The portal is outside the drawer's stacking context. It must yield
    // immediately if the right sidebar takes this space mid-gesture.
    'data-follow': props.active ? 'continuous' : 'snapped',
    'data-yielded': covered || !onScreen ? '' : undefined,
    className: 'dsx-magnify-layer',
    style: { position: 'fixed', top: RAIL_TOP, right: RAIL_RIGHT_VAR, bottom: 0, width: `${railW}px`, boxSizing: 'border-box',
    padding: `4px ${pad}px ${pad}px`,
    // Clip whole rows vertically, but let transformed cards and their shadows
    // extend to the left without resizing the layer on every pointer frame.
    zIndex: 26, overflowX: 'visible', overflowY: 'clip', background: 'transparent', transform: `translateX(${shiftX}px)`,
    // Keep the layer composited across the idle-to-live flip.
    willChange: 'opacity' } },
    React.createElement('div', { key: '__mdeck', ref: trackRef, style: { position: 'relative', height: `${scrollContentH}px` } },
      restLayout.map((rest, idx) => {
        const it = items[idx]
        const baseW = it.baseW
        // The same whole-card rule the resting deck applies, so engaging the wave
        // cannot resurrect a card the user was never shown: the overlay is a
        // SECOND set of nodes, and without this the half card would come back the
        // moment the pointer entered the rail.
        const cut = wholeCards && overlayBand !== null && cutBy(overlayBand, rest)
        // Retain the transform hint across pointer enters. Only the
        // moving overlay needs one per slot.
        // Pointer events are inherited from the layer to switch all slots in one operation.
        const slotStyle = {
          position: 'absolute' as const, top: `${rest.top.toFixed(2)}px`, right: `${rest.right.toFixed(2)}px`,
          width: `${baseW}px`, height: `${side}px`, transformOrigin: 'top right',
          transition: 'none', willChange: 'transform',
        }
        return React.createElement('div', {
          // The INSTANCE key (`widget@size`), never `it.w.id`: the rail may hold
          // the same widget twice — 2x2 and 2x4 — and duplicate sibling keys make
          // React lose track of one of the old fibers, leaving its node mounted at
          // a stale seat. The resting deck carries the same fix (see rail-view).
          key: it.key,
          className: 'dsx-stats-card-slot' + (cut ? ` ${SLOT_CUT_CLASS}` : ''),
          style: slotStyle,
        },
          // Always mounted (see `cardBodies`): the slot div carries the wave
          // geometry, the body is rendered at the RESTING unit and scaled by the
          // transform, so nothing is rebuilt per frame.
          cardBodies[idx],
        )
      }),
      // The settings tile follows the same transform as the rest of the deck.
      React.createElement('button', {
        key: '__add', type: 'button', className: 'dsx-stats-add' + (tileCut ? ` ${SLOT_CUT_CLASS}` : ''),
        'aria-label': t('ui.rail.addAria'), tabIndex: -1, onClick: onAddClick,
        style: {
          position: 'absolute', top: `${restAdd.top.toFixed(2)}px`, right: `${restAdd.right.toFixed(2)}px`,
          width: `${side}px`, height: `${side}px`, borderRadius: `${addRadius}px`,
          transformOrigin: 'top right', transition: 'none', willChange: 'transform',
          zIndex: 30,
        },
      },
        React.createElement('span', { className: 'dsx-stats-add-icon' }, settingsGearIcon(20)),
        React.createElement('span', { className: 'dsx-stats-add-label' }, t('ui.rail.addLabel')),
      ),
    )
  )
  /**
   * ONE surface for the rail + overlay: the wrapper owns the pointer for the RAIL,
   * so the wave cannot be disengaged by moving between the two boxes (see
   * `leaveRail`). No layout box of its own —both children are `position: fixed`.
   *
   * Hover-outline consistency rides on the same structure: the magnified card
   * under the pointer is `.dsx-slot-focused`, and the wrapper's coordinates are
   * the RAIL's (the overlay is a sibling), so `moveRailFocus` resolves the peak in
   * rail-content space exactly like the resting deck does.
   *
   * The OVERLAY is not inside this wrapper any more — it is PORTALED to <body> so
   * it can out-stack the shell's overlay outlet (see the layer's z-index note).
   * Three things follow, all handled above: the pointer over a magnified card is
   * tracked by the window listener (`moveFocusRef`), a leave is decided by the
   * same listener's geometric check rather than by this wrapper's mouseleave, and
   * the settings tile remains available on the active layer.
   */
  return React.createElement('div', {
    key: '__surface',
    ref: surfaceRef,
    'data-dsx-surface': '',
    // The wrapper owns the idle settings tile, and the portaled layer
    // keeps its own reveal class until the last release frame.
    className: 'dsx-surface',
    style: { display: 'contents' },
    // No onMouseMove: the once-mounted window listener drives `moveRailFocus` for
    // EVERY pointer move — including over the portaled overlay, which is outside
    // this subtree — so a React handler here only repeated the same measurement
    // (see `measureRail`).
    onMouseEnter: () => setSurfaceHover(true),
    onMouseLeave: (e: React.MouseEvent<HTMLDivElement>) => { setSurfaceHover(false); leaveRail(e.clientX, e.clientY) },
  }, rail, createPortal(magnifyLayer, document.body))
}