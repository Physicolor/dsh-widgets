'use strict'

// Run on an already-open, isolated Chat View. Unlike a gallery benchmark this
// drives real mouse events through the host. No layout reads in the sampler.
// Observe actual style writes and held WAAPI frames. Both are submissions,
// not screen presentation. The hook is scoped to this isolated page.
async function scrubRail(page, passes = 2) {
  const points = await page.locator('.dsx-stats-rail .dsx-stats-card-slot').evaluateAll(slots =>
    slots.flatMap(el => {
      const b = el.getBoundingClientRect()
      return b.bottom <= innerHeight && b.top >= 0 && getComputedStyle(el).visibility === 'visible'
        ? [{ x: b.left + b.width / 2, y: b.top + b.height / 2 }] : []
    }).sort((a, b) => a.y - b.y || a.x - b.x))
  if (points.length < 4) throw Error('Need four visible cards for a wave scrub')
  const first = points[0]
  const right = points.filter(p => p.y === first.y).at(-1)
  const last = points.at(-1)
  const left = points.filter(p => p.x === first.x).at(-1)
  const path = [right, last, left, first]
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const sample = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
  try {
    await page.mouse.move(first.x, first.y)
    await page.waitForTimeout(550)
    await page.evaluate(() => {
      const layer = document.querySelector('.dsx-magnify-layer')
      const frames = [], updates = [], latency = [], pairs = []
      let raf, pending, moves = 0
      const next = t => { frames.push(t); raf = requestAnimationFrame(next) }
      raf = requestAnimationFrame(next)
      const move = () => { moves++; pending = performance.now() }
      window.addEventListener('mousemove', move, true)
      const record = () => {
        const now = performance.now()
        updates.push(now)
        if (pending !== undefined) {
          latency.push(now - pending)
          pairs.push([pending, now])
        }
        pending = undefined
      }
      const observer = new MutationObserver(records => {
        if (records.some(r => r.target.classList.contains('dsx-stats-card-slot'))) record()
      })
      // CSS mutations alone miss a held transform. Count only successful
      // setKeyframes calls on the moving slots and group siblings per update.
      const slots = new Set(layer.querySelectorAll('.dsx-stats-card-slot'))
      const proto = window.KeyframeEffect?.prototype
      const original = proto?.setKeyframes
      let queued = false, keyframes = 0
      if (original) proto.setKeyframes = function (value) {
        const result = original.call(this, value)
        if (slots.has(this.target) && value?.[0]?.transform) {
          keyframes++
          if (!queued) {
            queued = true
            queueMicrotask(() => { queued = false; record() })
          }
        }
        return result
      }
      observer.observe(layer, { subtree: true, attributes: true, attributeFilter: ['style'] })
      window.__finishRailScrub = () => {
        observer.disconnect()
        if (original) proto.setKeyframes = original
        cancelAnimationFrame(raf)
        window.removeEventListener('mousemove', move, true)
        delete window.__finishRailScrub
        return { frames, updates, latency, moves, pairs, keyframes, origin: performance.timeOrigin }
      }
    })
    const start = await sample()
    for (let i = 0; i < passes; i++) {
      for (const pt of path) await page.mouse.move(pt.x, pt.y, { steps: 28 })
    }
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    const end = await sample()
    const data = await page.evaluate(() => window.__finishRailScrub())
    const gaps = a => a.slice(1).map((t, i) => t - a[i])
    const percentile = (a, k) => !a.length ? null : +a.slice().sort((a,b) => a - b)[Math.ceil(a.length * k) - 1].toFixed(2)
    const frames = gaps(data.frames)
    const dt = k => +((end[k] - start[k]) * 1000).toFixed(2)
    const summary = {
      moves: data.moves, writes: data.updates.length, delivered: data.latency.length, keyframes: data.keyframes,
      frames: frames.length, frameP50: percentile(frames, .5), frameP95: percentile(frames, .95),
      frameMax: percentile(frames, 1),
      over25: frames.filter(t => t > 25).length, over50: frames.filter(t => t > 50).length,
      updateP95: percentile(gaps(data.updates), .95),
      lagP50: percentile(data.latency, .5), lagP95: percentile(data.latency, .95),
      layouts: end.LayoutCount - start.LayoutCount, stylePasses: end.RecalcStyleCount - start.RecalcStyleCount,
      layoutMs: dt('LayoutDuration'), styleMs: dt('RecalcStyleDuration'),
      taskMs: dt('TaskDuration'), scriptMs: dt('ScriptDuration'),
    }
    await page.mouse.move(20, 20)
    await page.waitForTimeout(600)
    return { summary, data, points }
  } finally {
    // A failed mouse action must not leak a hook into the next scenario.
    await page.evaluate(() => window.__finishRailScrub?.()).catch(() => {})
    await cdp.detach()
  }
}

// Probe the amount of style work caused by a single topology change. A
// document-wide :has() used to make *any* insert as expensive as the entire
// conversation. Count affected elements, independent of the test machine's CPU.
// The optional message site is a diagnostic control. It deliberately changes
// only a synthetic message, never a user's transcript.
async function styleFootprint(page, site = 'rail') {
  const cdp = await page.context().newCDPSession(page)
  const events = []
  const collect = ({value}) => {
    for (const e of value) {
      if (e.name === 'UpdateLayoutTree' || e.name === 'rail-start' || e.name === 'rail-end') events.push(e)
    }
  }
  cdp.on('Tracing.dataCollected',collect)
  try {
    await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing',transferMode:'ReportEvents'})
    const nodes = await page.evaluate(site => {
      const target = site === 'message'
        ? [...document.querySelectorAll('[data-chat-flow] td:last-child')].at(-1)
        : document.querySelector('.dsx-stats-rail')
      if (!target || (site === 'message' && typeof window.__railTasks !== 'function'))
        throw Error('Missing isolated test fixture for ' + site)
      const insert = document.createElement(site === 'message' ? 'span' : 'div')
      if (site === 'message') insert.textContent = '·'
      void target.offsetHeight
      performance.mark('rail-start')
      target.append(insert)
      void insert.offsetHeight
      insert.remove()
      void target.offsetHeight
      performance.mark('rail-end')
      return document.getElementsByTagName('*').length
    }, site)
    const stopped = new Promise(resolve => cdp.once('Tracing.tracingComplete',resolve))
    await cdp.send('Tracing.end')
    await stopped
    const begin = events.find(e=>e.name==='rail-start')
    const end = events.find(e=>e.name==='rail-end')
    const work = events.filter(e=>e.name==='UpdateLayoutTree' && e.tid===begin?.tid &&
      e.ts >= begin.ts && e.ts <= end?.ts && Number.isFinite(e.args?.elementCount))
    if (!work.length) throw Error('No style samples between rail marks')
    return {nodes, elements: work.reduce((s,e)=>s+e.args.elementCount,0), durationMs:(end.ts-begin.ts)/1000}
  } finally { await cdp.detach() }
}

module.exports = { scrubRail, styleFootprint }
