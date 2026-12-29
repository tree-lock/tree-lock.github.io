'use strict'
// 视频与海报共用一个入口。网页字体仍由站点构建脚本单独处理。
const {createHash} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const {existsSync, mkdirSync, readFileSync, writeFileSync} = require('node:fs')
const {join} = require('node:path')
const families = require('./fonts.json')

function verify(asset, bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256) {
    throw Error('字体或授权文件校验失败 ' + asset.file)
  }
}

async function prepare(dir) {
  if (!dir) throw Error('请指定视频工作区里的字体目录')
  mkdirSync(dir, {recursive:true})
  for (const family of Object.values(families)) {
    for (const asset of [family.license, family[400], family[700]].filter(Boolean)) {
      const path = join(dir, asset.file)
      if (existsSync(path)) {
        verify(asset, readFileSync(path))
        continue
      }
      const response = await fetch(family.base + asset.path)
      if (!response.ok) throw Error(asset.file + ' 下载失败 ' + response.status)
      const bytes = Buffer.from(await response.arrayBuffer())
      verify(asset, bytes)
      writeFileSync(path, bytes, {flag:'wx'})
    }
  }
  console.log('已核对四个字体家族及其 OFL 许可')
}

// 逐字重读取原字体覆盖的码点。所选字重没有相应字符就终止渲染。
function charset(path) {
  const ranges = execFileSync('fc-query', ['-f', '%{charset}', path], {
    encoding:'utf8', stdio:['ignore','pipe','pipe']
  })
  const codes = new Set()
  for (const range of ranges.trim().split(/\s+/)) {
    const [start, end=start] = range.split('-').map(n=>parseInt(n,16))
    for (let i=start; i<=end; i++) codes.add(i)
  }
  return codes
}

function videoFonts(dir, loadCanvas) {
  // 必须先关系统字体，再由视频工作区加载自己的 canvas。
  process.env.DISABLE_SYSTEM_FONTS_LOAD = '1'
  const {GlobalFonts, getTextRenderer, createCanvas} = loadCanvas()
  if (GlobalFonts.families.length || getTextRenderer() !== 'portable') {
    throw Error('请在独立的 Node 进程中先加载视频字体')
  }
  // 每种字重单独注册一个渲染别名，防止同名字体被后注册的粗体覆盖。
  const alias = (family,weight) => family + (weight===700 ? ' Video Bold' : ' Video Regular')
  const roles = {}
  const coverage = new Map()
  for (const [role,family] of Object.entries(families)) {
    verify(family.license,readFileSync(join(dir,family.license.file)))
    roles[role] = family.name
    for (const weight of [400,700]) {
      const face = family[weight]
      if (!face) continue
      const path = join(dir,face.file)
      verify(face,readFileSync(path))
      if (!GlobalFonts.registerFromPath(path,alias(family.name,weight)) ||
          !GlobalFonts.families.some(f=>f.family===alias(family.name,weight) && f.styles.some(s=>s.weight===weight))) {
        throw Error('无法加载字体 ' + face.file)
      }
      coverage.set(family.name + weight,charset(path))
    }
  }
  function font(text, size, family=roles.sans, bold=false) {
    const weight = bold || family===roles.serif ? 700 : 400
    const chars = coverage.get(family + weight)
    if (!chars) throw Error('未核准的字体 ' + family)
    for (const ch of String(text)) {
      if (!chars.has(ch.codePointAt(0))) throw Error(family + ' ' + weight + ' 缺少字符 ' + ch)
    }
    return (weight===700 ? 'bold ' : '') + size + 'px "' + alias(family,weight) + '"'
  }
  return {...roles, createCanvas, font}
}

module.exports = videoFonts
if (require.main === module) prepare(process.argv[2]).catch(error=>{
  console.error(error.message)
  process.exitCode = 1
})
