/**
 * Anchor the two widget viewports at their final height immediately.
 * Both inner tracks translate on the same clock. On first entry only,
 * fade the portion the native panel is taking over while it is transparent.
 * No host animation, transition or panel DOM is changed.
 */
export function createSummaryMotion(
  rail: HTMLElement,
  layer: () => HTMLElement | null,
  enabled: () => boolean,
  invalidate: () => void,
  settled: () => void,
) {
  let previous: { top: number; viewport: number; panel: boolean } | undefined
  let effects: Animation[] = []
  let distance = 0
  let tracking = 0
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  let aside: Element | null = null
  // A native enter/exit can switch the anchor between animation frames.
  // Start the move in that same mutation cycle, before a frame can jump.
  const watcher = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
    if (!resize()) { invalidate(); settled() }
  })

  function stop(): void {
    if (tracking) cancelAnimationFrame(tracking)
    tracking = 0
    for (const effect of effects) {
      effect.onfinish = effect.oncancel = null
      effect.cancel()
    }
    effects = []
    invalidate()
  }

  function finish(): void {
    stop()
    settled()
  }

  function resize(): boolean {
    if (!aside?.isConnected) {
      watcher?.disconnect()
      aside = document.querySelector('[data-content-phase="active"] [data-chat-aside]')
      if (aside) watcher?.observe(aside, {
        childList: true, subtree: true, attributeFilter: ['data-session-panel-motion'],
      })
    }
    const top = rail.offsetTop
    const viewport = window.innerHeight
    const prev = previous
    if (prev && prev.top === top && prev.viewport === viewport) return effects.length > 0
    const native = aside?.querySelector('[data-session-panel]')
    const exiting = native?.getAttribute('data-session-panel-motion') === 'exit'
    const panel = !!native && !exiting
    previous = { top, viewport, panel }
    const deck = rail.firstElementChild
    const overlay = layer()?.firstElementChild
    // A second resize can reverse an incomplete animation. Sample the actual
    // presentation offset before cancelling it, not the previous endpoint.
    const progress = effects[0]?.effect?.getComputedTiming().progress ?? 1
    const remaining = distance * (1 - progress)
    stop()
    if (!prev || !deck || !overlay || (!prev.panel && !panel) || !enabled() || reduced?.matches ||
      viewport !== prev.viewport || typeof rail.animate !== 'function') return false
    distance = prev.top - top + remaining
    if (Math.abs(distance) < 1) return false

    const frames = [{ translate: `0px ${distance}px` }, { translate: '0px 0px' }]
    const options = {
      duration: Math.min(287, 207 + Math.abs(distance) * .25),
      easing: exiting ? 'cubic-bezier(.51,0,.3,1)' : 'cubic-bezier(.36,.04,.36,1)',
    }
    const tracks = [deck, overlay]
    effects = tracks.map(el => el.animate(frames, options))
    // During the first transparent frames of a docked panel, clipping at
    // its final bottom would flash a blank rectangle. Keep the old upper
    // area just long enough to fade out its contents. The inverse transform
    // preserves each card's trajectory and adds to any existing wheel offset.
    if (distance < -1 && !prev.panel && native?.getAttribute('data-session-panel-motion') === 'enter'
        && CSS.supports('mask-image', 'linear-gradient(transparent, black)')) {
      const fade = { duration: 54, easing: 'cubic-bezier(.28,0,.22,1)' }
      const height = -distance
      const reveal = Array.from({ length: 9 }, (_, i) => ({
        translate: `0px ${distance}px`,
        zIndex: '0',
        maskImage: `linear-gradient(rgba(0,0,0,${1 - i / 8}) ${Math.max(0, height - 4)}px, black ${height + 7}px)`,
      }))
      const bottom = { marginBottom: `${distance}px` }
      const offset = { transform: `translateY(${height}px)` }
      for (const track of tracks) {
        const view = track.parentElement
        if (!view) continue
        effects.push(view.animate(reveal, fade))
        // Keep the full height until the move finishes, so the last row
        // does not get cut at the bottom while it is still moving down.
        effects.push(view.animate([bottom, bottom], options))
        effects.push(track.animate([offset, offset], { ...fade, composite: 'add' }))
      }
    }
    effects[0].onfinish = effects[0].oncancel = finish
    // Position caches must not survive the move. Only invalidate a ref,
    // without measuring or rendering the transcript on each frame.
    const tick = () => {
      if (!enabled() || !rail.isConnected) { finish(); return }
      invalidate()
      tracking = requestAnimationFrame(tick)
    }
    tracking = requestAnimationFrame(tick)
    return true
  }
  const change = () => { if (reduced?.matches && effects.length) finish() }
  reduced?.addEventListener?.('change', change)
  return {
    resize,
    moving: () => effects.length > 0,
    dispose: () => {
      watcher?.disconnect()
      reduced?.removeEventListener?.('change', change)
      stop()
    },
  }
}
