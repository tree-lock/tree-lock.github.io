// 17 号只生成了一次。分片边界由两个接口分别约定。
const events = ['明天', '下午', '有阵雨', '，建议带伞。']
const replay = ['明天', '下午有阵雨', '，建议带伞。']
const replyId = 17
const steps = replay.length

// 仅适用于按原顺序重放同一份不可修改文本的接口。
// 核对跨分片的前缀。开头核对完以后，保留所有自然出现的重复词。
export function alignReplay(id, pending) {
  return (replyId, text) => {
    if (replyId !== id) throw new Error('回答编号不符')
    const n = Math.min(pending.length, text.length)
    if (pending.slice(0, n) !== text.slice(0, n)) throw new Error('回答开头已变化')
    pending = pending.slice(n)
    return text.slice(n)
  }
}

// 每次在同一断点重新计算两条路径，切换拼接方式不会污染已保存的半句。
export function simulate(cut, step, mode) {
  const saved = events.slice(0, cut).join('')
  const tail = events.slice(cut)
  const take = alignReplay(replyId, saved)
  const packets = replay.map(text => {
    const fresh = take(replyId, text)
    return { text, old: text.slice(0, text.length - fresh.length), fresh }
  })
  const received = packets.slice(0, step)
  const matched = received.map(p => p.old).join('')
  const repeated = mode === 'append' ? matched : ''
  const added = received.map(p => p.fresh).join('')
  const resumed = tail.slice(0, step).join('')
  return {
    saved, matched,
    a: { parts: tail.map(text => ({ text, old: '', fresh: text })), added: resumed, repeated: '', output: saved + resumed },
    b: { parts: packets, added, repeated, output: saved + repeated + added }
  }
}

// 只用第三期成片中助手的声音。默认断点直接播放片中两种结果。
const full = [0, 2.35]
export function clipsFor(cut, repeated) {
  if (!repeated) return [full]
  if (cut === 2) return [[2.35, 3.345]]
  return [cut === 1 ? [5.695, .419] : [6.114, 1.47], full]
}
let audio, recording
async function loadDialogue() {
  const response = await fetch('/media/stream-resume/dialogue.wav?v=08b60b83fe')
  if (!response.ok) throw new Error('试听加载失败')
  return audio.decodeAudioData(await response.arrayBuffer())
}

function mount(lab) {
  const el = key => lab.querySelector('#sr-' + key)
  const all = selector => [...lab.querySelectorAll(selector)]
  const cuts = all('[data-cut]')
  const choices = all('[data-mode-replay]')
  const playButtons = all('[data-play]')
  const routes = all('[data-side]')
  let cut = 2, step = 0, mode = 'append', timer = null
  let session = 0, playing = '', sources = [], nextSide = null
  const say = text => { el('live').textContent = text }
  function badge(text, css) {
    const span = document.createElement('span')
    span.className = css
    span.textContent = text
    return span
  }
  function showRoute(side, result) {
    const { parts, added, repeated } = result[side]
    const done = step >= parts.length
    const last = parts[Math.min(step, parts.length) - 1]
    const align = side === 'b' && mode === 'align'
    const packetNodes = parts.map(({ text, old, fresh }, i) => {
      const packet = badge(text, '')
      packet.setAttribute('aria-label', (i >= step ? '待收' : '已收') + text)
      if (i < step) {
        packet.className = i === step - 1 ? 'sr-received sr-current' : 'sr-received'
        packet.replaceChildren(badge(old, align ? 'sr-skip' : 'sr-dup'), badge(fresh, 'sr-new'))
      }
      return packet
    })
    el('packets-' + side).replaceChildren(...packetNodes)
    const counter = el('count-' + side)
    counter.classList.toggle('sr-warn', !!repeated)
    counter.textContent = !step ? '等待重连' : repeated ? '重复 ' + repeated.length + ' 字'
      : done ? '完整 · 无重复' : '已收 ' + step + ' / ' + parts.length + ' 段'
    el('output-' + side).replaceChildren(result.saved, badge(repeated, 'sr-dup'), badge(added, 'sr-new'))
    let note
    if (!step) {
      note = side === 'a' ? '只请求第 ' + (cut + 1) + ' 段及以后的内容。' : '同一条回答，从第一个字开始发。'
    } else if (side === 'a') {
      note = '从「' + parts[0].text[0] + '」接上。' + (done ? '之前的字没有重传。' : '刚补上「' + last.text + '」。')
    } else if (repeated) {
      note = '「' + repeated + '」已经显示过，又被加了一遍。'
    } else if (done) {
      note = '跳过已核对的 ' + result.matched.length + ' 个字，显示结果与 A 相同。'
    } else if (!last.old) {
      note = '开头已核对完，整段「' + last.fresh + '」都是新内容。'
    } else {
      note = '「' + last.old + '」已显示，' + (last.fresh ? '只补「' + last.fresh + '」。' : '这一段不再追加。')
    }
    el('note-' + side).textContent = note
  }
  function render() {
    const result = simulate(cut, step, mode)
    const done = step === steps
    cuts.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i + 1 === cut))
      b.classList.toggle('sr-kept', i < cut)
    })
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.modeReplay === mode))
    el('checkpoint').textContent = '已保留「' + result.saved + '」'
    el('after').textContent = '从第 ' + cut + ' 段之后接'
    el('state').toggleAttribute('data-connected', !!(step || timer))
    el('state').textContent = done ? '传输完成' : timer ? '正在接收' : step ? '已暂停' : '网络中断'
    el('progress').textContent = step + ' / ' + steps
    el('run').toggleAttribute('data-running', !!timer)
    el('run').querySelector('span').textContent = timer ? '暂停' : done ? '再次重连' : step ? '继续接收' : '模拟重连'
    el('step').textContent = done ? '回到断点' : '下一段'
    showRoute('a', result)
    showRoute('b', result)
    if (timer && !step) say('两边都已连上，等待 17 号回答。')
    else if (!step) say('点「模拟重连」，或用「下一段」看两边先收到哪个字。')
    else if (!done) say('A 从「' + result.a.parts[0].text[0] + '」接着发，B 从「明」重新发。' +
      (timer ? '' : '点「下一段」继续。'))
    else if (mode === 'append') say('只生成了一次。把 B 切到「对齐再补」，看重复的 ' + result.b.repeated.length + ' 个字怎么消失。')
    else say('两边显示相同。B 仍然从头收，划掉的字只核对了一遍，没有再显示。')
  }

  function highlight(side) {
    for (const b of playButtons) {
      const key = b.dataset.play
      const active = key === playing
      b.setAttribute('aria-pressed', String(active))
      b.textContent = key === 'ab' ? (active ? '停止试听' : '连续试听') : (active ? '停止 ' : '试听 ') + key.toUpperCase()
    }
    for (const panel of routes) panel.classList.toggle('playing', panel.dataset.side === side)
    if (side) say('正在试听 ' + (side === 'a' ? 'A · 断点续传' : 'B · 从头重放') + '。')
  }
  function stop() {
    session++
    clearTimeout(timer)
    timer = null
    clearTimeout(nextSide)
    for (const src of sources) {
      src.onended = null
      src.stop()
      src.disconnect()
    }
    sources = []
    playing = ''
    highlight('')
  }
  function change(action) {
    lab.dispatchEvent(new Event('lab:interact', { bubbles: true }))
    stop()
    action()
    render()
  }
  function tick() {
    step++
    timer = step < steps ? setTimeout(tick, 1450) : null
    render()
  }
  el('run').addEventListener('click', () => {
    const pause = !!timer
    change(() => {
      if (pause) return
      if (step === steps) step = 0
      timer = setTimeout(tick, 480)
    })
  })
  el('step').addEventListener('click', () => change(() => { step = (step + 1) % (steps + 1) }))
  el('reset').addEventListener('click', () => change(() => { step = 0; cut = 2; mode = 'append' }))
  for (const b of cuts) b.addEventListener('click', () => change(() => { cut = Number(b.dataset.cut); step = 0 }))
  for (const b of choices) b.addEventListener('click', () => change(() => { mode = b.dataset.modeReplay }))

  async function listen(key) {
    const cancel = key === playing
    change(() => { step = steps })
    if (cancel) return
    const ticket = session
    playing = key
    highlight('')
    say('正在准备试听…')
    try {
      audio ??= new AudioContext()
      const ready = audio.resume()
      recording ??= loadDialogue().catch(error => { recording = null; throw error })
      const [buffer] = await Promise.all([recording, ready])
      if (session !== ticket) return
      const result = simulate(cut, steps, mode)
      let start = audio.currentTime + .045
      for (const side of key) {
        if (!sources.length) highlight(side)
        else nextSide = setTimeout(() => highlight(side), (start - audio.currentTime) * 1000)
        for (const [offset, duration] of clipsFor(cut, !!result[side].repeated)) {
          const src = audio.createBufferSource()
          src.buffer = buffer
          src.connect(audio.destination)
          sources.push(src)
          src.start(start, offset, duration)
          start += duration + .12
        }
        start += .4
      }
      sources.at(-1).onended = () => {
        if (session === ticket) { stop(); render() }
      }
    } catch {
      if (session !== ticket) return
      stop()
      say('试听加载失败，请重试。也可以回看视频中的两次实验。')
    }
  }
  for (const b of playButtons) b.addEventListener('click', () => listen(b.dataset.play))
  function pause() {
    if (timer || playing) { stop(); render() }
  }
  lab.addEventListener('lab:pause', pause)
  window.addEventListener('pagehide', pause)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  render()
}
if (typeof document !== 'undefined') mount(document.getElementById('lab'))
