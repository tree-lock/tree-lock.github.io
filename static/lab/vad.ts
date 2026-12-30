// 每段会话独立创建一个 gate。VAD 检测到疑似人声后，调用 onVoiceStart。
type Action = 'wait' | 'resume' | 'stop'
type Params = {
  duck: () => void
  restore: () => void
  interrupt: () => void
  classify: (send: (a: Action) => void) => void
  setTimeout: (fn: () => void, ms: number) => number
  clearTimeout: (id: number) => void
}
export function createGate({duck, restore, interrupt, classify, setTimeout, clearTimeout}: Params) {
  let next = 0, active = 0, timer = 0
  function onVoiceStart() {
    if (active) return
    const id = ++next
    active = id
    // 暂时压低音量，播放器和队列继续工作。
    duck()
    timer = setTimeout(
      () => finish(id, 'resume'), 600)
    classify(a => finish(id, a))
  }

  function finish(id: number, a: Action) {
    // 旧结果不能修改新判断的音量。等待更多信息时，保留原来的超时。
    if (id !== active) return
    if (a === 'wait') return
    clearTimeout(timer)
    active = 0
    if (a === 'stop') interrupt()
    else restore()
  }

  function dispose() {
    clearTimeout(timer)
    if (active) restore()
    active = 0
  }
  return {onVoiceStart, dispose}
}
