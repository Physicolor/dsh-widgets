import { strict as assert } from 'node:assert'
import { normalizeScheduleCatalog, subscribeScheduleChanged, nextActiveEntry, readScheduleCatalog } from '../src/client/data/schedule.ts'
const value=[{id:'active',title:'A',kind:'at',scheduledAt:'2027-01-01T00:00:00Z',status:'active'},{id:'paused',title:'P',scheduledAt:'2026-12-31T00:00:00Z',status:'paused'},{id:'ended',title:'E',scheduledAt:'2026-12-30T00:00:00Z',status:'ended'},{id:'old',title:'I',scheduledAt:'2027-01-01T00:00:00Z',status:'inactive'},{id:'unknown',title:'U',scheduledAt:'2027-01-01T00:00:00Z',status:'unknown'}]
const rows=normalizeScheduleCatalog(value)
assert.deepEqual(rows.map(x=>x.status),['active','inactive','inactive','inactive','inactive'])
assert.equal(nextActiveEntry(rows,Date.parse('2026-12-29T00:00:00Z')).id,'active')
let callback,disposals=0,calls=0
const remote={schedule:{catalog:async()=>({ok:true,value})},$on(event,listener){assert.equal(event,'schedule/changed');assert.equal(this,remote);callback=listener;return ()=>{disposals++}}}
const stop=subscribeScheduleChanged(remote,()=>{calls++});callback();assert.equal(calls,1);stop();assert.equal(disposals,1)
const fallback=subscribeScheduleChanged({schedule:{ $on(_e,handler){handler();return ()=>{disposals++}}}},()=>{calls++});assert.equal(calls,2);fallback();assert.equal(disposals,2)
assert.equal((await readScheduleCatalog(remote.schedule)).entries.length,5)
assert.equal((await readScheduleCatalog(undefined)).status,'unavailable')
console.log('schedule remote events and active-status compatibility passed')
