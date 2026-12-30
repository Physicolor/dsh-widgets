/** Labelled utilization windows with quarter-scale guides. */

import * as React from 'react'
import { barMark } from './bar-mark'
import { CHART_TONES } from './theme'
import type { ChartProps } from './types'

export function BarsChart({ chart, scale }: ChartProps): React.ReactElement | null {
  // Bar height: a proportion of the card scale, computed here because `bars` is its
  // only consumer (it used to sit next to `scale` in ChartBlock's preamble).
  const h = Math.round(56 * scale)
  if (chart.kind === 'bars' && chart.bars) {
    // Keep one label under each equal column. The exact percentage is
    // available on hover, without crowding the bars themselves.
    const items = chart.bars.map((b, i) => {
      const ratio = Math.max(0, Math.min(1, b.ratio ?? b.value / (chart.max ?? 100)))
      const tone = CHART_TONES[b.tone ?? 'primary'] ?? CHART_TONES.primary
      const pct = Math.round(b.value ?? ratio * 100)
      return React.createElement('div', { key: i, title: `${b.label} ${pct}%`, style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 } },
        React.createElement('div', { style: { width: '100%', height: `${h}px`, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' } },
          barMark('bars', scale, ratio, tone, ratio >= 0.95 ? 0.9 : 0.85),
        ),
        React.createElement('div', { style: { fontSize: `${Math.round(9 * scale)}px`, color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'nowrap' } }, b.label),
      )
    })
    // Faint 25/50/75% reference lines behind the bars (overlap the bar area
    // only, never the labels), so each bar's height can be eyeballed against a
    // quarter scale without any value labels on the bars themselves.
    const gridLines = [0.25, 0.5, 0.75].map((p) =>
      React.createElement('div', { key: p, 'aria-hidden': true, style: { position: 'absolute', left: 0, right: 0, top: `${h * (1 - p)}px`, borderTop: '1px dashed var(--dsw-alias-label-tertiary)', opacity: 0.3, pointerEvents: 'none' } }),
    )
    return React.createElement('div', { style: { position: 'relative' } },
      ...gridLines,
      React.createElement('div', { style: { display: 'flex', alignItems: 'flex-end', position: 'relative' } }, items),
    )
  }
  return null
}