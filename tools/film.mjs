import {readFileSync,writeFileSync,statSync,createReadStream} from 'node:fs'
import {resolve} from 'node:path'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const req=createRequire(import.meta.url)
const exe=process.env.FFMPEG||resolve('node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe')
const proof=process.argv.includes('--short'),name=proof?'proof':'reel'
const src='artifacts/'+name
const target=resolve(proof?'artifacts/proof.mp4':'../云巡_实机飞行.mp4')
const {total,fps,width,height,data,sampleRate,packageId,stats,elapsed}=JSON.parse(readFileSync(src+'.json','utf8'))
const pcm=Buffer.from(data,'base64')
if(pcm.length!==total/fps*sampleRate*4)throw Error('invalid sound length')
writeFileSync(src+'.pcm',pcm)
let rms=0,peak=0
for(let n=0;n<pcm.length;n+=2){
   const v=pcm.readInt16LE(n)/32768
   rms+=v*v;peak=Math.max(peak,Math.abs(v))
}
if(!peak||!rms)throw Error('empty audio')
console.log({total,fps,width,height,elapsed,peak,rms:Math.sqrt(2*rms/pcm.length),packageId})
console.log(stats.filter((row,i)=>i%6===0))
let flags=['-v','error','-y','-f','mjpeg','-framerate',String(fps),'-i','pipe:0','-f','s16le','-ar',String(sampleRate),'-ac','2','-i',src+'.pcm',
   '-map','0:v:0','-map','1:a:0','-c:v','libx264','-crf','17.5','-preset','fast','-pix_fmt','yuv420p','-threads','8',
   '-vf','scale=iw:ih:in_range=full:out_range=tv:out_color_matrix=bt709,setsar=1,fade=t=in:d=0.23,fade=t=out:st='+Math.max(.57,total/fps-.50)+':d=.46',
   '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
   '-af','afade=t=in:d=0.15,afade=t=out:st='+Math.max(.51,total/fps-.67)+':d=.62',
   '-c:a','aac','-b:a','192k','-movflags','+faststart','-metadata','title=云巡 SKYTRACE · 实机飞行','-metadata','artist=SKYTRACE',target]
flags=flags.map(x=>x.replaceAll(':d=.',':d=0.'))
const p=spawn(exe,flags,{windowsHide:true,stdio:['pipe','inherit','inherit']})
const done=once(p,'exit')
p.stdin.on('error',err=>console.error(err.message))
let frames=0
for(let i=0;i<packageId;i++){
   if(p.exitCode!==null)throw Error('encoder failed: '+p.exitCode)
   const part=readFileSync(src+String(i).padStart(4,'0')+'.jpg')
   let count=0,pos=0
   const start=Buffer.from([0xff,0xd8,0xff])
   for(;;){
      let n=part.indexOf(start,pos)
      if(n===-1)break
      count++;pos=n+3
   }
   if(count!==30)throw Error('Expected 30 JPEG frames in batch '+i+', got '+count)
   frames+=count
   if(!p.stdin.write(part))await Promise.race([once(p.stdin,'drain'),done])
   if(i%10===0)console.log('Sent '+frames+' of '+total+' frames')
}
p.stdin.end()
const [code]=await done
if(code!==0||frames!==total)throw Error('incomplete encoding '+code+' '+frames)
console.log('Saved',target,(statSync(target).size/1048576).toFixed(2)+' MiB')
