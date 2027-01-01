// 时间是手机看到事件的时刻。筛选同一条记录的前缀，倒退时也不会残留未来的结果。
const places = { 17:'大梅沙海滨公园', 18:'梧桐山', 19:'大鹏所城' }
const records = [
  [100, '申请停止 17 号'], [150, '第一次点继续'], [200, '第二次点继续'],
  [300, '18 号发来梧桐山'], [350, '19 号发来大鹏所城'], [500, '核对原任务'], [650, '查看结果']
]
const statuses = { cancelled:'已取消，没留后文', completed:'已完成，存档可读', unknown:'暂时查不清' }
const clips = { third:[0,2.159], 18:[2.159,1.705], 19:[3.864,2.293], 17:[6.157,2.581] }

export function simulate(status, step = records.length) {
  if (!Object.hasOwn(statuses, status) || !Number.isInteger(step) || step < 0 || step > records.length) {
    throw RangeError('未知的原任务结果或时间点')
  }
  const a = { created:[], rows:[], note:'每点一次继续，就开一份新任务。' }
  const b = { created:[], rows:[], note:'记住这次继续，查清原任务再决定。', intent:false, read:null }
  for (const [ms] of records.slice(0, step)) {
    if (ms === 100) {
      a.note = b.note = '取消请求已发出，手机还不知道 17 号停没停。'
    }
    if (ms === 150 || ms === 200) {
      a.created.push(18 + a.created.length)
      a.note = ms === 150 ? '直接开 18 号，从第 4 项开始写。' : '又开了 19 号，也从第 4 项写起。'
      b.intent = true
      b.note = ms === 150 ? '记住要继续，先不开新任务。' : '两次点击合成一次，等待 17 号的结果。'
    }
    if (ms === 300 || ms === 350) {
      a.rows.push(a.created[ms === 300 ? 0 : 1])
      a.note = ms === 300 ? '先把 18 号的第四项放进气泡。' : '两个任务都能写进这个气泡，多了一个「第四」。'
    }
    if (ms === 500 && b.intent) {
      if (status === 'unknown') {
        b.note = '还查不清。保留前三项，等确认后再决定。'
      } else {
        b.intent = false
        if (status === 'completed') {
          b.read = 17
          b.note = '原回答已经存好，读 17 号里没看过的部分。'
        } else {
          b.created.push(18)
          b.note = '确认已取消，没留下后文。只新开一次 18 号。'
        }
      }
    }
    if (ms === 650 && (b.read || b.created.length)) b.rows.push(b.read ?? b.created[0])
  }
  const ms = step ? records[step - 1][0] : 0
  const label = ms >= 500 ? '17 号' + statuses[status] : step ? records[step - 1][1] : '已展示三个景点'
  return { a,b,ms,label }
}

export function voiceList(side) {
  return ['third', ...side.rows].map(id => clips[id])
}
let audio, recording
async function loadDialogue() {
  const response = await fetch('/media/stop-continue/dialogue.wav?v=64a8d1a5e3')
  if (!response.ok) throw Error('助手语音暂时不可用')
  return audio.decodeAudioData(await response.arrayBuffer())
}

function mount(lab) {
  const get = key => lab.querySelector('#sc-' + key)
  const select = selector => [...lab.querySelectorAll(selector)]
  const choices = select('[data-status]')
  const play = select('[data-play]')
  const track = lab.querySelector('.sc-track')
  const run = get('run')
  const end = records.length
  let status = 'cancelled', step = 0, timer, playing = '', ticket = 0
  const sources = [], timers = []
  const marks = records.map(([ms,label], index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = ms
    button.setAttribute('aria-label', ms + ' 毫秒，' + label)
    button.title = label
    button.addEventListener('click', () => change(() => { step = index + 1 }))
    track.append(button)
    return button
  })
  function paint(key, side) {
    get('count-' + key).textContent = side.created.length + ' 个'
    get('note-' + key).textContent = side.note
    const box = get('output-' + key)
    const ids = side.rows.join('/')
    if (box.dataset.ids === ids) return
    const previous = box.children.length
    box.dataset.ids = ids
    const rows = [null,...side.rows].map((id,i) => {
      const line = document.createElement('div')
      const num = document.createElement('em')
      num.textContent = id ? '04' : '03'
      const from = document.createElement('span')
      from.textContent = '#' + (id || 17)
      line.append(num, id ? places[id] : '莲花山公园', from)
      if (i && i >= previous) line.toggleAttribute('data-new', true)
      return line
    })
    box.replaceChildren(...rows)
  }
  function render() {
    const sim = simulate(status,step)
    for (const btn of choices) btn.setAttribute('aria-pressed', String(btn.dataset.status === status))
    for (const [i,button] of marks.entries()) {
      button.setAttribute('aria-pressed',String(i + 1 === step))
      button.toggleAttribute('data-done',i < step)
    }
    track.style.setProperty('--pos', Math.max(0,step-1) * 100 / (end-1) + '%')
    get('ms').textContent = sim.ms + ' ms'
    get('event').textContent = sim.label
    run.toggleAttribute('data-running',!!timer)
    run.querySelector('span').textContent = timer ? '暂停演示' : step === end ? '再演示一次' : step ? '继续演示' : '连点两次继续'
    get('step').textContent = step === end ? '回到开头' : '下一步'
    paint('a',sim.a)
    paint('b',sim.b)
    const summary = { cancelled:'B 等 17 号取消后只开了一次续写。', completed:'B 直接读到大梅沙，没有新建任务。', unknown:'B 暂时停在莲花山，等确认后再决定。' }
    get('live').textContent = !step ? '点「连点两次继续」看慢放，也可以点时间轴上的数字。'
      : step === end ? 'A 出现了两个「第四」。' + summary[status]
      : sim.ms + ' 毫秒，' + sim.label + '。A 新建 ' + sim.a.created.length + ' 个任务，B 新建 ' + sim.b.created.length + ' 个。'
  }
  function highlight(side, index) {
    for (const button of play) {
      const id = button.dataset.play
      const on = id === playing
      button.setAttribute('aria-pressed',String(on))
      button.textContent = id === 'ab' ? (on ? '停止试听' : '连续试听') : (on ? '停止 ' : '试听 ') + id.toUpperCase()
    }
    for (const panel of select('[data-side]')) {
      const on = side === panel.dataset.side
      panel.toggleAttribute('data-listening',on)
      ;[...panel.querySelectorAll('.sc-bubble div')].forEach((line,i) => line.toggleAttribute('data-speaking',on && i === index))
    }
    if (side) get('live').textContent = side === 'a' ? '正在试听 A · 直接续写' : '正在试听 B · 先查状态'
  }
  function stop() {
    ticket++
    clearTimeout(timer)
    timer = null
    timers.splice(0).forEach(t => clearTimeout(t))
    for (const src of sources.splice(0)) { src.onended = null; src.stop(); src.disconnect() }
    playing = ''
    highlight()
  }
  function change(fn) {
    lab.dispatchEvent(new Event('lab:interact', {bubbles:true}))
    stop()
    fn()
    render()
  }
  function tick() {
    step++
    timer = step < end ? setTimeout(tick, step === 5 ? 1460 : 1050) : null
    render()
  }
  run.addEventListener('click', () => {
    const paused = !!timer
    change(() => {
      if (paused) return
      if (step === end) step = 0
      timer = setTimeout(tick, 370)
    })
  })
  get('step').addEventListener('click', () => change(() => { step = (step+1) % (end+1) }))
  get('reset').addEventListener('click', () => change(() => { step = 0; status = 'cancelled' }))
  for (const btn of choices) btn.addEventListener('click', () => change(() => { status = btn.dataset.status }))

  async function listen(key) {
    const abort = playing === key
    change(() => { step = end })
    if (abort) return
    playing = key
    highlight()
    get('live').textContent = '正在准备试听…'
    const session = ticket
    try {
      audio ??= new AudioContext()
      const ready = audio.resume()
      recording ??= loadDialogue().catch(error => { recording = null; throw error })
      const [buffer] = await Promise.all([recording,ready])
      if (session !== ticket) return
      let start = audio.currentTime + .05
      const sim = simulate(status)
      for (const side of key) {
        for (const [index,[offset,length]] of voiceList(sim[side]).entries()) {
          const src = audio.createBufferSource()
          src.buffer = buffer
          src.connect(audio.destination)
          sources.push(src)
          src.start(start,offset,length)
          timers.push(setTimeout(() => { if (session === ticket) highlight(side,index) }, (start-audio.currentTime)*1000))
          start += length + .17
        }
        start += .53
      }
      sources.at(-1).onended = () => { if (session === ticket) { stop(); render() } }
    } catch {
      if (session !== ticket) return
      stop()
      get('live').textContent = '试听加载失败，请重试。也可以点下方时间回看视频。'
    }
  }
  for (const b of play) b.addEventListener('click', () => listen(b.dataset.play))
  function pause() { if (timer || playing) { stop(); render() } }
  lab.addEventListener('lab:pause',pause)
  window.addEventListener('pagehide',pause)
  document.addEventListener('visibilitychange',() => { if (document.hidden) pause() })
  render()
}
if (typeof document !== 'undefined') mount(document.getElementById('lab'))
