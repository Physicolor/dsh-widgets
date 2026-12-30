'use strict'

// Browser helpers for probe-rail-session. Use the same real, isolated DSH
// session as the geometry and settings tests. Never read conversation text.
async function recordSummary(page, activate) {
  await page.evaluate(() => {
    // Sample both the card trajectory and the initial clipping area. An
    // uninterrupted trajectory alone can hide a flash of empty space.
    const rail = document.querySelector('.dsx-stats-rail .dsx-stats-card-slot')
    const hover = document.querySelector('.dsx-magnify-layer .dsx-stats-card-slot')
    const view = rail.closest('.dsx-stats-rail')
    const start = performance.now(), rows = []
    let reveal = null
    let exiting = null
    let id
    const sample = () => {
      const panel = document.querySelector('[data-session-panel]')
      const phase = panel?.getAttribute('data-session-panel-motion')
      // Record the presence of both live tracks separately from sampled
      // positions. A long frame can cover almost the entire native exit.
      if (phase === 'exit' && !exiting) {
        // The resting card has an extra wrapper for the drawer cascade.
        // Summary motion targets the first child of each viewport instead.
        const tracks = [view, hover.closest('.dsx-magnify-layer')].map(container => {
          const effect = container.firstElementChild.getAnimations()
            .map(anim => anim.effect)
            .find(anim => anim?.getKeyframes().some(frame => frame.translate))
          if (!effect) return null
          return { duration: effect.getTiming().duration, first: effect.getKeyframes()[0].translate }
        })
        if (tracks.every(Boolean)) exiting = { at: +(performance.now() - start).toFixed(2), tracks }
      }
      if (!reveal && phase === 'enter') {
        const mask = view.getAnimations().find(anim => anim.effect?.getKeyframes()
          .some(frame => typeof frame.maskImage === 'string'))
        const box = panel.getBoundingClientRect()
        reveal = {
          firstTop: view.getBoundingClientRect().top,
          initial: rows[0]?.[1] ?? null,
          alpha: Number(getComputedStyle(panel).opacity),
          frames: mask?.effect?.getKeyframes().length ?? 0,
          ownsPanel: panel.contains(document.elementFromPoint(box.left + box.width * .5, box.top + 20)),
        }
      }
      rows.push([
        +(performance.now() - start).toFixed(2),
        +rail.getBoundingClientRect().top.toFixed(2),
        +hover.getBoundingClientRect().top.toFixed(2),
        panel?.getAttribute('data-session-panel-motion') || (panel ? 'open' : 'off'),
      ])
      id = requestAnimationFrame(sample)
    }
    sample()
    window.__endSummarySample = () => {
      cancelAnimationFrame(id)
      delete window.__endSummarySample
      return {rows, reveal, exiting}
    }
  })
  let captured
  try { await activate() }
  finally { captured = await page.evaluate(() => window.__endSummarySample()) }
  const { rows, reveal, exiting } = captured
  const from = rows[0][1], to = rows.at(-1)[1]
  const between = rows.filter(row => row[1] > Math.min(from, to) + 1 && row[1] < Math.max(from, to) - 1)
  return {
    from, to, rows, reveal, exiting,
    maxSampleGapMs: +Math.max(0, ...rows.slice(1).map((row, i) => row[0] - rows[i][0])).toFixed(2),
    intermediate: new Set(between.map(r => r[1])).size,
    earlyExit: between.some(r => r[3] === 'exit'),
    skew: Math.max(...rows.map(r => Math.abs(r[1] - r[2]))),
  }
}

function inspectCompatibility() {
  const checks = [
    ['ChatView.module.css', 'data-dsx-chat-state'],
    ['MessageIconActions.module.css', ':nth-last-child(n+2 of :where('],
    ['ConversationRoot.module.css', 'data-dsx-chat-overlay'],
  ]
  return checks.map(([file, test]) => {
    const tag = document.querySelector('head style[data-path$="/' + file + '"]')
    if (!tag?.sheet) return -1
    return [...tag.sheet.cssRules].filter(rule => rule.cssText.includes(test)).length
  })
}

async function checkCompatibility(page) {
  const control = page.getByRole('switch', {name: '优化长对话排版', exact:true})
  const active = await page.evaluate(inspectCompatibility)
  const result = { active, enabled: await control.isChecked() }
  if (!result.enabled) return result
  const press = () => control.evaluate(el => el.click())
  try {
    await press()
    await page.waitForFunction(() => !document.querySelector('[data-dsx-chat-state],[data-dsx-chat-overlay]'))
    result.off = await page.evaluate(inspectCompatibility)
    result.clean = await page.locator('[data-dsx-chat-state],[data-dsx-chat-overlay]').count() === 0
  } finally {
    if (!await control.isChecked()) await press()
  }
  result.restored = await page.evaluate(inspectCompatibility)
  return result
}

async function inspectHistory(page) {
  const sample = () => page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-chat-turn]')]
    const rows = all.filter(row => row.style.contentVisibility === 'auto')
    const sc = document.querySelector('[data-conversation-scroll]')
    const viewport = sc.getBoundingClientRect()
    const visible = rows.filter(row => {
      const box = row.getBoundingClientRect()
      return box.bottom > viewport.top && box.top < viewport.bottom
    })
    return {
      rows: all.length, far: rows.length, visible: visible.length, height: sc.scrollHeight,
      current: all.slice(-16).filter(row => row.style.contentVisibility === 'auto').length,
      gap: sc.scrollHeight - sc.clientHeight - sc.scrollTop,
    }
  })
  const at = async ratio => {
    await page.locator('[data-conversation-scroll]').evaluate((sc,y) => {
      sc.scrollTop = y * (sc.scrollHeight - sc.clientHeight)
    }, ratio)
    await page.waitForTimeout(570)
    return sample()
  }
  return [await sample(), await at(0), await at(.5), await at(1)]
}

async function compareRules() {
  const files = ['ChatView', 'MessageIconActions', 'ConversationRoot', 'SessionPanel']
  const sheets = files.map(file => document.querySelector('head style[data-path$="/' + file + '.module.css"]'))
  const flatten = rules => Array.from(rules).flatMap(r=> r instanceof CSSGroupingRule ? flatten(r.cssRules) : [r])
  if (sheets.some(el => !el?.sheet)) throw Error('Missing host fixture CSS')
  const pairs = []
  const summary = []
  for(const tag of sheets) {
    const original = new CSSStyleSheet()
    original.replaceSync(tag.textContent)
    const a = flatten(original.cssRules), b = flatten(tag.sheet.cssRules)
    const changed = a.map((rule,i)=>[rule,b[i]]).filter(([a,b])=>a.cssText!==b.cssText)
    pairs.push(...changed)
    summary.push({file:tag.dataset.path, changed:changed.length, declarations:changed.filter(([a,b])=>a.style?.cssText!==b.style?.cssText).length})
  }
  const host = document.createElement('div')
  host.className = 'V4vHZW_column'
  host.style.cssText = 'position:fixed;top:-10000px;left:-10000px;opacity:0;pointer-events:none'
  const slot = document.createElement('div')
  slot.dataset.slot = 'conversation.chat.flow'
  host.append(slot)
  function row(kind,html='') {
    const e = document.createElement('div')
    e.className='V4vHZW_flowItem'
    e.dataset.chatFlowKind=kind
    const part=document.createElement('div')
    part.dataset.slot='conversation.chat.node'
    part.innerHTML=html
    e.append(part);slot.append(e)
    return part
  }
  const first=row('user','<span class="_1KfHza_actions">A</span>')
  row('turn-process','<span>P</span>')
  const msg=row('assistant-step')
  const follow=row('steering','<div data-chat-steering-batch="start"><span class="_1KfHza_actions">B</span></div>')
  const end=row('user','<span class="_1KfHza_actions">C</span>')
  document.body.append(host)
  const states=[]
  const check=async label=>{
    await new Promise(done=>queueMicrotask(done))
    const scan=[host,...host.querySelectorAll('*'),...document.querySelectorAll('[data-conversation-scroll],.an3WzG_viewArea,.an3WzG_root,.an3WzG_widthHandle,.an3WzG_composerSeat')]
    const diffs=[]
    for(const [i,[a,b]] of pairs.entries())for(const [j,el] of scan.entries()){
      if(el.matches(a.selectorText)!==el.matches(b.selectorText))diffs.push([i,j])
    }
    const flags=part=>part.parentElement?.getAttribute('data-dsx-chat-state')||''
    states.push([label,scan.length,pairs.length,diffs,flags(msg),flags(follow)])
  }
  try{
    await check('empty, start')
    msg.append('text')
    await check('text')
    msg.firstChild.data=''
    await check('empty text')
    follow.firstChild.dataset.chatSteeringBatch='continue'
    await check('steering')
    delete follow.firstChild.dataset.chatSteeringBatch
    await check('remove batch')
    end.parentElement.remove()
    await check('last steering')
    slot.append(first.parentElement)
    await check('reorder')
    msg.remove()
    await check('remove slot')
    return {summary,states}
  } finally {host.remove()}
}

async function checkVersionGuard() {
  const tag = document.querySelector('head style[data-path$="/ChatView.module.css"]')
  const original = tag.textContent
  const count = () => [...document.querySelectorAll('style[data-path]')].flatMap(t =>
    [...t.sheet.cssRules].filter(r => /data-dsx-chat-(state|overlay)|:nth-last-child\(n\+2 of :where\(/.test(r.cssText))).length
  const flush = () => new Promise(done => queueMicrotask(done))
  const owner = tag.dataset.plugin, file = tag.dataset.path
  const clone = tag.cloneNode(true)
  const before = count(), states = []
  const sample = async (name, change, restore) => {
    change()
    await flush()
    const during = count()
    restore()
    await flush()
    states.push({ name, during, after: count() })
  }
  try {
    await sample('replace text', () => { tag.textContent = original + '/* revision */' },
      () => { tag.textContent = original })
    await sample('edit text node', () => { tag.firstChild.data += '/* revision */' },
      () => { tag.firstChild.data = original })
    await sample('owner', () => { tag.dataset.plugin = 'test-fixture' }, () => { tag.dataset.plugin = owner })
    await sample('path', () => { tag.dataset.path += '.fixture' }, () => { tag.dataset.path = file })
    await sample('replacement in progress', () => document.head.appendChild(clone), () => clone.remove())
  } finally {
    clone.remove()
    tag.dataset.plugin = owner
    tag.dataset.path = file
    tag.textContent = original
    await flush()
  }
  return { before, states, after: count() }
}

module.exports = { recordSummary, inspectCompatibility, checkCompatibility, inspectHistory, compareRules, checkVersionGuard }
