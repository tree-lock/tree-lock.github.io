// Node.js 22.14+ 可直接执行 node --experimental-strip-types vad.test.ts
import assert from 'node:assert/strict'
import { createGate } from './vad.ts'

function session() {
  const calls: string[] = []
  const answers: ((action: 'wait' | 'resume' | 'stop') => void)[] = []
  const timers = new Map<number, { at: number; run: () => void }>()
  let now = 0, next = 0
  const gate = createGate({
    duck: () => calls.push('压低'),
    restore: () => calls.push('恢复'),
    interrupt: () => calls.push('停播'),
    classify: send => answers.push(send),
    setTimeout(run, ms) {
      const id = ++next
      timers.set(id, { at: now + ms, run })
      return id
    },
    clearTimeout: id => timers.delete(id)
  })
  function advance(ms: number) {
    now += ms
    for (const [id, timer] of timers) {
      if (timer.at > now) continue
      timers.delete(id)
      timer.run()
    }
  }
  return { ...gate, calls, answers, timers, advance }
}

// 两段会话同时收到人声。重复通知不再压低音量，也不重复发起判断。
{
  const a = session(), b = session()
  a.onVoiceStart()
  a.onVoiceStart()
  b.onVoiceStart()
  assert.equal(a.answers.length, 1)
  assert.equal(a.timers.size, 1)
  a.answers[0]('wait')
  assert.deepEqual(a.calls, ['压低'])
  b.answers[0]('resume')
  a.answers[0]('stop')
  a.answers[0]('resume')
  assert.deepEqual(a.calls, ['压低', '停播'])
  assert.deepEqual(b.calls, ['压低', '恢复'])
  assert.equal(a.timers.size + b.timers.size, 0)
}

// 第 599 毫秒仍拿不准。第 600 毫秒恢复，第一次的迟到结果不能影响第二次。
{
  const s = session()
  s.onVoiceStart()
  s.advance(599)
  s.answers[0]('wait')
  assert.deepEqual(s.calls, ['压低'])
  s.advance(1)
  assert.deepEqual(s.calls, ['压低', '恢复'])
  s.onVoiceStart()
  s.answers[0]('resume')
  s.answers[0]('stop')
  assert.deepEqual(s.calls, ['压低', '恢复', '压低'])
  assert.equal(s.timers.size, 1)
  s.answers[1]('stop')
  assert.deepEqual(s.calls, ['压低', '恢复', '压低', '停播'])
  assert.equal(s.timers.size, 0)
}

// 页面退出时释放计时器，同时让未完成的识别结果失效。
{
  const s = session()
  s.onVoiceStart()
  s.dispose()
  s.dispose()
  assert.equal(s.timers.size, 0)
  s.answers[0]('stop')
  s.advance(600)
  assert.deepEqual(s.calls, ['压低', '恢复'])
}

console.log('通过会话隔离、重复通知、等待与确认、超时、迟到结果和会话清理测试')
