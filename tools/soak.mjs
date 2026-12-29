import {Flight,IDLE,JET_MAX,TOP_SPEED} from '../src/flight.js'
import {groundAt,nearestPad,zoneAt} from '../src/world.js'
import {dist,random,TAU} from '../src/math.js'
import {BAY,cityHeight} from '../src/bay.js'

const n=+(process.argv[2]||260),rnd=random(2908011)
const jets=process.argv.includes('--jets')
const bay=process.argv.includes('--bay')
const a={tried:0,landed:0,walls:0,stuck:0,wallTrips:0,missing:0}
const fails=[]
for(let j=0;j<n;j++){
 let walls=0
 const f=new Flight({emit:(e)=>{if(e==='wall')walls++}})
 let x=(rnd()-.5)*250000,z=(rnd()-.5)*240000
 let y=Math.max(groundAt(x,z)+24,-64+rnd()**2*2480)
 if(bay){
   x=BAY.x+(rnd()-.5)*3600;z=BAY.z+(rnd()-.5)*3600
   y=Math.max(cityHeight(x,z,8)+12,-64+rnd()**2*1100)
 }
 let reg=zoneAt(x,z)
 const p=f.p
 Object.assign(p,{x,y,z,yaw:rnd()*TAU,pitch:rnd()-.5,speed:(jets?JET_MAX:TOP_SPEED)*rnd(),jet:jets?1:0,jetTarget:jets})
 f.region=reg
 let target=nearestPad(p,3)
 let init=[p.x,p.y,p.z,p.yaw,p.speed].map(u=>+u.toFixed(2))
 if(!target){a.missing++;continue}
 a.tried++
 f.land()
 for(let k=0;k<1700&&f.auto;k++)f.update(.05)
 if(!p.grounded||p.jet!==0||p.jetTarget){
   a.stuck++
   if(fails.length<8)fails.push({j,walls,init,end:[p.x,p.y,p.z,p.yaw,p.speed].map(u=>+u.toFixed(2)),goal:target.key||target})
 }else a.landed++
 if(walls>0)a.wallTrips++
 a.walls+=walls
}
console.log((bay?'Mirror Bay ':'')+(jets?'Fighter':'Mech')+' automatic landing from '+n+' positions',a,'examples',JSON.stringify(fails))
if(a.stuck||bay&&(a.missing||a.walls))process.exitCode=1
if(!bay)for(let j=0;j<3;j++)for(let k=0;k<4;k++){
  const f=new Flight()
  f.startRace(k)
  if(jets)f.transform()
  for(let n=0;n<6200&&f.race;n++)f.update(1/60,{...IDLE,thrust:+(j===1),boost:j===2})
  console.log(['standard','throttle','boost'][j],k,f.stats.best[k].toFixed(2),'no breaks',!!f.stats.traces[k],f.race?{index:f.race.index,penalty:f.race.penalty}:null)
  if(f.race)process.exitCode=1
}
