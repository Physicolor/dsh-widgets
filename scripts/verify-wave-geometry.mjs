// A partial row packs from the right. Aim at the actual resting seats,
// including the last lone tile and mixed-width rows, in both motion modes.
import { strict as assert } from 'node:assert'
import { createWaveGeometry } from '../src/client/rail/wave/wave-geometry.ts'

let cases = 0
for (const columns of [1, 2, 3, 4]) {
  for (const pattern of ['s', 'sssss', 'sssssss', 'sswsws', 'wwswssw', 'sssswwws']) {
    for (const [side, pad, magnify] of [[100,4,1.05],[120,10,1.05],[150,24,1.2],[220,40,2]]) {
      const railW = columns * (side + pad) + pad
      const items = [...pattern].filter(s => s === 's' || columns > 1).map(s =>
        s === 'w' ? { size:'2x4', baseW:2*side+pad } : { size:'2x2', baseW:side })
      const g = createWaveGeometry({ columns, side, pad, magnify, railW, items, multi:columns > 1, realTime:true })
      const width = railW - 2 * pad
      assert.deepEqual(g.placeCards(items.map(() => 1)), g.staticLayout)
      for (const [i,seat] of g.staticLayout.entries()) {
        const x = width - seat.right - seat.w/2
        const y = seat.top - 2 + side/2
        for (const [u,v] of [[x,y],[g.nearest(x,g.xPts),g.nearest(y,g.yPts)]]) {
          const scales = g.scaleFor(u,v)
          assert.equal(scales[i], magnify, `wrong peak: ${columns} cols ${pattern} #${i}`)
          assert.equal(scales.filter(s => s === magnify).length, 1)
          const layout = g.placeCards(scales)
          for (const [j,box] of layout.entries()) {
            assert.equal(box.w, items[j].baseW * scales[j])
            for (const other of layout.slice(j+1)) {
              const gap = Math.max(box.right - other.right - other.w, other.right - box.right - box.w,
                box.top - other.top - other.h, other.top - box.top - box.h)
              assert.ok(gap >= pad - 1e-8, 'magnification must preserve the requested gap')
            }
          }
          cases++
        }
      }
      assert.equal(g.stepScale(3),1)
      assert.ok(g.stepScale(1) > g.stepScale(2))
    }
  }
}
console.log(`[wave-geometry] PASS — ${cases} pointer and snap positions`)

// A pointer above a displaced tile must peak on that *painted* tile. Test
// rounded transforms (the compositor receives four decimals) rather than a
// snapped centre. Cross both ends of wide cards, turn around and reuse storage.
let hits = 0, wide = 0, displaced = 0
for (const columns of [1, 2, 3, 4]) {
  for (const [side, pad, magnify] of [[120,10,1.05], [150,24,1.2], [220,4,1.4], [220,4,2]]) {
    const items = [...'swwsswswss'].filter(s => s === 's' || columns > 1).map(s =>
      s === 'w' ? { size:'2x4', baseW:2*side+pad } : { size:'2x2', baseW:side })
    const railW = columns * (side + pad) + pad
    const input = { columns, side, pad, magnify, railW, items, multi:columns>1, realTime:true }
    const g = createWaveGeometry(input)
    const rest = structuredClone(g.staticLayout)
    const width = railW - 2 * pad
    const buffer = []
    const stationary = createWaveGeometry({ ...input, magnify:1 })
    assert.deepEqual(g.layoutAt(side/2,side,0,buffer),rest)
    assert.deepEqual(stationary.layoutAt(0,side,1),rest)
    const quantum = side / 12
    for (let right = 0; right < width; right += quantum) {
      const x = width - right
      for (let y = 0; y < g.deckBottom; y += quantum) {
        const positions = g.layoutAt(x,y,1,buffer)
        const target = positions.find(b => b.right <= right && right <= b.right+b.w && b.top <= y+2 && y+2 <= b.top+b.h)
        if (!target) continue
        const peak = Math.round(1e4*target.s)
        for (const b of positions) {
          if (b !== target) assert.ok(Math.round(1e4*b.s)<peak, `lifted neighbour in ${columns} columns at ${x},${y}`)
        }
        hits++
        if (target.w > target.h*1.5) wide++
        const i = positions.indexOf(target)
        if (rest[i].top > y+2 || rest[i].top+rest[i].h < y+2 || rest[i].right > right || rest[i].right+rest[i].w < right) displaced++
      }
      const y = side * 1.5
      const saved = structuredClone(g.layoutAt(x,y,1,buffer))
      g.layoutAt(width - x, side * 3, .6, buffer)
      assert.deepEqual(g.layoutAt(x,y,1,buffer), saved, 'pointer reversal must not inherit the previous offset')
      const reference = g.placeCards(saved.map(b => b.s))
      for (const [i, tile] of saved.entries()) {
        for (const name of ['w','h','right','top']) {
          assert.ok(Math.abs(tile[name] - reference[i][name]) < 1e-7, 'gap, anchor or row height drifted')
        }
      }
    }
    assert.deepEqual(g.staticLayout, rest)
  }
}
assert.ok(hits > 10000 && wide > 1000 && displaced > 200)
console.log(`[wave-geometry] PASS — ${hits} occupied positions, ${wide} on wide cards, ${displaced} displaced`)
