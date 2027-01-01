import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { Marked, Renderer } from 'marked'
import highlighter from 'highlight.js/lib/core'
import typescript from 'highlight.js/lib/languages/typescript'
import javascript from 'highlight.js/lib/languages/javascript'
import css from 'highlight.js/lib/languages/css'
import bash from 'highlight.js/lib/languages/bash'
import { audioFile, dialoguePath, readDialogue, vadPath, readVad, interactiveLabs, readLabDialogue } from './package-lab.mjs'

const site = 'https://tree-lock.github.io'
const repo = 'https://github.com/tree-lock/tree-lock.github.io'
const siteName = 'TreeZLock'
const homeTitle = '前端场景解决方案合集'
const homeIntro = '用视频、代码和交互实验，记录 AI 应用与前端工程中的问题和解法。'
const read = f => readFileSync(f, 'utf8').trim()
const versioned = (root, path) => path+'?v='+createHash('sha256').update(readFileSync(root+path)).digest('hex').slice(0,10)
const asset = file => versioned('static','/assets/'+file)
const output = (path, value) => {
  mkdirSync(dirname('docs' + path), {recursive:true})
  writeFileSync('docs' + path, value + '\n')
}
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const pad = n => String(n).padStart(2,'0')
const seconds = stamp => stamp.replace(',', '.').split(':').reduce((a,b) => a * 60 + Number(b),0)
const stamp = sec => pad(Math.floor(sec/60))+':'+pad(Math.floor(sec%60))
const validTime = /^\d\d:[0-5]\d(?:\.\d{3})?$/
const icons = {
  play:'<path d="M8 5.5v13L19 12z" fill="currentColor"/>',
  video:'<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10.5 9.2v5.6L15 12z" fill="currentColor" stroke-width="1.2"/>',
  article:'<path d="M6 3h8l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 0v6h6M8 12h7m-7 4h5"/>',
  lab:'<path d="M9 3h6m-5 0v7l-6.1 8.4A1.7 1.7 0 0 0 5.3 21h13.4a1.7 1.7 0 0 0 1.4-2.6L14 10V3M7 14.5h10"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  external:'<path d="M5 19 19 5M6 5h13v13"/>',
  auto:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  light:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>',
  dark:'<path d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H4V3h12v2"/>',
  down:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
  rss:'<path d="M4 4a16 16 0 0 1 16 16M4 10a10 10 0 0 1 10 10"/><circle cx="5" cy="19" r="1.2" fill="currentColor"/>'
}
const icon = (name, size=18) => '<svg class="i i-'+name+'" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'
const theme = '<button class="theme" aria-label="切换主题" type="button" hidden>'+['auto','light','dark'].map(n=>icon(n)).join('')+'</button>'
const link = (dest, title, glyph, primary=false) => '<a class="button'+(primary?' primary':'')+'" href="'+escape(dest)+'">'+icon(glyph,16)+title+'</a>'
const homeLink = '<a class="back" href="/">'+icon('back',17)+'返回首页</a>'
const year = new Date().getUTCFullYear()
const footer = '<footer><span>© '+year+' TreeZLock</span><nav><a href="/blog/">旧版博客</a><a href="https://github.com/tree-lock">GitHub '+icon('external',13)+'</a><a href="/feed.xml">'+icon('rss',14)+' RSS</a></nav></footer>'
const pages = new Set()
function page(path, title, description, main, poster='', kind='website', extraHead='') {
  const name = path==='/' ? siteName : title+' · '+siteName
  pages.add(path)
  const html = [
    '<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">',
    '<title>'+escape(name)+'</title><meta name="description" content="'+escape(description)+'">',
    '<link rel="canonical" href="'+site+path+'"><link rel="alternate" type="application/rss+xml" href="/feed.xml" title="TreeZLock">',
    '<meta property="og:title" content="'+escape(title)+'"><meta property="og:description" content="'+escape(description)+'"><meta property="og:type" content="'+kind+'"><meta property="og:url" content="'+site+path+'">',
    poster ? '<meta property="og:image" content="'+site+poster+'">' : '',
    '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><script src="'+asset('theme.js')+'"></script><link rel="stylesheet" href="'+asset('styles.css')+'">',
    extraHead,
    '<script defer src="'+asset('site.js')+'"></script></head><body>'+theme+'<main class="page-wrap '+(path==='/'?'home':'detail')+'">'+main+footer+'</main></body></html>'
  ]
  output(path.endsWith('/') ? path+'index.html':path, html.join('\n'))
}

const entries = []
const files = readdirSync('content',{withFileTypes:true})
for (const folder of files) {
  if (!folder.isDirectory()) continue
  const slug = folder.name
  const directory = 'content/'+slug+'/'
  const e = JSON.parse(read(directory+'episode.json'))
  if (e.draft) continue
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !Number.isInteger(e.episode) || !/^[\w.-]+\.mp4$/.test(e.video) || !/^[\w.-]+$/.test(e.release)) throw Error('校验期号或文件名 '+slug)
  // 页面展示整秒，若提供成片的毫秒时长，字幕和跳转都用实际时长校验。
  const displayed = seconds(e.duration)
  if (e.durationMs !== undefined && (!Number.isSafeInteger(e.durationMs) || e.durationMs <= 0 || Math.round(e.durationMs / 1000) !== displayed)) {
    throw Error('durationMs 应为正整数，四舍五入到秒后应与 duration 相符 '+slug)
  }
  const durationMs = e.durationMs ?? displayed * 1000
  // 成片含片尾配乐时，单独标注留白，字幕保持原来的结束时间。
  const { outroMs = 0 } = e
  if (!Number.isSafeInteger(outroMs) || outroMs < 0 || outroMs > 5000 || outroMs >= durationMs) {
    throw Error('outroMs 应为 0 到 5000 之间的整数毫秒，且小于成片时长 '+slug)
  }
  if (!e.chapters?.length || seconds(e.chapters[0][0])!==0 || !displayed || e.chapters.some(([at],i) => !validTime.test(at) || seconds(at)>=durationMs/1000 || (i && seconds(at)<=seconds(e.chapters[i-1][0])))) throw Error('请核对章节时间 '+slug)
  if (entries.some(v=>v.episode===e.episode)) throw Error('期号重复')
  if (e.legacyLab && !/^\/lab\/(?:[a-z0-9-]+\/)?$/.test(e.legacyLab)) throw Error('实验地址格式有误')
  if (!/^[\w-]+\.(png|jpg|webp)$/.test(e.poster)) throw Error('缺少封面文件名')
  const article = read(directory+'article.md').replaceAll('\r','')
  if (!article.startsWith('# '+e.title+'\n')) throw Error('标题和元数据不一致 '+slug)
  const video = repo+'/releases/download/'+e.release+'/'+e.video
  const raw = read(directory+'zh-CN.srt').replaceAll('\r','')
  const cues = raw.split(/\n\n+/).map(block => {
    const [,range,...lines]=block.split('\n')
    const [from,to]=range.split(' --> ').map(seconds)
    if (!(from>=0&&to>from) || !lines.length) throw Error('无效字幕 '+slug)
    return {from,to,text:lines.join(' ')}
  })
  if (Math.abs(Math.round(cues.at(-1).to * 1000) - (durationMs - outroMs)) > 2000) throw Error('字幕和视频时长不匹配 '+slug)
  const assets='/media/'+slug+'/'
  const watch='/watch/'+slug+'/', post='/posts/'+slug+'/'
  const labZip=existsSync(directory+'lab.zip')
  const lab=existsSync(directory+'lab.html') ? read(directory+'lab.html') : ''
  const decode=existsSync(directory+'decode.html') ? read(directory+'decode.html') : ''
  const cover=existsSync(directory+'cover.html') ? read(directory+'cover.html') : ''
  if (lab && (!lab.includes('id="lab"') || !existsSync('static/assets/'+slug+'.css') || !existsSync('static/assets/'+slug+'.js'))) throw Error('请核对实验组件与资源 '+slug)
  mkdirSync('docs'+assets,{recursive:true})
  if (slug === 'barge-in' && lab) writeFileSync('docs/'+dialoguePath, readDialogue())
  if (slug === 'vad' && lab) writeFileSync('docs/'+vadPath, readVad())
  if (interactiveLabs.has(slug) && lab) writeFileSync('docs'+assets+'dialogue.wav', readLabDialogue(slug))
  for (const f of [e.poster, 'zh-CN.srt',...(labZip?['lab.zip']:[])]) cpSync(directory+f,'docs'+assets+f)
  output(assets+'zh-CN.vtt','WEBVTT\n\n'+raw.replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g,'$1.$2'))
  const media = file => versioned('docs',assets+file)
  entries.push({...e, durationMs, lab, decode, cover, labZip, post, watch, video, media, slug, poster:media(e.poster), article:article.slice(article.indexOf('\n')).trim(), cues})
}
entries.sort((a,b)=>b.episode-a.episode)
if (!entries.length) throw Error('至少保留一期已发布内容')
cpSync('static','docs',{recursive:true,filter:file=>!audioFile.test(file)})
for (const name of ['manrope','fraunces']) {
  const folder='node_modules/@fontsource-variable/'+name+'/'
  cpSync(folder+'files/'+name+'-latin-wght-normal.woff2','docs/assets/'+name+'.woff2')
  cpSync(folder+'LICENSE','docs/assets/'+name+'-license.txt')
}
output('/.nojekyll','')
for (const [name,lang] of Object.entries({typescript,javascript,css,bash})) highlighter.registerLanguage(name,lang)

function renderMarkdown(e) {
  const renderer=new Renderer()
  const toc=[]
  let section=0, pending='', anchor='', decoded=false
  function syncButton(at, text) {
    if(!at) return ''
    if(!validTime.test(at) || seconds(at)>=e.durationMs/1000) throw Error('无效的视频时间 '+at)
    const label = stamp(seconds(at))
    return `<button type="button" class="sync" data-sec="${seconds(at)}" aria-label="从 ${label} 播放${escape(text)}" title="播放对应视频">${icon('play',14)}${label}</button>`
  }
  renderer.html=function(token) {
    // 独立的 Markdown 注释用于安排实验和视频时间，代码块中的注释不参与解析。
    const spec=token.text.trim()
    if(spec==='<!-- decode -->') {
      if(!e.lab || !e.decode || decoded) throw Error('解码实验缺失或重复 '+e.slug)
      decoded=true
      return e.decode
    }
    const timestamp=spec.match(/^<!--\s*(\d\d:\d\d(?:\.\d+)?)(?:\s+#([a-z][a-z0-9-]*))?\s*-->$/)
    if(timestamp) {
      if(pending) throw Error('重复标记视频位置 '+e.slug)
      pending=timestamp[1]
      anchor=timestamp[2] || ''
      return ''
    }
    const lab=spec.match(/^<!--\s*lab(?:\s+(\d\d:\d\d(?:\.\d+)?))?\s*-->$/)
    if(!lab) return Renderer.prototype.html.call(this,token)
    if(!e.lab || toc.some(t=>t.id==='lab')) throw Error('实验组件缺失或重复 '+e.slug)
    const text=e.labTitle||'交互实验'
    toc.push({id:'lab',text,at:lab[1]})
    const jump=syncButton(lab[1],text)
    return e.lab + (jump?`<div class="listen">${escape(e.labReplay||'回看演示')} ${jump}</div>`:'')
  }
  renderer.heading=function({tokens,depth,text}) {
    // 新增小节可单独命名，已分享的章节链接保持不变。
    const id=anchor || 'part-'+(++section)
    if(toc.some(h=>h.id===id)) throw Error('重复的章节锚点 '+id)
    anchor=''
    const at=pending
    pending=''
    toc.push({id,text,at})
    return `<h${depth} id="${id}" tabindex="-1">${this.parser.parseInline(tokens)}${syncButton(at,text)}</h${depth}>`
  }
  renderer.code=function({lang,text}) {
    const code=lang&&highlighter.getLanguage(lang)?highlighter.highlight(text,{language:lang}).value:escape(text)
    return '<div class="snippet"><div class="code-top">'+escape(lang==='ts'?'TypeScript':lang||'代码')+'<button class="copy" type="button">'+icon('copy',15)+'<span>复制</span></button></div><pre tabindex="0"><code>'+code+'</code></pre></div>'
  }
  const parts=e.article.split(/^<!-- player -->$/m)
  if(parts.length>2) throw Error('播放器只能出现一次 '+e.slug)
  const intro=parts.length===2 ? new Marked().parse(parts[0]) : ''
  const html=new Marked({renderer}).parse(parts.at(-1))
  if(pending || Boolean(e.decode)!==decoded || (e.lab && !toc.some(h=>h.id==='lab'))) throw Error('检查未使用的章节时间或实验 '+e.slug)
  return {intro,html,toc}
}

function heading(e) {
  return `<div class="row-title"><p class="island-kicker">EP. ${pad(e.episode)} <span>/</span> ${escape(e.tag)}</p><time datetime="${e.date}">${e.date.replaceAll('-','.')}</time></div>`
}
function row(e) {
  return `<a href="${e.post}" class="episode feature-card island-shell rise-in" id="ep-${pad(e.episode)}">
    <div class="episode-copy">
      ${heading(e)}
      <h2>${escape(e.title)}</h2>
      <p class="excerpt">${escape(e.summary)}</p>
      <div class="card-meta"><span class="call">阅读本期 ${icon('arrow',16)}</span><span>${icon('video',16)} ${e.duration}</span>${e.lab?'<span>'+icon('lab',15)+' 互动实验</span>':''}</div>
    </div>
    ${e.cover || `<img class="cover" alt="" src="${e.poster}" width="384" height="216" loading="lazy">`}
  </a>`
}
function player(e,toc) {
  const chapters=e.chapters.map(([at,label])=>`<button type="button" class="jump chapter" data-sec="${seconds(at)}"><time>${stamp(seconds(at))}</time><span>${escape(label)}</span></button>`).join('')
  const transcript=e.cues.map(c=>`<button type="button" class="jump cue" data-sec="${c.from}"><time>${stamp(c.from)}</time><span>${escape(c.text)}</span></button>`).join('')
  const first=toc[0] || {id:'text',text:'继续阅读'}
  return `<div id="player" class="media island-shell">
    <div class="player-grid">
      <div class="player"><video id="video" playsinline preload="none" controls poster="${e.poster}" aria-label="${escape(e.title)}" src="${e.video}"><track kind="captions" label="简体中文" srclang="zh" src="${e.media('zh-CN.vtt')}"></video>
        <p class="failure" hidden>视频暂时无法播放。<a href="${e.video}">下载 MP4</a> 或 <a href="#text">继续阅读</a></p>
      </div>
      <div class="chapters">
        <h2>视频章节 <span>${e.duration}</span></h2>
        <button type="button" class="chapter-toggle" aria-controls="chapter-list" aria-expanded="false">视频章节 <span>${escape(e.chapters[0][1])}</span></button>
        <div id="chapter-list">${chapters}</div>
      </div>
    </div>
    <div class="media-tools">
      <a class="read-along" href="#${first.id}">${icon('article',16)}<span class="read-label">对应正文</span><strong>${escape(first.text)}</strong>${icon('arrow',15)}</a>
      ${e.lab?`<a class="try-lab" href="#lab">${icon('lab',16)}${escape(e.labAction||'动手试试')}</a>`:''}
      <button type="button" class="caption-toggle" aria-expanded="false" aria-controls="captions">逐句字幕</button>
    </div>
    <div id="captions" hidden><p>点击任意一句，从这里开始播放。</p>${transcript}</div>
  </div>`
}
function contents(toc) {
  const items=toc.map(({id,text,at})=>`<a href="#${id}"${at?' data-from="'+seconds(at)+'"':''}>${id==='lab'?icon('lab',15):''}<span>${escape(text)}</span></a>`)
  return `<nav class="toc" aria-label="本期目录">
    <div class="toc-bar"><h2>本期目录</h2><button class="toc-toggle" type="button" aria-expanded="false" aria-controls="sections">目录</button><a href="#player">${icon('video',16)} 回到视频</a></div>
    <div id="sections">${items.join('')}</div>
  </nav>`
}
// 已被分享的旧地址只负责定位到同一篇内容，不进入站点地图和订阅源。
function redirect(from, post, id, title) {
  const target=post+'#'+id
  output(from+'index.html',`<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><title>${escape(title)}</title>
    <link rel="canonical" href="${site+post}"><meta http-equiv="refresh" content="0; url=${target}"></head>
    <body><a href="${target}">前往本期对应位置</a></body></html>`)
}
const hero='<section class="hero island-shell rise-in"><div class="hero-text"><p class="island-kicker">TreeZLock</p><h1 class="display-title">'+homeTitle+'</h1><p class="intro">'+homeIntro+'</p></div><div class="art" aria-hidden="true"></div></section>'
page('/',homeTitle,homeIntro,hero+entries.map(row).join(''),entries[0].poster)
for(const e of entries) {
  const {intro,html,toc}=renderMarkdown(e)
  const head=e.lab ? `<link rel="stylesheet" href="${asset(e.slug+'.css')}"><script type="module" src="${asset(e.slug+'.js')}"></script>` : ''
  const article=`<div class="detail-nav">${homeLink}<a class="wordmark" href="/">TreeZLock</a></div>
    <article>
      <header class="article-top">${heading(e)}<h1 class="display-title">${escape(e.title)}</h1><div class="lead">${intro}</div></header>
      ${player(e,toc)}
      <div class="article-grid">
        ${contents(toc)}
        <div id="text" class="prose">${html}
          <div class="downloads"><a href="${e.video}">${icon('down',15)} 下载视频</a><a download href="${e.media('zh-CN.srt')}">字幕</a>${e.labZip?'<a download href="'+e.media('lab.zip')+'">实验源码</a>':''}<a href="${repo}/blob/main/content/${e.slug}/article.md">Markdown ${icon('external',13)}</a></div>
          <p class="note">${escape(e.credit||'旁白使用作者本人授权的 AI 合成音色。')}</p>
        </div>
      </div>
    </article>`
  page(e.post,e.title,e.summary,article,e.poster,'article',head)
  if(e.legacyWatch) redirect(e.watch,e.post,'player',e.title)
  if(e.legacyLab) redirect(e.legacyLab,e.post,'lab',e.title)
}
page('/404.html','页面不存在','页面不存在',homeLink+'<section class="hero island-shell"><p class="island-kicker">TreeZLock / 404</p><h1>没有找到这个页面</h1>'+link('/','查看最新一期','back',true)+'</section>')
output('/robots.txt','User-agent: *\nAllow: /\nSitemap: '+site+'/sitemap.xml')
output('/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Array.from(pages).filter(p=>!p.endsWith('.html')).map(p=>'<url><loc>'+site+p+'</loc></url>').join('')+'</urlset>')
output('/feed.xml','<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>TreeZLock · '+homeTitle+'</title><link>'+site+'/</link><description>'+homeIntro+'</description>'+entries.map(e=>'<item><title>'+escape(e.title)+'</title><link>'+site+e.post+'</link><guid>'+site+e.post+'</guid><pubDate>'+new Date(e.date+'T00:00:00Z').toUTCString()+'</pubDate><description>'+escape(e.summary)+'</description></item>').join('')+'</channel></rss>')
console.log('已生成 '+entries.length+' 期互动博客、字幕和 RSS。')
