import {bearing,clamp,range,toward} from './math.js'
import {PLAINS,plainHeight,plainRadius} from './world.js'
import {inhabit,REALMS} from './realms.js'
import {FOOT} from './rig.js'

// The land and air engagements in a region share one boss, not a completion
// flag. A pilot can clear either encounter first and then return to the other.
const packs=[
 ['棘甲猎犬','林地重蛛','猎犬交替冲锋，重蛛从侧翼发射交叉炮。'],
 ['霜牙冰狼','冰晶巨蟹','冰狼突进后散射冰刺，巨蟹从后方封锁走位。'],
 ['赤岩犀','熔炉巨甲','火犀迎面突击，重甲呼唤熔弹。离开橙色落点。'],
 ['幽影刀兽','夜刃蛛后','刀兽高速绕后，蛛后用紫色刃波夹击。'],
 ['潮汐蟹','海渊甲兽','双钳横移，成群释放追踪水雷。变向甩开它们。']
]
export const GROUND_SITES=PLAINS.map(plain=>{
   const {x,y,z,index,name,pad}=plain
   const [light,heavy,tactic]=packs[index]
   return {id:'ground-'+index,type:'ground',name,task:'歼灭地面守卫',x,y,z,plain,
      approach:[pad.x,pad.y+FOOT,pad.z,0],radius:610,units:[0,0,1,0,1],
      ranks:[light,heavy],tactic}
})
// Combat distances and movement speeds are in metres and metres per second.
// Ice backs away to cast a fan, basalt charges in straight runs, night
// circles behind the pilot and tidal claws strafe from mid-range.
const gait=[
 {reach:21,pace:29,flank:13,charge:56,guard:94,  hp:222,heavy:438},
 {reach:49,pace:32,flank:17,charge:49,guard:117, hp:205,heavy:407},
 {reach:26,pace:22,flank: 5,charge:72,guard:78,  hp:286,heavy:517},
 {reach:19,pace:41,flank:35,charge:61,guard:84,  hp:197,heavy:392},
 {reach:64,pace:25,flank:32,charge:35,guard:108, hp:235,heavy:458}
]
const home=[[0,95],[-56,47],[72,21],[153,-40],[-172,-66]]
export const chassisHeight=5.6

export function groundEnemy(b,site,kind,i,preview){
   const c=site.plain,r=REALMS[c.index],heavy=kind===1
   const [dx,dz]=home[i]
   const x=c.x+dx,z=c.z+dz,scale=heavy?1.48:1.03
   const y=plainHeight(c,x,z)+chassisHeight*scale
   const e=inhabit(b.createEnemy(kind,{x,y,z},i),r)
   e.spec={...e.spec,name:site.ranks[kind],scale,radius:7.4*scale,
      hp:heavy?gait[c.index].heavy:gait[c.index].hp,value:heavy?620:295,period:heavy?4.7:3.8,wind:heavy?1.22:.94}
   e.hp=e.spec.hp;e.plain=c;e.tread=0;e.tactic=i*2.43
   e.attack=(preview?2.28:3.02)+i*.63
   return e
}

// Separate a charging or stunned walker from the shield. Resolve on the
// monster, preserving the pilot's input, velocity and camera during a dash.
// Contact fades out as the player clears the top of the chassis in flight.
export function shieldContact(b,e,p){
   const r=(e.spec.radius+6)*clamp((18-Math.abs(p.y-e.y))/10)
   const d=range(e,p)
   if(d>=r)return
   const x=d>1e-5?(e.x-p.x)/d:-Math.sin(e.yaw)
   const z=d>1e-5?(e.z-p.z)/d:Math.cos(e.yaw)
   // Slide around the shield on a glancing hit, including a head-on sprint.
   const turn=Math.min(.085,(r-d)/r*.86)*e.sign
   const sn=Math.sin(turn),cs=Math.cos(turn)
   e.x=p.x+r*(x*cs-z*sn);e.z=p.z+r*(z*cs+x*sn)
   e.y=plainHeight(e.plain,e.x,e.z)+chassisHeight*e.spec.scale
   const inward=Math.min(0,x*e.vx+z*e.vz)
   e.vx-=inward*x;e.vz-=inward*z
   if((r-d>.09||inward< -17)&&(e.repelUntil??0)<b.time){
      e.repelUntil=b.time+.86
      if(b.invincible)b.damage(0,{x:p.x+x*6,y:p.y,z:p.z+z*6})
   }
}

// Units stay on the surface even if the pilot takes off. Scouts close to
// sword range, walkers fire from farther away, and none can leave the rim.
export function moveGround(b,e,dt,p){
   const c=e.plain,i=c.index,heavy=e.kind===1
   const t=e.motion,phase=e.tactic+t*(heavy?.43:.82)
   const d=range(p,e),r=Math.max(.01,d),dx=(p.x-e.x)/r,dz=(p.z-e.z)/r
   const g=gait[i],charging=!heavy&&e.attack<1.82&&e.attack>.45
   const charge=charging&&d>31
   const retreat=i===1&&!heavy&&e.attack>2.64&&e.motion>2.3
   const stand=heavy?g.guard+Math.sin(phase)*21:retreat?86:charge?17:g.reach
   let ahead=clamp((d-stand)*1.43,retreat?-35:-18,heavy?16:charge?g.charge:g.pace)
   const orbit=i===3?e.sign*(.82+.18*Math.cos(phase)):i===4?Math.sin(phase*1.24):Math.sin(phase)
   let side=orbit*(heavy?g.flank*.57:g.flank)*clamp((d-15)/28)
   if(e.aim&&!charge){ahead*=.12;side*=i===4?.9:.35}
   let vx=dx*ahead-dz*side,vz=dz*ahead+dx*side
   if(i===2&&!heavy){
      // Commit to the rhino's first heading. A sidestep beats its charge.
      if(!charging)e.rush=null
      else if(charge&&!e.rush)e.rush={dx,dz}
      if(e.rush){
         const speed=charge?g.charge:0
         vx=speed*e.rush.dx;vz=speed*e.rush.dz
      }
   }
   for(const other of b.enemies)if(e!==other){
      const sep=range(e,other)
      if(sep>34)continue
      const repel=1.8*(34-sep)/Math.max(.1,sep)
      vx+=(e.x-other.x)*repel;vz+=(e.z-other.z)*repel
   }
   const accel=dt*(heavy?49:i===2?89:i===3?161:114)
   e.vx=toward(e.vx,vx,accel);e.vz=toward(e.vz,vz,accel)
   const x=e.x+e.vx*dt,z=e.z+e.vz*dt
   const edge=Math.max(1,plainRadius(c,x,z)/.742)
   e.x=c.x+(x-c.x)/edge;e.z=c.z+(z-c.z)/edge
   e.y=plainHeight(c,e.x,e.z)+chassisHeight*e.spec.scale
   e.vx=(e.x-e.prev.x)/dt;e.vz=(e.z-e.prev.z)/dt;e.vy=(e.y-e.prev.y)/dt
   e.tread+=Math.hypot(e.vx,e.vz)*dt/(e.spec.scale*11.9)
   e.yaw=bearing(e,p)
}
