import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
const port=Number(process.env.PORT||4228)
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2'}
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Referrer-Policy','no-referrer')
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403).end();return}
  if(!['HEAD','GET'].includes(req.method)){res.writeHead(405).end();return}
  let path=req.url.split('?')[0]
  if(path==='/')path='/index.html'
  if(!/^\/(?:index\.html|app\.js|style\.css|taste\.svg|(?:sans|mono)\.woff2)$/.test(path)){res.writeHead(404).end();return}
  try{
    const data=await readFile(new URL('./dist'+path,import.meta.url))
    res.writeHead(200,{'Content-Type':types[extname(path)],'Content-Length':data.length})
    res.end(data)
  }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('Flight · http://127.0.0.1:'+port+'/'))
