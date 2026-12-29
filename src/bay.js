import {random,ramp} from './math.js'

// A charted harbour west of Verdant Reach. Architecture, chart, foot travel,
// autopilot and shell collision share the same deterministic town plan.
export const SEA=-80
export const BAY={x:-6480,z:0,k:3,name:'镜澜海城',en:'MIRROR BAY',site:'潮汐之港'}
export const bayDistance=(x,z)=>Math.hypot(x-BAY.x,z-BAY.z)
export const marineWeight=(x,z)=>1-ramp(2260,4150,bayDistance(x,z))
export const inBay=p=>bayDistance(p.x,p.z)<2820
export function bayArrival(){return {...BAY,z:BAY.z-675,y:165,city:true,site:false,name:BAY.site}}
export const districts=[],skyline=[],bayPads=[]
export const avenue=45
const blocks=new Map()
const hulls=[]
const key=(i,j)=>i*256+j
function register(x,z,w,d,y,base=SEA-12){
 const a={x,z,w:w*.5,d:d*.5,y,base}
 hulls.push(a)
 for(let i=Math.floor((x-a.w-15)/100);i<=Math.floor((x+a.w+15)/100);i++)
 for(let j=Math.floor((z-a.d-15)/100);j<=Math.floor((z+a.d+15)/100);j++){
    let bin=blocks.get(key(i,j))
    if(!bin)blocks.set(key(i,j),bin=[])
    bin.push(a)
 }
}
function dock(x,z,w,d,y,name){
 const district={x,z,w,d,y,name}
 districts.push(district)
 return district
}
function berth(d,x,z,r=30){
 const b={x:BAY.x+x,z:BAY.z+z,y:d.y,k:BAY.k,r,name:d.name,city:true,quay:d,key:'bay-'+bayPads.length}
 bayPads.push(b)
}
const pier=dock(0,1325,136,410,20,'望海起降台')
register(pier.x,pier.z,pier.w,pier.d,pier.y)
berth(pier,0,1395,34)
berth(pier,0,1173,28)
const rnd=random(1715182)
function tower(x,z,w,d,y,h,type,mark=0){
 const seed=rnd()
 const mast=mark===1?83:mark===2?56:mark===3?36:0
 skyline.push({x,z,w,d,y,h,type,seed,mark,mast})
 register(x,z,w*1.16,d*1.16,y+Math.min(16,h*.19)+1,y-1)
 register(x,z,w,d,y+h+3,y-1)
 if(mark===1)register(x,z,150,150,y+h+3,y+h-33)
 if(mast)register(x,z,w*.39,d*.39,y+h+mast,y+h-2)
}
for(const s of [-1,1]){
  for(let sector=0;sector<3;sector++){
    const z0=[383,-298,-982][sector],edge=[208,180,234][sector],width=[842,890,810][sector]
    const block=dock(s*(edge+width/2),z0,width,558,SEA+13,(['西岸','东岸'][+(s>0)])+['花园广场','中环码头','北港码头'][sector])
    berth(block,s*(edge+81),z0+191,31)
    for(let i=0;i<6;i++)for(let j=0;j<4;j++){
       if(i===0&&j===3)continue
       const x=s*(edge+94+i*(width-175)/5+(rnd()-.5)*22)
       const z=z0-193+j*129+(rnd()-.5)*19
       let h=40+Math.pow(rnd(),1.4)*(sector===1?310:sector===2?235:164)
       let w=52+rnd()*43,d=51+rnd()*39,type=Math.floor(rnd()*5),mark=0
       if(sector===0&&i<2)h*=.57
       if(sector===1&&s===1&&i===1&&j===3){h=476;w=105;d=99;mark=1;type=2}
       if(sector===1&&s===-1&&i===1&&j===2){h=432;w=99;d=93;mark=2;type=3}
       if(sector===2&&s===1&&i===0&&j===1){h=583;w=110;d=96;mark=3;type=1}
       if(sector===0&&s===1&&i===2&&j===1){h=229;type=1}
       tower(x,z,w,d,block.y,h,type,mark)
    }
  }
  // Low satellite districts leave the north-south channel open from end to end.
  for(let i=0;i<3;i++){
    const x=s*(1280+i*117),z=-1080+i*720
    const d=dock(x,z,330,441,SEA+9,'外港')
    for(let j=-1;j<=1;j++)for(let u=-1;u<=1;u++){
       tower(x+j*96,z+u*122,51+rnd()*26,54+rnd()*31,d.y,45+rnd()*176,Math.floor(rnd()*5))
    }
  }
  register(s*161,avenue,18,26,SEA+158)
  for(let i=0;i<4;i++)register(s*(260+98*i),avenue,11,11,SEA+48)
}
// The elevated span is open below its deck.
register(0,avenue,1210,27,SEA+57,SEA+43)
export function underSpan(p){
 return Math.abs(p.x-BAY.x)<612&&Math.abs(p.z-BAY.z-avenue)<20&&p.y<SEA+39
}
// A pilot can request landing at full boost and with a sideways velocity.
// Reserve room for the braking arc before allowing a turn between towers.
export function bayHandoff(p,goal){
 if(!inBay(p))return null
 p.sideSpeed=p.reverse=0
 if(underSpan(p)){
    const z=BAY.z+avenue
    const dir=Math.abs(p.z-z)>6?Math.sign(p.z-z):goal.z<z?-1:1
    p.speed=p.throttle=p.pitch=p.vertical=0
    return {x:p.x,z:z+dir*56,y:SEA+26,c:{z},dir,bridge:true}
 }
 if(p.y<640){
    const dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw)
    const brake=18+p.speed*.22+p.speed*p.speed/315
    for(let d=0;d<=brake;d+=9){
       if(cityHeight(p.x+d*dx,p.z+d*dz,14)+30>p.y+Math.min(0,Math.sin(p.pitch))*d){
          p.speed=Math.min(p.speed,Math.max(0,d-18)*.62)
          p.throttle=Math.min(p.speed,p.throttle)
          break
       }
    }
 }
 return null
}
export function dockContains(d,x,z,margin=0){
 return Math.abs(x-BAY.x-d.x)<=d.w/2-margin&&Math.abs(z-BAY.z-d.z)<=d.d/2-margin
}
function binAt(x,z){return blocks.get(key(Math.floor((x-BAY.x)/100),Math.floor((z-BAY.z)/100)))}
export function cityHeight(x,z,margin=0,ceiling=Infinity){
 if(Math.abs(x-BAY.x)>1900||Math.abs(z-BAY.z)>1780)return SEA
 const X=x-BAY.x,Z=z-BAY.z
 let h=SEA
 for(const d of districts)if(dockContains(d,x,z,-margin))h=Math.max(h,d.y)
 const bin=binAt(x,z)
 if(bin)for(const a of bin)if(ceiling>=a.base&&Math.abs(X-a.x)<a.w+margin&&Math.abs(Z-a.z)<a.d+margin)h=Math.max(h,a.y)
 return h
}
// Segment versus closed boxes, in bay-local metres. Using the actual vertical
// interval leaves the space below the viaduct open to the chase camera.
export function cameraReach(p,dx,dy,dz){
 const x=p.x-BAY.x,z=p.z-BAY.z
 if(Math.abs(x)>1950||Math.abs(z)>1860||p.y>710)return 1
 let reach=1
 for(const a of hulls){
    if(a.y<=p.y-3||Math.min(p.y,p.y+dy)>a.y+1||Math.max(p.y,p.y+dy)<a.base-1)continue
    const u=a.x-x,v=a.z-z,w=a.w+1.12,d=a.d+1.12
    if(Math.abs(u)>w+Math.abs(dx)||Math.abs(v)>d+Math.abs(dz))continue
    const tx=(u-w)/(dx||1e-10),sx=(u+w)/(dx||1e-10)
    const tz=(v-d)/(dz||1e-10),sz=(v+d)/(dz||1e-10)
    const ty=(a.base-1-p.y)/(dy||1e-10),sy=(a.y+1-p.y)/(dy||1e-10)
    const near=Math.max(Math.min(tx,sx),Math.min(tz,sz),Math.min(ty,sy))
    const far=Math.min(Math.max(tx,sx),Math.max(tz,sz),Math.max(ty,sy))
    if(near>=0&&near<=far)reach=Math.min(reach,near)
 }
 return reach
}
// Reject only the component pointing into a facade. Tangential movement
// stays free, so a diagonal strafe glides down the side of a building.
export function avoidFacades(p,walk=false){
 if(Math.abs(p.x-BAY.x)>1900||Math.abs(p.z-BAY.z)>1780)return false
 const bin=binAt(p.x,p.z)
 if(!bin)return false
 const margin=walk?3.6:6.5
 let hit=false
 for(const a of bin){
    if(p.y>a.y-3||p.y+6<a.base)continue
    const x=p.x-BAY.x-a.x,z=p.z-BAY.z-a.z
    const dx=a.w+margin-Math.abs(x),dz=a.d+margin-Math.abs(z)
    if(dx<=0||dz<=0)continue
    if(dx<dz)p.x+=Math.sign(x||1)*(dx+.001)
    else p.z+=Math.sign(z||1)*(dz+.001)
    hit=true
 }
 return hit
}
export function bayApproach(p,goal,distance){
 if(!inBay(p)&&!inBay(goal))return SEA
 const x=p.x-BAY.x,z=p.z-BAY.z
 if(Math.abs(x)>2110||Math.abs(z)>2060)return SEA
 const dx=(goal.x-p.x)/Math.max(.01,distance),dz=(goal.z-p.z)/Math.max(.01,distance)
 let h=SEA
 for(let step=0;step<=Math.min(620,distance);step+=16){
   const X=p.x+dx*step,Z=p.z+dz*step
   h=Math.max(h,cityHeight(X,Z,13)+40)
 }
 return h
}

export function drawBay(c,x,z,scale,full=false){
 if(!full&&bayDistance(x,z)>3650)return
 c.save()
 c.fillStyle='#47b9d01a'
 c.beginPath();c.arc((BAY.x-x)*scale,(BAY.z-z)*scale,2730*scale,0,Math.PI*2);c.fill()
 for(const d of districts){
   c.fillStyle='#5cb9d677';c.strokeStyle='#83f3ff88';c.lineWidth=.85
   const left=(BAY.x-x+d.x-d.w*.5)*scale,top=(BAY.z-z+d.z-d.d*.5)*scale
   c.fillRect(left,top,d.w*scale,d.d*scale)
   c.strokeRect(left,top,d.w*scale,d.d*scale)
 }
 if(full&&scale>.069){
   c.fillStyle='#b6eaf6a0'
   for(const a of skyline)c.fillRect((BAY.x-x+a.x-a.w/2)*scale,(BAY.z-z+a.z-a.d/2)*scale,a.w*scale,a.d*scale)
 }
 c.fillStyle='#caf6ff'
 c.fillRect((BAY.x-x-612)*scale,(BAY.z-z+avenue)*scale,1224*scale,Math.max(1,19*scale))
 for(const b of bayPads)c.fillRect((b.x-x)*scale-1.34,(b.z-z)*scale-1.34,2.68,2.68)
 c.restore()
}
