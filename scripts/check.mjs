import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { Marked } from 'marked'
import { audioFile, dialoguePath, readDialogue, vadPath, readVad, interactiveLabs, readLabDialogue, interactiveFiles } from './package-lab.mjs'

const root = resolve('docs')
const base = 'https://tree-lock.github.io'
const read = file => readFileSync(file, 'utf8')
const values = (source, pattern) => Array.from(source.matchAll(pattern), match => match[1])
const seconds = stamp => stamp.replace(',', '.').split(':').reduce((n, part) => n * 60 + Number(part), 0)
const pages = []
const labAudio = new Map(Array.from(interactiveLabs.keys(), slug => ['media/' + slug + '/dialogue.wav', slug]))
let links = 0
for (const name of readdirSync(root, { recursive: true })) {
  if (name === dialoguePath || name === vadPath) continue
  if (labAudio.has(name)) {
    readLabDialogue(labAudio.get(name), 'docs/' + name)
    continue
  }
  assert.ok(!audioFile.test(name) && !/\.(mp4|dat|mov|safetensors|onnx|env)$/i.test(name), '不应公开 ' + name)
  if (!name.endsWith('.html')) continue
  pages.push(name)
  const src = read(root + '/' + name)
  assert.ok(src.includes('lang="zh-') && src.includes('<title>'), name)
  assert.ok(!/\/Users\/|file:\/\/|localhost:|127\.0\.0\.1|FULL_SCRIPT_PLACEHOLDER/.test(src), '检查本地路径 ' + name)
  for (const url of values(src, /(?:src|href|poster)="([^"]+)"/g)) {
    const link = new URL(url, base + '/' + name)
    if (link.origin !== base || link.pathname === '/blog/') continue
    const target = resolve(root, '.' + link.pathname + (link.pathname.endsWith('/') ? 'index.html' : ''))
    assert.ok(target.startsWith(root + sep) && existsSync(target), name + ' 无效资源 ' + url)
    if (link.hash) assert.ok(read(target).includes('id="' + link.hash.slice(1) + '"'), url)
    links++
  }
}

const expected = ['index.html', '404.html']
const posts = []
function redirect(path, target) {
  expected.push(path.slice(1) + 'index.html')
  const src = read('docs' + path + 'index.html')
  assert.ok(src.includes('content="0; url=' + target + '"') && src.includes('href="' + target + '"'), path)
}

for (const folder of readdirSync('content', { withFileTypes: true })) {
  if (!folder.isDirectory()) continue
  const slug = folder.name
  const source = 'content/' + slug + '/'
  const media = 'docs/media/' + slug + '/'
  const e = JSON.parse(read(source + 'episode.json'))
  if (e.draft) {
    assert.ok(!existsSync(media), '草稿仍有旧媒体文件 ' + slug)
    continue
  }
  const post = '/posts/' + slug + '/'
  posts.push(post)
  expected.push(post.slice(1) + 'index.html')
  if (e.legacyWatch) redirect('/watch/' + slug + '/', post + '#player')
  if (e.legacyLab) redirect(e.legacyLab, post + '#lab')

  const html = read('docs' + post + 'index.html')
  const lab = existsSync(source + 'lab.html')
  const spec = interactiveLabs.get(slug)
  if (spec) assert.ok(lab, '缺少' + spec.title)
  assert.equal([...html.matchAll(/\sid="lab"/g)].length, Number(lab), '实验数量 ' + slug)
  if (lab) {
    assert.ok(html.includes(read(source + 'lab.html').trim()), '实验未内嵌 ' + slug)
    for (const ext of ['js', 'css']) assert.ok(html.includes('/assets/' + slug + '.' + ext), '实验资源 ' + slug)
    if (spec) {
      const audio = readLabDialogue(slug, media + 'dialogue.wav')
      assert.ok(audio.equals(readLabDialogue(slug)), slug + ' 试听文件不一致')
      for (const suffix of ['run', 'step', 'output-a', 'output-b', 'reset']) {
        const id = spec.prefix + '-' + suffix
        assert.equal(html.split('id="' + id + '"').length, 2, '控件缺失或重复 ' + id)
      }
      assert.deepEqual(values(html, /data-play="([^"]*)"/g).sort(), ['a', 'ab', 'b'])
      if (slug === 'stream-resume') {
        assert.deepEqual(values(html, /data-cut="([^"]*)"/g).sort(), ['1', '2', '3'])
        assert.deepEqual(values(html, /data-mode-replay="([^"]*)"/g).sort(), ['align', 'append'])
      }
      if (slug === 'stop-continue') {
        assert.deepEqual(values(html, /data-status="([^"]*)"/g).sort(), ['cancelled', 'completed', 'unknown'])
      }
      const files = interactiveFiles(slug)
      for (const file of [slug + '.js', slug + '.css']) {
        assert.equal(read('docs/assets/' + file), files[file], '在线资源未更新 ' + file)
      }
      const zip = media + 'lab.zip'
      assert.ok(readFileSync(zip).equals(readFileSync(source + 'lab.zip')), slug + ' 离线包未更新')
      assert.deepEqual(execFileSync('unzip', ['-Z1', zip], {encoding:'utf8'}).trim().split('\n').sort(),
        Object.keys(files).sort(), slug + ' 离线包文件清单不符')
      for (const [file, content] of Object.entries(files)) {
        const bundled = execFileSync('unzip', ['-p', zip, file], {encoding:'utf8', maxBuffer: 2**21})
        assert.ok(bundled === content, slug + ' 离线文件未更新 ' + file)
        if (file === 'index.html') assert.ok(!bundled.includes('fetch(') && bundled.includes(audio.toString('base64')), slug + ' 离线音频必须与在线版一致')
      }
      execFileSync(process.execPath, ['static/lab/' + slug + '.test.mjs'], { stdio:'inherit' })
    }
    if (slug === 'vad') {
      assert.ok(readVad('docs/' + vadPath).equals(readVad()), '第二期试听文件不一致')
      assert.ok(readFileSync(media + 'lab.zip').equals(readFileSync(source + 'lab.zip')), '第二期离线包未更新')
      for (const id of ['vad-limit', 'vad-live', 'vad-meter-a', 'vad-meter-b']) {
        assert.equal(html.split('id="' + id + '"').length, 2, '第二期控件缺失或重复 ' + id)
      }
      assert.deepEqual(values(html, /data-play="([^"]+)"/g), ['ab', 'a', 'b'])
      for (const file of ['vad.js', 'vad.css', 'vad.ts', 'vad.test.ts', 'lab.html']) {
        const path = file.endsWith('.ts') ? 'static/lab/' : file.endsWith('.html') ? source : 'static/assets/'
        assert.equal(execFileSync('unzip', ['-p', media + 'lab.zip', file], {encoding:'utf8'}), read(path+file), '离线源码未更新 ' + file)
      }
      const page = execFileSync('unzip', ['-p', media + 'lab.zip', 'index.html'], {encoding:'utf8', maxBuffer: 2**21})
      assert.ok(!page.includes('fetch(') && page.includes(readVad().toString('base64')), '离线音频必须与在线版一致')
    }
    if (slug === 'barge-in') {
      assert.ok(html.includes(read(source + 'decode.html').trim()), '缺少解码对照')
      for (const id of ['serial', 'decode-lab', 'decode-delay', 'decode-guard']) {
        assert.equal(html.split('id="' + id + '"').length, 2, '解码对照锚点缺失或重复 ' + id)
      }
      const audio = readDialogue('docs/' + dialoguePath)
      assert.ok(audio.equals(readDialogue()), '在线与本地试听不一致')
      assert.ok(readFileSync(media + 'lab.zip').equals(readFileSync(source + 'lab.zip')), '离线实验包未更新')
    }
  }
  assert.ok(html.includes('id="text"'), '正文 ' + slug)
  const video = 'https://github.com/tree-lock/tree-lock.github.io/releases/download/' + e.release + '/' + e.video
  assert.deepEqual(values(html, /<video\b[^>]*\ssrc="([^"]+)"/g), [video], '内嵌视频 ' + slug)
  if (e.durationMs !== undefined) {
    assert.ok(Number.isSafeInteger(e.durationMs) && e.durationMs > 0, '时长应为正整数毫秒 ' + slug)
    assert.equal(Math.round(e.durationMs / 1000), seconds(e.duration), '成片时长和显示时长不一致 ' + slug)
  }
  const durationMs = e.durationMs ?? seconds(e.duration) * 1000
  const { outroMs = 0 } = e
  assert.ok(Number.isSafeInteger(outroMs) && outroMs >= 0 && outroMs <= 5000 && outroMs < durationMs, '片尾留白时长 ' + slug)
  const duration = durationMs / 1000
  const chapters = e.chapters.map(([at]) => seconds(at))
  assert.match(e.duration, /^\d\d:[0-5]\d$/, '时长格式 ' + slug)
  for (const [at] of e.chapters) assert.match(at, /^\d\d:[0-5]\d(?:\.\d{3})?$/, '章节时间 ' + slug)
  assert.ok(chapters[0] === 0 && chapters.every((t, i) => t < duration && (!i || t > chapters[i - 1])), '章节顺序 ' + slug)
  assert.deepEqual(values(html, /class="jump chapter" data-sec="([^"]+)"/g).map(Number), chapters, '视频章节 ' + slug)
  assert.deepEqual(values(html, /class="jump chapter"[^>]*><time>([^<]+)<\/time>/g), e.chapters.map(([at]) => at.slice(0, 5)), '章节显示时间 ' + slug)

  const srt = read(source + 'zh-CN.srt')
  const starts = values(srt, /^(\d\d:\d\d:\d\d,\d{3}) --> /gm).map(seconds)
  assert.ok(starts.length && starts.length === srt.trim().split(/\r?\n\r?\n+/).length, '字幕格式 ' + slug)
  const ends = values(srt, / --> (\d\d:\d\d:\d\d,\d{3})$/gm)
  assert.equal(ends.length, starts.length, '字幕结束时间 ' + slug)
  assert.ok(Math.abs(Math.round(seconds(ends.at(-1)) * 1000) - (durationMs - outroMs)) <= 2000, '字幕和视频时长不匹配 ' + slug)
  assert.deepEqual(values(html, /class="jump cue" data-sec="([^"]+)"/g).map(Number), starts, '逐句字幕 ' + slug)
  assert.equal(read(media + 'zh-CN.srt'), srt)
  const vtt = srt.trim().replaceAll('\r', '').replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2')
  assert.equal(read(media + 'zh-CN.vtt').trim(), 'WEBVTT\n\n' + vtt, '字幕轨 ' + slug)

  // 只提取独立的 HTML 注释，避免把代码示例中的时间标记当成跳转按钮。
  const tokens = new Marked().lexer(read(source + 'article.md'))
  const marks = tokens.filter(t => t.type === 'html')
    .map(t => t.text.trim().match(/^<!--\s*(?:lab\s+)?(\d\d:[0-5]\d(?:\.\d{3})?)(?:\s+#[a-z][a-z0-9-]*)?\s*-->$/)?.[1])
    .filter(Boolean)
  // 首章固定从零开始，片头可以有一段无对白的音乐。其余跳转仍需对齐字幕。
  for (const at of [...marks, ...e.chapters.slice(1).map(([time]) => time)]) {
    if (at.includes('.')) assert.ok(starts.includes(seconds(at)), '跳转应对齐字幕起点 ' + slug + ' ' + at)
  }
  const times = marks.map(seconds)
  assert.ok(times.every(t => t < duration), '正文时间超出视频 ' + slug)
  assert.deepEqual(values(html, /class="sync" data-sec="([^"]+)"/g).map(Number), times, '正文时间 ' + slug)
  assert.deepEqual(values(html, /data-from="([^"]+)"/g).map(Number), times, '目录时间 ' + slug)
}

// 首页、站点地图、订阅源每期只收录一次，旧地址仅供跳转。
assert.deepEqual(pages.sort(), expected.sort(), '页面数量或路径')
assert.deepEqual(values(read('docs/index.html'), /<a [^>]*href="(\/(?:posts|lab|watch)\/[^"]*)"/g).sort(), posts.sort(), '首页入口')
const urls = posts.map(path => base + path)
assert.deepEqual(values(read('docs/sitemap.xml'), /<loc>([^<]+)<\/loc>/g).sort(), [base + '/', ...urls], '站点地图')
assert.deepEqual(values(read('docs/feed.xml'), /<guid>([^<]+)<\/guid>/g).sort(), urls, '订阅源')
if (existsSync('static/lab/vad.test.ts')) {
  execFileSync(process.execPath, ['--experimental-strip-types', 'static/lab/vad.test.ts'], { stdio: 'inherit' })
}
if (existsSync('static/lab/barge-in.ts')) {
  const args = Number(process.versions.node.split('.')[0]) < 23 ? ['--experimental-strip-types'] : []
  execFileSync(process.execPath, [...args, 'static/lab/barge-in.ts'], { stdio: 'inherit' })
}
console.log('通过 ' + posts.length + ' 期互动博客、' + pages.length + ' 个页面和 ' + links + ' 个内部引用检查')
