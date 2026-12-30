import assert from 'node:assert/strict'
import { simulate, alignReplay, clipsFor } from '../assets/stream-resume.js'

const answer = '明天下午有阵雨，建议带伞。'
for (const [index, saved] of ['明天', '明天下午', '明天下午有阵雨'].entries()) {
  const cut = index + 1
  for (const mode of ['append', 'align']) {
    const start = simulate(cut, 0, mode)
    assert.equal(start.a.output, saved)
    assert.equal(start.b.output, saved)
    assert.equal(start.a.parts[0].text[0], answer[saved.length])
    assert.equal(start.b.parts[0].text[0], '明')
    const end = simulate(cut, 3, mode)
    assert.equal(end.a.output, answer)
    assert.equal(end.b.output, mode === 'append' ? saved + answer : answer)
    assert.equal(end.matched, saved)
    assert.ok(clipsFor(cut, mode === 'append').every(([start, duration]) => start >= 0 && start + duration <= 7.584))
  }
}
assert.equal(simulate(2, 1, 'append').b.output, '明天下午明天')
assert.equal(simulate(2, 1, 'align').b.output, '明天下午')
assert.equal(simulate(2, 2, 'align').b.added, '有阵雨')
assert.equal(simulate(1, 2, 'align').b.added, '下午有阵雨')
assert.equal(simulate(3, 2, 'align').b.added, '')
assert.equal(clipsFor(2, true)[0][0], 2.35)
assert.throws(() => alignReplay(17, '明天')(18, '明天'), /编号/)
assert.throws(() => alignReplay(17, '明天')(17, '明年'), /开头/)
for (const text of [answer, '等等，等一下', '明天🌧️，雨雨雨']) {
  for (let n = 0; n <= text.length; n++) {
    for (let split = 0; split <= text.length; split++) {
      const saved = text.slice(0, n)
      const take = alignReplay(17, saved)
      const result = saved + take(17, text.slice(0, split)) + take(17, text.slice(split))
      assert.equal(result, text)
    }
  }
}
console.log('断网重连通过三个断点、两种拼接、跨段核对、自然重复及不匹配测试')
