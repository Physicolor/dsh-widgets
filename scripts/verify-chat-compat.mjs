import { strict as assert } from 'node:assert'
import { normalizeKeyedChat } from '../src/client/data/chat-compat.ts'
const time=1700000000000
const a={ kind:'assistant-step', visibility:'hidden', location:{kind:'step',step:{start:{time}}}, data:{status:'settled', finalNode:{kind:'assistant',turn:1,step:1,seq:5,time:time+200,usage:{inputTokens:1200,cacheReadTokens:10000,outputTokens:256}}}}
const noStart={kind:'assistant-step',data:{finalNode:{kind:'assistant',turn:2,step:1,seq:8,time:time+400}}}
const running={kind:'assistant-step',data:{status:'running',turn:3,step:1,time:time+500}}
const child={kind:'tool-result',callId:'child',seq:7,time:time+350,callTime:time+300,isError:true,call:{name:'child'}}
const root={kind:'tool-result',callId:'root',seq:6,time:time+360,callTime:time+220,call:{name:'root'},subCalls:[child]}
const active={phase:'start',callId:'active',time:time+450,name:'wait',subCalls:[]}
const comp={kind:'compaction',seq:9,time:time+500,shadowedTokenCount:321}
const user={kind:'user',seq:1,time}
const nodes=[{kind:'user',data:user},a,{...a},noStart,running,{kind:'tool-call',data:{root}},{kind:'tool-call',data:{root:child}},{kind:'tool-call',data:{root:active}},{kind:'tool-call',data:{root:active}},{kind:'compaction',data:comp},{kind:'manual-compaction',data:{compaction:comp}},{kind:'unknown',data:{kind:'assistant',usage:{inputTokens:9999}}}]
const out=normalizeKeyedChat(nodes)
assert.deepEqual(out.settled.map(x=>x.seq),[1,5,6,7,8,9])
assert.deepEqual(out.settled[1].timing,{stepStartTime:time,firstTokenTime:null,completedTime:time+200})
assert.deepEqual(out.settled[1].usage,a.data.finalNode.usage)
assert.equal(out.settled[4].timing,undefined)
assert.equal(out.settled[4].usage,undefined)
assert.equal(out.runningCalls.length,1)
assert.equal(out.runningCalls[0].callId,'active')
assert.equal(a.data.finalNode.timing,undefined)
assert.deepEqual(normalizeKeyedChat(undefined),{settled:[],runningCalls:[]})
assert.deepEqual(normalizeKeyedChat([null,{}, {kind:'assistant-step',data:{finalNode:{kind:'assistant',turn:9,step:1}}}]),{settled:[],runningCalls:[]})
console.log('chat-compat: 10 assertions passed; keyed lifecycle, hidden data and missing evidence retained safely')
