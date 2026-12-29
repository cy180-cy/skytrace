import {MeshWriter,buildingMat} from './geometry.js'
import {PI,TAU,random} from './math.js'
import {surface,plainHeight} from './world.js'

const tones=[
   [0xe6e2c3,0x314c58,0xedb760,0x5dffe2],
   [0xcdf4ff,0x26496a,0x9dbde6,0x59eaff],
   [0x492f32,0x37212a,0xb57544,0xff671b],
   [0x25244c,0x16193b,0x7275be,0xbd6bff],
   [0xfdf2d7,0x1c4156,0x40a4b0,0x4affed]
]
// Place vertical silhouettes outside the walkable ellipse. The low centre
// stays clear for dash, melee, missile guidance and landing anywhere.
export function plainScenery(g,c,lod){
   const n=c.plain.index,r=random(c.seed+77),b=new MeshWriter()
   const [stone,base,rim,light]=tones[n],pale=0xfff6d3
   const h=(x,z)=>surface(c,c.x+x,c.z+z)-c.y
   const pillar=(x,y,z,w,H)=>{
      b.loft([[y-18,w*1.47,w*1.47,x,z],[y+H*.22,w*1.03,w*1.03,x,z],
         [y+H*.81,w*.79,w*.79,x,z],[y+H,w*.47,w*.47,x,z]],stone)
      b.column(x,y+H*.16,z,w*.83,w*.76,4,base,8)
      b.column(x,y+H*.86,z,w*.55,w*.55,4,rim,8,2)
      b.box(x,y+H*.52,z+w*.47,w*.19,H*.68,w*.11,base)
      b.box(x,y+H*.53,z+w*.536,w*.052,H*.59,w*.05,light,1)
      b.crystal(x,y+H,z,w*.18,w*.97,light,1,5)
   }
   const z0=-c.rz*.882
   // The central beacon is readable from both the southern drop point
   // and the air. Each element is built in the local biome's materials.
   const orbit=new MeshWriter()
   if(n===0||n===3){
      const radius=n===0?84:104
      for(const s of [-1,1]){
         for(let k=0;k<3;k++){
            const x=s*(82+k*39),z=z0+4*k
            pillar(x,-4,z,35-k*5,151-k*26)
            b.beam([x,62,z],[s*42,97,z],9,rim,2)
         }
         b.beam([s*92,177,z0],[s*39,219,z0],6,stone)
         b.beam([s*51,208,z0],[s*22,224,z0],2.2,light,1)
      }
      for(let j=0;j<3;j++){
         orbit.ring(0,0,0,radius-7*j,j?1.72:6,4,j===1?light:rim,104,j===1?1:2,PI/2)
      }
      for(let j=0;j<32;j++){
         const a=j/32*TAU,y=Math.sin(a)*radius,x=Math.cos(a)*radius
         orbit.box(x,y,0,j%4?5:16,j%4?1.28:4.6,7,j%4?stone:rim,2,0,0,a)
      }
      for(const s of [-1,1]){
         const start=orbit.p.length
         orbit.crystal(0,0,0,n===0?13:22,n===0?48:55,n===0?rim:light,3,7)
         orbit.move(start,0,0,0,0,0,0,1,s,1)
      }
   }else if(n===1){
      for(let j=0;j<34;j++){
         const x=(r()-.5)*486,z=z0+r()*15,H=64+162*r()*(1-Math.abs(x)/340)
         b.crystal(x,-13,z,14+r()*14,H,j%3?stone:light,3,5,x*.31)
         b.crystal(x+4,-8,z+19,9+r()*10,H*.57,0x9cdeff,1,6,x*.75)
      }
      for(const s of [-1,1]){
         pillar(s*119,0,z0+27,41,157)
         b.beam([s*119,154,z0],[0,192,z0],12,rim,2)
      }
      for(let j=0;j<6;j++){
         const a=j*TAU/6
         orbit.box(0,0,0,81,2.6,3,light,1,0,0,a)
         orbit.box(Math.cos(a)*36,Math.sin(a)*36,0,15,8,5,pale,2,0,0,a)
      }
   }else if(n===2){
      for(let j=-4;j<=4;j++){
         const x=j*46,z=z0+Math.abs(j)*5,H=184-30*Math.abs(j)
         b.column(x,-32,z,45,28,H+32,base,7)
         for(let k=0;k<5;k++){
            b.column(x,H*(.19+.154*k),z,38-2*k,38-2*k,5,rim,9,2)
            b.column(x,H*(.19+.154*k)+5,z,37-2*k,37-2*k,2.75,light,9,1)
         }
         b.column(x,H-9,z,25,18,15,light,9,1)
         for(const s of [-1,1])b.crystal(x+s*16,H-7,z,10,36,base,0,6,7*s)
      }
      orbit.ring(0,0,0,44,6,7,light,12,1,PI/2)
   }else{
      for(const s of [-1,1]){
         pillar(s*96,-2,z0,24,165)
         for(let j=0;j<10;j++){
            const x=s*(123+j*37),z=z0+8+j*j*.94
            b.box(x,42,z,34,94,15,stone)
            b.box(x,73,z+9,26,5,4,light,1)
            b.box(x,24,z+9,19,51,5,base)
         }
         for(let j=0;j<6;j++){
            b.beam([s*96,145,z0+11],[s*(138+31*j),87,z0+14],1.1,rim)
         }
      }
      b.box(0,84,z0,227,13,18,base)
      b.box(0,87,z0+10,202,3.2,3,light,1)
      for(let j=0;j<3;j++){
         const a=TAU*j/3
         orbit.box(32*Math.cos(a),32*Math.sin(a),0,58,8,5,stone,0,0,.14,a)
      }
      orbit.column(0,0,0,8,8,12,light,10,1)
   }
   for(let j=0;j<24;j++){
      const a=j*TAU/26,x=c.rx*.868*Math.cos(a),z=c.rz*.868*Math.sin(a)
      if(z<0&&Math.abs(x)<260)continue
      const y=h(x,z),H=28+r()*85
      if(n===1||n===2){
         for(let v=-1;v<=1;v++)b.crystal(x+v*23,y-21,z,16+r()*22,H+21+36*r(),v?stone:rim,n===1?3:0,6,v*19)
      }else if(j%3===1)for(let k=-1;k<=1;k++)pillar(x+k*22,y-5,z,18,H-Math.abs(k)*21)
      else{
         const j0=b.p.length
         b.loft([[-19,57,31],[17,51,34],[31,36,31]],base)
         b.box(0,22,0,45,4,38,stone)
         b.box(0,22,0,46,1.8,39,light,1)
         b.move(j0,x,y,z,-a)
      }
   }
   // Recessed deck markings and guide strips sit flush with the plain.
   if(lod<2)for(const s of [-1,1]){
      for(let k=0;k<22;k++){
         const z=125-14*k,x=s*16.3
         b.box(x,.063,z,1.45,.097,12,base)
         b.box(x,.134,z,.85,.05,k%3?3.8:11.42,k%3?rim:light,k%3?0:1)
         if(k%3===0)b.box(s*19,.068,z,3.5,.087,.64,stone)
      }
      for(let j=0;j<16;j++){
         const a=(.015+j/16)*PI
         b.ring(0,.071,-24,126,2.34,.086,base,10,0,0,0,0,a+(s<0?PI:0),a+.14+(s<0?PI:0))
         b.ring(0,.082,-24,127.75,.54,.086,j%4?rim:light,10,1,0,0,0,a+(s<0?PI:0),a+.128+(s<0?PI:0))
      }
   }
   g.add(b.mesh(buildingMat))
   const wheel=orbit.mesh(buildingMat)
   wheel.position.set(0,[129,123,147,146,158][n],z0+37)
   g.add(wheel)
   return t=>{wheel.rotation.z=t*(n===4?.43:.115);wheel.position.y=[129,123,147,146,158][n]+Math.sin(t*.68)*2.83}
}

// Sparse short growth and stones keep scale visible underfoot at 90 m/s.
export function fieldCover(c,lod,tips,rock,pal){
   if(!tips||lod>1)return
   const r=random(c.seed+335),n=c.plain.index
   for(let k=0;k<(lod===0?1750:460);k++){
      const a=r()*TAU,d=Math.sqrt(r())*.827
      const x=Math.cos(a)*d*c.rx,z=Math.sin(a)*d*c.rz
      if(Math.abs(x)<21||Math.abs(Math.hypot(x,z+24)-126)<6||Math.hypot(x,z-160)<32)continue
      const y=plainHeight(c.plain,c.x+x,c.z+z)-c.y
      const size=.67+r()*2.13
      if(k%7===0){
         rock.column(x,y-.72,z,size,size*.57,.89+r()*.67,pal.stone[k%3],5,0,a)
      }else if(n===1||n===2){
         if(k%3===1)rock.crystal(x,y-.33,z,size*.28,size*.65,pal.turf[k%3],1,5,.37)
      }else{
         for(let j=0;j<3;j++)tips.grass(x+r()*7,y,z+r()*6,size*(j?.75:1),pal.turf[(k+j)%3])
      }
   }
}
