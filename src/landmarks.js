import * as T from 'three'
import {PI,TAU,random,clamp,lerp} from './math.js'
import {MeshWriter,buildingMat} from './geometry.js'
import {surface,edge} from './world.js'
const dark=0x1d2a40,navy=0x344a60,ivory=0xf3ebe0,bronze=0xb37b42,gold=0xffc368,cyan=0x6dfbff,red=0xe75a32
const lamps=[cyan,0xffac63,0x9afef2,0xbc8bff]
function platform(b,c,lod){
 const x=c.pad.x-c.x,z=c.pad.z-c.z,r=c.pad.r,y=c.pad.y-c.y,a=lamps[c.k]
 b.column(x,-14,z,r*.78,r*1.06,y+11,navy,16)
 b.column(x,y-3,z,r*1.04,r,2.4,bronze,16,2)
 b.column(x,y-.6,z,r,r,.62,0xafc0c8,32)
 b.ring(x,y+.07,z,r*.88,r*.10,.06,dark,48)
 b.ring(x,y+.1,z,r*.56,.65,.13,ivory,48)
 b.ring(x,y+.1,z,r*.43,.22,.14,navy,48)
 if(lod<2){
   const n=c.type==='hub'?36:24
   for(let j=0;j<n;j++){
     const t=j*TAU/n,arc=TAU/n
     const dx=Math.cos(t),dz=Math.sin(t)
     b.ring(x,y+.073,z,r*.755,r*.057,.074,j%3?0x526981:0xe9b064,4,0,0,0,0,t,t+arc*.88)
     b.ring(x,y+.067,z,r*.484,r*.007,.073,j%3?0x627c8d:ivory,4,0,0,0,0,t,t+arc*.6)
     b.box(x+dx*r*.642,y+.080,z+dz*r*.642,r*.098,.057,.076,0x425466,0,-t)
     if(j%3===0){
       b.box(x+dx*r*.757,y+.132,z+dz*r*.757,r*.032,.064,.628,a,1,-t)
       b.box(x+dx*r*.3,y+.094,z+dz*r*.3,r*.082,.061,.279,0x365665,0,-t)
     }
   }
   for(let side of [-1,1]){
      b.box(x+side*r*.33,y+.082,z,.19,.079,r*.32,ivory)
      for(let i=0;i<8;i++)b.box(x+side*r*.363,y+.062,z+(i-3.5)*.93,.69,.055,.35,i%2?0x344b63:0xe0af5a,0,.68)
   }
 }
 for(let j=0;j<12;j++){
   let t=j*PI/6,dx=Math.cos(t),dz=Math.sin(t)
   b.box(x+dx*r*.88,y+.2,z+dz*r*.88,1.28,.19,r*.21,a,1,-t)
   b.box(x+dx*r*.69,y+.09,z+dz*r*.69,r*.21,.08,.44,dark,0,-t)
   if(j%3===1||j%3===2){
     b.column(x+dx*r*.983,y,z+dz*r*.983,1.03,.72,1.55,dark,6)
     b.column(x+dx*r*.983,y+1.55,z+dz*r*.983,.74,.56,.81,gold,1)
   }
 }
 for(let s of [-1,1])b.box(x+s*3,y+.132,z,1.6,.13,10,ivory)
 b.box(x,y+.13,z,6,.11,1.5,ivory)
 if(c.type==='hub'){
   const t=Math.atan2(z,x),q=Math.hypot(x,z),d=y-1
   const xz=(r,j)=>[Math.cos(t)*r+Math.sin(t)*j,Math.sin(t)*r-Math.cos(t)*j]
   b.box(...[x*.665,d-1,z*.665],q*.39,3,26,navy,0,-t)
   for(let s of [-1,1]){
     let [u,v]=xz(q*.665,12*s)
     b.box(u,d+1,v,q*.39,1.7,1.7,gold,2,-t)
     for(let j=0;j<7;j++){
       const [px,pz]=xz(104+8*j,12*s)
       b.column(px,0,pz,.76,.87,28,bronze,6,2)
       b.column(px,28,pz,1.05,1.05,1.25,a,6,1)
     }
   }
   for(let j=0;j<15;j++){
      const [px,pz]=xz(105+4*j,0)
      b.box(px,d+.24,pz,3.92,.87,21.7,j%3?0x8093a4:ivory,0,-t)
   }
   b.ring(x,y-6,z,r*.96,2.5,1.4,a,48,1)
 }
}
// Roof profiles flare toward the eaves. Swept supporting ribs cast a second,
// dark silhouette below the pale ceramic panels.
function shelter(b,x,y,z,s,k,level=2){
 const a=lamps[k],l=b.p.length
 b.column(0,0,0,12,9,5,navy,8)
 for(let j=0;j<level;j++){
   let h=5+j*14,r=10-j*1.62
   b.column(0,h,0,r*.91,r*.93,9.5,0x3b5269,8)
   b.column(0,h+4,0,r*.956,r*.943,1.8,a,8,1)
   for(let u=0;u<8;u++){
     let t=u*PI/4,c=Math.cos(t),d=Math.sin(t)
     b.column(c*r*.932,h,d*r*.932,.72,.57,9.4,bronze,5)
     b.beam([c*r,h+8,d*r],[c*r*1.96,h+10.4,d*r*1.96],.87,gold,2)
   }
   b.column(0,h+8.1,0,r*1.22,r*1.74,1.2,gold,8,2)
   b.column(0,h+9.3,0,r*1.74,r*1.18,1.16,k===1?ivory:dark,8)
   b.column(0,h+10.45,0,r*1.19,r*(j===level-1?.18:.63),4.1,k===1?ivory:navy,8)
 }
 b.crystal(0,5+level*14,0,1.7,9,gold,2)
 b.move(l,x,y,z,.38,0,0,s,s,s)
}
function tower(b,x,y,z,r,h,k){
 const a=lamps[k],start=b.p.length
 b.column(0,0,0,r*1.46,r,10,0x637683,8)
 b.column(0,9,0,r,r*.66,h*.75,ivory,8)
 b.column(0,h*.68,0,r*.88,r*1.17,h*.14,navy,8)
 b.column(0,h*.77,0,r*1.22,r*1.14,3.5,a,8,1)
 b.column(0,h*.82,0,r*1.39,r*.58,h*.091,bronze,8,2)
 b.crystal(0,h*.90,0,r*.53,h*.22,gold,2)
 for(let u=0;u<4;u++){
   let t=u*PI/2
   b.beam([Math.cos(t)*r*1.04,4,Math.sin(t)*r*1.04],[Math.cos(t)*r*.78,h*.7,Math.sin(t)*r*.78],r*.26,dark)
 }
 b.move(start,x,y,z)
}
function observatory(g,b,c,lod,anim){
 let a=lamps[c.k]
 b.column(0,-5,0,128,116,21,navy,24)
 b.column(0,15,0,118,114,5,bronze,24,2)
 b.column(0,20,0,114,109,5,ivory,24)
 b.ring(0,26,0,99,4,2,dark,48)
 b.ring(0,27,0,83,2,2,a,48,1)
 b.column(0,25,0,66,43,28,navy,16)
 b.column(0,53,0,44,51,4,gold,16,2)
 b.column(0,56,0,51,32,8,dark,16)
 b.column(0,64,0,30,22,2,a,16,1)
 // A broken astrolabe around a precessing double-ended crystal.
 const n=lod<2?94:56
 for(let j=0;j<3;j++){
   const m=new MeshWriter(),r=[146,116,88][j],h=j===0?12:7
   for(let k=0;k<3;k++){
     let t=k*TAU/3,end=t+TAU/3-(j===0?.16:.058)
     m.ring(0,0,0,r,h,h*1.7,navy,n/2,0,0,0,0,t,end)
     for(let side of [-1,1])m.ring(0,h*.93*side,0,r,h+2,2.4,gold,n/2,2,0,0,0,t,end)
     m.ring(0,0,0,r-h*.54,1.3,h*.667,a,n/2,1,0,0,0,t,end)
     for(let t2 of [t+.05,end-.05]){
       m.box(Math.cos(t2)*r,0,Math.sin(t2)*r,h*1.94,h*2.74,h*1.21,gold,2,-t2)
     }
   }
   if(j===0){
     for(let u=0;u<72;u++){
       let t=u*TAU/72
       const R=r+11
       if(u%24===23)continue
       m.box(Math.cos(t)*R,0,Math.sin(t)*R,u%6===0?21:9,9,3.6,u%6===0?gold:ivory,2,-t)
       if(u%6===0)m.box(Math.cos(t)*(R+11),0,Math.sin(t)*(R+11),6,10,5,a,1,-t)
     }
   }
   if(lod<2){
     // Engraving on both axial faces. Leave gaps at the three lock housings.
     for(const side of [-1,1]){
       const face=(h*.93+1.04)*side
       for(let q=0;q<3;q++){
          const t=q*TAU/3+.029,end=t+TAU/3-(j===0?.214:.121)
          m.ring(0,face,0,r-.07*h,h*.344,.41,0x483321,n/2,2,0,0,0,t,end)
          m.ring(0,face+side*.231,0,r,h*.087,.193,j===0?gold:a,n/2,j===0?2:1,0,0,0,t,end)
          if(j===2)continue
          for(let k=0;k<24;k++){
            const v=t+(end-t)*(k+.5)/24
            const x=Math.cos(v),z=Math.sin(v)
            m.box(x*(r-h*.206),face+.241*side,z*(r-h*.206),h*(k%4===0?.42:.19),.584,k%4===0?1.52:.752,k%4?ivory:gold,2,-v)
            if(k%8===4){
              m.column(r*x,face,r*z,3.829,3.829,side*1.968,navy,8)
              m.column(r*x,face+side*2,r*z,2.513,1.348,side*1.491,a,8,1)
            }
          }
       }
     }
   }
   const o=m.mesh(buildingMat);g.add(o);o.position.y=211
   anim.push(t=>{
     o.rotation.order='ZXY'
     o.rotation.set([1.32,.71,1.69][j]+(j===1?.36*Math.sin(t*.13):0),t*[.029,-.066,.108][j],[-.27,.80,-.94][j]+(j===2?t*.09:0),'ZXY')
   })
 }
 const gem=new MeshWriter()
 for(let side of [-1,1]){
   gem.column(0,0,0,27,0,side*68,a,6,3)
   gem.column(0,0,0,28,28,side*3,gold,6,2)
   for(let i=0;i<6;i++){
     let t=i*TAU/6
     gem.beam([Math.cos(t)*28,0,Math.sin(t)*28],[0,side*72,0],3.7,bronze,2)
     gem.beam([Math.cos(t)*20,side*25,Math.sin(t)*20],[Math.cos(t)*8,side*52,Math.sin(t)*8],1.326,a,1)
   }
   gem.ring(0,side*9,0,26,2.124,2.78,ivory,6,2)
 }
 const o=gem.mesh(buildingMat);g.add(o)
 anim.push(t=>{o.position.y=211+5*Math.sin(t*.77);o.rotation.y=t*.33})
 // Cantilevered supporting spars
 for(let side of [-1,1]){
   b.beam([side*59,24,0],[side*129,117,0],21,ivory,0,38)
   b.beam([side*62,24,19],[side*136,127,19],6,gold,2)
   b.beam([side*65,24,-19],[side*135,124,-19],6,gold,2)
 }
}
function beacon(g,b,c,lod,anim){
 const k=c.k,a=lamps[k]
 b.column(0,-7,0,117,104,22,navy,16)
 b.column(0,14,0,107,96,9,ivory,16)
 if(k===1){
    tower(b,0,19,0,49,263,k)
    for(let j=0;j<6;j++){
      const t=j*PI/3,x=Math.cos(t),z=Math.sin(t)
      b.crystal(92*x,20,92*z,21,97+j%2*80,0x95dcff,2,5,-x*16)
      b.beam([x*76,20,z*76],[x*27,208,z*27],10,gold,2)
    }
    for(let y of [170,242])b.ring(0,y,0,93-(y-170)*.4,4,6,ivory,64,2,.05)
 }else if(k===2){
    b.box(0,33,0,296,31,63,dark)
    for(let i=0;i<4;i++)shelter(b,-93+i*62,48,0,2.1,k,i===1?4:2)
    for(let i of [-1,1]){
      b.beam([0,32,i*22],[i*145,70,i*22],8,gold,2)
      b.crystal(i*145,54,i*17,8,211,ivory,2)
      for(let j=0;j<4;j++){
        let h=90+j*35
        b.plate(i*145,h,i*17,[[0,0],[i*(89-15*j),12],[i*(75-15*j),44],[0,39]],4,0xec7036,0)
      }
    }
 }else{
    tower(b,0,19,0,38,211,k)
    b.crystal(0,279,0,41,96,0x7edaff,1)
    b.column(0,281,0,41,0,-34,cyan,7,1)
    for(let i=0;i<10;i++){
      const t=i*PI/5
      b.crystal(Math.cos(t)*89,14,Math.sin(t)*89,14,64+(i%4)*31,a,1,5,24*Math.cos(t))
    }
 }
 const m=new MeshWriter()
 for(let j=0;j<3;j++)m.ring(0,j*4,0,135+j*5,4,4,j===2?a:gold,56,j===2?1:2,0,0,0,j*2.095,j*2.095+1.74)
 const o=m.mesh(buildingMat);g.add(o)
 anim.push(t=>{o.position.y=155+21*Math.sin(t*.295);o.rotation.set(k===3?.9:.23,t*.14,k===2?-.45:.1)})
}
function vessel(g,c,anim,index){
 const b=new MeshWriter(),k=c.k
 const sc=index===0?1.2:.72
 b.loft([[-19,31,11],[-7,123,27],[0,167,36],[5,184,32]],dark)
 b.loft([[4,180,33],[7,188,32],[9,173,31]],gold,2)
 b.box(0,9,0,144,5,30,ivory)
 shelter(b,-33,10,0,.9,k,2)
 for(let j=0;j<3;j++){
   let x=-40+j*46,h=j===1?96:74
   b.column(x,8,0,1.85,.67,h,bronze,5)
   for(let i=0;i<5;i++){
     const y=22+h*.14*i,w=36-i*3
     b.plate(x,y,-1,[[0,0],[w,5,2],[w-4,h*.15+4,3],[0,h*.15]],1.25,i===4?red:ivory)
     b.beam([x,y,0],[x+w,y+4,3],1.3,bronze)
   }
 }
 for(let i of [-1,1]){
   b.box(-16,0,23*i,123,3,3,lamps[k],1)
   b.beam([55,0,i*12],[99,17,i*4],3,gold,2)
   b.beam([-49,-5,i*12],[-88,27,i*38],5,red)
 }
 const o=b.mesh(buildingMat);o.scale.setScalar(sc);g.add(o)
 anim.push(t=>{
    const a=index*1.53+t*.043+2.8
    o.position.set(Math.cos(a)*414,187+index*92+Math.sin(t*.4+index)*8,Math.sin(a)*367)
    o.rotation.set(.058*Math.sin(t*.47),-a-PI/2,.039)
 })
}
export function structures(g,c,lod){
 const b=new MeshWriter(),rnd=random(c.seed+16),a=lamps[c.k],anim=[]
 if(c.pad)platform(b,c,lod)
 if(c.type==='hub'){
   if(c.k===0)observatory(g,b,c,lod,anim)
   else beacon(g,b,c,lod,anim)
   for(let j=0;j<8;j++){
     if(j===3)continue
     let t=j*PI/4,x=Math.cos(t)*139,z=Math.sin(t)*139
     if(j%2===0)tower(b,x,-6,z,13,74,c.k)
     else shelter(b,x,0,z,1.49,c.k,2)
   }
   if(c.k===2)for(let j=0;j<4;j++)vessel(g,c,anim,j)
 }else if(c.type==='ruin' || c.type==='garden'){
   for(let j=0;j<3;j++){
     let t=TAU*j/3+c.phase,u=c.rx*Math.cos(t)*.47,v=c.rz*Math.sin(t)*.47
     const y=surface(c,c.x+u,c.z+v)-c.y-3
     if(c.type==='garden')shelter(b,u,y,v,.83+rnd(),c.k,j+1)
     else tower(b,u,y,v,12,45+rnd()*85,c.k)
   }
 }else if(c.type==='grove' && lod<3){
   for(let j=0;j<4;j++){
     let t=TAU*j/4+c.phase,x=44*Math.cos(t),z=44*Math.sin(t)
     if(j===2)shelter(b,x,0,z,.85,c.k)
     else tower(b,x,-3,z,3.8,19,c.k)
   }
 }else if(c.type==='spire' && c.k===2 && lod<2)vessel(g,c,anim,0)
 if(lod<3&&!c.plain){
   for(let j=0;j<(c.k===3?7:2);j++){
      let t=c.phase+j*2.84,rad=j===0?.98:.7
      const x=Math.cos(t)*c.rx*edge(c,t)*rad,z=Math.sin(t)*c.rz*edge(c,t)*rad
      const y=surface(c,c.x+x,c.z+z,rad)-c.y-9
      if(c.pad && Math.hypot(x+c.x-c.pad.x,z+c.z-c.pad.z)<c.pad.r+54)continue
      for(let n=0;n<4;n++){
         let w=3+rnd()*6
        b.crystal(x+rnd()*21,y,z+rnd()*21,w,w*(3+rnd()*4.5),n===0?a:0x4399b9,3,5,rnd()*28-14)
      }
   }
 }
 if(b.p.length)g.add(b.mesh(buildingMat))
 return anim.length ? t=>{for(const fn of anim)fn(t)}:null
}
