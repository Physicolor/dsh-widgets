/**
 * 0.4's public ChatNodeStore.values() replaced the legacy flattened surface.
 * Convert only recorded data; never reconstruct missing usage or timing.
 */
export type ChatCompat = { settled: readonly any[]; runningCalls: readonly any[] }
export function normalizeKeyedChat(nodes: readonly any[] | undefined): ChatCompat {
  const settled: any[] = [], runningCalls: any[] = []
  if (!Array.isArray(nodes)) return { settled, runningCalls }
  const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  const seenCalls = new Set<string>(), seenAssistants = new Set<string>(), seenCompactions = new Set<number>()
  const tool = (v: any): void => {
    if (!v || typeof v.callId !== 'string' || seenCalls.has(v.callId)) return
    seenCalls.add(v.callId)
    if (v.kind === 'tool-result') settled.push(v)
    else if ((v.phase === 'start' || v.phase === 'preparing') && finite(v.time)) runningCalls.push(v)
    if (Array.isArray(v.subCalls)) for (const child of v.subCalls) tool(child)
  }
  const compaction = (v: any): void => {
    if (v?.kind !== 'compaction' || !finite(v.seq) || seenCompactions.has(v.seq)) return
    seenCompactions.add(v.seq)
    settled.push(v)
  }
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue
    const data = node.data
    if (!data || typeof data !== 'object') continue
    if (node.kind === 'assistant-step') {
      const final = data.finalNode
      if (!final || final.kind !== 'assistant' || !finite(final.time)
        || !finite(final.turn) || !finite(final.step)) continue
      const key = `${final.turn}:${final.step}`
      if (seenAssistants.has(key)) continue
      seenAssistants.add(key)
      // The final presentation omits timing; its owning step supplies the
      // exact recorded start timestamp. No first-token estimate is invented.
      const start = node.location?.kind === 'step' ? node.location.step?.start?.time : undefined
      const timing = finite(start)
        ? { stepStartTime: start, completedTime: final.time, firstTokenTime: null }
        : undefined
      settled.push({ ...final, ...(timing === undefined ? {} : { timing }) })
    } else if ((node.kind === 'user' || node.kind === 'steering') && data.kind === node.kind && finite(data.time)) {
      settled.push(data)
    } else if (node.kind === 'tool-call') tool(data.root)
    else if (node.kind === 'compaction') compaction(data)
    else if (node.kind === 'manual-compaction') compaction(data.compaction)
  }
  settled.sort((a,b)=> (finite(a.seq) ? a.seq : 0) - (finite(b.seq) ? b.seq : 0))
  return { settled, runningCalls }
}
