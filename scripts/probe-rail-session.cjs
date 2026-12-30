'use strict'

// Run after pnpm build and the example build. Only launches a disposable,
// loopback-only profile. No real conversations, account login or model requests.
// --stream runs the long-chat test against a generated loopback-only SSE reply.
// --packed <plugin.tgz> <example.tgz> installs two local archives via DSH first.
const fs = require('node:fs')
const path = require('node:path')
const { ROOT, browser, close, runAll } = require('./lib/probe-harness.cjs')
const { launchLab } = require('./lib/rail-lab.cjs')
const { recordSummary, checkCompatibility, inspectHistory, compareRules, checkVersionGuard } = require('./lib/rail-motion.cjs')
const { scrubRail, styleFootprint } = require('./lib/rail-scrub.cjs')
const OUT = process.env.DSH_WIDGETS_EVIDENCE || path.join(ROOT, '.probe-rail-session')
const PANEL = '[data-session-panel-toggle]'
const WIDGETS = '.dsx-stats-capsule'
const SLOT = '.dsx-stats-rail .dsx-stats-card-slot'
const installed = [
  'counts', 'cache', 'heatmap', 'peak-pricing', 'sys-gpu-line', 'heatmap-bars',
  'sys-board@2x4', 'trajectory', 'tokens', 'context', 'clock', 'cache-trend',
].map(id => id.includes('@') ? id : id + '@2x2')
const prefs = {
  installed, order: installed, columns: 4, cardSide: 120, panelPadding: 10, maxRows: 10, maxWidgets: 18,
  cardConfigs: { 'heatmap-bars@2x2': { range: '30' } },
  magnify: 1.05, railOpen: true, realTime: true, wholeCards: true,
}

function measure() {
  const get = sel => document.querySelector(sel)
  const box = sel => {
    const el = get(sel)
    if (!el) return null
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(36, r.height / 2))
    return { x:r.left, y:r.top, w:r.width, h:r.height, bottom:r.bottom, hit:el.contains(hit) }
  }
  const scroll = get('[data-conversation-scroll]')
  const style = getComputedStyle(scroll)
  const flow = box('[data-chat-flow]')
  const input = box('[data-composer-card]')
  const pad = parseFloat(style.paddingRight)
  const center = box('[data-conversation-scroll]').x + (scroll.clientWidth - pad) / 2
  const centered = b => b && Math.abs(b.x + b.w / 2 - center) < 1
  const width = parseFloat(style.getPropertyValue('--dsh-chat-content-width'))
  const rail = box('.dsx-stats-rail')
  const panel = box('[data-session-panel]')
  const first = box('.dsx-stats-rail .dsx-stats-card-slot')
  const magnifier = box('.dsx-magnify-layer')
  return {
    size: [innerWidth, innerHeight], panel, rail, first, magnifier, pad, flow, input, width,
    native: get('[data-session-panel]')?.dataset.sessionPanel,
    railOpen: get('.dsx-stats-capsule').getAttribute('aria-pressed') === 'true',
    pin: localStorage.getItem('dsh.sessionPanel.pinned'),
    centered: centered(flow) && centered(input),
    // Trajectory has a composer but no chat flow. Its alignment has a separate assertion.
    fullWidth: !!flow && !!input && Math.abs(flow.w - width) < 1 && Math.abs(input.w - width - 32) < 1,
    stacked: first?.hit && panel?.hit && first.y > panel.bottom && Math.abs(rail.y - magnifier.y) < 1,
    turns: new Set([...document.querySelectorAll('[data-chat-turn]')].map(n=>n.dataset.chatTurn)).size,
  }
}

async function exercise(r) {
  fs.mkdirSync(OUT, { recursive: true })
  const flag = process.argv.indexOf('--packed')
  const archives = flag < 0 ? [] : process.argv.slice(flag+1,flag+3)
  if (flag >= 0 && archives.length !== 2) throw Error('Expected --packed <plugin.tgz> <example.tgz>')
  const withStream = process.argv.includes('--stream')
  // Expect a completely native stylesheet only on an explicitly unrecognized host.
  const nativeCss = process.argv.includes('--expect-native-css')
  const lab = await launchLab({ pluginDir: process.env.DSH_WIDGETS_PACKAGE || ROOT, archives, withStream })
  let ctx
  const receipts = {}
  const errors = []
  try {
    ctx = await (await browser()).newContext({ locale:'zh-CN', viewport:{ width:1707, height:1020 } })
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== new URL(lab.url).origin) return route.abort()
      if (url.pathname === '/api/sysinfo') return route.fulfill({ json:{
        ts:Date.now(), cpu:{util:32}, mem:{used:16*1024**3, total:32*1024**3, percent:50},
        gpu:{name:'Demo GPU', temp:52, util:14, memUsed:2*1024**3, memTotal:8*1024**3, memPercent:25},
      } })
      if (/^\/api\/(widgets-state|commandcode|opencode|github|host\/overview|deepseek-balance)/.test(url.pathname)) {
        return route.fulfill({ json:{} })
      }
      return route.continue()
    })
    await ctx.addInitScript(({ prefs, id }) => {
      if (localStorage.getItem('harness-widgets.state')) return
      localStorage.setItem('harness-widgets.state', JSON.stringify(prefs))
      localStorage.setItem('harness-widgets.state.savedAt', String(Date.now()))
      localStorage.setItem('dsh.sessions.current', JSON.stringify({ sessionId: id }))
      localStorage.setItem('dsh.sessionPanel.pinned', 'true')
    }, { prefs, id:lab.ids[0] })
    const page = await ctx.newPage()
    page.setDefaultTimeout(6000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error' || /did not activate/.test(m.text())) errors.push(m.text().slice(0,190)) })
    const wait = ms => page.waitForTimeout(ms)
    const click = async (selector, ms=460) => { await page.locator(selector).first().click(); await wait(ms) }
    const visible = s => page.getByText(s, { exact:true }).filter({ visible:true }).first()
    const read = async key => (receipts[key] = await page.evaluate(measure))
    const load = async (first=false) => {
      if (first) await page.goto(lab.url, {waitUntil:'domcontentloaded',timeout:30000})
        .catch(error => { throw Error('Isolated browser launch failed: ' + error.name) })
      else await page.reload({waitUntil:'domcontentloaded',timeout:30000})
      await page.locator('[data-chat-flow] table').first().waitFor({state:'attached',timeout:18000})
      await wait(1600)
      if (await visible('继续').isVisible()) { await visible('继续').click(); await wait(700) }
      if (await visible('添加 API Key').isVisible()) await page.getByRole('button',{name:'关闭',exact:true}).last().click()
      await wait(500)
    }
    const size = async (width,height) => { await page.setViewportSize({width,height}); await wait(1050) }
    const shot = name => page.screenshot({ path:path.join(OUT, name + '.png') })
    const heatmapTotal = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('harness-widgets.heatmap') || '{}')).reduce((a,n)=>a+Number(n),0))
    await load(true)
    const usage3 = receipts.usage3 = await heatmapTotal()
    r.check(usage3 === 3*11456, 'actual 3 committed steps contribute exactly 34368 tokens to local usage', usage3)
    const initial = await read('initial')
    r.check(initial.stacked && initial.native === 'docked', 'both visible and hit-testable, panel above the deck')
    r.check(initial.fullWidth && initial.centered, 'the composer and chat stay centered in the unclaimed column')
    await shot('both')
    const closePanel = receipts.closePanel = await recordSummary(page, () => click(PANEL, 620))
    r.check(closePanel.intermediate >= 2 && closePanel.earlyExit && closePanel.skew < 1,
      'widgets start moving with the native fade and both decks track on exit',
      JSON.stringify({ middle: closePanel.intermediate, early: closePanel.earlyExit, skew: closePanel.skew,
        gap: closePanel.maxSampleGapMs, tracks: closePanel.exiting }))
    const tracks = closePanel.exiting?.tracks
    r.check(tracks?.length === 2 && tracks[0].duration > 0 && tracks[0].duration === tracks[1].duration
      && tracks[0].first === tracks[1].first && tracks[0].first !== 'none',
      'the native exit starts both widget tracks with the same distance and duration', JSON.stringify(tracks))
    const alone = await read('widgets')
    r.check(!alone.panel && alone.railOpen && alone.first?.hit && alone.rail.y < initial.rail.y, 'closing the panel releases its height')
    const openPanel = receipts.openPanel = await recordSummary(page, () => click(PANEL, 620))
    r.check(openPanel.intermediate >= 2 && openPanel.skew < 1, 'widget decks glide down together on entry',
      JSON.stringify({ middle: openPanel.intermediate, skew: openPanel.skew, gap: openPanel.maxSampleGapMs }))
    const reveal = openPanel.reveal
    r.check(reveal?.ownsPanel && (reveal.alpha > .02 || (reveal.frames >= 2 && reveal.firstTop <= openPanel.from + 1)),
      'the entering panel owns input and its transparent first frame retains the old card area', JSON.stringify(reveal))
    const again = await read('restored')
    r.check(again.stacked && again.pad === alone.pad, 'reopening does not double the inset')
    await click(WIDGETS, 900)
    const native = await read('native')
    r.check(native.panel?.hit && !native.railOpen && native.pin === again.pin && native.fullWidth, 'closing widgets leaves the native panel alone')
    await click(PANEL)
    r.check(!(await read('neither')).panel, 'both surfaces can be closed')
    await click(WIDGETS, 920)
    r.check(!(await read('widgetsFirst')).panel, 'opening widgets does not change pinning')
    await click(PANEL)
    r.check((await read('panelSecond')).stacked, 'either opening order works')

    const tasks = async n => {
      await page.evaluate(n => window.__railTasks(n), n)
      await wait(600)
    }
    const rows = page.locator('[data-activity-row]')
    await tasks(6)
    const six = await read('six')
    r.check(await rows.count() === 6 && six.stacked && six.rail.y > initial.rail.y && six.pad === initial.pad,
      'six activities keep the native list above the rail without a second horizontal inset')
    await shot('six')
    // No mousemove between changes. A growing panel may either put a
    // different tile under the pointer or cover the old position completely.
    const cursor = { x:six.first.x + six.first.w / 2, y:six.first.y + six.first.h * .72 }
    const pointed = () => page.evaluate(({x,y}) => {
      const slots = [...document.querySelectorAll('.dsx-magnify-layer .dsx-stats-card-slot')]
      const hit = slots.indexOf(document.elementFromPoint(x,y)?.closest('.dsx-stats-card-slot'))
      const scale = slots.map(n => new DOMMatrixReadOnly(getComputedStyle(n).transform).a)
      const max = Math.max(...scale)
      return {hit, peak:scale.indexOf(max), max}
    },cursor)
    await page.mouse.move(cursor.x,cursor.y)
    await wait(500)
    const high = await pointed()
    await tasks(0)
    const low = await pointed()
    await tasks(6)
    const highAgain = await pointed()
    receipts.stationary = [high, low, highAgain]
    r.check(high.hit !== low.hit && highAgain.hit === high.hit &&
      receipts.stationary.every(v => v.hit >= 0 && v.hit === v.peak && v.max > 1.01),
      'stationary pointer follows the new tile after summary shrink and growth', JSON.stringify(receipts.stationary))
    await tasks(0)
    await page.mouse.move(cursor.x,initial.first.y+initial.first.h/2)
    await wait(500)
    await tasks(6)
    r.check(await page.locator('.dsx-wave-on').count() === 0,
      'summary growth releases the wave if the panel takes the pointer')
    await page.mouse.move(730,410)
    await tasks(20)
    const fold = page.locator('[data-activity-fold]')
    await fold.click()
    await wait(620)
    const tall = await read('tall')
    r.check(await rows.count() === 20 && tall.stacked && tall.rail.y > six.rail.y && tall.rail.h >= tall.first.h,
      'the native expanded summary still leaves usable rows')
    const panel = page.locator('[data-session-panel]')
    await panel.hover()
    await page.mouse.wheel(0,900)
    await wait(500)
    const scrollable = await panel.evaluate(el => el.scrollTop>0 && el.scrollTop+el.clientHeight>=el.scrollHeight-1)
    r.check(scrollable && await page.locator('.dsx-stats-rail').evaluate(el=>el.scrollTop===0), 'summary reaches its last row without scrolling the rail')
    await fold.click()
    await wait(550)
    r.check((await read('folded')).rail.y<six.rail.y && await rows.count()===0, 'native fold button gives back the space')
    await tasks(0)
    r.check(Math.abs((await read('shortAgain')).rail.y-initial.rail.y) < 1, 'no stale gap after summary shrinks')
    // The Trajectory composer is absolute. Re-enter Chat to check that
    // no overlay marker or stale panel displacement survives the switch.
    await page.getByRole('tab',{name:'轨迹',exact:true}).click()
    if (nativeCss) {
      // DSH 0.4's actual host uses the same composer.bar fallback in both views.
      // Verify the selected tab, visible actual composer and geometry; do not
      // require the removed 0.3 overlay marker on the guarded native cohort.
      await page.getByRole('tab',{name:'轨迹',exact:true,selected:true}).waitFor({state:'visible'})
      await page.locator('[data-composer-card]').waitFor({state:'visible'})
    } else {
      await page.locator('[data-conversation-composer-overlay]').waitFor({state:'attached'})
    }
    await wait(680)
    const pathView = await read('trajectory')
    r.check(!pathView.panel && pathView.input && Math.abs(pathView.input.x-initial.input.x)<1 &&
      Math.abs(pathView.input.w-initial.input.w)<1 && pathView.input.x+pathView.input.w<pathView.rail.x,
      'trajectory composer stays in line with chat and clear of widgets', JSON.stringify(pathView.input))
    await page.getByRole('tab',{name:'对话',exact:true}).click()
    await wait(700)
    const back = await read('backToChat')
    r.check(back.stacked && back.centered && !await page.locator('[data-dsx-overlay-seat]').count(),
      'chat restores its sticky composer, summary and original alignment')
    for (const [width,height] of [[1920,1080],[1580,960],[1366,768],[1280,720],[1120,680]]) {
      await size(width,height)
      const at = await read('width'+width)
      r.check(at.fullWidth && at.centered && (!at.panel || at.stacked), 'width ' + width + ' preserves the reading measure and alignment')
      if (width === 1280) {
        await click(PANEL)
        const overlay = await read('overlay')
        r.check(overlay.native === 'overlay' && overlay.stacked, 'a narrow host keeps its own overlay button')
        await page.mouse.click(620,400)
        await wait(450)
        const dismissed = await read('dismissed')
        r.check(!dismissed.panel && dismissed.first.hit, 'clicking outside dismisses only the overlay')
      }
    }
    await size(1707,1020)
    const barFill = async () => page.locator('.dsx-stats-rail .dsx-bar').evaluateAll(list => {
      if (list.length !== 15) return null
      const [a,b] = list.map(el=>el.getBoundingClientRect())
      return a.width / (b.left - a.left)
    })
    const baseFill = await barFill()
    const handle = page.locator('[data-width-handle="right"]').first()
    const h = await handle.boundingBox()
    if (h && h.width > 0) {
      await page.mouse.move(h.x + h.width/2,h.y+140)
      await page.mouse.down()
      await page.mouse.move(h.x + h.width/2 + 152,h.y+140,{steps:16})
      await page.mouse.up()
      await wait(880)
      const resized = await read('drag')
      r.check(resized.width > initial.width + 100 && resized.fullWidth && resized.rail.w < initial.rail.w, 'widening the text yields grid columns, not text width')
      const newFill = await barFill()
      r.check(Math.abs(baseFill - .72) < .01 && Math.abs(newFill - .72) < .01,
        'month bars keep their fill ratio when the chat resizes', JSON.stringify([baseFill,newFill]))
      const wide = await handle.boundingBox()
      const x = wide.x + wide.width/2
      await page.mouse.move(x,wide.y+140)
      await page.mouse.down()
      await page.mouse.move(x + initial.width - resized.width,wide.y+140,{steps:16})
      await page.mouse.up()
      await wait(1020)
      const reset = await read('reset')
      r.check(reset.fullWidth && reset.rail.w === initial.rail.w, 'original grid returns after the reverse drag')
    } else r.check(false,'right width handle present')
    const slots = page.locator(SLOT)
    const count = await slots.count()
    r.check(await slots.last().evaluate(el => getComputedStyle(el).visibility === 'visible' && el.getBoundingClientRect().bottom <= innerHeight), 'last card is exposed before the pointer trial')
    const moveTo = async idx => {
      const b = await slots.nth(idx).boundingBox()
      await page.mouse.move(b.x + b.width/2,b.y+b.height/2)
      await wait(500)
      return page.locator('.dsx-magnify-layer .dsx-stats-card-slot').evaluateAll(nodes =>
        nodes.map(n => new DOMMatrixReadOnly(getComputedStyle(n).transform).a))
    }
    const rest = async () => { await page.mouse.move(730,410); await wait(550) }
    const first = await moveTo(0)
    r.check(first[0] > 1.048 && first[0] > first[1] && first[1] > 1, 'peak and graded neighbours')
    await shot('wave')
    await rest()
    const last = await moveTo(count-1)
    r.check(last[count-1] > 1.048 && Math.max(...last) === last[count-1], 'a trailing card owns its peak')
    await rest()
    r.check(await page.locator('.dsx-wave-on').count() === 0,'leaving releases the wave')
    // The separate file sidebar covers the deck, unlike the summary.
    // A stale "covered" flag used to persist until the next data poll.
    await page.getByRole('button',{name:'打开右侧边栏',exact:true}).click()
    await wait(1070)
    await page.mouse.move(1600,230)
    await wait(240)
    r.check(await page.locator('.dsx-magnify-layer[data-yielded]').count() === 1 &&
      await page.locator('.dsx-wave-on').count() === 0, 'file sidebar owns the pointer while covering the rail')
    await page.getByRole('button',{name:'收起右侧边栏',exact:true}).click()
    await page.waitForFunction(() => document.querySelector('[class$="_rightbarCol"]')?.getBoundingClientRect().width === 0)
    await wait(450)
    const recovered = await moveTo(0)
    r.check(recovered[0] > 1.045 && await page.locator('.dsx-wave-on').count() === 1, 'first hover after file sidebar close reaches the deck')
    await rest()
    const tile = await page.locator('.dsx-stats-rail .dsx-stats-add').boundingBox()
    await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2)
    await wait(470)
    await page.locator('.dsx-magnify-layer .dsx-stats-add').click()
    await wait(700)
    r.check(await page.locator('.dsx-tabbar').isVisible(), 'moving settings tile opens the Widgets section')
    await page.keyboard.press('Escape')
    await rest()
    await size(1707,630)
    const beforeScroll = await page.locator('.dsx-stats-rail').evaluate(e => e.scrollTop)
    const top = await slots.first().boundingBox()
    await page.mouse.move(top.x+46, top.y+46)
    await wait(360)
    await page.mouse.wheel(0,115)
    await wait(720)
    const afterScroll = await page.locator('.dsx-stats-rail').evaluate(e => e.scrollTop)
    r.check(afterScroll > beforeScroll && await page.locator(SLOT + '.dsx-slot-cut').count() > 0, 'wheel over the magnifier advances a row and hides the cut cards')
    await rest()
    await size(1707,1020)
    await page.getByRole('button', {name:'账号菜单'}).click()
    await page.locator('[role=menu]').getByText('设置', {exact:true}).click()
    const nav = page.locator('[data-dsx-nav="widgets"]')
    await nav.waitFor()
    const glyph = await nav.evaluate(row => ({
      icons: [...row.querySelectorAll('svg')].filter(s=>s.getBoundingClientRect().width>0).length,
      own: !!row.querySelector('[data-slot="settings.section.icon"] [data-plugin="dsh-widgets"] svg'),
      before: getComputedStyle(row,'::before').content,
    }))
    r.check(glyph.icons === 1 && glyph.own && glyph.before === 'none', 'one native Widgets icon and no duplicate gear',JSON.stringify(glyph))
    await page.locator('[class*="_navList"]').first().screenshot({path:path.join(OUT,'settings.png')})
    await nav.click()
    await visible('组件市场').click()
    await page.locator('.dsx-search').fill('平均步数')
    await page.locator('.dsx-mkt').getByText('平均步数',{exact:true}).first().click()
    await wait(520)
    const market = page.locator('.dsx-mkt')
    r.check((await market.innerText()).includes('1.0'), 'standalone package reads live stats in preview')
    await market.getByText('添加',{exact:true}).click()
    await visible('已装组件').click()
    await wait(320)
    r.check(await page.locator('.dsx-order-row').getByText('平均步数',{exact:true}).count() === 1,'added instance appears in configuration')
    await visible('外观与布局').click()
    await wait(250)
    r.check(await page.locator('.dsx-set-group').count() > 0,'appearance tab opens')
    const guard = receipts.streamSwitch = await checkCompatibility(page)
    r.check(guard.enabled && guard.active.every(n => nativeCss ? n === 0 : n > 0) && guard.off.every(n => n === 0) && guard.clean &&
      JSON.stringify(guard.restored) === JSON.stringify(guard.active),
      nativeCss ? 'unrecognized chat CSS stays native on both switch states' : 'recognized chat rules restore on switch off and reactivate without a reload', JSON.stringify(guard))
    await page.keyboard.press('Escape')
    await wait(440)
    const rules = receipts.equivalence = await page.evaluate(compareRules)
    r.check(rules.summary.map(x=>x.changed).join(',') === (nativeCss ? '0,0,0,0' : '6,2,6,0') &&
      rules.summary.every(x=>x.declarations === 0) && rules.states.length === 8 &&
      rules.states.every(x=>x[2] === (nativeCss ? 0 : 14) && !x[3].length),
      'empty, steering, text, reorder and removal states match native CSS. SessionPanel stays unchanged', JSON.stringify(rules))
    const signatures = receipts.signatures = await page.evaluate(checkVersionGuard)
    r.check((nativeCss ? signatures.before === 0 : signatures.before > 0) && signatures.after === signatures.before &&
      signatures.states.length === 5 && signatures.states.every(s => !s.during && s.after === signatures.before),
      nativeCss ? 'unknown host revisions never activate the compatibility pass' : 'host revision, in-place text, owner, path and duplicate sheets all disengage and restore the compatibility pass',
      JSON.stringify(signatures))
    const sample = page.locator(SLOT).filter({hasText:'平均步数'})
    r.check(await sample.count() === 1,'example on the rail')
    await load()
    r.check(await sample.count() === 1,'user placement survives a complete client reload')
    const reloadUsage = receipts.reloadUsage = await heatmapTotal()
    r.check(reloadUsage === usage3, 'reload does not duplicate previously accounted usage', reloadUsage)

    const change = async (id, overrides = {}) => {
      await page.evaluate(({id, cfg}) => {
        localStorage.setItem('dsh.sessions.current', JSON.stringify({sessionId:id}))
        localStorage.setItem('harness-widgets.state', JSON.stringify(cfg))
        localStorage.setItem('harness-widgets.state.savedAt', String(Date.now()))
        localStorage.setItem('dsh.sessionPanel.pinned', 'false')
        localStorage.removeItem('dsh.conversation.contentWidth')
      }, {id,cfg:{...prefs,...overrides}})
      await load()
    }
    // A saved external card can precede its module. Exercise registration
    // through the public API of the actual host-loaded client, including a
    // duplicate attempt, repeated cleanup and a reload while absent.
    const keys = ['cache@2x2','lab-late@2x2','counts@2x2']
    await change(lab.ids[0], {installed:keys,order:keys})
    const register = async () => page.evaluate(() => {
      const api = window.__railRegistry
      const locale = {
        zh:{'widget.lab-late.name':'延迟注册示例','widget.lab-late.desc':'示例描述'},
        en:{'widget.lab-late.name':'Late registration','widget.lab-late.desc':'Sample description'},
      }
      const name = () => api.widgetText('widget.lab-late.name')
      const widget = api.defineWidget({
        id:'lab-late', builtin:false, name, desc:()=>api.widgetText('widget.lab-late.desc'),
        render:()=>({title:name(),value:'42'}),
      })
      const unit = {widget,manifest:{id:widget.id,order:800,locale}}
      const rejects = (u, rule) => {
        try { const undo = api.registerExternalUnit(u); undo(); return false }
        catch (e) { return String(e.message).includes(rule) }
      }
      const denied = rejects({...unit,widget:{...widget,builtin:true}}, 'R4') &&
        rejects({...unit,manifest:{...unit.manifest,defaultInstalled:true}}, 'R4')
      window.__removeLabLate = api.registerExternalUnit(unit)
      const dup = rejects(unit,'R3')
      return {denied,dup,ids:api.externalUnits().map(u=>u.widget.id)}
    })
    r.check(await slots.count()===2, 'missing external registration does not reserve a tile')
    const registered = await register()
    await wait(380)
    r.check(registered.denied && registered.dup && registered.ids.join(',')==='lab-late,steps-per-turn',
      'registry refuses duplicate and builtin claims and honors external order')
    r.check(await slots.count()===3 && (await slots.nth(1).innerText()).includes('延迟注册示例'),
      'a late registration restores its title and saved position')
    const disposed = await page.evaluate(() => {
      window.__removeLabLate()
      window.__removeLabLate()
      const api = window.__railRegistry
      return api.externalUnits().length===1 && api.widgetText('widget.lab-late.name')!=='延迟注册示例'
    })
    await wait(400)
    r.check(disposed && await slots.count()===2,'unload removes the entry and translation, repeated cleanup is safe')
    await click(WIDGETS,850)
    await click(WIDGETS,850)
    await load()
    await register()
    await wait(380)
    r.check(await slots.count()===3 && (await slots.nth(1).innerText()).includes('延迟注册示例'),
      'saved position survives an edit and reload while the plugin is absent')

    // Hold the old response until the next session has rendered. The
    // synthetic compaction summary deliberately lacks recent timestamps.
    const readers = ['cache-trend@2x2','context@2x2','tool@2x2']
    await change(lab.ids[1], {installed:readers,order:readers})
    const trend = page.locator(SLOT).filter({hasText:'缓存趋势'})
    const folds = page.locator(SLOT).filter({hasText:'上下文压缩'})
    const tools = page.locator(SLOT).filter({hasText:'工具调用'})
    const readFold = async () => ({
      trend: (await trend.innerText()).split('\n'),
      context: (await folds.innerText()).split('\n'),
      tools: await tools.count() ? await tools.innerText() : '',
    })
    const gates = lab.ids.map(() => {
      let release
      const pending = new Promise(resolve => { release = resolve })
      return {release,pending,count:0}
    })
    const gate = async route => {
      const i = lab.ids.indexOf(new URL(route.request().url()).searchParams.get('session'))
      if (i < 0) return route.continue()
      gates[i].count++
      await gates[i].pending
      const payload = {
        available:true, turns:[{turn:1,rate:.83},{turn:i?240:3,rate:i ? .13 : .34}],
        compactions:{count:i?8:2,reclaimed:120,items:3,recent:[]},
        tools:{calls:i?45:7,tools:2,failures:1},
      }
      try { await route.fulfill({ json:payload }) }
      catch (error) { if (!i) throw error } // Old requests may already be aborted.
    }
    const suspended = async i => {
      for (let n=0;n<50 && !gates[i].count;n++) await wait(60)
      if (!gates[i].count) throw Error('No pending request for session '+i)
    }
    const pattern = '**/api/widgets-cache-turns*'
    await page.route(pattern,gate)
    try {
      receipts.sessionA = await readFold()
      r.check(receipts.sessionA.trend.at(-1)==='240', 'whole log is available without paging in old messages')
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      await suspended(1)
      await page.locator('[data-row-key="session:'+lab.ids[0]+'"]').click()
      await suspended(0)
      await wait(650)
      receipts.pendingB = await readFold()
      r.check(!receipts.pendingB.trend.includes('240'), 'switch clears stale whole-log data while the new request is pending')
      gates[0].release()
      await tools.waitFor()
      await wait(650)
      const latest = receipts.sessionB = await readFold()
      r.check(latest.trend.includes('34%') && latest.trend.at(-1)==='3' && latest.context.includes('2') && latest.tools.includes('7 次'),
        'current cache, tool counts and compacted context render without a recent timestamp')
      gates[1].release()
      await wait(700)
      receipts.lateA = await readFold()
      r.check(JSON.stringify(receipts.lateA)===JSON.stringify(latest), 'late reply from the previous session cannot replace the current numbers')
    } finally {
      for (const g of gates) g.release()
      await page.unroute(pattern,gate)
    }

    await change(lab.ids[0], {wholeCards:false,realTime:false})
    r.check(await page.locator(SLOT + '.dsx-slot-cut').count() === 0 && (await read('noCut')).first.hit, 'whole cards OFF must not hide all slots')
    const snapped = await scrubRail(page,1)
    receipts.snapped = snapped.summary
    r.check(snapped.summary.writes > 0 && snapped.summary.writes < snapped.summary.moves, 'snapped mode avoids redundant writes')
    await page.emulateMedia({reducedMotion:'reduce'})
    await change(lab.ids[0])
    const reduced = await moveTo(0)
    await page.mouse.move(710,420)
    await wait(100)
    r.check(reduced[0] > 1.048 && await page.locator('.dsx-wave-on').count() === 0, 'reduced motion has no spring tail')
    const reducedPanel = receipts.reducedPanel = await recordSummary(page, () => click(PANEL, 620))
    r.check(reducedPanel.intermediate === 0 && reducedPanel.from !== reducedPanel.to, 'reduced motion skips the widget glide')
    await click(PANEL)
    await page.emulateMedia({reducedMotion:'no-preference'})
    if (process.argv.includes('--perf') || withStream) {
      for (const [i,id] of lab.ids.entries()) {
        await change(id)
        if (i === 1) {
          // Compare a new transcript child with the same chat fully paged in.
          // This records the host cost separately from the plugin assertion.
          const tail = await read('tail')
          receipts.messageTail = {turns:tail.turns, ...await styleFootprint(page, 'message')}
          for (let n=0;n<12;n++) {
            if ((await page.locator('[data-chat-turn]').first().getAttribute('data-chat-turn')) === '1') break
            await page.locator('[data-conversation-scroll]').evaluate(e=>e.scrollTop=0)
            await wait(600)
          }
          await page.locator('[data-conversation-scroll]').evaluate(e=>e.scrollTop=e.scrollHeight)
          await wait(650)
        }
        const n = i ? 240 : 3
        const st = await read('turns'+n)
        r.check(st.turns === n, 'measured rendered history, turns = '+n)
        if (i === 1) {
          const history = receipts.history = await inspectHistory(page)
          const fullUsage = receipts.fullUsage = await heatmapTotal()
          r.check(fullUsage === (3+240)*11456, 'both fully loaded sessions account exact committed tokens without duplication', fullUsage)
          r.check(history.every(a => (nativeCss ? a.far === 0 : a.far > 0) && a.visible === 0 && a.current === 0 &&
              a.rows === history[0].rows && Math.abs(a.height - history[0].height) < 2) &&
              Math.abs(history.at(-1).gap) < 2,
            'history is still reachable and keeps its exact height without skipping a visible or current message',
            JSON.stringify(history))
          const footprint = await styleFootprint(page)
          receipts.styleFootprint = footprint
          receipts.messageFull = {turns:st.turns, ...await styleFootprint(page, 'message')}
          if (!nativeCss) r.check(receipts.messageFull.elements < receipts.messageFull.nodes * .05,
            'appending a Markdown node does not restyle the full transcript', JSON.stringify(receipts.messageFull))
          else console.log('  observed native host message restyle (no optimization claim) — ' + JSON.stringify(receipts.messageFull))
          r.check(footprint.elements < footprint.nodes * .05, 'adding a chart does not restyle the transcript', JSON.stringify(footprint))
        }
        const {summary,points} = await scrubRail(page)
        receipts['scrub'+n] = {summary,points}
        r.check(summary.delivered > summary.moves * .75, 'wave follows the scrub', JSON.stringify(summary))
      }
    }
    if (withStream) {
      const { exerciseStream } = require('./lib/rail-stream.cjs')
      const beforeUsage = await heatmapTotal()
      const flow = receipts.stream = await exerciseStream(page, lab)
      await wait(800)
      const streamUsage = receipts.streamUsage = await heatmapTotal()
      r.check(streamUsage === beforeUsage + 216, 'stream settlement adds exactly explicit 216 fixture tokens (not intermediate chunks)', JSON.stringify({beforeUsage,streamUsage}))
      await load()
      r.check(await heatmapTotal() === streamUsage, 'stream settlement survives reload without double counting')
      r.check(flow.complete && flow.paragraphs === 15 && flow.lists === 15 && Math.abs(flow.gap) < 2,
        'all 153 stream chunks arrive, all paragraphs and list items render, tail stays attached')
      r.check(flow.overlap && flow.updatesDuringStream > 1, 'the wave actually updates while the host streams',
        JSON.stringify({count:flow.updatesDuringStream, spanMs:flow.updateSpanMs, ...flow.scrub.summary}))
    }
    r.check(errors.length === 0,'no page errors or module activation failures',errors.slice(0,3))
  } finally {
    fs.writeFileSync(path.join(OUT,'results.json'), JSON.stringify({receipts,errors},null,2)+'\n')
    await ctx?.close()
    await lab.stop()
  }
}

runAll([{name:'isolated DSH 0.3 interaction',run:exercise}])
  .then(code=>{process.exitCode=code}).finally(close)
