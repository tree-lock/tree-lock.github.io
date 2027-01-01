import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = 'content/barge-in/'
export const dialoguePath = 'media/barge-in/dialogue.wav'
export const audioFile = /\.(wav|mp3|m4a|aac|aiff?|flac|opus|ogg|weba|wma|caf)$/i

// 仅允许本期成片中公开的七句合成示例。上传前同时核对路径、长度和音频内容。
export function readDialogue(file = dir + 'dialogue.wav') {
  const info = lstatSync(file)
  if (!info.isFile() || info.size !== 432516) throw Error('请核对第一期试听文件大小')
  const bytes = readFileSync(file)
  if (createHash('sha256').update(bytes).digest('hex') !== '1912f01790a669ab9fc815eb6fc5da429c77c7c86c0eb76c88a9280004ffd83d') {
    throw Error('试听文件与已核对的合成对话不一致')
  }
  return bytes
}

// 第二期只发布最终成片的提问和四段混音对照。录音文件不进入站点。
export const vadPath = 'media/vad/dialogue.wav'
export function readVad(file = 'content/vad/dialogue.wav') {
  const info = lstatSync(file)
  if (!info.isFile() || info.size !== 755084) throw Error('请核对第二期试听文件大小')
  const bytes = readFileSync(file)
  if (createHash('sha256').update(bytes).digest('hex') !== 'c22ba7a2d6558f65d3e27f2a26ca7a5e90ebf2383067d4a5059cdcde1b550d86') {
    throw Error('第二期试听文件与已核对的成片片段不一致')
  }
  return bytes
}

// 只收录逐期核对过的成片助手对白，在线和离线使用同一份音频。
export const interactiveLabs = new Map([
  ['stream-resume', {
    title: '断网重连实验', prefix: 'sr', size: 364076,
    digest: '08b60b83fec331bb5d50b2b9c71412b2aaab25c1c1bd43764d0efce71438f945',
    notes: `# 断网重连实验

解压后用浏览器打开 index.html。页面内嵌演示和试听音频，离线就能试，不用真的断网。

1. 把断点留在「明天下午」，选「直接追加」，点「模拟重连」和「连续试听」。听听哪一条回答的开头多了四个字。
2. 换成「对齐再补」，先点「回到断点」，再点「下一段」逐段看。收到「下午有阵雨」时，哪些字可以加进气泡？
3. 把断点挪到「明天」后面，再试一次。

lab.html、stream-resume.js 和 stream-resume.css 是网站的实验源码。在解压目录下用 Node.js 22.14+ 运行 node stream-resume.test.mjs 可以检查两种恢复方式。
`
  }],
  ['stop-continue', {
    title: '停止与续写实验', prefix: 'sc', size: 419468,
    digest: '64a8d1a5e393fc62447922d9c8947b8a9c82d9121aa242aeecf1965d92c87d2e',
    notes: `# 停止与续写实验

解压后用浏览器打开 index.html。时间轴和景点回复都在本地模拟，试听只用视频中的助手对白，无需联网或打开麦克风。

1. 选「已取消」，点「连点两次继续」。对比 A 直接续写和 B 先查状态，再试听两边的回答。为什么会听见两次「第四」？
2. 重置后点「下一步」逐步看。收到 17 号任务的取消结果之前，A 和 B 分别创建了几份续写？
3. 把原任务结果切换到「已完成」或「查不清」，再试一次。观察哪次能取回原答案，哪次要等确认。

lab.html、stop-continue.js 和 stop-continue.css 是网站的实验源码。在解压目录下用 Node.js 22.14+ 运行 node stop-continue.test.mjs 可以检查模拟结果。
`
  }]
])

export function readLabDialogue(slug, file = 'content/' + slug + '/dialogue.wav') {
  const spec = interactiveLabs.get(slug)
  if (!spec) throw Error('未知实验 ' + slug)
  const info = lstatSync(file)
  if (!info.isFile() || info.size !== spec.size) throw Error('请核对试听文件大小 ' + slug)
  const bytes = readFileSync(file)
  if (createHash('sha256').update(bytes).digest('hex') !== spec.digest) {
    throw Error('试听文件与已核对的对话不一致 ' + slug)
  }
  return bytes
}

const read = path => readFileSync(path, 'utf8')
const instructions = `# 语音打断实验

解压后，在浏览器里打开 index.html，双击即可离线运行。页面使用预先合成的示例语音，不用麦克风，不上传数据。

1. 分别点「试听 A」和「试听 B」，留意「多云」和「有阵雨」出现的位置。
2. 选择「手动打断」，在「深圳明天」还没说完时点「改问广州」。拖动模拟时间轴，或点「回调迟到」看 07-C 会不会进入待播队列。
3. 再点「试听」，听听这次打断后的实际分片顺序。试听使用原本的语速，模拟时钟会暂停。
4. 拖动「深圳解码还需」滑块，在相同条件下比较两种解码方式。取消勾选「入队前校验轮次」，观察旧分片的去向。

index.html 内嵌了样式、脚本和七段合成语音。旁边的 lab.html、decode.html、barge-in.css 和 barge-in.js 是网站使用的源文件，barge-in.ts 是可独立验证的时间线。使用 Node.js 24 或更新版本运行 node barge-in.ts 可检查六种打断时机。
`

// 离线版直接解码内嵌语音，避免从 file:// 读取相邻文件的跨域限制。
function packageLab() {
  const audio = readDialogue().toString('base64')
  const lab = read(dir + 'lab.html')
  const decode = read(dir + 'decode.html')
  const script = read('static/assets/barge-in.js')
  const css = read('static/assets/barge-in.css')
  const html = offlinePage('语音打断实验', 'lab', lab + decode, script, css, audio)
  const files = {
    'index.html': html, 'README.md': instructions, 'barge-in.ts': read('static/lab/barge-in.ts'),
    'lab.html': lab, 'decode.html': decode, 'barge-in.js': script, 'barge-in.css': css
  }
  archiveLab(dir, files)
}

function packageVad() {
  const dir = 'content/vad/'
  const audio = readVad().toString('base64')
  const lab = read(dir + 'lab.html')
  const script = read('static/assets/vad.js')
  const css = read('static/assets/vad.css')
  const html = offlinePage('语音打断判定实验', 'vad', lab, script, css, audio)
  const notes = `# 语音打断判定实验

解压后用浏览器打开 index.html 即可离线试听，无需麦克风。页面内嵌第二期成片的提问与四段混音对照，分数来自实测，识别时刻沿用视频演示。

1. 选「轻咳一声」，点「连续对比」，听完后把音量门限从 0.13 调到 0.32。
2. 选「轻声说『停』」，对比连续过线 300 毫秒和 256 毫秒的结果。
3. lab.html、vad.css、vad.js 是网站的实验源码。vad.ts 实现视频中的打断控制器。可在 Node.js 22.14+ 运行 node --experimental-strip-types vad.test.ts 测试它。
`
  archiveLab(dir, {
    'index.html': html, 'README.md': notes, 'lab.html': lab, 'vad.js': script, 'vad.css': css,
    'vad.ts': read('static/lab/vad.ts'), 'vad.test.ts': read('static/lab/vad.test.ts')
  })
}

export function interactiveFiles(slug) {
  const audio = readLabDialogue(slug).toString('base64')
  const { title, prefix, notes } = interactiveLabs.get(slug)
  const lab = read('content/' + slug + '/lab.html')
  const script = read('static/assets/' + slug + '.js')
  const css = read('static/assets/' + slug + '.css')
  const html = offlinePage(title, prefix, lab, script, css, audio)
  const test = read('static/lab/' + slug + '.test.mjs')
  const localTest = test.replaceAll('../assets/' + slug + '.js', './' + slug + '.js')
  if (test === localTest) throw Error('请检查离线测试的模块路径 ' + slug)
  return {
    'index.html': html, 'README.md': notes, 'lab.html': lab,
    [slug + '.js']: script, [slug + '.css']: css,
    [slug + '.test.mjs']: localTest, 'package.json': '{"private":true,"type":"module"}\n'
  }
}

function offlinePage(title, className, body, script, css, audio) {
  const styles = read('static/assets/styles.css').split('.hero{')[0].replace(/^@font-face.*$/gm, '')
  const offline = script.replace(/async function loadDialogue\(\) \{[\s\S]*?\n\}/, () => `async function loadDialogue() {
  const bytes = Uint8Array.from(atob('${audio}'), c => c.charCodeAt(0))
  return audio.decodeAudioData(bytes.buffer)
}`)
  if (offline === script || /import\.meta|fetch\(/.test(offline)) throw Error('请检查离线音频加载逻辑')
  return `<!doctype html><html lang="zh-Hans"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${title} · TreeZLock</title>
<style>${styles}
${css}
main{max-width:840px;margin:3vh auto;padding:clamp(12px,3vw,28px);border-radius:20px}
.${className}{margin:0;padding:0;border:0}
</style></head><body>
<main class="island-shell">${body}</main>
<script>${read('static/assets/theme.js')}</script>
<script type="module">${offline}</script>
</body></html>\n`
}

function archiveLab(dir, files) {
  const work = mkdtempSync(join(tmpdir(), 'treez-lab-'))
  try {
    for (const [name, text] of Object.entries(files)) {
      const path = join(work, name)
      writeFileSync(path, text)
      utimesSync(path, 946684800, 946684800)
    }
    const archive = execFileSync('zip', ['-q', '-X', '-', ...Object.keys(files)], {
      cwd: work, env: { ...process.env, TZ: 'UTC' }
    })
    writeFileSync(dir + 'lab.zip', archive)
    console.log('已打包 ' + dir + ' 离线实验，共 ' + archive.length + ' 字节')
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const slug = process.argv[2]
  if (interactiveLabs.has(slug)) archiveLab('content/' + slug + '/', interactiveFiles(slug))
  else if (slug === 'vad') packageVad()
  else if (!slug || slug === 'barge-in') packageLab()
  else throw Error('请选择 barge-in、vad、stream-resume 或 stop-continue')
}
