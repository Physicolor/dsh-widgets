type Seat = { top: number; right: number }
type Pose = {
  x: number
  y: number
  zoom: number
  channel?: { effect: KeyframeEffect; animation: Animation }
}

/**
 * Each visible slot owns at most one transform. In continuous mode, sample
 * a single keyframe held at zero. The frame *is* the current pose. It has
 * no running clock, duration-dependent easing or trailing interpolation.
 * On the tested Blink build this avoids most full layer-tree rebuilds.
 *
 * The overlay owns these elements. Never cancel animations on card bodies,
 * the scrolling deck, the summary, or anything managed by the host.
 */
export function createSlotPainter() {
  const poses = new Map<HTMLElement, Pose>()
  let supported = typeof KeyframeEffect === 'function' && typeof Animation === 'function'
    && typeof KeyframeEffect.prototype.setKeyframes === 'function' && typeof Animation.prototype.cancel === 'function'

  const dispose = (element: HTMLElement, pose: Pose) => {
    if (pose.channel) pose.channel.animation.cancel()
    else element.style.removeProperty('transform')
    poses.delete(element)
  }

  function move(element: HTMLElement, rest: Seat, box: Seat, scale: number, live: boolean): void {
    const x = Math.round((rest.right - box.right) * 100)
    const y = Math.round((box.top - rest.top) * 100)
    const zoom = Math.round(scale * 10000)
    const animated = live && supported
    let pose = poses.get(element)
    if (pose && !!pose.channel !== animated) {
      dispose(element, pose)
      pose = undefined
    }
    if (pose && pose.x === x && pose.y === y && pose.zoom === zoom) return
    if (pose) { pose.x = x; pose.y = y; pose.zoom = zoom }
    else {
      pose = { x, y, zoom }
      poses.set(element, pose)
    }
    const transform = `translate3d(${x / 100}px, ${y / 100}px, 0) scale(${zoom / 10000})`
    if (animated) {
      try {
        const frame = [{ transform, offset: 0 }]
        if (pose.channel) pose.channel.effect.setKeyframes(frame)
        else {
          const effect = new KeyframeEffect(element, frame, { duration: 1, fill: 'both' })
          const animation = new Animation(effect, element.ownerDocument.timeline)
          pose.channel = { effect, animation }
          animation.currentTime = 0
        }
        return
      } catch {
        // Some embedded engines expose the constructors only partially.
        // Keep the exact matrix and stop retrying for this mounted rail.
        supported = false
        pose.channel?.animation.cancel()
        pose.channel = undefined
      }
    }
    element.style.transform = transform
  }

  function prune(track: Element | null): void {
    for (const [element, pose] of poses) {
      if (!track || element.parentElement !== track) dispose(element, pose)
    }
  }

  return { move, prune }
}
