import {random,hash,noise,wrap,clamp,lerp,ramp,range,dist,PI,TAU} from './math.js'
import {SEA,bayDistance,bayPads,dockContains,cityHeight} from './bay.js'
// Physics and navigation always use double precision world metres. WebGL draws
// each island relative to an origin which moves in whole cells.
export const CELL=720, PERIOD=18, STEP=CELL*9, BASE=-SEA
export const REGIONS=[
 {name:'翡翠群峰',site:'日冕天仪',en:'VERDANT REACH',color:'#b4f9d8',cell:[0,0],wind:0,
   sky:[0x14589c,0x54b7e8,0xffefd9,0xffffff,0x7798c7,0xffefcc,0xabcee8],sun:[-.51,.53,-.72],
   rock:[0x30455b,0x86909b,0xe1c9a1],grass:[0x497942,0xa3c552,0xdee775],leaves:[0x24644b,0x518c3c,0x8cae3c,0xf8a574]},
 {name:'霜脊雪原',site:'霜钟塔',en:'FROSTLINE',color:'#cee9ff',cell:[0,-9],wind:1,
   sky:[0x153463,0x678dc9,0xffeee4,0xfff8ff,0x91add5,0xfff2d8,0xc2d8f3],sun:[-.6,.38,-.69],
   rock:[0x243759,0x637da0,0xbdc8d7],grass:[0x80a3ca,0xc5def0,0xf9ffff],leaves:[0x365a72,0x94bdd8,0xffffff,0xff5741]},
 {name:'赤霞风港',site:'帆翼渡口',en:'AMBER FLEET',color:'#ffd597',cell:[9,-9],wind:2,
   sky:[0x3c4484,0xe5856d,0xffc574,0xffddaf,0xa26983,0xffc473,0xf2a384],sun:[.39,.17,-.9],
   rock:[0x342e4c,0x955451,0xef9558],grass:[0x763735,0xc76332,0xffb33f],leaves:[0xb72126,0xe64820,0xff9122,0xffdd4a]},
 {name:'星潮夜海',site:'逐星灯塔',en:'STELLAR TIDE',color:'#bcd2ff',cell:[9,0],wind:3,
   sky:[0x040c2c,0x244989,0x9ec4e8,0x81addb,0x242b60,0x8abaff,0x395f9b],sun:[.54,.4,-.85],
   rock:[0x111b39,0x29496a,0x497294],grass:[0x163554,0x217375,0x49bab3],leaves:[0x1b4479,0x2483a1,0x54ffd9,0xdd8dff]}
]
export const SPAWN={x:0,y:555,z:0}
export function region(i,j){return [0,1,3,2][(wrap(Math.round(i/9),2)<<1)|wrap(Math.round(j/9),2)]}
export function zoneAt(x,z){return region(x/CELL,z/CELL)}
export function climate(x,z){
 const a=x/STEP,b=z/STEP,i=Math.floor(a),j=Math.floor(b),tx=ramp(.29,.71,a-i),tz=ramp(.29,.71,b-j)
 const w=[0,0,0,0]
 for(let u=0;u<2;u++)for(let v=0;v<2;v++)w[region(9*(i+u),9*(j+v))]=(u?tx:1-tx)*(v?tz:1-tz)
 return w
}
export function hubOf(k){
 // Only four canonical ports exist. Climate can recur indefinitely, while
 // navigation to a charted site always returns to the same coordinates.
 const [i,j]=REGIONS[k].cell
 return {x:i*CELL,z:j*CELL,i,j}
}
export function spawnAt(k,from=null){
 const h=hubOf(k,from)
 return {x:h.x,y:SPAWN.y,z:h.z}
}
// Each charted sector has one carrier. Physics, the map and the renderer
// share the same deck bounds and the two marked landing circles.
export const DECK={width:136,length:480,center:-48,bays:[96,-144],height:464}
export const carriers=REGIONS.map((region,k)=>{
 const {x,z}=hubOf(k),y=DECK.height
 const pads=DECK.bays.map((offset,i)=>({x,y,z:z+offset,k,r:24,runway:true,
    name:'云岬起降台 0'+(k+1)+(i?' B':' A'),key:'deck-'+k+'-'+i}))
 return {x,y,z:z+DECK.center,k,pads}
})
export function runwayAt(x,z,margin=0){
 const deck=carriers[zoneAt(x,z)]
 if(Math.abs(deck.x-x)<=DECK.width*.5-margin&&Math.abs(deck.z-z)<=DECK.length*.5-margin)return deck
 return null
}
// A low mountain rim surrounds each continuous plateau. The same local
// height profile is used for the mesh, feet, walking enemies and landing.
export const PLAINS=[
   ['云杉原野',2,0,335,665,692],
   ['白霜冰谷',2,-9,361,662,699],
   ['赤焰荒原',7,-9,297,690,670],
   ['星辉旷野',7,0,324,660,712],
   ['潮汐滩涂',-9,-3,SEA+43,672,589]
].map(([name,i,j,y,rx,rz],index)=>{
   const x=i*CELL,z=j*CELL,k=Math.min(index,3)
   const pad={x,y,z:z+160,k,plain:index,name,r:26,key:'plain-'+index}
   return {index,k,x,y,z,i,j,name,rx,rz,pad}
})
export const plainRadius=(c,x,z)=>Math.hypot((x-c.x)/c.rx,(z-c.z)/c.rz)
export function plainHeight(c,x,z){
   const d=plainRadius(c,x,z)
   if(d<.33)return c.y
   const a=x-c.x,b=z-c.z
   const wave=3.3*Math.sin(a*.016)*Math.cos(b*.013)+1.9*Math.sin((a+b)*.027)
   return c.y+ramp(.33,.75,d)*wave
}
export const onPlain=(c,x,z,margin=0)=>plainRadius(c,x,z)<=.8-margin/Math.min(c.rx,c.rz)
export function plainLanding(p){
   for(const c of PLAINS){
      if(Math.abs(c.x-p.x)>c.rx||!onPlain(c,p.x,p.z,5))continue
      const y=plainHeight(c,p.x,p.z)
      if(p.y>=y-2)return {...c.pad,x:p.x,y,z:p.z}
   }
}
export function onPlatform(pad,x,z,margin=0){
 if(!pad)return false
 if(pad.plain!=null)return onPlain(PLAINS[pad.plain],x,z,margin)
 if(pad.quay)return dockContains(pad.quay,x,z,margin)
 if(pad.runway)return runwayAt(x,z,margin)?.k===pad.k
 return Math.hypot(pad.x-x,pad.z-z)<=pad.r-margin
}
export function port(k,from=null){
 const h=hubOf(k,from)
 return {x:h.x+215,z:h.z-1020,y:368+168,k,name:REGIONS[k].site}
}
// A navigable approach is cut into the generated terrain around every port.
// Values are relative to the launch point, and are also used by the map.
const coast={
 '0,0':null,
 '0,-1':[215,-1020,368,256,217,'hub'],
 '0,-2':[-102,-1690,306,185,195,'mesa'],
 '-1,-1':[-435,-690,362,215,245,'grove'],
 '-1,0':[-389,-155,256,176,174,'peak'],
 '1,0':[422,-241,263,192,193,'grove'],
 '1,-1':[802,-821,482,163,175,'peak'],
 '-1,-2':[-762,-1487,558,245,285,'peak'],
 '1,-2':[561,-1602,514,195,183,'mesa'],
 '0,1':[-168,705,394,198,212,'grove']
}
function create(i,j){
 const seed=hash(i,j,0xe23a41),rnd=random(seed),k=region(i,j)
 const plain=PLAINS.find(c=>c.i===i&&c.j===j)
 if(plain){
   const {x,y,z,rx,rz,pad}=plain
   return {i,j,x,y,z,rx,rz,pad,key:i+','+j,seed,k:plain.k,type:'plain',plain,
      r:Math.max(rx,rz),phase:rnd()*TAU,depth:plain.index===4?96:408,flat:true,tall:false,amp:74,falls:false}
 }
 const [oi,oj]=REGIONS[k].cell
 const a=i-oi,b=j-oj,rel=a+','+b
 let x=i*CELL,z=j*CELL,rx=120+rnd()*145,rz=rx*(.72+.51*rnd())
 let y=142+rnd()**1.25*518
 let type=['mesa','grove','grove','peak','peak','garden','ruin','spire'][Math.floor(rnd()*8)]
 if(Object.hasOwn(coast,rel)){
   const line=coast[rel]
   if(!line)return null
   x+=(line[0]-a*CELL);z+=(line[1]-b*CELL);
   [,,y,rx,rz,type]=line
 }else{
   if(rnd()<.092)return null
   x+=(rnd()-.5)*CELL*.56;z+=(rnd()-.5)*CELL*.56
   if(type==='spire'){rx*=.64;rz*=.62;y+=84}
   // Distinct relief in each climate. Beyond the first four valleys there
   // are wide empty banks, slender stacks and high glacial ridgelines.
   if(k===1&&type==='peak'){y+=54;rx*=1.08;rz*=.89}
   if(k===2){rx*=1.1;rz*=.83;if(type==='peak')type='mesa'}
   if(k===3&&!['garden','grove','ruin'].includes(type)){rx*=.73;rz*=.77;y+=29}
 }
 if(type==='peak'&&rel==='-1,-2'){
    x-=62; y-=[119,12,182,68][k];rz*=.9;rx*=.83
    if(k===2)type='grove'
 }
 // Two canyon runs on the main chart. Outside the surveyed square, the same
 // erosion pattern occurs on a small fraction of procedural islands.
 if((k===0||k===3)&&rel==='0,-3'){
   x=oi*CELL;z=oj*CELL-2205;rx=309;rz=208;y=k===0?320:305;type='arch'
 }else if(k===0&&rel==='0,-4'){
   y=384;type='grove'
 }else if(Math.max(Math.abs(a),Math.abs(b))>6&&seed%24===2){
   rx=288;rz=179;y=186+rnd()*267;type='arch'
 }
 // Only the final, jittered island centre determines the harbour clearance.
 if(bayDistance(x,z)<3640)return null
 // Clear space at the lip. Keep all surveyed ports and race approaches.
 if(PLAINS.some(c=>Math.abs(x-c.x)<1060&&Math.abs(z-c.z)<1060&&
    Math.hypot((x-c.x)/(rx+c.rx),(z-c.z)/(rz+c.rz))<1.11))return null
 const flat=type==='hub'||type==='grove'||type==='garden'||type==='ruin'
 const tall=type==='peak'||type==='spire'
 const v={key:i+','+j,i,j,x,y,z,rx,rz,r:Math.max(rx,rz),seed,k,type,flat,tall,
   phase:rnd()*TAU,depth:(.87+rnd()*1.17)*rx+92,amp:(tall?.55+rnd()*.67:.122+rnd()*.14)*rx,
   falls:(type==='hub'||type==='grove'||type==='arch'||rnd()<.28),pad:null}
 if(type==='hub')v.pad={x:x-143,z:z+146,y:y+26,r:43,key:v.key,k,name:REGIONS[k].site,port:true}
 else if(flat)v.pad={x:x,z:z,y:y+5,r:27,key:v.key,k,name:'泊台 '+Math.abs(i)+'·'+Math.abs(j)}
 return v
}
let cache=new Map()
export function island(i,j){
 const id=i+','+j
 if(!cache.has(id)){
  if(cache.size>3200){let n=800;for(const id of cache.keys()){cache.delete(id);if(--n===0)break}}
  cache.set(id,create(i,j))
 }
 return cache.get(id)
}
export function eachIsland(x,z,count,cb){
 const a=Math.round(x/CELL),b=Math.round(z/CELL)
 for(let i=a-count;i<=a+count;i++)for(let j=b-count;j<=b+count;j++){
   const c=island(i,j)
   if(c)cb(c)
 }
}
export function nearestPad(p,limit=2,roof=null){
 let best,score=Infinity
 const consider=pad=>{
   if(!pad||roof&&roof(pad.x,pad.z)>pad.y)return
   const d=dist(pad,p)
   if(d<score){best=pad;score=d}
 }
 if(bayDistance(p.x,p.z)<4800)for(const pad of bayPads)consider(pad)
 const deck=carriers[zoneAt(p.x,p.z)]
 if(Math.abs(p.x-deck.x)<(limit+.5)*CELL&&Math.abs(p.z-deck.z)<(limit+.5)*CELL){
   for(const pad of deck.pads)consider(pad)
 }
 eachIsland(p.x,p.z,limit,c=>consider(c.pad))
 return best
}
export function edge(c,t){
 const f=c.phase
 if(c.plain)return 1+.037*Math.sin(t*5+f)+.023*Math.sin(t*11-f)+.014*Math.cos(t*16)
 return 1+.102*Math.sin(t*3+f)+.074*Math.sin(t*5-f)+.044*Math.sin(t*9+2*f)+.028*Math.sin(t*16-f)+.02*Math.sin(t*26+f)
}
export function radius(c,x,z){
 const a=(x-c.x)/c.rx,b=(z-c.z)/c.rz
 return Math.sqrt(a*a+b*b)/edge(c,Math.atan2(b,a))
}
export function surface(c,x,z,q=radius(c,x,z)){
 if(c.plain){
   const d=plainRadius(c,x,z)
   const h=plainHeight(c,x,z)
   if(d<=.815)return h
   const ridge=(.55+.37*Math.sin((x-z)*.019)+.15*Math.cos((x+z)*.047))
   return h+(c.plain.index===4?12:46)*ridge*ramp(.815,.972,d)-11*ramp(.93,1,q)
 }
 const u=(x-c.x)/c.rx,v=(z-c.z)/c.rz
 const n=noise(u*3,v*3,c.seed)*.46+noise(u*6.5,v*6.5,c.seed+4)*.28+noise(u*15,v*15,c.seed+8)*.155+noise(u*35,v*35,c.seed+3)*.072
 let h
 if(c.tall){
   // Rounded ridges with an offset summit and crumbling shoulders. Both the
   // flight solver and the rendered surface use this exact profile.
   const ridges=noise(4.2*u+.17,4.2*v-.42,c.seed+176)
   const top=1-ramp(.032,.94,q)
   const ledge=Math.sin(q*16+1.3*ridges+c.phase)*.061
   h=c.amp*(Math.pow(top,1.62)*(.796+.19*ridges+ledge)+n*(1.11-.51*q))+(1-q)*17
 }
 else h=c.amp*(.15+n)*ramp(c.type==='hub'?.42:.23,.83,q)
 if(c.pad){
   h*=ramp(1.1,2.7,range(c.pad,{x,z})/c.pad.r)
 }
 return c.y+h-9*ramp(.90,1,q)
}
// Returns the exposed terrain below a horizontal coordinate, not the seabed.
export function groundAt(x,z){
 let y=runwayAt(x,z)?.y??cityHeight(x,z)
 eachIsland(x,z,1,c=>{
   if(Math.abs(x-c.x)>c.rx*1.32||Math.abs(z-c.z)>c.rz*1.32)return
   let q=radius(c,x,z)
   if(q<=1.013)y=Math.max(y,surface(c,x,z,q))
   if(c.pad && Math.hypot(c.pad.x-x,c.pad.z-z)<c.pad.r)y=Math.max(y,c.pad.y)
 })
 return y
}
export function padFor(k,from=null){
 const {i,j}=hubOf(k,from)
 return island(i,j-1).pad
}
// Both mesh and collision use this cross-section in local metres. The
// opening is wider near the base. Positive z is the southern entrance.
export function archSection(c,x){
 const t=Math.abs(x),s=c.phase
 const bottom=352-348*(t/158)**2.72+8*Math.sin(x*.061+s)+6*Math.sin(.105*x)
 const top=438-120*(t/262)**3+32*Math.sin(.039*x+s)+15*Math.cos(.094*x-s)+7*Math.sin(.21*x)
 const center=12*Math.sin(.03*x+s)+14*Math.cos(.041*x)
 const half=77+11*Math.cos(.047*x+s)+14*Math.sin(.061*x-s)
 return {bottom:Math.max(-54,bottom),top,center,half}
}
// Swept flight courses stay above the terrain. The top of each leg is sampled
// as well as the ring so the straight path through a pair of gates is viable.
export function course(k,from=null){
 const s=spawnAt(k,from)
 const paths=[
  [[0,0],[-34,-30],[-138,-48],[-196,-14],[-97,-35],[0,-12],[-53,42],[48,72],[192,30],[259,-32],[231,-82],[132,-100],[13,-72],[-65,6]],
  [[0,0],[34,-12],[52,51],[206,67],[360,85],[323,123],[132,110],[-94,63],[-237,30],[-264,-30],[-186,-6],[12,60],[186,115],[272,60]],
  [[0,0],[-83,55],[-220,28],[-329,-75],[-365,-29],[-218,86],[4,112],[250,40],[410,80],[530,-23],[520,-89],[334,-25],[91,35],[-94,114]],
  [[0,0],[32,-76],[68,-48],[-47,31],[-216,120],[-340,62],[-272,-42],[-91,-90],[123,-29],[179,92],[126,103],[12,65],[-124,-23],[-106,-73]]
 ]
 const gates=paths[k].map(([x,y],i)=>({x:x+s.x,y:s.y+y,z:s.z-330-i*375}))
 let last=s
 for(const g of gates){
   let h=0
   for(let u=0;u<=12;u++){
     const t=u/12,x=lerp(last.x,g.x,t),z=lerp(last.z,g.z,t)
     for(const dx of [-48,0,48])h=Math.max(h,groundAt(x+dx,z)+74)
   }
   g.y=Math.max(g.y,h)
   if(last!==s)last.y=Math.max(last.y,h)
   last=g
 }
 for(let i=gates.length-1;i>0;i--)gates[i-1].y=Math.max(gates[i-1].y,gates[i].y-121)
 last=s
 for(const [i,g] of gates.entries()){
   g.y=Math.max(g.y,last.y-121)
   const ahead=gates[i+1]||g
   g.angle=Math.atan2(ahead.x-last.x,last.z-ahead.z)
   g.r=[88,77,72,66][k]
   last=g
 }
 return gates
}
