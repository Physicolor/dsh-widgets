import * as React from 'react'

/** Each column owns an equal slice of the plot, with no fixed horizontal
 * gutter. Reserve part of the slice as whitespace and cap sparse columns
 * against the card scale. Only the data ratio animates: the containing
 * plot already excludes labels and resizes immediately with the tile. */
export function barMark(
  kind: 'bars' | 'barsV', scale: number, ratio: number, background: string, opacity: number,
): React.ReactElement {
  const daily = kind === 'barsV'
  return React.createElement('div', {
    className: 'dsx-bar',
    style: {
      width: daily ? '72%' : '55%',
      maxWidth: (daily ? 22 : 24) * scale,
      height: `${ratio * 100}%`,
      minHeight: daily && ratio === 0 ? Math.max(2, 3 * scale) : 2,
      borderRadius: (daily ? 4 : 5) * scale,
      background,
      opacity,
    },
  })
}
