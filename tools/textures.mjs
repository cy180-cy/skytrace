/* All maps are synthesized locally. The cloud atlas stores single-scattering
   response in R, height in G, optical depth in B and coverage in A. */
import {PNG} from 'pngjs'
import {writeFileSync, mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../assets/',import.meta.url))
mkdirSync(root,{recursive:true})
function save(p,name){
  const file=resolve(root,name+'.png')
  const b=PNG.sync.write(p,{deflateLevel:9})
  writeFileSync(file,b)
  console.log(name,Math.round(b.length/1024),'kiB')
}
let seed=3411191
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>0)/4294967296
const N=new Float32Array(128**3)
for(let i=0;i<N.length;i++)N[i]=rand()*2-1
const clamp=n=>n>1?1:n<0?0:n
const smo=t=>t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*t
function noise(x,y,z,mask=127) {
  let i=Math.floor(x), j=Math.floor(y), k=Math.floor(z)
  x=smo(x-i);y=smo(y-j);z=smo(z-k)
  const a=i&mask,b=i+1&mask,c=(j&mask)<<7,d=(j+1&mask)<<7,e=(k&mask)<<14,f=(k+1&mask)<<14
  return mix(mix(mix(N[a+c+e],N[b+c+e],x),mix(N[a+d+e],N[b+d+e],x),y),
             mix(mix(N[a+c+f],N[b+c+f],x),mix(N[a+d+f],N[b+d+f],x),y),z)
}
function fbm(x,y,k,oct=6,p=.52) {
  let a=1, n=0
  for(let j=0;j<oct;j++){
    const l=Math.min(128,4<<j)
    n+=noise(x*(4<<j),y*(4<<j),k+15*j,l-1)*a
    a*=p
  }
  return n
}
function ground(){
  const w=1024,p=new PNG({width:w,height:w})
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const x=i/w,y=j/w,t=(j*w+i)*4
    let a=fbm(x,y,32,7,.64)
    let b=fbm(x+.024*a,y+.025*a,62,7,.6)
    const base=fbm(x*2,y,78,6,.5)
    const facet= Math.abs(fbm(x*2+base*.04,y+.03*a,17,6,.5))
    const seam=clamp(1-facet*13)*.53+clamp(1-Math.abs(b)*7)*.3
    const river=Math.sin(y*Math.PI*20+base*5+b)*.2
    const fine=fbm(x*5,y*5,19,5,.73)+.26*fbm(x*9,y*7,107,5,.81)
    p.data[t]=clamp(.53+.23*a+.027*fine)*255
    p.data[t+1]=clamp(.56+.20*b+.1*fine-.24*seam)*255
    p.data[t+2]=clamp(.45+river+.18*base+.12*fine+.11*b-.22*seam)*255
    p.data[t+3]=clamp(.54+.2*facet+.12*a+.10*base+.085*fine-.42*seam+(rand()-.5)*.15)*255
  }
  save(p,'stone')
}
function sky(){
  const w=1024,p=new PNG({width:w,height:w})
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const x=i/w,y=j/w,t=(j*w+i)*4
    let q=fbm(x,y,11,6,.58)
    let r=fbm(x+.026*q,y+.015*q,45,7,.56)
    p.data[t]=clamp(.5+.24*q)*255
    p.data[t+1]=clamp(.5+.25*r)*255
    p.data[t+2]=clamp(.5+.23*fbm(x+.04*r,y+.052*q,69,8,.63))*255
    p.data[t+3]=rand()*255
  }
  save(p,'mist')
}
function clouds() {
  const w=960,h=576,d=136,wh=w*h
  const p=new PNG({width:w*3,height:h*2})
  for(let frame=0;frame<6;frame++){
    // A mass of rising cells with progressively smaller satellites.
    let lobes=[]
    let main=frame%2===0?-.12:.15
    function lobe(x,y,z,r,f=1) {
      lobes.push([x,y,z,r,f])
    }
    lobe(main,.06,0,.335)
    lobe(main-.23,.0,.075,.235)
    lobe(main+.23,.08,-.04,.213)
    for(let j=0;j<15;j++){
      const x=(rand()-.5)*1.41
      lobe(x,.14+rand()*.12-Math.exp(-14*(x-main)**2)*rand()*.28,(rand()-.5)*.29,.115+rand()*.13*(1-Math.abs(x)),1+rand()*.65)
    }
    for(let j=0;j<46;j++){
      const [x,y,z,r]=lobes[(rand()*17)|0],ang=rand()*6.28
      let cx=x+Math.cos(ang)*r*.93, cy=y+Math.sin(ang)*r*.8
      if(Math.abs(cx)>.82 || Math.abs(cy)>.39)continue
      lobe(cx,cy,z+(rand()-.48)*r*1.4,r*(.25+.32*rand()))
    }
    let field=new Float32Array(wh*d)
    for(let k=0;k<d;k++){
      const z=(k/d-.5)*1.02
      for(let j=1;j<h-1;j++){
        let y=2*(j-h*.55)/w
        let row=[]
        for(let [a,b,c,r,f] of lobes){
          const g=(y-b)*(y-b)*f+(z-c)*(z-c)
          if(g<(r+.138)**2)row.push([a,g,r])
        }
        if(!row.length)continue
        const edge=smo(clamp((h-j)/49))*smo(clamp(j/52))
        for(let i=1;i<w-1;i++){
          const x=i*2/w-1
          let sd=-.15
          for(let a=0;a<row.length;a++){
            let item=row[a],u=x-item[0],s=item[2]-Math.sqrt(u*u+item[1])
            sd=Math.max(s,sd)+Math.max(0,.05-Math.abs(s-sd))**2*5
          }
          if(sd<-.147)continue
          let xx=x*7+frame*18,yy=y*7,zz=z*7
          const warp=noise(xx,yy,zz)
          let n=.105*warp+.06*noise(xx*2+warp,yy*2,zz*2+frame)+
            .035*noise(4.2*xx,4.2*yy+warp,4.2*zz)+.018*noise(xx*8,yy*8+warp,zz*8)+.011*noise(xx*17,yy*17,zz*17)+.005*noise(xx*33,yy*33,zz*33)
          n+=.003*noise(xx*63,yy*63,zz*63)+.006*noise(xx*26,yy*26,zz*27+warp)
          let density=smo(clamp((sd+n+.012)*11.3))*edge*smo(clamp(Math.min(i,w-i)/84))
          field[k*wh+j*w+i]=density
        }
      }
    }
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      let glow=0, alpha=0, mass=0
      for(let k=0;k<d;k++){
        let m=field[k*wh+j*w+i]
        mass+=m
        if(m<.0001 || alpha>.9998)continue
        let light=0
        for(let l=1;l<56;l++){
          const xx=i-l*4,yy=j-l*6,zz=k+Math.round(l*.845)
          if(xx<0||yy<0||zz>=d)break
          light+=field[zz*wh+yy*w+xx]
        }
        const a=(1-alpha)*(1-Math.exp(-m*.312))
        glow+=a*(Math.exp(-light*.38)*.72+.28*Math.exp(-light*.081))
        alpha+=a
      }
      let s=((j+(frame>2?0:h))*w*3+i+(frame%3)*w)*4
      p.data[s]=clamp(glow/(alpha+.00001))*255
      p.data[s+1]=clamp(1.1-j/h)*255
      p.data[s+2]=clamp(mass/84)*255
      p.data[s+3]=clamp(alpha*1.015)*255
    }
    console.log('cell',frame)
  }
  save(p,'vapor')
}
function crags(){
  const w=1024,height=new Float32Array(w*w),p=new PNG({width:w,height:w})
  // Tileable strata cut by shear joints. Pack a signed tangent-space gradient,
  // a cavity mask, and the height field for mineral tint and moss deposition.
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const x=i/w,y=j/w
    const m=fbm(x,y,77,7,.58),u=x+.031*m,v=y+.052*fbm(x,y,7,6,.54)
    const t=fbm(u*2,v,59,7,.49),grain=fbm(u*4,v*5,28,6,.56)
    const seam=y*8+fbm(u,y,111,5,.48)*.45+.1*t
    const joints=Math.pow(clamp(1-10*Math.abs(t+.09*grain)),1.81)
    const terrace=seam-Math.floor(seam)
    const band=smo(clamp(terrace*11))*smo(clamp((1-terrace)*7))
    const cut=fbm(u,v*2,33,6,.51)
    const erosion=clamp((cut+.09*grain+.15)*1.63)
    const fault=1-clamp(Math.abs(cut+.012*grain)*14)
    const level=.45+.119*m+.058*grain+.079*t+.07*cut+.13*erosion+.105*band-.132*fault-.19*joints
    height[j*w+i]=level
  }
  const val=(x,y)=>height[(y & 1023)*w+(x&1023)]
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
    const id=(i+j*w)*4
    let dx=0,dy=0,lap=0
    const v=val(i,j)
    for(const r of [1,3,8]){
      const a=val(i-r,j),b=val(i+r,j),c=val(i,j-r),d=val(i,j+r)
      dx+=(a-b)/r;dy+=(c-d)/r;lap+=(4*v-a-b-c-d)/Math.sqrt(r)
    }
    const wgt=1.81/Math.sqrt(1+16*(dx*dx+dy*dy))
    p.data[id]=clamp(.5+dx*wgt)*255
    p.data[id+1]=clamp(.5+dy*wgt)*255
    p.data[id+2]=clamp(.626+.796*lap)*255
    p.data[id+3]=clamp(v)*255
  }
  save(p,'crag')
}
if(!process.argv.includes('--rock')){ground();sky();clouds()}
crags()
