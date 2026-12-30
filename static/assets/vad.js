// 仅用本期两段实测数据。峰值图做了降采样，判断使用未绘图的峰值。
const clips = {
  ask: { offset: 0, duration: 2 },
  coughCut: { offset: 2, duration: 3.02 },
  coughFull: { offset: 5.02, duration: 4.32 },
  stopFull: { offset: 9.34, duration: 4.32 },
  stopCut: { offset: 13.66, duration: 2.07 }
}
const weather = [56,154,349,312,222,240,303,267,242,275,256,247,192,315,286,274,224,282,319,323,221,232,260,258,250,259,199,125,3,6,7,10,10,10,8,4,129,191,352,296,327,283,202,202,403,327,375,310,433,337,294,264,124,143,271,272,351,342,333,311,406,270,206,123,217,239,157,192,187,106,91,222,221,106,112,269,230,110,288,282,208,186,139,61]
const samples = {
  cough: { label: '轻咳', at: 2.147, cutAt: 2.265, peak: 0.255,
    wave: [1,3,3,4,3,110,87,118,160,200,188,200,255,232,222,117,189,175,64,99,113,83,119,126,69,109,91,84,59,57,53,37,41,20,18,11,19,12,22,19,25,17,11,6,8,5,6,10,11,7,6,5,4,4,1,0],
    scores: [0.0097,0.0373,0.026,0.1042,0.1538,0.2145,0.164,0.1399,0.0775,0.0434,0.0209,0.0194,0.0142,0.0109,0.0107,0.008,0.0046] },
  stop: { label: '停', at: 1.364, cutAt: 1.673, peak: 0.1632,
    scores: [0.014,0.0279,0.6852,0.8417,0.8218,0.8367,0.9391,0.8978,0.8961,0.7427,0.4605] }
}
const lab = document.getElementById('lab')
const el = name => lab.querySelector('#vad-' + name)
const slider = el('limit')
const buttons = [...lab.querySelectorAll('[data-play]')]
const cases = [...lab.querySelectorAll('[data-case]')]
const settings = { cough: 13, stop: 300 }
let scene = 'cough'
const write = (node, text) => {
  if (node.textContent !== text) node.textContent = text
}

function measure(data) {
  let run = 0, longest = 0
  for (const value of data.scores) {
    run = value >= 0.5 ? run + 32 : 0
    longest = Math.max(run, longest)
  }
  return { longest, max: Math.max(...data.scores) }
}

function judge() {
  const { peak } = samples[scene]
  const { longest, max } = measure(samples[scene])
  const a = scene === 'cough' ? peak > settings.cough / 100 : longest >= settings.stop
  // B 的识别结论来自视频中的预设，单靠 VAD 不能识别「停」。
  const b = max >= 0.5 && scene === 'stop'
  return { a, b, longest, max, peak }
}

function drawBars(element, heights, threshold, isTime = false) {
  element.classList.toggle('time', isTime)
  element.style.setProperty('--threshold', threshold * 100 + '%')
  element.replaceChildren(...heights.map(value => {
    const bar = document.createElement('i')
    bar.style.setProperty('--height', Math.max(value * 100, 3) + '%')
    if (value < (isTime ? 1 : threshold)) bar.className = 'muted'
    return bar
  }))
}

function render() {
  const { a, b, longest, max, peak } = judge()
  const volume = scene === 'cough'
  for (const button of cases) button.setAttribute('aria-pressed', String(button.dataset.case === scene))
  slider.min = volume ? 5 : 32
  slider.max = volume ? 40 : 384
  slider.step = volume ? 1 : 4
  slider.value = settings[scene]
  const value = volume ? (settings.cough / 100).toFixed(2) : settings.stop + ' ms'
  slider.setAttribute('aria-valuetext', volume ? value : settings.stop + ' 毫秒')
  write(el('value'), value)
  write(el('prompt'), volume ? 'A 的音量门限' : 'A 的连续过线时长')
  const next = volume ? (a ? 32 : 13) : (a ? 300 : 256)
  el('change').dataset.next = next
  write(el('change'), '试试 ' + (volume ? (next / 100).toFixed(2) : next + ' ms'))
  write(el('tip'), volume ? '拖动滑块，看看这声轻咳的峰值能否越过门限。' : '每格 32 毫秒。拖动滑块，把虚线移到第八格的末尾。')
  write(el('rule'), volume ? '只看音量' : '只看时长')
  if (volume) drawBars(el('meter-a'), samples.cough.wave.map(n => n / 400), settings.cough / 40)
  else drawBars(el('meter-a'), Array.from({ length: 12 }, (_, i) => i * 32 < longest ? 1 : 0), settings.stop / 384, true)
  drawBars(el('meter-b'), samples[scene].scores, 0.5)
  write(el('explain-a'), volume
    ? '峰值 ' + peak.toFixed(3) + (a ? ' ＞ ' : ' ≤ ') + value
    : '连续 ' + longest + ' ms' + (a ? ' ≥ ' : ' ＜ ') + value)
  write(el('explain-b'), '语音最高分 ' + max.toFixed(2) + (max < 0.5 ? ' ＜ 0.50' : ' ≥ 0.50'))
  write(el('outcome-a'), volume ? (a ? '误打断' : '继续播报') : (a ? '及时停播' : '漏打断'))
  write(el('detail-a'), volume ? (a ? '气温没报完' : '气温报完了') : (a ? '要求连续 ' + Math.ceil(settings.stop / 32) + ' 帧' : '说了停还在播'))
  write(el('outcome-b'), b ? '及时停播' : '继续播报')
  write(el('detail-b'), b ? '先压低，确认叫停' : '未过线，音量不变')
  el('pin').style.left = samples[scene].at / 3.998 * 100 + '%'
  el('pin').dataset.label = samples[scene].label
  write(el('live'), a === b ? '这次两种规则的结果一致。换个门限试试。' : volume ? '先听 A，再听 B。留意气温有没有报完。' : '留意说出「停」后，谁还在播报。')
  write(el('timing'), '')
  write(el('dialog'), volume ? '深圳明天多云，气温在……' : '深圳明天多云……')
  for (const bar of wave) bar.className = ''
}

const wave = weather.map(h => {
  const bar = document.createElement('i')
  bar.style.setProperty('--height', Math.max(4, h / 4.4) + '%')
  return bar
})
el('wave').replaceChildren(...wave)

// 首次操作后才取合并的成片片段。取消等待中的试听也不能让旧请求恢复播放。
let audio, bufferPromise, session = 0, frame, playing
let sources = []
async function loadDialogue() {
  const response = await fetch('/media/vad/dialogue.wav?v=c22ba7a2d6')
  if (!response.ok) throw Error('试听加载失败')
  return audio.decodeAudioData(await response.arrayBuffer())
}

function highlight(mode, side) {
  for (const button of buttons) {
    const key = button.dataset.play
    const on = key === mode
    button.setAttribute('aria-pressed', String(on))
    write(button, key === 'ab' ? (on ? '停止对比' : '连续对比') : (on ? '停止 ' : '试听 ') + key.toUpperCase())
  }
  for (const card of lab.querySelectorAll('.vad-card')) card.classList.toggle('playing', card.dataset.kind === side)
}

function stop() {
  session++
  cancelAnimationFrame(frame)
  for (const source of sources) {
    source.onended = null
    source.stop()
    source.disconnect()
  }
  sources = []
  playing = null
  highlight(null, null)
}
function interact() {
  lab.dispatchEvent(new Event('lab:interact', { bubbles: true }))
  stop()
}

function animate(queue) {
  const item = queue.findLast(part => part.start <= audio.currentTime) || queue[0]
  const elapsed = Math.max(0, audio.currentTime - item.start)
  if (!item.shown) {
    highlight(playing, item.side)
    item.shown = true
  }
  if (item.side) {
    const { at, cutAt } = samples[scene]
    const end = item.cut ? cutAt : 3.998
    const time = Math.min(elapsed, end)
    const side = item.side.toUpperCase()
    for (let i = 0; i < wave.length; i++) {
      const t = i / wave.length * 3.998
      const cls = t >= end ? 'cut' : t < time ? 'played' : ''
      if (wave[i].className !== cls) wave[i].className = cls
    }
    write(el('timing'), time.toFixed(2) + ' s')
    const phrase = scene === 'cough' ? '轻咳' : '说「停」'
    const action = elapsed < at ? '正在播报' : item.cut && elapsed >= end ? '已停播' : elapsed >= end ? '气温报完了' : '听到你' + phrase
    write(el('live'), side + ' · ' + action)
    const tail = time < 1.72 ? (item.cut && elapsed >= end ? '……' : '') : time < 2.67 ? '气温在……' : '气温在二十到二十五度之间。'
    write(el('dialog'), '深圳明天多云' + (tail.startsWith('…') ? '' : '，') + tail)
  }
  frame = requestAnimationFrame(() => animate(queue))
}

async function play(mode) {
  const cancel = playing === mode
  interact()
  render()
  if (cancel) return
  const id = session
  const verdict = judge()
  const sides = mode === 'ab' ? ['a', 'b'] : [mode]
  playing = mode
  highlight(mode, null)
  write(el('live'), '正在准备试听…')
  try {
    audio ??= new AudioContext()
    const unlock = audio.resume()
    bufferPromise ??= loadDialogue().catch(error => { bufferPromise = null; throw error })
    const [buffer] = await Promise.all([bufferPromise, unlock])
    if (id !== session) return
    const queue = [{ key: 'ask' }, ...sides.map(side => ({
      side, cut: verdict[side], key: scene + (verdict[side] ? 'Cut' : 'Full')
    }))]
    let start = audio.currentTime + 0.07
    for (const item of queue) {
      const { offset, duration } = clips[item.key]
      const src = audio.createBufferSource()
      src.buffer = buffer
      src.connect(audio.destination)
      item.start = start
      sources.push(src)
      src.start(start, offset, duration)
      start += duration + (item.side ? 0.38 : 0.06)
    }
    write(el('live'), '你 · 深圳明天天气怎么样？')
    write(el('dialog'), '等待回答…')
    sources.at(-1).onended = () => {
      if (id !== session) return
      stop()
      const summary = sides.map(side => side.toUpperCase() + (verdict[side] ? ' 停播' : ' 报完气温'))
      write(el('live'), summary.join('，') + '。')
    }
    animate(queue)
  } catch {
    if (id !== session) return
    stop()
    write(el('live'), '试听失败，请重试或回看视频第七章。')
  }
}

for (const button of buttons) button.addEventListener('click', () => play(button.dataset.play))
for (const button of cases) button.addEventListener('click', () => {
  if (scene === button.dataset.case) return
  interact()
  scene = button.dataset.case
  render()
})
function adjust(value) {
  interact()
  settings[scene] = Number(value)
  render()
}
slider.addEventListener('input', () => adjust(slider.value))
el('change').addEventListener('click', () => adjust(el('change').dataset.next))
el('reset').addEventListener('click', () => adjust(scene === 'cough' ? 13 : 300))
function pause() {
  if (playing) { stop(); render() }
}
lab.addEventListener('lab:pause', pause)
window.addEventListener('pagehide', pause)
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
highlight(null, null)
render()
