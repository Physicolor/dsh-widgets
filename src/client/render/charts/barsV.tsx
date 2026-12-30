/** Vertical token history with dates on the outside columns. */

import * as React from 'react'
import { barMark } from './bar-mark'
import { CHART_TONES } from './theme'
import type { ChartProps } from './types'

export function BarsVChart({ chart, scale }: ChartProps): React.ReactElement | null {
  if (chart.kind === 'barsV' && chart.bars) {
    // Share the heatmap's vertical footprint. Reserve the date row and its
    // gap once, before mapping a ratio to the remaining plot height.
    const cell = Math.round((6 + 2) * scale) // same cell size as the heatmap
    const barAreaH = 7 * cell + 6 * 2         // = heatmap content height
    const labelH = Math.round(10 * scale)
    const plotH = Math.max(2, barAreaH - labelH - 3)
    const barMax = Math.max(1, ...chart.bars.map((b) => b.value))
    const last = chart.bars.length - 1
    const bars = chart.bars.map((b, i) => {
      const ratio = Math.max(0, Math.min(1, b.ratio ?? b.value / barMax))
      const tone = CHART_TONES[b.tone ?? 'primary'] ?? CHART_TONES.primary
      const active = (b.value ?? 0) > 0
      // Only the first and last columns carry a date label (bottom corners);
      // middle columns keep an empty spacer so they stay evenly sized.
      const label = (i === 0 || i === last) ? b.label : ''
      // The two dates can be wider than their bars. Align them to the
      // plot edges so the text grows inward, including on a 15-bar month.
      const alignSelf = i === 0 ? 'flex-start' : i === last ? 'flex-end' : 'center'
      return React.createElement('div', { key: i, title: `${b.label}: ${b.value} tok`, style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 3, height: '100%' } },
        React.createElement('div', { style: { width: '100%', height: plotH, flex: 'none', display: 'flex', justifyContent: 'center', alignItems: 'flex-end' } },
          barMark('barsV', scale, active ? ratio : 0, tone, active ? 0.85 : 0.18),
        ),
        React.createElement('div', { style: { fontSize: `${Math.round(9 * scale)}px`, color: 'var(--dsw-alias-label-tertiary)', lineHeight: 1, minHeight: labelH, alignSelf, whiteSpace: 'nowrap', display: 'flex', alignItems: 'flex-end' } }, label),
      )
    })
    return React.createElement('div', { style: { display: 'flex', alignItems: 'flex-end', height: `${barAreaH}px`, marginTop: `${Math.round(4 * scale)}px` } }, bars)
  }
  return null
}