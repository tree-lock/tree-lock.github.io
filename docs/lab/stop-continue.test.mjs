import assert from 'node:assert/strict'
import { simulate, voiceList } from '../assets/stop-continue.js'

for (const status of ['completed','cancelled','unknown']) {
  const frames = Array.from({length:8}, (_,i) => simulate(status,i))
  assert.deepEqual(frames.map(r => r.ms),[0,100,150,200,300,350,500,650])
  assert.deepEqual(frames.map(r => r.a.created.length),[0,0,1,2,2,2,2,2])
  assert.deepEqual(frames.map(r => r.a.rows.length),[0,0,0,0,1,2,2,2])
  assert.deepEqual(frames.map(r => r.b.intent).slice(0,6),[false,false,true,true,true,true])
  assert.ok(frames.slice(0,6).every(r => !r.b.created.length && r.b.read === null))
  assert.ok(frames.slice(0,7).every(r => !r.b.rows.length))
  const {a,b} = frames.at(-1)
  assert.deepEqual(a.rows,[18,19])
  assert.deepEqual(b.created,status === 'cancelled' ? [18] : [])
  assert.deepEqual(b.rows, status === 'cancelled' ? [18] : status === 'completed' ? [17] : [])
  assert.equal(b.read,status === 'completed' ? 17 : null)
  assert.equal(b.intent, status === 'unknown')
  assert.deepEqual(voiceList(a), [[0,2.159],[2.159,1.705],[3.864,2.293]])
  assert.deepEqual(voiceList(b),[[0,2.159],...({ unknown:[], completed:[[6.157,2.581]], cancelled:[[2.159,1.705]] })[status]])
  assert.deepEqual(simulate(status,3),frames[3])
}
assert.throws(() => simulate('unknown',8),RangeError)
assert.throws(() => simulate('fail'),RangeError)
console.log('第四期通过三种查询结果、连点去重、时序和助手试听检查')
