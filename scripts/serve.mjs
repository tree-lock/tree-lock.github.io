import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname,resolve,sep } from 'node:path'

const root = resolve('docs')
const types = {
 '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.srt':'text/plain; charset=utf-8','.vtt':'text/vtt; charset=utf-8','.ts':'text/plain; charset=utf-8',
 '.xml':'application/xml; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg',
 '.webp':'image/webp','.woff2':'font/woff2','.zip':'application/zip','.wav':'audio/wav'
}
createServer(async (req,res) => {
 try {
   const pathname=decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
   const file=resolve(root, '.'+pathname+(pathname.endsWith('/')?'index.html':''))
   if (!file.startsWith(root+sep)) throw Error('无效路径')
   const data=await readFile(file)
   res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'})
   res.end(data)
 } catch {
   res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'})
   res.end(await readFile(resolve(root,'404.html')).catch(()=> '404'))
 }
}).listen(4173,'127.0.0.1',()=> console.log('预览 http://127.0.0.1:4173'))
