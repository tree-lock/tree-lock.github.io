// 模拟时钟只处理文本分片，试听按相同轨迹播放预录对话，不采集语音。
const AUTO = 2400
const MANUAL_LIMIT = 3200
const LATE = 4200
const END = 11300

async function buildTrace(full, cut) {
  if (cut < 0 || cut > MANUAL_LIMIT || !Number.isFinite(cut)) throw new RangeError('打断时间超出范围')
  let time = 0
  const events = []
  const trace = []
  function later(delay, run) {
    events.push({ time: time + delay, run })
  }

  // 07-C 已进入不可取消的解码步骤，回调被延后。取消网络请求无法撤销此 Promise。
  const decoding = new Set()
  function decode(input, latency) {
    decoding.add(input)
    return new Promise(resolve => later(latency, () => {
      decoding.delete(input)
      resolve(input)
    }))
  }

  let epoch = 7
  let controller = new AbortController()
  const queue = []
  const heard = []
  let interrupted = false
  let late = 'pending'
  let canceled = false
  const player = {
    current: null,
    stop() { this.current = null },
    play(clip) {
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

  function startTurn(turn) {
    // 在该轮开始时捕获代号。对照组只 abort，代号始终不变。
    const id = epoch
    const signal = controller.signal
    function receive(delay, letter, text, duration, latency) {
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
    const event = events.shift()
    time = event.time
    event.run()
    // 让该次虚拟时钟触发的解码续体先执行，再读取可见状态。
    await Promise.resolve()
    trace.push({ time, current: player.current, queued: queue.slice(),
      decoding: [...decoding], heard: heard.slice(), late, canceled })
  }
  return trace
}

function at(trace, time) {
  let chosen = trace[0]
  for (const frame of trace) {
    if (frame.time > time) break
    chosen = frame
  }
  return chosen
}

const lab = document.getElementById('lab')
const $ = id => lab.querySelector('#'+id)
function interact(event) {
  const button = event.target.closest('button, input')
  if (!button) return
  if (!button.classList.contains('listen-voice')) stopVoice()
  lab.dispatchEvent(new CustomEvent('lab:interact', { bubbles: true }))
}
lab.addEventListener('click', interact, true)
lab.addEventListener('input', interact, true)
function pauseLab() {
  stopVoice()
  if (running) {
    freeze()
    render()
  }
}
lab.addEventListener('lab:pause', pauseLab)
window.addEventListener('pagehide', pauseLab)

const seconds = value => (value / 1000).toFixed(2)
const stages = ['before', 'switch', 'late', 'after']
let traces, position = 0, cut = AUTO, manual = false, pressed = false, running = false, stamp = 0, frame = 0

// 音频索引采用原声秒数，和为了观察分片而放慢的模拟时间轴分开计时。
const clips = {
  'user-1': [0, 1.866667],
  '07-A': [1.946667, 1.09],
  'user-2': [3.116667, 1.654167],
  '07-B': [4.850833, 0.728],
  '08-A': [5.658833, 1.238],
  '07-C': [6.976833, 0.878],
  '08-B': [7.934833, 0.995]
}
const caption = $('voice-caption')
let audio, decoded, voice

function voiceHint() {
  caption.textContent = manual && !pressed
    ? '尚未手动打断，试听按第 3.20 秒打断。'
    : '第 '+seconds(cut)+' 秒打断，点「试听」听完整对话。'
}

async function loadDialogue() {
  const url = new URL('../media/barge-in/dialogue.wav', import.meta.url)
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw Error('无法获取对话音频')
  return audio.decodeAudioData(await response.arrayBuffer())
}

function stopVoice() {
  if (!voice) return
  const { nodes, card, panel, button, name } = voice
  voice = null
  for (const node of nodes) {
    node.onended = null
    node.stop()
    node.disconnect()
  }
  panel.remove()
  card.classList.remove('audition')
  button.textContent = '试听 '+name
  caption.classList.remove('speaking')
  voiceHint()
}

async function listen(index, button) {
  const previous = voice?.button
  stopVoice()
  if (previous === button) return
  freeze()
  render()
  const card = button.closest('.strategy')
  const name = index === 0 ? 'A' : 'B'
  const panel = document.createElement('div')
  panel.className = 'dialogue'
  const task = { name, button, card, panel, nodes: [] }
  voice = task
  // 07-A 在用户插话前已开始播放。A 组的播放记录也包括这段尾音，不能重复播。
  const order = [
    { key: 'user-1', text: '深圳明天天气怎么样？' },
    { key: '07-A', text: '深圳明天' },
    { key: 'user-2', text: '等等，我问的是广州。' },
    ...at(traces[index], END).heard.filter(clip => clip.key !== '07-A')
  ]
  const lines = order.map(({ key, text }) => {
    const row = document.createElement('div')
    row.className = 'speech'
    row.dataset.clip = key
    const role = document.createElement('b')
    const speaker = key.startsWith('user-') ? '用户' : 'AI'
    role.textContent = speaker === '用户' ? speaker : 'AI '+key
    if (speaker === 'AI') role.className = key.startsWith('07') ? 'old' : 'new'
    row.append(role, text)
    panel.append(row)
    return { row, speaker, text, key }
  })
  button.textContent = '停止 '+name
  card.classList.add('audition')
  card.append(panel)
  caption.classList.add('speaking')
  caption.textContent = '正在准备 '+name+' 组对话…'
  function highlight(i) {
    lines[i - 1]?.row.removeAttribute('aria-current')
    const { row, speaker, text } = lines[i]
    row.setAttribute('aria-current', 'true')
    caption.textContent = '试听 '+name+' · '+speaker+'「'+text+'」'
  }
  try {
    // 只在点击时解锁音频并按需加载。切组、停播、切回视频后，旧请求不能再发声。
    if (!audio || audio.state === 'closed') audio = new AudioContext()
    decoded ??= loadDialogue().catch(error => {
      decoded = null
      throw error
    })
    const [buffer] = await Promise.all([decoded, audio.resume()])
    if (voice !== task) return
    let when = audio.currentTime + 0.03
    lines.forEach(({ key }, i) => {
      const [offset, duration] = clips[key]
      const node = audio.createBufferSource()
      node.buffer = buffer
      node.connect(audio.destination)
      node.onended = () => {
        if (voice !== task) return
        if (i + 1 < lines.length) highlight(i + 1)
        else {
          stopVoice()
          caption.textContent = index === 0
            ? 'A 组混入了「多云」和「有阵雨」。'
            : 'B 组只播出了「广州明天，晴朗」。'
        }
      }
      node.start(when, offset, duration)
      task.nodes.push(node)
      when += duration
    })
    highlight(0)
  } catch {
    if (voice !== task) return
    stopVoice()
    caption.textContent = '对话暂时无法播放，请再点「试听」重试。'
  }
}
$('listen-a').onclick = event => listen(0, event.currentTarget)
$('listen-b').onclick = event => listen(1, event.currentTarget)

const cards = ['weak','full'].map(name => {
  const body = $(name).querySelector('.body')
  body.innerHTML = '<div class="screen"><div class="spread"><div class="song"></div><small>播放中</small></div><div class="wave" aria-hidden="true"></div></div>' +
    '<div class="unit"><div class="label">待播放</div><div class="chunks waiting"></div></div>' +
    '<div class="unit"><div class="label">解码中</div><div class="chunks decoding"></div></div>' +
    '<div class="unit"><div class="label">07-C</div><div class="callback"></div></div>' +
    '<div class="result"><div class="status"><span>打断后播放</span><span class="outcome"></span></div><div class="chunks heard"></div></div>'
  const find = cls => body.querySelector('.'+cls)
  const wave = find('wave')
  const bars = Array.from({length:32}, (_,j) => {
    const el = document.createElement('i')
    const h = 15 + Math.abs(Math.sin(j*0.61) * Math.cos(j*0.16))*85
    el.style.setProperty('--h',h+'%')
    wave.append(el)
    return el
  })
  const label = body.querySelector('small')
  let previous
  return f => {
    const c = f.current
    if (f !== previous) {
      const tone = c ? c.turn === 7 ? 'old' : 'new' : 'muted'
      const pieces = list => list.map(p => '<span class="piece '+ (p.turn === 7 ? 'old' : 'new') +'"><i>'+p.key+'</i>'+p.text+'</span>').join('')
      find('song').innerHTML = c ? '<div class="'+tone+'"><span class="mono">'+c.key+'</span><strong>'+c.text+'</strong></div>' : '<strong>'+(f.decoding.length || !f.heard.length ? '等待新回复' : '播放结束')+'</strong>'
      label.textContent = c ? '模拟播出' : ''
      wave.className = 'wave '+tone
      find('waiting').innerHTML = pieces(f.queued) || (f.canceled && !f.heard.length ? '已清空' : '空')
      find('decoding').innerHTML = pieces(f.decoding) || '无'
      find('callback').innerHTML = f.late === 'pending' ? '等待解码' : f.late === 'accepted' ? '<span class="old">旧分片已入队</span>' : '<span class="ok">轮次不符，已丢弃</span>'
      find('heard').innerHTML = pieces(f.heard) || '<small>'+(f.canceled ? '旧分片已停止' : '等候打断')+'</small>'
      const leaks = f.heard.filter(c => c.turn === 7).length
      find('outcome').textContent = f.canceled ? '混入 '+leaks+' 个旧分片' : ''
      previous = f
    }
    const progress = c ? (position-c.start)/c.duration : 0
    bars.forEach((bar,j) => bar.classList.toggle('on', j < progress * bars.length))
  }
})
function message(title, copy) {
  if ($('phase').textContent !== title) $('phase').textContent = title
  if ($('caption').textContent !== copy) $('caption').textContent = copy
}
function render() {
  const waiting = manual && !pressed
  const limit = waiting ? MANUAL_LIMIT : END
  const changed = !waiting && position >= cut
  $('scrub').max = limit
  $('scrub').value = position
  $('scrub').setAttribute('aria-valuetext', seconds(position)+' 秒')
  $('clock').textContent = seconds(position)+' s'
  $('end').textContent = seconds(limit)+' s'
  $('first').classList.toggle('dim', changed)
  $('second').classList.toggle('dim', !changed)
  $('auto').setAttribute('aria-pressed', String(!manual))
  $('manual').setAttribute('aria-pressed', String(manual))
  $('cut-time').textContent = waiting ? '—' : seconds(cut).padStart(5,'0')
  $('pause').textContent = running ? '暂停' : position >= limit ? '重播' : position === 0 ? '播放' : '继续'
  $('interrupt').classList.toggle('prompt', waiting || changed)
  $('pause').classList.toggle('prompt', !waiting && !changed)
  $('interrupt').textContent = changed ? '亲自试一次' : '改问广州'
  const phase = position >= END ? 3 : position >= LATE ? 2 : changed ? 1 : 0
  stages.forEach((s,i) => {
    $(s).setAttribute('aria-current',String(i === phase))
    $(s).disabled = waiting && i !== 0
  })
  cards.forEach((draw,i) => draw(at(traces[i], waiting ? Math.min(position,cut-0.1) : position)))
  if (!position && !running && !manual) message('拖动进度，或点「播放」观察两种策略', '第 2.40 秒改问广州，第 4.20 秒「有阵雨」解码完成。留意两侧的待播队列。')
  else if (waiting) message('手动模式 · 现在可以打断', '在 07-A 播放时点「改问广州」。可以先拖动进度，最晚会在 3.20 秒暂停等你。')
  else if (!changed) message('打断前 · 同一句回复，三个阶段', '07-A 正在播放，07-B 已经排队，07-C 还在解码。将在第 '+seconds(cut)+' 秒时改问广州。')
  else if (position < LATE) message('已经改问广州 · 两边都取消了旧请求', '左侧还在播放深圳的回复。右侧同时停播、清空队列，并让第 07 轮失效。两边的 07-C 仍在解码。')
  else if (position < END) message('07-C 迟到 · 同一个回调，两种结果', '解码已开始，取消请求无法撤回它。左侧让「有阵雨」进入队列，右侧检查轮次，发现 07 已过期，直接丢弃。')
  else message('播放结束 · 右侧只播出了广州的回复', '左侧续播了 07-A，又播了排队的 07-B 和迟到的 07-C。点「亲自试一次」可自行选择打断时机。')
}
function freeze() {
  running = false
  cancelAnimationFrame(frame)
}
function tick(now) {
  const limit = manual && !pressed ? MANUAL_LIMIT : END
  position = Math.min(limit,position + Math.max(0,now-stamp))
  stamp = now
  if (position >= limit) running = false
  render()
  if (running) frame = requestAnimationFrame(tick)
}
function resume() {
  freeze()
  stamp = performance.now()
  running = true
  render()
  frame = requestAnimationFrame(tick)
}
async function restart(byHand, autoplay = true) {
  freeze()
  manual = byHand
  pressed = false
  cut = manual ? MANUAL_LIMIT : AUTO
  position = 0
  voiceHint()
  traces = await Promise.all([buildTrace(false,cut),buildTrace(true,cut)])
  if (autoplay) resume()
  else render()
}
function seek(target) {
  freeze()
  position = Number(target)
  render()
}
$('interrupt').onclick = async () => {
  if ((!manual || pressed) && position >= cut) return restart(true)
  freeze()
  manual = pressed = true
  cut = position
  voiceHint()
  traces = await Promise.all([buildTrace(false,cut),buildTrace(true,cut)])
  resume()
}
$('auto').onclick = () => restart(false)
$('manual').onclick = () => restart(true)
$('replay').onclick = () => restart(manual, false)
$('pause').onclick = () => {
  if (running) { freeze(); render() }
  else if (position >= (manual && !pressed ? MANUAL_LIMIT : END)) restart(manual)
  else resume()
}
$('scrub').oninput = e => seek(e.target.value)
$('before').onclick = () => seek(0)
$('switch').onclick = () => seek(cut)
$('late').onclick = () => seek(LATE)
$('after').onclick = () => seek(END)
restart(false, false)

// 两条时间线从广州分片到达时算起。解码是否排队，与结果能否入队分别判断。
const decodeLab = document.getElementById('decode-lab')
if (decodeLab) {
  const delay = document.getElementById('decode-delay')
  const guard = document.getElementById('decode-guard')
  const guangzhou = 100
  const scale = Number(delay.max) + guangzhou
  decodeLab.style.setProperty('--new-width', guangzhou / scale * 100 + '%')
  function renderDecode() {
    const remaining = delay.valueAsNumber
    decodeLab.style.setProperty('--old-width', remaining / scale * 100 + '%')
    delay.setAttribute('aria-valuetext', remaining + ' 毫秒')
    document.getElementById('decode-remaining').value = remaining + ' ms'
    document.getElementById('decode-serial').textContent = remaining + guangzhou + ' ms'
    document.getElementById('decode-independent').textContent = guangzhou + ' ms'
    document.getElementById('decode-reason').textContent = remaining ? '队头阻塞让广州多等了' : '两种方式同时完成，等待时间相差'
    document.getElementById('decode-gap').textContent = remaining + ' ms'
    const pending = remaining === 0 ? '深圳已解码，回调仍待处理。' : ''
    document.getElementById('decode-result').textContent = pending + (guard.checked
      ? '轮次已变，丢弃深圳的旧分片。'
      : '即使全局串行，深圳的旧分片也会入队。')
  }
  delay.addEventListener('input', renderDecode)
  guard.addEventListener('change', renderDecode)
  renderDecode()
}
