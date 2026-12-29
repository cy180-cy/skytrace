import {bundle} from './build.mjs'
import {watch} from 'node:fs'
import {createServer} from 'node:http'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
let data='',dirty=true
watch('src',{recursive:true},()=>{dirty=true}).unref()
let building
async function update(){
 if(dirty && !building) {
  dirty=false
  building=bundle(true).then(p=>{data=p}).catch(e=>{console.error(e);dirty=true;data='Build error'}).finally(()=>{building=null})
 }
 await building
}
const port=Number(process.argv[2]||4217)
createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(req.method==='GET' && ['/','/index.html','/release'].includes(u.pathname)){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
   if(u.pathname==='/release'){try{res.end(await readFile('../云巡 SKYTRACE.html'))}catch{res.end('Build release first.')}return}
   await update()
   return res.end(data)
 }
 // A development build can export its own framebuffer for regression checks.
 if(req.method==='POST' && /^\/capture\/[a-z0-9-]{1,36}\.(png|json|webm|jpg)$/.test(u.pathname) && req.headers.origin==='http://127.0.0.1:'+port){
   const chunks=[]
   let n=0
   try{
      for await(const b of req){ n+=b.length; if(n>64000000){res.writeHead(413);res.end();return}chunks.push(b)}
   }catch(error){
      // Changing previews can cancel a framebuffer upload mid-request.
      if(req.aborted||error.code==='ECONNRESET')return
      console.error(error);res.writeHead(500);res.end();return
   }
   await mkdir('artifacts',{recursive:true})
   await writeFile('artifacts/'+u.pathname.slice(9),Buffer.concat(chunks))
   console.log(u.pathname,n)
   res.end('ok')
   return
 }
 res.writeHead(404);res.end()
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
