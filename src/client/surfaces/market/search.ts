/**
 * 组件市场 — the search predicate, as data in / boolean out.
 *
 * WHY THIS IS ITS OWN MODULE. The market lists GROUPS (a group card folds every
 * widget that shares a group id into one row), and the first implementation
 * filtered the GROUP LIST by the REPRESENTATIVE widget only — so a query that
 * named any other member of the group (「GPU」 when the first member is 轮次·步数)
 * or the group label itself (「系统」) matched nothing, even though the market was
 * showing that very group. The predicate is pure and React-free so the offline
 * gate (`scripts/verify-market-search.mjs`, G14) can pin the three things that
 * were broken: label matching, ANY-member matching, and the empty query.
 *
 * The caller passes the LOCALIZED strings (name/desc/label) because those come
 * from the widget registry, not from this module; keeping them as plain data is
 * what lets the gate run with no registry, no i18n and no DOM.
 */

/** One widget inside a group card. */
export interface MarketSearchMember {
  id: string
  /** Localized widget name. */
  name: string
  /** Localized one-line description. */
  desc: string
}

/** One market row: the group's representative + every widget it folds in. */
export interface MarketSearchGroup {
  /** The group id (e.g. `system`). */
  id: string
  /** Localized group label; the registry falls back to the first member's name. */
  label: string
  members: MarketSearchMember[]
}

export type MarketHit = { index: number; group: boolean; rank: number }

/** A category is a single entry during browsing. A search result opens the
 * actual matching widget, including an item that only matched by description.
 * Stable rank keeps registration order within each kind of match. */
export function marketSearchHits(group: MarketSearchGroup, query: string): MarketHit[] {
  const q = query.trim().toLowerCase()
  const label = group.label.toLowerCase()
  const category = [{ index: 0, group: true, rank: 0 }]
  if (!q || label === q) return category
  const hits: MarketHit[] = []
  group.members.forEach(({ name, id, desc }, index) => {
    const title = name.toLowerCase()
    const key = id.toLowerCase()
    const rank = title === q || key === q ? 0
      : title.includes(q) || key.includes(q) ? 1 : desc.toLowerCase().includes(q) ? 2 : -1
    if (rank >= 0) hits.push({ index, group: false, rank })
  })
  if (label.includes(q) && hits.length === 0) return category
  return hits
}

export function marketGroupMatches(group: MarketSearchGroup, query: string): boolean {
  return marketSearchHits(group, query).length > 0
}
