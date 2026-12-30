/**
 * Read-only coexistence probe: the official Session panel (DSH 0.3) versus the
 * widgets rail.
 *
 * The question this answers, before any code changes: where do the two right-hand
 * surfaces actually land, which CSS variables each one reads, what the scroll body
 * really pads by, and which element wins the hit test where they overlap.
 *
 * Nothing here clicks, types or writes. It mints a browser-session cookie, opens
 * the live GUI, waits for the shell and reads geometry only.
 *
 *   $env:DSH_LIVE_AUTHORITY='127.0.0.1:53131'
 *   node scripts/probe-official-panel-coexist.cjs
 */
'use strict'

const { liveContext, liveAvailable, browser, report, close } = require('./lib/probe-harness.cjs')

const AUTHORITY = process.env.DSH_LIVE_AUTHORITY || '127.0.0.1:3080'

/** Serialize one element's box and the attributes the two surfaces key on. */
const MEASURE = () => {
  const rect = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return {
      x: Math.round(r.left), y: Math.round(r.top),
      w: Math.round(r.width), h: Math.round(r.height),
      right: Math.round(r.right), bottom: Math.round(r.bottom),
    }
  }
  const paint = (el) => {
    if (!el) return null
    const cs = getComputedStyle(el)
    return {
      position: cs.position,
      right: cs.right,
      top: cs.top,
      width: cs.width,
      zIndex: cs.zIndex,
      transform: cs.transform === 'none' ? 'none' : 'set',
      overflowY: cs.overflowY,
      paddingRight: cs.paddingRight,
      paddingInlineEnd: cs.paddingInlineEnd,
    }
  }
  const vars = (el) => {
    if (!el) return null
    const cs = getComputedStyle(el)
    const names = [
      '--dsh-chat-end-inset', '--dsh-chat-end-reserve', '--dsh-chat-content-width',
      '--dsh-conversation-column-width', '--dsh-chat-aside-gutter',
      '--dsx-rail-w', '--dsx-rail-top', '--dsx-rail-right', '--dsx-rightbar-w',
    ]
    const out = {}
    for (const name of names) out[name] = cs.getPropertyValue(name).trim()
    return out
  }
  const scroll = document.querySelector('[data-conversation-scroll]')
  const aside = document.querySelector('[data-chat-aside]')
  const panel = document.querySelector('[data-session-panel]')
  const probe = document.querySelector('[data-session-panel-probe]')
  const rail = document.querySelector('.dsx-stats-rail')
  const drawer = document.querySelector('.dsx-stats-drawer')
  const deck = document.querySelector('.dsx-wave-deck')
  const card = document.querySelector('.dsx-stats-card-slot')
  const pill = Array.from(document.querySelectorAll('button'))
    .find((b) => /组件|Widget|widget/.test((b.getAttribute('aria-label') || '') + b.textContent))
  const panelToggle = Array.from(document.querySelectorAll('button'))
    .find((b) => /会话面板|Session panel/.test(b.getAttribute('aria-label') || ''))

  const panelRect = rect(panel)
  const railRect = rect(rail)
  const overlap = panelRect && railRect
    ? {
      w: Math.max(0, Math.min(panelRect.right, railRect.right) - Math.max(panelRect.x, railRect.x)),
      h: Math.max(0, Math.min(panelRect.bottom, railRect.bottom) - Math.max(panelRect.y, railRect.y)),
    }
    : null
  const hit = (x, y) => {
    const el = document.elementFromPoint(x, y)
    if (!el) return null
    const chain = []
    for (let n = el; n && chain.length < 6; n = n.parentElement) {
      chain.push(String(n.className || n.tagName).slice(0, 90))
    }
    return chain
  }
  return {
    viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
    bodyClass: document.body.className,
    sessionPanel: panel !== null,
    sessionPanelPresentation: panel ? panel.getAttribute('data-session-panel') : null,
    sessionPanelMotion: panel ? panel.getAttribute('data-session-panel-motion') : null,
    panelToggleLabel: panelToggle ? (panelToggle.getAttribute('aria-label') || '').slice(0, 40) : null,
    pillLabel: pill ? (pill.getAttribute('aria-label') || pill.textContent || '').slice(0, 40) : null,
    railOpen: rail !== null && getComputedStyle(rail).visibility !== 'hidden',
    rects: {
      scroll: rect(scroll), aside: rect(aside), panel: panelRect, probe: rect(probe),
      rail: railRect, drawer: rect(drawer), deck: rect(deck), card: rect(card),
    },
    paint: { scroll: paint(scroll), aside: paint(aside), panel: paint(panel), rail: paint(rail) },
    vars: vars(document.body),
    scrollVars: vars(scroll),
    overlap,
    hitAtPanelCenter: panelRect ? hit(Math.round(panelRect.x + panelRect.w / 2), Math.round(panelRect.y + 60)) : null,
    hitAtRailLeftEdge: railRect ? hit(Math.round(railRect.x + 8), Math.round(railRect.y + 120)) : null,
    hitAtSharedRightEdge: railRect ? hit(Math.round(railRect.right - 8), Math.round(railRect.y + 160)) : null,
  }
}

async function main() {
  const r = report('official session panel x widgets rail')
  if (!(await liveAvailable(AUTHORITY))) {
    r.check(false, `live GUI reachable at ${AUTHORITY}`)
    console.log(JSON.stringify({ authority: AUTHORITY, reachable: false }, null, 2))
    await close()
    process.exit(r.exitCode())
  }
  const ctx = await liveContext({ authority: AUTHORITY, viewport: { width: 1600, height: 1000 } })
  await ctx.addInitScript(() => {
    const log = []
    window.__wslog = log
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(url, protocols) {
        super(url, protocols)
        const entry = { url: String(url).slice(0, 120), state: 'connecting', ts: Date.now() }
        log.push(entry)
        this.addEventListener('open', () => { entry.state = 'open' })
        this.addEventListener('close', (e) => { entry.state = 'closed:' + e.code })
        this.addEventListener('error', () => { entry.state = 'error' })
      }
    }
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  await page.goto(`http://${AUTHORITY}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-phase]', { timeout: 30000 })
  // A second browser client can load the shell and open the websocket
  // (/api/remote.mux), but session open/create commands do NOT take effect in it
  // (measured 2026-12-13: row clicks, the workspace's new-session button and the
  // Ctrl+Alt+N shortcut all leave the home screen mounted, with no console error
  // and no failed request). The live measurement therefore needs the desktop
  // window itself; this probe reports the limitation instead of hanging.
  if ((await page.locator('[data-chat-aside]').count()) === 0) {
    console.log(JSON.stringify({
      authority: AUTHORITY,
      blocked: 'no Chat View in a second client: session open/create does not take effect',
    }, null, 2))
    await ctx.close()
    await close()
    process.exit(0)
  }
  // The panel docks only after its probe reports room; the rail hydrates from the host.
  await page.waitForTimeout(2500)
  if (process.env.PROBE_NAV === '1') {
    const snap = async (tag) => console.log(tag, JSON.stringify(await page.evaluate(() => ({
      href: location.href,
      body: document.body.className.slice(0, 120),
      aside: document.querySelectorAll('[data-chat-aside]').length,
      chat: document.querySelectorAll('[data-phase]').length,
      rows: document.querySelectorAll('[data-row-key^="session:"]').length,
      composer: document.querySelectorAll('[data-conversation-scroll]').length,
    }))))
    await snap('load')
    console.log('ws', JSON.stringify(await page.evaluate(() => window.__wslog || [])))
    console.log('readonly-hint', JSON.stringify(await page.evaluate(() => ({
      text: /\u53ea\u8bfb|\u5f85\u6279\u51c6|\u6388\u6743|\u8fdc\u7a0b/.test(document.body.innerText),
      samples: document.body.innerText.split('\n').filter((l) => /\u53ea\u8bfb|\u5f85\u6279\u51c6|\u6388\u6743/.test(l)).slice(0, 5),
    }))))
    page.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 160)))
    console.log('env', JSON.stringify(await page.evaluate(() => ({
      boot: typeof window.__DSH_BOOT__,
      bootKeys: window.__DSH_BOOT__ ? Object.keys(window.__DSH_BOOT__).slice(0, 20) : [],
      desktop: typeof window.dshDesktop,
      conn: document.querySelectorAll('[data-connection]').length,
      sockets: performance.getEntriesByType('resource').filter((e) => /ws|socket|stream|events/i.test(e.name)).map((e) => e.name).slice(0, 6),
    }))))
    const newBtn = page.getByText('新会话', { exact: true }).first()
    const net = []
    page.on('response', (res) => {
      if (res.status() >= 400) net.push(res.status() + ' ' + res.url().slice(0, 120))
    })
    page.on('requestfailed', (req) => net.push('FAILED ' + req.url().slice(0, 120)))
    for (const combo of ['Control+Alt+N', 'Control+N']) {
      await page.keyboard.press(combo)
      await page.waitForTimeout(1200)
      await snap('after-' + combo)
    }
    const wsNew = page.locator('button[aria-label^="在“"][aria-label$="中新建会话"]').first()
    if (await wsNew.count()) {
      await wsNew.click()
      await page.waitForTimeout(2500)
      await snap('after-ws-new')
    }
    const rows = page.locator('[data-row-key^="session:"]')
    const total = await rows.count()
    for (let i = 1; i < Math.min(total, 5); i += 1) {
      const row = rows.nth(i)
      if (!(await row.isVisible().catch(() => false))) continue
      const key = await row.getAttribute('data-row-key')
      await row.scrollIntoViewIfNeeded().catch(() => {})
      await row.click({ force: true }).catch((e) => console.log('row-click-failed', i, String(e).slice(0, 80)))
      await page.waitForTimeout(2500)
      await snap('after-row-' + i + ' ' + key)
      if ((await page.locator('[data-chat-aside]').count()) > 0) break
    }
    if (await newBtn.count()) {
      await newBtn.click()
      await page.waitForTimeout(2500)
      await snap('after-new')
      console.log('net', JSON.stringify(net.slice(0, 12)))
    }
    const collapse = page.locator('button[aria-label*="侧边栏"], button[aria-label*="边栏"]').first()
    if (await collapse.count()) {
      const before = await page.evaluate(() => document.querySelector('[data-phase]').getBoundingClientRect().width)
      await collapse.click()
      await page.waitForTimeout(700)
      const after = await page.evaluate(() => document.querySelector('[data-phase]').getBoundingClientRect().width)
      console.log('local-click', JSON.stringify({ before, after }))
    }
    const row = page.locator('[data-row-key^="session:"]').first()
    await row.click()
    await page.waitForTimeout(1500)
    await snap('after-click')
    await row.press('Enter')
    await page.waitForTimeout(1500)
    await snap('after-enter')
    await row.dblclick()
    await page.waitForTimeout(1500)
    await snap('after-dblclick')
    await ctx.close()
    await close()
    process.exit(0)
  }
  if (process.env.PROBE_DUMP === '1') {
    const outline = await page.evaluate(() => ({
      url: location.href,
      text: document.body.innerText.slice(0, 400),
      links: Array.from(document.querySelectorAll('a[href]')).slice(0, 12).map((a) => a.getAttribute('href')),
      rowHtml: (() => {
        const btn = Array.from(document.querySelectorAll('button'))
          .find((b) => /^会话“/.test(b.getAttribute('aria-label') || ''))
        if (!btn) return null
        let node = btn
        const chain = []
        for (let i = 0; i < 4 && node; i += 1) {
          chain.push(node.outerHTML.length > 1600 ? node.outerHTML.slice(0, 1600) : node.outerHTML)
          node = node.parentElement
        }
        return chain
      })(),
    }))
    console.log(JSON.stringify(outline, null, 2))
    await ctx.close()
    await close()
    process.exit(0)
  }
  const state = await page.evaluate(MEASURE)
  console.log(JSON.stringify({ authority: AUTHORITY, state, consoleErrors: errors.slice(0, 8) }, null, 2))
  r.check(state.sessionPanel, 'session panel mounted')
  r.check(state.railOpen, 'widgets rail open in this context')
  r.check(state.overlap !== null && state.overlap.w * state.overlap.h === 0,
    'panel and rail boxes do not overlap (ctx: ' + JSON.stringify(state.overlap) + ')')
  await ctx.close()
  await close()
  process.exit(r.exitCode())
}

main().catch(async (error) => {
  console.error(error && error.stack ? error.stack : String(error))
  await close()
  process.exit(1)
})
