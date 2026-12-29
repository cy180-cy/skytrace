import * as T from 'three'
import {MeshWriter} from './geometry.js'
import {uni} from './graphics.js'
import {random,lerp,TAU,PI,wrap,ramp} from './math.js'
import {BAY,SEA,districts,bayPads,skyline,avenue,bayDistance} from './bay.js'
import {cityMaterial} from './city-material.js'

const cream=0xf2ecd7,steel=0x6d8299,iron=0x24364b,trim=0xabc3d7,blue=0x156298,
  aqua=0x52f4fc,amber=0xffab42,ice=0xbbeaff,coral=0xf95242,white=0xeefaff
const glass=[0x287594,0x4288a3,0x28678e,0x306087,0x4a899d,0x548492,0x375270,0x726b82]
function tower(b,a){
 const {x,z,y,w,d,h,type,mark,mast,seed}=a
 const col=glass[Math.floor(seed*glass.length)],strut=seed>.43?cream:trim
 const lamp=mark?[0,aqua,amber,ice][mark]:[ice,amber,aqua,0x6da4fc][Math.floor(seed*4)]
 const tag=2.015+seed*.94,top=y+h
 const podium=Math.min(16,h*.19)
 const band=(Y,scale,rise,c,material=0,off=0)=>b.box(x+off,Y,z,w*scale,rise,d*scale,c,material)
 band(y+podium*.5,1.12,podium,steel)
 band(y+podium*.53,1.137,podium*.48,iron,tag)
 band(y+podium*.88,1.16,1.4,strut)
 band(y+podium+.4,1.14,.87,lamp,1)
 if(type===1){
    // Offset, terraced neighbourhoods.
    let start=y+podium,levels=h>160?4:3
    for(let k=0;k<levels;k++){
       const t=1.-k*.148,hh=(top-y-podium)/levels,shift=(w-w*t)*(seed-.5)*.84
       band(start+hh*.5,t,hh,col,tag,shift)
       band(start+hh-.8,t+.045,2.8,strut,0,shift)
       band(start+hh-2.41,t+.04,.72,lamp,1,shift)
       start+=hh
    }
 }else if(type===2){
    // The needle and its observation collars.
    const r=w*.55,count=mark?32:12
    b.column(x,y+podium,z,r,.61*r,h-podium,col,count,tag,0,0,d/w)
    for(let j=0;j<(mark?9:4);j++){
       let a=TAU*j/(mark?9:4),u=Math.cos(a)*r,v=Math.sin(a)*r*d/w
       b.beam([x+u,y+podium,z+v],[x+u*.616,top,z+v*.616],mark?3.6:1.54,strut)
    }
    for(const t of mark?[.31,.63,.85,.964,1]:[.62,.98]){
       const rad=r*(1.056-.38*t)+(mark?6:0),height=y+h*t
       b.column(x,height-3,z,rad-.74,rad+1,4.8,strut,count,0,0,0,d/w)
       b.column(x,height+1.7,z,rad+1,rad+1,1.68,lamp,count,1,0,0,d/w)
    }
    if(mark){
       b.column(x,top-32,z,r*.68,r*1.15,17,steel,32)
       b.column(x,top-15,z,r*1.15,r*1.13,12,iron,32,tag)
       b.ring(x,top-2,z,71.4,6.4,2.9,cream,60)
       b.ring(x,top-3.3,z,75,1.94,2,aqua,60,1)
       for(let j=0;j<8;j++){
          const a=TAU*j/8
          b.beam([x+Math.cos(a)*69,top-1,z+Math.sin(a)*69],[x+Math.cos(a)*37,top+18,z+Math.sin(a)*37],1.55,steel)
       }
    }
 }else if(type===3){
    // A pair of swept fins framing a recessed penthouse.
    b.loft([[y+5,w,d,x,z],[y+h*.48,w*.89,d*.94,x,z],[top,w*.64,d*.7,x,z]],col,tag)
    for(const s of [-1,1]){
       const xx=x+w*.49*s
       b.beam([xx,y+7,z],[xx-s*w*.15,top+5,z],w*.083,cream,0,d*.83)
       b.beam([xx,y+8,z+d*.433],[xx-s*w*.15,top+3,z+d*.394],mark?2.67:1.12,lamp,1)
       if(mark)for(const k of [-1,1]){
           b.beam([xx,y+h*.16,z+k*d*.46],[x+s*w*.31,top,z-k*d*.34],3.24,strut)
       }
    }
    band(top-3,.721,7,strut)
    band(top-8.12,.722,2,lamp,1)
 }else{
    const roof=type===4?.84:1
    b.loft([[y+podium,w,d,x,z,.127],[top,w*roof,d*roof,x,z,.127]],col,tag)
    const steps=type===4?Math.floor(h/29):2
    for(let j=1;j<=steps;j++){
       const fraction=j/(steps+1)
       band(y+h*fraction,lerp(1,roof,fraction)+.025,1.81,seed>.5?strut:iron)
    }
    band(top-1,roof+.024,2.82,strut)
    band(top-3.57,roof+.017,1.25,lamp,1)
    if(h>100)for(let u of [-1,1])for(let v of [-1,1]){
       b.beam([x+w*u*.464,y+podium,z+d*v*.47],[x+w*roof*u*.464,top,z+d*roof*v*.47],2.2,strut)
    }
 }
 if(mark){
    b.column(x,top,z,w*.209,w*.088,mast*.56,iron,16,tag)
    b.column(x,top+mast*.54,z,3.23,.71,mast*.46,cream,12)
    b.column(x,top+11,z,w*.222,w*.222,2.43,lamp,20,1)
    b.box(x,top+mast,z,3.4,3.4,3.4,coral,4+seed*.81)
 }else{
    b.box(x,top+1.7,z,w*.36,5,d*.29,steel)
    b.box(x+w*.103,top+4.3,z,d*.08,1.2,d*.33,iron)
    if(h>149)b.box(x,top+5,z,2,2,2,coral,4+seed*.8)
 }
}

function tree(b,x,y,z,size,rnd){
 b.column(x,y,z,.31,.19,3.7*size,0x5d4438,5)
 const h=3.47*size
 for(let i=0;i<3;i++){
   const a=i*2.094,r=size*(1.3+rnd()*.7)
   const X=x+r*.65*Math.cos(a),Z=z+r*.65*Math.sin(a),Y=y+h+(i*.81-.7)*size
   const c=[0x2d654d,0x538c53,0x7dad46][i]
   b.column(X,Y,Z,.54*r,r,r,c,6);b.column(X,Y+r,Z,r,.16*r,r,c,6)
 }
}
function landscape(b){
 const rnd=random(2269)
 for(const pad of bayPads.slice(2)){
    const d=pad.quay,x=d.x-(d.w/2-16)*Math.sign(d.x),z=d.z
    for(let j=-12;j<=12;j++){
       const f=z+j*21
       if(j%4===0){
          b.column(x,d.y,f,.29,.17,8,iron,6)
          b.box(x,d.y+8,f,.89,.55,3,amber,1)
       }else tree(b,x,d.y,f,.9+rnd()*.67,rnd)
    }
    for(let j=0;j<24;j++)tree(b,d.x-364+j*31,d.y,d.z-259,.84+rnd()*.72,rnd)
 }
}

// Waterfront boulevards follow the free strip between the promenade and
// the podiums. A pair of turning circles keeps vehicles on the same quay.
const shores=districts.filter(d=>d.w>500)
const laneCenter=d=>d.x-(d.w*.5-23.8)*Math.sign(d.x)
const bend=2.24,straight=468,lap=straight*2+TAU*bend
function avenues(b){
 const rnd=random(8392)
 for(const d of shores){
   const x=laneCenter(d),y=d.y+.152,z=d.z,s=Math.sign(x)
   const asphalt=0x253649,curb=0x94afbb
   b.box(x,y,z,9.3,.042,straight,asphalt,3)
   for(let e of [-1,1]){
     const Z=z+e*straight*.5
     b.column(x,y-.013,Z,5.05,5.05,.044,asphalt,18,3)
     b.box(x+e*4.38,y+.039,z,.26,.032,straight,curb)
     // A landscaped walk at the waterline, including recessed guide lights.
     b.box(x-s*14.7,y,z+e*130,4.6,.04,256,0x937457,3)
     b.box(x-s*18.1,y+.16,z+e*130,.9,.34,256,steel)
     for(let i=0;i<=11;i++){
       b.box(x-s*18.1,y+.34,z+e*(7+i*22),.42,.07,4.3,aqua,1)
     }
   }
   for(let i=-20;i<=20;i++)b.box(x,y+.04,z+i*11.52,.18,.026,5.8,cream)
   for(const cross of [-128,.5,129]){
     const Z=z+cross,length=d.w-57
     b.box(x+s*length/2,y-.014,Z,length,.04,8.16,asphalt,3)
     b.box(x+s*(12+length*.47),y+.034,Z,length*.94,.023,.18,0xc0a56a)
     for(const e of [-1,1]){
       b.box(x+s*(12+length*.47),y+.03,Z+3.83*e,length*.94,.027,.26,curb)
       for(let i=-3;i<=3;i++)b.box(x+i*1.1,y+.064,Z+e*8.4,.59,.024,3.63,cream)
     }
   }
   for(let i=-12;i<=12;i++){
     if(i%4===0)continue
     b.box(x-s*8,y+.049,z+i*21,4.42,.15,16.3,0x34544e)
   }
   for(const e of [-1,1]){
     b.box(d.x,y+.05,d.z+e*260,d.w-89,.16,12.4,0x3d6849)
     if(e===1)for(let j=-11;j<=11;j++){
       tree(b,d.x+j*32,y,d.z+e*260,1.21+rnd()*.7,rnd)
     }
   }
 }
}
function shuttles(material){
 const b=new MeshWriter()
 b.box(0,.25,0,1.86,.38,4.57,iron)
 b.box(0,.71,0,2.29,.75,5.46,trim)
 b.loft([[1.02,2.26,5.18,0,0],[1.84,2.05,4.46,0,-.12]],blue)
 b.box(0,1.91,-.14,2.12,.18,4.52,cream)
 b.box(0,.83,2.76,2.08,.23,.11,ice,1)
 b.box(0,.76,-2.76,1.83,.17,.11,coral,1)
 for(const e of [-1,1])b.box(e*1.151,.654,0,.04,.19,5.26,aqua,1)
 const fleet=new T.InstancedMesh(b.geometry(),material,shores.length*8)
 fleet.frustumCulled=false
 const body=new T.Object3D()
 fleet.instanceMatrix.setUsage(T.DynamicDrawUsage)
 fleet.advance=t=>{
   let i=0
   for(const d of shores)for(let k=0;k<8;k++){
     const phase=wrap(t*(12+Math.abs(d.x)%3)+k*lap/8+26*Math.sin(k*5.4)+d.z,lap)
     const e=phase<lap/2?1:-1,u=phase%(lap/2)
     const theta=Math.max(0,u-straight)/bend
     const x=e*bend*Math.cos(theta),z=e*(Math.min(u,straight)-straight/2+bend*Math.sin(theta))
     body.position.set(laneCenter(d)+x,d.y+.186,d.z+z)
     body.rotation.y=(e===1?0:PI)-theta
     body.updateMatrix();fleet.setMatrixAt(i++,body.matrix)
   }
   fleet.instanceMatrix.needsUpdate=true
 }
 return fleet
}
function paintLanding(b,p,index){
 const x=p.x-BAY.x,z=p.z-BAY.z,y=p.y+.126,r=p.r
 b.column(x,y-.06,z,r+2,r+2,.09,iron,64,3)
 b.ring(x,y+.03,z,r-1,1.6,.039,cream,72)
 b.ring(x,y+.04,z,r-4.3,.28,.043,amber,72,1)
 b.ring(x,y+.04,z,r-8,.24,.054,steel,72)
 for(let i=0;i<36;i++){
    const a=TAU*i/36,rad=r-2.8
    b.box(x+Math.sin(a)*rad,y+.069,z+Math.cos(a)*rad,i%3===0?1.55:.61,.044,i%3===0?1.53:.74,cream,0,a)
 }
 for(const s of [-1,1]){
   b.box(x+s*6.25,y+.08,z,2.82,.064,20.7,cream)
   b.box(x+s*(r+1.28),y+.08,z,2.2,.084,7.42,aqua,1)
 }
 b.box(x,y+.08,z,12.47,.064,2.82,cream)
}

function port(b){
 for(let d of districts){
    const {x,y,z,w,d:depth}=d
    const bottom=SEA-7
    b.box(x,(bottom+y)*.5-1,z,w-4,y-bottom-2,depth-4,iron)
    b.box(x,y-2.31,z,w,3.49,depth,steel)
    b.box(x,y-.48,z,w,1.2,depth,d===districts[0]?0x475c71:0x5b636c,3)
    for(const s of [-1,1]){
        b.box(x+s*(w/2-1),y+.136,z,1.11,.051,depth-2,cream)
        b.box(x,y+.14,z+s*(depth/2-1),w-2,.043,1.11,cream)
        b.box(x+s*w*.5,y-1.4,z,.39,.69,depth-2,ice,1)
        b.box(x,y-1.4,z+s*depth*.5,w-2,.69,.39,amber,1)
    }
    if(d===districts[0])continue
    for(let j=0;j<6;j++){
       const a=x-w*.5+10+(w-20)*j/5
       b.box(a,y-7,z+depth*.5,6.6,10,3,iron)
       b.box(a,y-3,z+depth*.5,7,.65,3.6,amber,1)
    }
 }
 const d=districts[0],y=d.y+.144
 for(let s of [-1,1]){
    b.box(42*s,y,d.z,1.27,.041,d.d-4,cream)
    b.box(44*s,y,d.z,.57,.04,d.d-4,amber,1)
    b.box(56*s,y,d.z,4.7,.024,d.d-6,iron)
    for(let j=0;j<20;j++){
       const Z=d.z-190+j*20
       b.box(56*s,y+.02,Z,.53,.03,9,ice,1)
       b.box(65*s,y+.02,Z,2.2,.031,4.1,amber,1)
       b.box(66*s,y-48,Z,4,87,6,steel)
       if(j%2===0){
         b.box(69*s,y-.4,Z,3,1.22,7,trim)
         b.box(70*s,y+.35,Z,.65,.65,5,aqua,1)
       }
    }
    for(let j=0;j<7;j++){
       b.box(2.65*s,y,1231+j*17,6.1,.057,1.47,cream,0,s*-.47)
    }
 }
 for(let i=0;i<bayPads.length;i++)paintLanding(b,bayPads[i],i)
 // Cantilevered departure level and four open lattice pylons.
 for(let s of [-1,1])for(let e of [-1,1]){
    const x=s*73,z=d.z+165*e
    b.loft([[y-45,11,16,x,z],[y+11,4,5,x+s*3,z],[y+20,2.37,5,x,z]],trim)
    b.box(x+2*s,y+15,z,.94,14,5.17,amber,1)
    b.column(x,y+20,z,.24,.13,5,iron,8)
    b.box(x,y+25,z,.6,.6,.6,coral,4)
 }
}
function viaduct(b){
 const z=avenue,y=SEA+51
 b.box(0,y-3,z,1210,6.65,24,iron)
 b.box(0,y+.08,z,1210,1.71,26,trim)
 b.box(0,y+.98,z,1207,.34,23,0x284158,3)
 for(const s of [-1,1]){
    b.box(0,y,z+s*13,1211,1.02,.62,amber,1)
    b.box(0,y+1.4,z+s*4.75,1209,.61,2.1,steel)
    b.box(0,y+1.63,z+s*4.75,1209,.36,.5,aqua,1)
    const x=s*161
    b.column(x,SEA-5,z,15,11,9,iron,12,0,0,0,1.48)
    for(let v of [-1,1]){
       b.beam([x,SEA+3,z+v*13],[x-s*15,SEA+155,z+v*6],6.25,cream)
       b.beam([x+s*3.7,SEA+6,z+v*13],[x-s*11.3,SEA+155,z+v*6],1.25,amber,1)
       b.beam([x-s*72,y,z+v*10],[x,SEA+20,z+v*10],4.31,trim)
       b.beam([x+s*64,y,z+v*10],[x,SEA+20,z+v*10],4.31,trim)
       for(let i=0;i<16;i++){
          const k=i/15
          for(let dir of [-1,1]){
            b.beam([x-s*lerp(5,15,k),SEA+90+63*k,z+v*(9.-3*k)],
             [x+s*dir*(28+k*116),y+1,z+v*11],.62,i%5===0?amber:cream,i%5===0?1:0)
          }
       }
    }
    b.box(x-s*14,SEA+152,z,8,8.37,16,iron)
    b.box(x-s*14,SEA+156.35,z,8.13,.92,16.12,coral,4)
    for(let j=0;j<4;j++){
       b.column(s*(260+98*j),SEA+12,z,4,6,36,steel,10)
    }
 }
}

function transit(b){
 for(let i=-2;i<=2;i++){
   const x=i*17
   b.box(x,1.7,0,16.6,3.34,4,white)
   b.box(x,2,0,16.7,1.44,4.06,blue)
   b.box(x,.79,0,16.7,.31,4.06,amber,1)
   for(let j=-3;j<=3;j++)b.box(x+j*2,1.9,0,1.38,1.12,4.11,0x8ef9ff,1)
 }
}
function boat(b,orange){
 b.loft([[-1.2,5,24,0,0,.56],[1,9,32,0,0,.4],[2.1,8.68,32,0,0,.4]],iron)
 b.loft([[2.1,8.6,31,0,0,.39],[2.57,8.8,31,0,0,.39]],orange?amber:aqua,1)
 b.box(0,3.53,1,6.7,2.25,19,cream)
 b.box(0,4.23,1,6.8,1.17,18.3,blue,2.28)
 b.box(0,5.13,1,7.17,.53,19.6,cream)
 b.box(0,5.84,-4,3.4,1.34,3.4,trim)
 b.column(0,6.2,-4,.26,.18,4,cream)
 b.box(0,10.2,-4,.56,.51,.51,coral,4)
}

export class City{
 constructor(scene){
   this.group=new T.Group();scene.add(this.group)
   this.reflection=new T.Scene()
   this.surface=cityMaterial()
   this.virtual=cityMaterial(true)
   this.active=false;this.built=false;this.movers=[]
   this.ships=Array.from({length:4},()=>new T.Vector4())
 }
 add(b,shadow=false,mirror=true,moving=false){
    const mesh=b.mesh(this.surface)
    if(shadow)mesh.layers.enable(2)
    this.group.add(mesh)
    if(mirror){
       const alt=new T.Mesh(mesh.geometry,this.virtual)
       // The reflected vertex pass mirrors world Y, outside its original bounds.
       alt.frustumCulled=false
       this.reflection.add(alt)
       if(moving)this.movers.push([mesh,alt])
    }
    return mesh
 }
 build(){
   this.built=true
   const piers=new MeshWriter()
   port(piers);viaduct(piers);this.add(piers,true)
   const blocks=new MeshWriter()
   for(const a of skyline)tower(blocks,a)
   this.add(blocks,true)
   const park=new MeshWriter()
   avenues(park)
   landscape(park)
   this.trees=this.add(park,true,false)
   this.transit=shuttles(this.surface)
   this.group.add(this.transit)
   this.trains=[-1,1].map(()=>{const b=new MeshWriter();transit(b);return this.add(b,false,true,true)})
   this.ferries=this.ships.map((_,i)=>{const b=new MeshWriter();boat(b,!!(i%2));return this.add(b,false,true,true)})
   const b=new MeshWriter()
   for(let side of [-1,1])for(let i=-13;i<=10;i++){
      const z=i*86,x=side*137
      b.column(x,-1,z,.82,.41,1.89,coral,7)
      b.column(x,.8,z,.16,.11,2.87,steel,6)
      b.box(x,3.81,z,.67,.89,.67,side>0?aqua:coral,1)
   }
   this.buoys=this.add(b,false,false)
 }
 update(p,o,t){
   const d=bayDistance(p.x,p.z)
   this.active=this.group.visible=d<Math.min(5760,uni.sight.value+1450)
   if(!this.active)return
   if(!this.built)this.build()
   this.group.position.set(BAY.x-o.x,0,BAY.z-o.z)
   this.reflection.position.copy(this.group.position)
   this.trees.visible=d<2850&&uni.detail.value>.6
   this.transit.visible=this.trees.visible
   if(this.transit.visible)this.transit.advance(t)
   this.buoys.position.y=SEA+Math.sin(t*1.3)*.33
   this.trains.forEach((train,i)=>{
      const dir=i?-1:1
      train.position.set(dir*(wrap(t*48+i*733,1300)-650),SEA+52.7,avenue+dir*4.75)
   })
   this.ferries.forEach((ship,i)=>{
      const dir=i%2?1:-1
      const x=dir*(i<2?91:116),z=dir*(wrap(t*(10+i)+[1580,1930,520,636][i],4460)-2230)
      const active=1-ramp(1830,2210,Math.abs(z))
      ship.position.set(x,SEA+.19*Math.sin(t*1.57+i)-14*(1-active),z)
      ship.rotation.set(.014*Math.sin(t*1.32+i),dir===1?PI:0,.032*Math.sin(1.74*t+i))
      this.ships[i].set(x+this.group.position.x,z+this.group.position.z,dir,active)
   })
   for(const [mesh,m] of this.movers){m.position.copy(mesh.position);m.quaternion.copy(mesh.quaternion)}
 }
}
