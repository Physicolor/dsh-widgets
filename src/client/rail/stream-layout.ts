/**
 * A reversible compatibility treatment for the three affected DSH 0.3 chat
 * stylesheets. Editing the CSSOM before the first chat mounts matters: Blink
 * records dependencies on every descendant it visits for :has(). A later
 * override cannot remove those dependencies. Do not touch the source CSS,
 * session panel or transition declarations. Unknown sheets pass through.
 */
import { historyVisibility } from './history-visibility'

const NODE_SLOT = '[data-slot="conversation.chat.node"]'
const OVERLAY = '[data-conversation-composer-overlay]'
const EMPTY = ':has(> [data-slot="conversation.chat.node"]:empty)'
const BATCH = ':has(> [data-slot="conversation.chat.node"] > [data-chat-steering-batch])'
const FIRST = ':has(> [data-slot="conversation.chat.node"] > [data-chat-steering-batch="start"])'
const QUESTION = ':is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"])'
const FOLLOWING = ':has(~ ' + QUESTION + ')'
const ONLY_OLDER = ':nth-last-child(n+2 of :where([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]))'
const FLAG = 'data-dsx-chat-state'
const OVER = 'data-dsx-chat-overlay'
const slotFlag = (flag: string) => '[' + FLAG + '][' + FLAG + '~="' + flag + '"]'  // original specificity 0,2,0

type Patch = { rule: CSSStyleRule; before: string; current: string }
type Plan = { owner: string; signature: number; count: number; changes: [string, string, number][] }

// These flags are on the chat root, six levels below the scroll body.
// Keep native :has() timing for scroll anchoring, while avoiding a walk
// through the messages below the chat root. Extra slot wrappers are allowed.
const SCROLL_FLAGS = '[data-conversation-overscroll], [data-conversation-scroll-anchor]'
const DEPTHS = [5, 6, 7]
function scrollLookup(attr: string): [string, string, number] {
  const selector = '[' + attr + '="none"]'
  const paths = DEPTHS.map(n => '> ' + '* > '.repeat(n - 1) + selector)
  return [':has(' + selector + ')', ':has(' + paths.join(', ') + ')', 1]
}

const plans: Record<string, Plan> = {
  'src/client/chat/ChatView.module.css': {
    owner: '@deepseek-ai/dsh-client-ui-chat', signature: -1961026882, count: 6,
    changes: [[EMPTY, slotFlag('empty'), 9], [BATCH, slotFlag('steering'), 3], [FIRST, slotFlag('first'), 1]],
  },
  'src/client/chat/MessageIconActions.module.css': {
    owner: '@deepseek-ai/dsh-client-ui-chat', signature: -1924975698, count: 2,
    changes: [[QUESTION + FOLLOWING, QUESTION + ONLY_OLDER, 3]],
  },
  'src/client/skeleton/ConversationRoot.module.css': {
    owner: '@deepseek-ai/dsh-client-ui-conversation', signature: 909008976, count: 6,
    changes: [
      [':has(' + OVERLAY + ')', '[' + OVER + ']', 5],
      scrollLookup('data-conversation-overscroll'), scrollLookup('data-conversation-scroll-anchor'),
    ],
  },
}

// Compatibility key for the exact inline CSS from DSH 0.3.0-rc.3. Also
// verify the owner, file path, selectors and occurrence counts independently.
function revision(text: string): number {
  let value = 0
  for (let i = 0; i < text.length; i++) value = (Math.imul(value, 31) + text.charCodeAt(i)) | 0
  return value
}

function restore(changes: Patch[]): void {
  for (const { rule, before, current } of changes) {
    if (rule.selectorText === current) rule.selectorText = before
  }
}

function prepare(tag: HTMLStyleElement, plan: Plan, signature: number): Patch[] {
  if (!tag.sheet || tag.dataset.plugin !== plan.owner || revision(tag.textContent ?? '') !== signature) return []
  const found: Patch[] = []
  const counts = plan.changes.map(() => 0)
  const rules = Array.from(tag.sheet.cssRules).flatMap(rule =>
    rule instanceof CSSMediaRule && rule.conditionText === '(hover: hover)' ? Array.from(rule.cssRules) : [rule])
  for (const rule of rules) {
    if (!(rule instanceof CSSStyleRule)) continue
    const before = rule.selectorText
    let current = before
    plan.changes.forEach(([test, next], index) => {
      const parts = current.split(test)
      counts[index] += parts.length - 1
      current = parts.join(next)
    })
    if (before !== current) found.push({ rule, before, current })
  }
  if (found.length !== plan.count || plan.changes.some(([, , n], i) => counts[i] !== n)) return []
  try {
    for (const edit of found) {
      edit.rule.selectorText = edit.current
      if (edit.rule.selectorText !== edit.current) {
        edit.rule.selectorText = edit.before
        throw Error('Selector unavailable')
      }
    }
  } catch {
    restore(found)
    return []
  }
  return found
}

function updateItem(item: Element): void {
  let empty = false, steering = false, first = false
  for (const slot of item.children) {
    if (slot.getAttribute('data-slot') !== 'conversation.chat.node') continue
    if (slot.matches(':empty')) empty = true
    for (const n of slot.children) {
      const batch = n.getAttribute('data-chat-steering-batch')
      if (batch !== null) steering = true
      if (batch === 'start') first = true
    }
  }
  const tokens = [empty && 'empty', steering && 'steering', first && 'first'].filter(Boolean).join(' ')
  if (tokens) {
    if (item.getAttribute(FLAG) !== tokens) item.setAttribute(FLAG, tokens)
  } else if (item.hasAttribute(FLAG)) item.removeAttribute(FLAG)
}

function observeChat(changes: Patch[]): () => void {
  const scroll = changes.filter(item => /:has\(\[data-conversation-(?:overscroll|scroll-anchor)/.test(item.before))
  const checkDepth = (flag: Element) => {
    let depth = 0
    for (let el = flag.parentElement; el; el = el.parentElement) {
      depth++
      if (el.matches('.an3WzG_scrollBody, .wSkVaW_scrollBody') && !DEPTHS.includes(depth)) {
        // An extension changed the nesting. Leave these two rules native
        // for the rest of the session, including future attribute updates.
        restore(scroll)
        scroll.length = 0
        break
      }
    }
  }
  const history = historyVisibility()
  const refresh = (item: Element) => { updateItem(item); history.visit(item) }
  const overlays = new Set<Element>()
  const updateOverlays = () => {
    const next = new Set<Element>()
    for (const overlay of document.querySelectorAll(OVERLAY)) {
      for (let el = overlay.parentElement; el; el = el.parentElement) {
        if (el.matches('.an3WzG_root, .an3WzG_scrollBody, .an3WzG_viewArea, .wSkVaW_root, .wSkVaW_scrollBody, .wSkVaW_viewArea')) next.add(el)
      }
    }
    for (const el of overlays) if (!next.has(el)) el.removeAttribute(OVER)
    overlays.clear()
    for (const el of next) { el.toggleAttribute(OVER, true); overlays.add(el) }
  }

  const content = new MutationObserver(records => {
    const items = new Set<Element>()
    let overlayChange = false
    for (const record of records) {
      const target = record.target instanceof Element ? record.target : record.target.parentElement
      if (!target) continue
      if (record.type === 'characterData') {
        // :empty depends on direct text nodes, not text inside Markdown.
        if (target.matches(NODE_SLOT) && target.parentElement) items.add(target.parentElement)
        continue
      }
      if (record.attributeName === 'data-conversation-overscroll' || record.attributeName === 'data-conversation-scroll-anchor') {
        if (scroll.length) checkDepth(target)
        continue
      }
      if (record.attributeName === 'data-conversation-composer-overlay') {
        overlayChange = true
        continue
      }
      if (record.attributeName === 'data-chat-steering-batch') {
        const slot = target.parentElement
        if (slot?.matches(NODE_SLOT) && slot.parentElement) items.add(slot.parentElement)
        continue
      }
      if (target.matches(NODE_SLOT) || record.attributeName === 'data-slot') {
        if (target.parentElement) items.add(target.parentElement)
        continue
      }
      // Only structural changes above the message body matter here. Do
      // not walk the transcript, the card DOM or the incoming Markdown.
      if (target.closest(NODE_SLOT + ', .dsx-stats-rail, .dsx-magnify-layer')) continue
      for (const list of [record.addedNodes, record.removedNodes]) {
        for (const el of list) {
          if (!(el instanceof Element)) continue
          if (!overlayChange && (el.matches(OVERLAY) || el.querySelector(OVERLAY))) overlayChange = true
          if (el.matches(NODE_SLOT)) items.add(target)
          if (list !== record.addedNodes) continue
          if (scroll.length && el.matches(SCROLL_FLAGS)) checkDepth(el)
          for (const node of el.querySelectorAll(NODE_SLOT + ', ' + SCROLL_FLAGS)) {
            if (node.matches(NODE_SLOT) && node.parentElement) items.add(node.parentElement)
            else if (scroll.length) checkDepth(node)
          }
        }
      }
    }
    for (const item of items) if (item.isConnected) refresh(item)
    history.prune()
    if (overlayChange) updateOverlays()
  })
  for (const slot of document.querySelectorAll(NODE_SLOT)) if (slot.parentElement) refresh(slot.parentElement)
  updateOverlays()
  for (const flag of document.querySelectorAll(SCROLL_FLAGS)) checkDepth(flag)
  content.observe(document.body, { subtree: true, childList: true, characterData: true,
    attributeFilter: ['data-chat-steering-batch', 'data-conversation-composer-overlay', 'data-slot',
      'data-conversation-overscroll', 'data-conversation-scroll-anchor'] })
  return () => {
    content.disconnect()
    history.prune(true)
    for (const el of document.querySelectorAll('[' + FLAG + ']')) el.removeAttribute(FLAG)
    for (const el of overlays) el.removeAttribute(OVER)
    overlays.clear()
  }
}

export function installStreamLayout(): () => void {
  if (typeof document === 'undefined' || !document.head || !document.body || typeof MutationObserver === 'undefined'
      || typeof CSSStyleRule === 'undefined' || typeof CSS === 'undefined'
      || !CSS.supports('selector(' + ONLY_OLDER + ')')) return () => {}
  // Treat duplicate sheets during hot replacement as an unknown revision.
  // Track the actual nodes so a change to their owner/path cannot strand
  // two patched stylesheets after the third has been replaced.
  const files = Object.keys(plans)
  const known = new Set<HTMLStyleElement>()
  let stop: (() => void) | undefined
  const apply = () => {
    if (stop || known.size !== files.length) return
    const changes: Patch[] = []
    const byFile = new Map(Array.from(known, tag => [tag.dataset.path, tag]))
    if (byFile.size !== files.length) return
    // Recognize complete stylesheet cohorts, not a mix of files from different hosts.
    // 0.3.0-rc.3 desktop and npm CLI have different emitted text. Only these
    // exact observed signatures are candidates; prepare still verifies owners,
    // selector occurrence counts and the browser's accepted selector text.
    const revisions = [files.map(file => plans[file].signature), [53322772, -512984640, 1079677682]]
    const cohort = revisions.find(values => files.every((file, i) => {
      const tag = byFile.get(file)
      return tag && revision(tag.textContent ?? '') === values[i]
    }))
    if (!cohort) return
    for (const [index, file] of files.entries()) {
      const tag = byFile.get(file)
      if (!tag) { restore(changes); return }
      const edits = prepare(tag, plans[file], cohort[index])
      if (!edits.length) { restore(changes); return }
      changes.push(...edits)
    }
    const dispose = observeChat(changes)
    stop = () => {
      dispose()
      restore(changes)
      stop = undefined
    }
  }
  const visit = (tag: HTMLStyleElement, removed = false) => {
    const file = tag.dataset.path ?? ''
    const match = !removed && tag.isConnected && files.includes(file) && plans[file].owner === tag.dataset.plugin
    if (!match && !known.has(tag)) return
    stop?.()
    if (match) known.add(tag)
    else known.delete(tag)
  }
  const styles = new MutationObserver(records => {
    for (const record of records) {
      for (const el of record.removedNodes) if (el instanceof HTMLStyleElement) visit(el, true)
      for (const el of record.addedNodes) if (el instanceof HTMLStyleElement) visit(el)
      const target = record.type === 'characterData' ? record.target.parentElement : record.target
      if (target instanceof HTMLStyleElement) visit(target)
    }
    apply()
  })
  styles.observe(document.head, {
    childList: true, subtree: true, characterData: true, attributeFilter: ['data-plugin', 'data-path'],
  })
  for (const tag of document.querySelectorAll<HTMLStyleElement>('head style[data-plugin][data-path]')) visit(tag)
  apply()
  return () => {
    styles.disconnect()
    stop?.()
    known.clear()
  }
}
