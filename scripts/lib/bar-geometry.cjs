'use strict'

// One render in the existing gallery. Include both ends of the settings
// slider, every intermediate rail tier and the large settings preview.
async function barSweep(page, sizes = [...Array.from({length:13}, (_,i)=>100+10*i),285]) {
  return page.evaluate(async sizes => {
    const host = document.createElement('div')
    document.body.prepend(host)
    const root = ReactDOM.createRoot(host)
    const h = React.createElement
    const cells = []
    for (const unit of sizes) {
      for (const [count,wide] of [[3,false],[7,false],[15,false],[7,true],[15,true]]) {
        const bars = Array.from({length:count}, (_,i) => {
          const value = [100,75,50,25,0,45,90][i%7]
          return { label:count===3 ? ['5 小时','本周','本月'][i] : '12.'+(11+i), value, ratio:value/100 }
        })
        const out = {title:count===3?'用量':'Token 用量', chart:{kind:count===3?'bars':'barsV', bars},
          ...(wide ? {headRight:'MAX 24M  TOTAL 118M'} : {legend:'24M 118M'})}
        const key = [count,wide?'wide':'square',unit].join('-')
        cells.push(h('section',{key,'data-key':key},
          h(DSHGallery.CardBody,{out,unit,width:wide ? unit*2+10 : unit, pinBox:true, squircle:true})))
      }
    }
    try {
      ReactDOM.flushSync(()=>root.render(h('div',{style:{display:'flex',flexWrap:'wrap',gap:12}},cells)))
      await document.fonts.ready
      const rect = el => el.getBoundingClientRect()
      const result = Array.from(host.querySelectorAll('section'), cell => {
        const card = cell.querySelector('.dsx-stats-card')
        const bars = Array.from(cell.querySelectorAll('.dsx-bar'), rect)
        const box = rect(card)
        const css = getComputedStyle(card)
        const inset = parseFloat(css.paddingLeft)+parseFloat(css.borderLeftWidth)
        const width = box.width - 2*inset
        const bar = bars[0]
        const gap = bars[1].left - bar.right
        const labels = Array.from(cell.querySelectorAll('[title]'), el=>el.lastElementChild)
          .filter(el=>el?.textContent).map(rect)
        const outside = labels.some(b=>b.left<box.left+inset-.6 || b.right>box.right-inset+.6 || b.bottom>box.bottom+.6)
        return {key:cell.dataset.key, width, count:bars.length, bar:bar.width, gap, height:bar.height,
          fill:bar.width/(bar.width+gap), aspect:bar.width/bar.height,
          uneven:bars.some(b=>Math.abs(b.width-bar.width)>.05 || Math.abs(b.bottom-bar.bottom)>.05),
          error:Math.max(Math.abs(bars[1].height-bar.height*.75),Math.abs(bars[2].height-bar.height*.5)),
          outside, overlap:labels.some((b,i)=>i>0&&labels[i-1].right>b.left) }
      })
      if (result.length!==cells.length) throw Error('Missing bar fixtures')
      return result
    } finally { root.unmount(); host.remove() }
  },sizes)
}

module.exports = { barSweep }
