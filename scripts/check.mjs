import { existsSync,readFileSync,readdirSync } from 'node:fs'
import { resolve,sep } from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const root = resolve('docs')
const base = 'https://tree-lock.github.io'
const read = file => readFileSync(file,'utf8')
let pages=0, links=0
for (const name of readdirSync(root,{recursive:true})) {
  assert.ok(!/\.(mp4|wav|mp3|m4a|dat|mov|safetensors|onnx|env)$/i.test(name),'不应公开 '+name)
  if (!name.endsWith('.html')) continue
  pages++
  const src = read(root+'/'+name)
  assert.ok(src.includes('lang="zh-') && src.includes('<title>'),name)
  assert.ok(!/\/Users\/|file:\/\/|localhost:|127\.0\.0\.1|FULL_SCRIPT_PLACEHOLDER/.test(src),'检查本地路径 '+name)
  for (const [,url] of src.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const link=new URL(url, base+'/'+name)
    if (link.origin!==base || link.pathname==='/blog/') continue
    const target=resolve(root,'.'+link.pathname+(link.pathname.endsWith('/')?'index.html':''))
    assert.ok(target.startsWith(root+sep) && existsSync(target),name+' 无效资源 '+url)
    if (link.hash) assert.ok(read(target).includes('id="'+link.hash.slice(1)+'"'),url)
    links++
  }
}
const home=read('docs/index.html')
for(const slug of readdirSync('content')) {
  const e=JSON.parse(read('content/'+slug+'/episode.json'))
  const watch='docs/watch/'+slug+'/index.html'
  const post='docs/posts/'+slug+'/index.html'
  if(e.draft) {
    assert.ok(!existsSync(watch)&&!existsSync(post)&&!existsSync('docs/media/'+slug),'草稿仍有旧构建产物 '+slug)
    continue
  }
  assert.ok(home.includes('/posts/'+slug+'/') && home.includes('/watch/'+slug+'/'))
  assert.ok(read(post).includes('class="prose island-shell"'))
  const player=read(watch)
  assert.ok(player.includes('/releases/download/'+e.release+'/'+e.video))
  assert.equal([...player.matchAll(/class="jump chapter"/g)].length,e.chapters.length)
  assert.equal([...player.matchAll(/class="jump cue"/g)].length,read('content/'+slug+'/zh-CN.srt').split('-->').length-1)
  assert.equal(read('docs/media/'+slug+'/zh-CN.srt'),read('content/'+slug+'/zh-CN.srt'))
}
if(existsSync('static/lab/barge-in.ts')) {
 const args=Number(process.versions.node.split('.')[0])<23?['--experimental-strip-types']:[]
 execFileSync(process.execPath,[...args,'static/lab/barge-in.ts'],{stdio:'inherit'})
}
console.log('通过 '+pages+' 个页面和 '+links+' 个内部引用检查')
