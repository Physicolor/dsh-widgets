import * as React from 'react'
import { WAVE_SPRING, springSettleMs, springValue } from '../../lib/morph-spring'
import { RAIL_ROW_SEAT, type WavePlace } from '../geometry'
import type { WaveGeometry } from './wave-geometry'
import { createSlotPainter } from './slot-painter'

type Seat = Pick<WavePlace, 'top' | 'right'>
type Geometry = Pick<WaveGeometry, 'active' | 'placeCards' | 'layoutAt' | 'scaleFor' | 'addSlotFor' | 'stepScale' | 'nearest' | 'xPts' | 'yPts'> & {
  onScreen: boolean
  covered: boolean
  live: boolean
  railW: number
  pad: number
  side: number
  restLayout: ReadonlyArray<WavePlace>
  restAdd: Seat
}

// Match the fast first pass over a tile. Preserve the more relaxed release
// and the low-load mode's existing response.
const FOLLOW = { ...WAVE_SPRING, responseMs: 68 }
const FOLLOW_SETTLE_MS = springSettleMs(FOLLOW)
const SETTLE_MS = springSettleMs(WAVE_SPRING)

/**
 * The first raster of the hidden deck exercises several GPU draw paths that
 * the scrolling deck does not. Give the browser one existing tile at a time
 * during idle periods. Never mount copies or do this in the low-load mode.
 */
function useFirstRaster(
  layer: React.RefObject<HTMLDivElement | null>,
  state: { readonly current: { visible: boolean } },
  enabled: boolean,
) {
  const prepared = React.useRef(false)
  React.useEffect(() => {
    const el = layer.current
    if (!enabled || !el || prepared.current || typeof window.requestIdleCallback !== 'function') return
    let timer = 0
    let idle = 0
    let pending: Element[] | undefined
    const ready: Element[] = []
    const clear = () => {
      window.clearTimeout(timer)
      window.cancelIdleCallback(idle)
      el.removeAttribute('data-preparing')
      for (const node of ready) node.removeAttribute('data-primed')
    }
    const advance = () => {
      if (state.current.visible || !el.isConnected || document.hidden) {
        if (state.current.visible) prepared.current = true
        clear()
        return
      }
      pending ??= Array.from(el.querySelectorAll('.dsx-stats-card-slot:not(.dsx-slot-cut)'))
      const node = pending.shift()
      if (!node) {
        prepared.current = true
        clear()
        return
      }
      el.toggleAttribute('data-preparing', true)
      node.toggleAttribute('data-primed', true)
      ready.push(node)
      timer = window.setTimeout(schedule, 100)
    }
    const schedule = () => { idle = window.requestIdleCallback(advance) }
    timer = window.setTimeout(schedule, 720)
    return clear
  }, [enabled, layer, state])
}

/**
 * React owns the card bodies and resting seats. Enter and release switch
 * the two surfaces together without reconciling either list of cards.
 * One animation callback owns its moving geometry, including spring reversal.
 * It never reads layout. Hit-testing uses the last positions actually painted.
 */
export function useWaveMotion(geometry: Geometry, reduced: boolean) {
  const layerRef = React.useRef<HTMLDivElement | null>(null)
  const deckRef = React.useRef<HTMLDivElement | null>(null)
  const state = React.useRef({
    visible: false, armed: false, raf: 0, x: 0, y: 0, progress: 0, from: 0, since: 0,
    layout: geometry.restLayout, add: geometry.restAdd, addScale: 1,
  })
  const buffer = React.useRef<WavePlace[]>([])
  const painter = React.useMemo(createSlotPainter, [])
  const tickRef = React.useRef<() => void>(() => {})
  useFirstRaster(layerRef, state, geometry.active && !reduced && geometry.live && geometry.onScreen
    && !geometry.covered && geometry.restLayout.length > 0)

  function setVisible(next: boolean): void {
    if (state.current.visible === next) return
    state.current.visible = next
    if (!next) painter.prune(null)
    deckRef.current?.classList.toggle('dsx-wave-on', next)
    const layer = layerRef.current
    layer?.classList.toggle('dsx-surface-hover', next)
    const tile = layer?.firstElementChild?.lastElementChild
    if (tile instanceof HTMLButtonElement) tile.tabIndex = next ? 0 : -1
  }

  function paint(): void {
    const layer = layerRef.current
    const track = layer?.firstElementChild
    if (!layer || !track) return
    const st = state.current
    const { side, pad, railW, restLayout, restAdd } = geometry
    const width = railW - 2 * pad
    const p = st.progress
    let layout: WavePlace[]
    if (geometry.active) {
      layout = geometry.layoutAt(st.x, st.y, p, buffer.current)
    } else {
      const target = geometry.scaleFor(st.x, st.y)
      layout = geometry.placeCards(p === 1 ? target : target.map(v => 1 + (v - 1) * p))
    }
    const add = geometry.addSlotFor(layout)
    const distance = Math.hypot(width - add.right - side / 2 - st.x, add.top + side / 2 - st.y)
    const addScale = layout.length ? 1 + (geometry.stepScale(distance / (side + pad)) - 1) * p : 1
    st.layout = layout
    st.add = add
    st.addScale = addScale

    // Track the actual painted box. The growing rows have shifted away
    // from their original centres, particularly on a quick reversal. A
    // nearest-box pick also gives a single edge when magnification is 1.
    let focus = -1
    if (st.armed && geometry.active) {
      let min = Infinity
      const x = width - st.x
      const y = st.y + RAIL_ROW_SEAT
      for (let i = 0; i < layout.length; i++) {
        const { right, top, w, h } = layout[i]
        const dx = Math.max(0, right - x, x - right - w)
        const dy = Math.max(0, top - y, y - top - h)
        const d = dx * dx + dy * dy
        if (d < min) { min = d; focus = i }
        if (d === 0) break
      }
      if (min > Math.max(7, pad * .75) ** 2 || (x >= add.right && x <= add.right + side * addScale
          && y >= add.top && y <= add.top + side * addScale)) focus = -1
    }
    let max = addScale
    if (!geometry.active) for (const box of layout) max = Math.max(max, box.s)
    const live = geometry.active && !reduced
    // The settings tile is the last sibling of the ordered card slots.
    const slots = track.children
    for (let i = 0; i < layout.length; i++) {
      const box = layout[i]
      const slot = slots[i] as HTMLElement
      const focused = geometry.active ? i === focus : st.armed && max > 1.001 && box.s >= max - 0.0005
      painter.move(slot, restLayout[i], box, box.s, live)
      // The layout already guarantees a gap. Do not reorder composited
      // siblings when the wave passes a scale threshold.
      slot.classList.toggle('dsx-slot-focused', focused)
    }
    painter.move(slots[layout.length] as HTMLElement, restAdd, add, addScale, live)
  }

  function schedule(): void {
    const st = state.current
    if (!st.raf) st.raf = requestAnimationFrame(() => tickRef.current())
  }

  function tick(): void {
    const st = state.current
    st.raf = 0
    const target = st.armed ? 1 : 0
    const elapsed = performance.now() - st.since
    const entering = st.armed && geometry.active
    const done = reduced || elapsed >= (entering ? FOLLOW_SETTLE_MS : SETTLE_MS)
    st.progress = done ? target : st.from + (target - st.from) * springValue(elapsed, entering ? FOLLOW : WAVE_SPRING)
    paint()
    if (!done) schedule()
    else if (!st.armed) setVisible(false)
  }

  function aim(x: number, y: number): void {
    const st = state.current
    const nextX = geometry.active ? x : geometry.nearest(x, geometry.xPts)
    const nextY = geometry.active ? y : geometry.nearest(y, geometry.yPts)
    if (st.armed && st.x === nextX && st.y === nextY) return
    st.x = nextX
    st.y = nextY
    if (!st.armed) {
      st.armed = true
      st.from = st.progress
      st.since = performance.now()
      setVisible(true)
      // The edge identifies the hit even before the spring has advanced.
      if (geometry.active) paint()
    }
    schedule()
  }

  function release(): void {
    const st = state.current
    if (!st.armed) return
    st.armed = false
    st.from = st.progress
    st.since = performance.now()
    schedule()
  }

  function reset(): void {
    const st = state.current
    if (st.raf) cancelAnimationFrame(st.raf)
    st.armed = false
    st.raf = st.progress = st.from = 0
    if (st.visible) paint()
    setVisible(false)
  }

  React.useLayoutEffect(() => {
    // A refresh can reorder, replace or remove slots in mid-flight. Use
    // only committed geometry and re-apply the pose before that frame paints.
    tickRef.current = tick
    if (state.current.visible) {
      painter.prune(layerRef.current?.firstElementChild ?? null)
      paint()
    }
  })
  React.useLayoutEffect(() => () => {
    cancelAnimationFrame(state.current.raf)
    painter.prune(null)
  }, [painter])
  return { layerRef, deckRef, state, aim, release, reset }
}
