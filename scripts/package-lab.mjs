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
  const styles = read('static/assets/styles.css').split('.hero{')[0].replace(/^@font-face.*$/gm, '')
  const offline = script.replace(/async function loadDialogue\(\) \{[\s\S]*?\n\}/, () => `async function loadDialogue() {
  const bytes = Uint8Array.from(atob('${audio}'), c => c.charCodeAt(0))
  return audio.decodeAudioData(bytes.buffer)
}`)
  if (offline === script || /import\.meta|fetch\(/.test(offline)) throw Error('请检查离线音频加载逻辑')
  const html = `<!doctype html><html lang="zh-Hans"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>语音打断实验 · TreeZLock</title>
<style>${styles}
${css}
main{max-width:840px;margin:3vh auto;padding:clamp(12px,3vw,28px);border-radius:20px}
.lab{margin:0;padding:0;border:0}
</style></head><body>
<main class="island-shell">${lab}${decode}</main>
<script>${read('static/assets/theme.js')}</script>
<script type="module">${offline}</script>
</body></html>\n`
  const files = {
    'index.html': html, 'README.md': instructions, 'barge-in.ts': read('static/lab/barge-in.ts'),
    'lab.html': lab, 'decode.html': decode, 'barge-in.js': script, 'barge-in.css': css
  }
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
    console.log('已打包第一期离线实验，共 ' + archive.length + ' 字节')
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) packageLab()
