/**
 * Keep old turns in the DOM for search, selection, the host's paging anchors
 * and React. Let Chromium skip their descendants only while they are far away.
 * The browser still reveals content on a jump before the next observer fires.
 */
const FLOW = '[data-chat-flow] > [data-slot="conversation.chat.flow"]'
const ROW = ':is(.V4vHZW_flowItem, .EvIC1a_flowItem)[data-chat-turn]:is([data-chat-flow-kind="user"], [data-chat-flow-kind="turn-process"], [data-chat-flow-kind="assistant-step"], [data-chat-flow-kind="turn-tail"])'
const MIN_ITEMS = 120
const KEEP_TAIL = 16

function watchFlow(flow: Element, scroll: Element) {
  const saved = new Map<HTMLElement, { size: string; hadStyle: boolean }>()
  const release = (row: HTMLElement) => {
    const previous = saved.get(row)
    if (!previous) return
    if (row.style.contentVisibility === 'auto') row.style.removeProperty('content-visibility')
    if (row.style.containIntrinsicBlockSize === previous.size) row.style.removeProperty('contain-intrinsic-block-size')
    if (!previous.hadStyle && row.getAttribute('style') === '') row.removeAttribute('style')
    saved.delete(row)
  }
  // One snapshot per page of history. Continuous intersection tracking for
  // hundreds of rows would move the work back onto every scroll frame.
  const sight = new IntersectionObserver(entries => {
    sight.disconnect()
    for (const entry of entries) {
      const row = entry.target as HTMLElement
      const height = entry.boundingClientRect.height
      if (!row.isConnected || row.parentElement !== flow) continue
      if (entry.isIntersecting || !height) { release(row); continue }
      if (row.style.contentVisibility || row.style.containIntrinsicBlockSize || row.matches(':focus-within')) continue
      const hadStyle = row.hasAttribute('style')
      row.style.containIntrinsicBlockSize = 'auto ' + height + 'px'
      row.style.contentVisibility = 'auto'
      saved.set(row, {size: row.style.containIntrinsicBlockSize, hadStyle})
    }
  }, { root: scroll, rootMargin: '1200px 0px' })

  let timer = 0
  const clear = () => {
    sight.disconnect()
    sight.takeRecords()
    for (const row of saved.keys()) release(row)
  }
  const snapshot = () => {
    timer = 0
    if (!flow.isConnected || flow.childElementCount < MIN_ITEMS) { clear(); return }
    const list = flow.children
    const count = list.length - KEEP_TAIL
    for (let i = 0; i < list.length; i++) {
      const row = list[i]
      if (!(row instanceof HTMLElement)) continue
      if (i < count && row.matches(ROW)) sight.observe(row)
      else release(row)
    }
  }
  const schedule = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(snapshot, 220)
  }
  const turns = new MutationObserver(records => {
    for (const record of records) {
      for (const row of record.removedNodes) if (row instanceof HTMLElement) release(row)
    }
    schedule()
  })
  turns.observe(flow, { childList: true })
  scroll.addEventListener('scroll', schedule, { passive: true })
  // Line wraps invalidate the last known height. Restore native sizing while
  // dragging and take a fresh snapshot when the width settles.
  let width: number | undefined
  const size = new ResizeObserver(([entry]) => {
    const next = entry.contentRect.width
    if (width !== undefined && width !== next) { clear(); schedule() }
    width = next
  })
  size.observe(flow.parentElement!)
  schedule()
  return () => {
    window.clearTimeout(timer)
    scroll.removeEventListener('scroll', schedule)
    size.disconnect()
    turns.disconnect()
    clear()
  }
}

export function historyVisibility() {
  const flows = new Map<Element, () => void>()
  const supported = typeof IntersectionObserver !== 'undefined' && typeof ResizeObserver !== 'undefined'
    && CSS.supports('content-visibility', 'auto') && CSS.supports('contain-intrinsic-block-size', 'auto 1px')
  return {
    visit(item: Element) {
      const parent = item.parentElement
      if (!supported || !parent || flows.has(parent) || parent.childElementCount < MIN_ITEMS || !parent.matches(FLOW)) return
      const scroll = parent.closest('[data-conversation-scroll]')
      if (scroll) flows.set(parent, watchFlow(parent, scroll))
    },
    prune(all = false) {
      for (const [flow, stop] of flows) if (all || !flow.isConnected) {
        stop()
        flows.delete(flow)
      }
    },
  }
}
