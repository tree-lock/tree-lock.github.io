// 双击 index.html 即可运行。执行 node barge-in.ts 可离线验证时间线。
// 这是可重复的模拟时钟。分片只代表文本，不访问网络、麦克风或扬声器。
type Turn = 7 | 8
type Fragment = { key: string; turn: Turn; text: string; duration: number }
type Clip = Fragment & { id: number }
type Playing = Clip & { start: number }
type Frame = {
  time: number
  current: Playing | null
  queued: Clip[]
  decoding: Fragment[]
  heard: Clip[]
  late: 'pending' | 'accepted' | 'ignored'
  canceled: boolean
}

export const AUTO = 2400
export const MANUAL_LIMIT = 3200
export const LATE = 4200
export const END = 11300

export async function buildTrace(full: boolean, cut: number): Promise<Frame[]> {
  if (cut < 0 || cut > MANUAL_LIMIT || !Number.isFinite(cut)) throw new RangeError('打断时间超出范围')
  let time = 0
  const events: { time: number; run: () => void }[] = []
  const trace: Frame[] = []
  function later(delay: number, run: () => void) {
    events.push({ time: time + delay, run })
  }

  // 07-C 已进入不可取消的解码步骤，回调被延后。取消网络请求无法撤销此 Promise。
  const decoding = new Set<Fragment>()
  function decode(input: Fragment, latency: number) {
    decoding.add(input)
    return new Promise<Fragment>(resolve => later(latency, () => {
      decoding.delete(input)
      resolve(input)
    }))
  }

  let epoch = 7
  let controller = new AbortController()
  const queue: Clip[] = []
  const heard: Clip[] = []
  let interrupted = false
  let late: Frame['late'] = 'pending'
  let canceled = false
  const player = {
    current: null as Playing | null,
    stop() { this.current = null },
    play(clip: Clip) {
      const playing = { ...clip, start: time }
      this.current = playing
      if (interrupted) heard.push(clip)
      later(clip.duration, () => {
        // 旧播放完成的回调也可能迟到，不能把新一轮的声音清掉。
        if (this.current !== playing) return
        this.current = null
        playNext()
      })
    }
  }

  function interrupt() {
    epoch++
    controller.abort()
    player.stop()
    queue.length = 0
  }

  function playNext() {
    if (player.current) return
    const clip = queue.shift()
    if (!clip) return
    const id = clip.id
    if (id !== epoch) { playNext(); return }
    player.play(clip)
  }

  function startTurn(turn: Turn) {
    // 在该轮开始时捕获代号。对照组只 abort，代号始终不变。
    const id = epoch
    const signal = controller.signal
    function receive(delay: number, letter: string, text: string, duration: number, latency: number) {
      later(delay, async () => {
        if (signal.aborted) return
        const key = '0' + turn + '-' + letter
        const fragment = await decode({ key, turn, text, duration }, latency)
        if (key === '07-C') late = id !== epoch ? 'ignored' : 'accepted'
        if (id !== epoch) return
        queue.push({ ...fragment, id })
        playNext()
      })
    }
    if (turn === 7) {
      // 时间零点设在 A、B 已就绪，C 刚交给解码器的时刻。
      receive(0, 'A', '深圳明天', 3600, 0)
      receive(0, 'B', '多云', 1700, 0)
      receive(0, 'C', '有阵雨', 1800, LATE)
      signal.addEventListener('abort', () => { canceled = true }, { once: true })
      // 尚未收到的数据会被网络取消信号拦住，两边都不应出现 D。
      receive(4700, 'D', '未抵达的数据', 200, 0)
    } else {
      receive(500, 'A', '广州明天', 2100, 150)
      receive(2450, 'B', '晴朗', 1600, 200)
    }
  }

  startTurn(7)
  // 等时间零点的解码回调就绪后再安排打断，手动在 0 秒触发也能复现。
  later(0, () => later(cut, () => {
    interrupted = true
    if (full) {
      interrupt()
    } else {
      controller.abort()
      if (player.current) heard.push(player.current)
    }
    controller = new AbortController()
    startTurn(8)
  }))

  while (events.length) {
    events.sort((a, b) => a.time - b.time)
    const event = events.shift()!
    time = event.time
    event.run()
    // 让该次虚拟时钟触发的解码续体先执行，再读取可见状态。
    await Promise.resolve()
    trace.push({ time, current: player.current, queued: queue.slice(),
      decoding: [...decoding], heard: heard.slice(), late, canceled })
  }
  return trace
}

export function at(trace: Frame[], time: number) {
  let chosen = trace[0]
  for (const frame of trace) {
    if (frame.time > time) break
    chosen = frame
  }
  return chosen
}

export async function verify() {
  function check(value: boolean, label: string) {
    if (!value) throw Error(label)
  }
  for (const cut of [0, 25, 1000, 1550, AUTO, MANUAL_LIMIT]) {
    const left = await buildTrace(false, cut)
    const right = await buildTrace(true, cut)
    if (cut > 0) {
      const before = at(right, cut - 1)
      check(before.current?.key === '07-A' && before.queued[0]?.key === '07-B'
        && before.decoding[0]?.key === '07-C', '打断前应有三个不同阶段的分片')
    }
    for (const trace of [left, right]) {
      check(at(trace, cut).canceled, '必须取消原请求')
      check(!trace.some(f => f.current?.key === '07-D' || f.queued.some(c => c.key === '07-D')), '未收到的请求不得抵达')
      check(at(trace, LATE - 1).late === 'pending', '旧分片不能提前解码完成')
      check(at(trace, END).current === null && !at(trace, END).queued.length, '结束时播放器和队列都应清空')
    }
    check(at(left, cut).current?.key === '07-A' && at(left, cut).queued[0].key === '07-B', '只取消时 A 继续播，B 留在队列')
    check(!at(right, cut).current && !at(right, cut).queued.length, '完整打断必须立即停止并清空')
    check(at(left, LATE).late === 'accepted' && at(right, LATE).late === 'ignored', '两侧应分别接收、丢弃迟到回调')
    check(at(right, cut + 650).current?.key === '08-A', '新一轮应及时开始')
    check(at(left, END).heard.filter(c => c.turn === 7).map(c => c.key).join() === '07-A,07-B,07-C', '对照组应留下旧回复')
    check(at(right, END).heard.map(c => c.key).join() === '08-A,08-B', '完整组只播放新回复')
    check(right.every(f => !f.canceled || ((!f.current || f.current.turn === 8) && f.queued.every(c => c.turn === 8))), '完整组任何时刻都不应重播旧分片')
  }
  return '通过 6 组打断时机的两种策略对照测试'
}
if (typeof document === 'undefined') verify().then(message => console.log(message))
