// Optional local file preview. Only the release document is served, even
// when this command runs in a workspace containing other personal files.
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
const file=new URL('../../云巡 SKYTRACE.html',import.meta.url)
await readFile(file)
const service=createServer(async (req,res)=>{
  if(req.url!=='/'||!['GET','HEAD'].includes(req.method)){
    res.writeHead(404);res.end();return
  }
  if(req.headers.host!=='127.0.0.1:'+service.address().port){
    res.writeHead(403);res.end();return
  }
  try{
    const page=await readFile(file)
    timer.refresh()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':page.byteLength,'X-Content-Type-Options':'nosniff'})
    res.end(req.method==='GET'?page:undefined)
  }catch{res.writeHead(503);res.end('Build the release before playing.')}
})
const timer=setTimeout(()=>service.close(),4*60*60*1000)
service.listen(Number(process.argv[2]||0),'127.0.0.1',()=>console.log('http://127.0.0.1:'+service.address().port+'/'))
