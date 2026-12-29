import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {PNG} from 'pngjs'
const [prefix='shot',size='382',cnt='4']=process.argv.slice(2)
const files=readdirSync('artifacts').filter(f=>f.startsWith(prefix)&&f.endsWith('.png')&&!f.includes('-qa.')).sort()
if(!files.length)process.exit(2)
const w=Number(size),cols=Number(cnt),h=Math.floor(w*9/16)
const dst=new PNG({width:(w+2)*cols,height:(h+2)*Math.ceil(files.length/cols)})
for(const [i,file] of files.entries()){
  const a=PNG.sync.read(readFileSync('artifacts/'+file))
  const x0=(w+2)*(i%cols),y0=(h+2)*Math.floor(i/cols)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const src=(Math.floor(a.height*(y+.5)/h)*a.width+Math.floor(a.width*(x+.5)/w))*4
    const l=((y+y0)*dst.width+x+x0)*4
    for(let j=0;j<4;j++)dst.data[l+j]=a.data[src+j]
  }
}
writeFileSync('artifacts/'+prefix+'-qa.jpg.png',PNG.sync.write(dst))
