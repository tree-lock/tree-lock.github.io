import { readFileSync, writeFileSync, cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { Marked, Renderer } from 'marked'
import highlighter from 'highlight.js/lib/core'
import typescript from 'highlight.js/lib/languages/typescript'
import javascript from 'highlight.js/lib/languages/javascript'
import css from 'highlight.js/lib/languages/css'
import bash from 'highlight.js/lib/languages/bash'

const site = 'https://tree-lock.github.io'
const repo = 'https://github.com/tree-lock/tree-lock.github.io'
const siteName = 'TreeZLock'
const homeTitle = '前端场景解决方案合集'
const homeIntro = '用视频、代码和交互实验，记录 AI 应用与前端工程中的问题和解法。'
const read = f => readFileSync(f, 'utf8').trim()
const output = (path, value) => {
  mkdirSync(dirname('docs' + path), {recursive:true})
  writeFileSync('docs' + path, value + '\n')
}
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const pad = n => String(n).padStart(2,'0')
const seconds = stamp => stamp.replace(',', '.').split(':').reduce((a,b) => a * 60 + Number(b),0)
const stamp = sec => pad(Math.floor(sec/60))+':'+pad(Math.floor(sec%60))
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
function page(path, title, description, main, poster='', kind='website') {
  const name = path==='/' ? siteName : title+' · '+siteName
  pages.add(path)
  const html = [
    '<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">',
    '<title>'+escape(name)+'</title><meta name="description" content="'+escape(description)+'">',
    '<link rel="canonical" href="'+site+path+'"><link rel="alternate" type="application/rss+xml" href="/feed.xml" title="TreeZLock">',
    '<meta property="og:title" content="'+escape(title)+'"><meta property="og:description" content="'+escape(description)+'"><meta property="og:type" content="'+kind+'"><meta property="og:url" content="'+site+path+'">',
    poster ? '<meta property="og:image" content="'+site+poster+'">' : '',
    '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><script src="/assets/theme.js"></script><link rel="stylesheet" href="/assets/styles.css">',
    '<script defer src="/assets/site.js"></script></head><body>'+theme+'<main class="page-wrap '+(path==='/'?'home':'detail')+'">'+main+footer+'</main></body></html>'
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
  if (!e.chapters?.length || seconds(e.chapters[0][0])!==0 || !seconds(e.duration) || e.chapters.some(([at],i) => !Number.isFinite(seconds(at)) || seconds(at)>=seconds(e.duration) || (i && seconds(at)<=seconds(e.chapters[i-1][0])))) throw Error('请核对章节时间 '+slug)
  if (entries.some(v=>v.episode===e.episode)) throw Error('期号重复')
  if (e.lab && !/^\/[a-z0-9/-]+\/$/.test(e.lab)) throw Error('实验地址格式有误')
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
  if (Math.abs(cues.at(-1).to-seconds(e.duration))>2) throw Error('字幕和视频时长不匹配 '+slug)
  const assets='/media/'+slug+'/'
  const watch='/watch/'+slug+'/', post='/posts/'+slug+'/'
  const labZip=existsSync(directory+'lab.zip')
  mkdirSync('docs'+assets,{recursive:true})
  for (const f of [e.poster, 'zh-CN.srt',...(labZip?['lab.zip']:[])]) cpSync(directory+f,'docs'+assets+f)
  output(assets+'zh-CN.vtt','WEBVTT\n\n'+raw.replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g,'$1.$2'))
  entries.push({...e, labZip, post, watch, video, assets, slug, poster:assets+e.poster, article:article.slice(article.indexOf('\n')).trim(), cues})
}
entries.sort((a,b)=>b.episode-a.episode)
if (!entries.length) throw Error('至少保留一期已发布内容')
cpSync('static','docs',{recursive:true})
for (const name of ['manrope','fraunces']) {
  const folder='node_modules/@fontsource-variable/'+name+'/'
  cpSync(folder+'files/'+name+'-latin-wght-normal.woff2','docs/assets/'+name+'.woff2')
  cpSync(folder+'LICENSE','docs/assets/'+name+'-license.txt')
}
output('/.nojekyll','')
for (const [name,lang] of Object.entries({typescript,javascript,css,bash})) highlighter.registerLanguage(name,lang)
function renderMarkdown(source) {
  const renderer=new Renderer()
  const toc=[]
  renderer.heading=function({tokens,depth,text}) {
    const id='part-'+(toc.length+1)
    toc.push({id,text})
    return '<h'+depth+' id="'+id+'">'+this.parser.parseInline(tokens)+'</h'+depth+'>'
  }
  renderer.code=function({lang,text}) {
    const code=lang&&highlighter.getLanguage(lang)?highlighter.highlight(text,{language:lang}).value:escape(text)
    return '<div class="snippet"><div class="code-top">'+escape(lang==='ts'?'TypeScript':lang||'代码')+'<button class="copy" type="button">'+icon('copy',15)+'<span>复制</span></button></div><pre tabindex="0"><code>'+code+'</code></pre></div>'
  }
  const html=new Marked({renderer}).parse(source)
  return {html,toc}
}

function card(type,summary,href,title,info,call) {
  return '<a href="'+href+'" class="island-shell feature-card">'+
    '<div class="card-meta">'+icon(type,21)+'<span>'+info+'</span>'+icon('arrow',17)+'</div>'+
    '<h3>'+escape(title)+'</h3><p>'+escape(summary)+'</p><span class="call">'+call+'</span></a>'
}
function heading(e) {
  return '<p class="island-kicker">EP. '+pad(e.episode)+' <span> / </span> '+escape(e.tag)+'</p>'
}
function row(e) {
  const {toc}=renderMarkdown(e.article)
  return '<section class="episode rise-in" id="ep-'+pad(e.episode)+'"><div class="row-title">'+heading(e)+'<time datetime="'+e.date+'">'+e.date.replaceAll('-','.')+'</time></div>'+
    '<h2>'+escape(e.title)+'</h2><div class="grid">'+
    card('video',e.summary,e.watch,'视频讲解',e.duration,'观看视频')+
    card('article',e.articleSummary||'沿着代码看完整个处理过程，从异步回调到播放器，逐步厘清实现细节。',e.post,e.articleTitle||'实现笔记',toc.length+' 节','阅读文章')+
    (e.lab?card('lab',e.labSummary||'调整实验条件，观察不同实现的运行结果，动手验证文章里的结论。',e.lab,e.labTitle||'交互实验','可交互','打开实验'):'')+
    '</div></section>'
}
const hero='<section class="hero island-shell rise-in"><div class="hero-text"><p class="island-kicker">TreeZLock</p><h1 class="display-title">'+homeTitle+'</h1><p class="intro">'+homeIntro+'</p></div><div class="art" aria-hidden="true"></div></section>'
page('/',homeTitle,homeIntro,hero+entries.map(row).join(''),entries[0].poster)
for(const e of entries) {
  const {html,toc}=renderMarkdown(e.article)
  const title=escape(e.title)
  const controls ='<div class="actions">'+link(e.watch,'观看视频 · '+e.duration,'play',true)+(e.lab?link(e.lab,'打开实验','lab'):'')+'</div>'
  const top=homeLink+heading(e)
  const tocHtml=toc.map(h=>'<a href="#'+h.id+'">'+escape(h.text)+'</a>').join('')
  const article='<div class="article-top">'+top+'<h1 class="display-title">'+title+'</h1><div class="meta">Tree　·　'+e.date+'　·　'+toc.length+' 节</div>'+controls+'</div>'+
    '<div class="article-grid"><article class="prose island-shell">'+html+'<div class="actions">'+(e.lab?link(e.lab,'亲手验证','lab',true):'')+link(e.watch,'回看视频','video')+'</div></article>'+
    '<aside class="toc"><h2>文章目录</h2>'+tocHtml+'<hr><a href="'+repo+'/blob/main/content/'+e.slug+'/article.md">在 GitHub 阅读 '+icon('external',13)+'</a></aside></div>'
  page(e.post,e.title,e.summary,article,e.poster,'article')
  const chapters=e.chapters.map(([at,label])=>'<button type="button" class="jump chapter" data-sec="'+seconds(at)+'"><time>'+at+'</time>'+escape(label)+'</button>').join('')
  const transcript=e.cues.map(c=>'<button type="button" class="jump cue" data-sec="'+c.from+'"><time>'+stamp(c.from)+'</time><span>'+escape(c.text)+'</span></button>').join('')
  const player='<div class="watch-top">'+top+'<h1 class="display-title">'+title+'</h1></div>'+
    '<div class="player-grid island-shell"><div class="player"><video id="video" playsinline preload="none" controls poster="'+e.poster+'" aria-label="'+title+'" src="'+e.video+'"><track kind="captions" label="简体中文" srclang="zh" src="'+e.assets+'zh-CN.vtt"></video>'+
    '<p class="failure" hidden>视频暂时无法播放。<a href="'+e.video+'">下载 MP4</a> 或 <a href="'+e.post+'">阅读配套文章</a></p></div>'+
    '<aside class="chapters"><h2>视频章节 <span>'+e.duration+'</span></h2>'+chapters+'</aside></div>'+
    '<div class="watch-actions"><div class="actions">'+link(e.post,'阅读文章','article',true)+(e.lab?link(e.lab,'交互实验','lab'):'')+'</div><div class="downloads"><a href="'+e.video+'">'+icon('down',15)+' 视频</a><a download href="'+e.assets+'zh-CN.srt">字幕</a>'+(e.labZip?'<a download href="'+e.assets+'lab.zip">实验源码</a>':'')+'</div></div>'+
    '<p class="note">'+escape(e.credit||'旁白使用作者本人授权的 AI 合成音色。')+'</p>'+
    '<details class="transcript island-shell"><summary>逐句字幕<span>点击句子跳转播放</span></summary>'+transcript+'</details>'
  page(e.watch,'视频 · '+e.title,e.summary,player,e.poster,'video.other')
  if(e.lab) pages.add(e.lab)
}
page('/404.html','页面不存在','页面不存在',homeLink+'<section class="hero island-shell"><p class="island-kicker">TreeZLock / 404</p><h1>没有找到这个页面</h1>'+link('/','查看最新一期','back',true)+'</section>')
output('/robots.txt','User-agent: *\nAllow: /\nSitemap: '+site+'/sitemap.xml')
output('/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Array.from(pages).filter(p=>!p.endsWith('.html')).map(p=>'<url><loc>'+site+p+'</loc></url>').join('')+'</urlset>')
output('/feed.xml','<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>TreeZLock · '+homeTitle+'</title><link>'+site+'/</link><description>'+homeIntro+'</description>'+entries.map(e=>'<item><title>'+escape(e.title)+'</title><link>'+site+e.post+'</link><guid>'+site+e.post+'</guid><pubDate>'+new Date(e.date+'T00:00:00Z').toUTCString()+'</pubDate><description>'+escape(e.summary)+'</description></item>').join('')+'</channel></rss>')
console.log('已生成 '+entries.length+' 期内容，含文章、视频页、字幕和 RSS。')
