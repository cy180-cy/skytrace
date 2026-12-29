import {angle,bearing,clamp,dist,hash,range,random,TAU} from './math.js'
import {BAY} from './bay.js'
import {GROUND_SITES,groundEnemy} from './ground.js'
import {groundAt,zoneAt} from './world.js'
import {CEILING,navigateHeight} from './flight.js'
import {REALMS,realmAt,inhabit} from './realms.js'

// Persistent world coordinates, shared by the navigation display, rendering,
// projectile occlusion and flight collision. The approach is just a shortcut.
export const SITES=[
 {id:'ship',type:'ship',name:'苍穹母舰',task:'摧毁甲板炮与护航机',x:161,y:526,z:-652,approach:[0,626,-103,.028],radius:845,units:[0,0,4]},
 {id:'fort',type:'fort',name:'霜脊要塞',task:'击退冰翼兽并摧毁寒晶棱塔',x:-435,y:386,z:-7170,approach:[-315,513,-6640,-.065],radius:875,units:[1,0,4]},
 {id:'forge',type:'forge',name:'熔火前哨',task:'歼灭守卫风港的熔岩卫队',x:6480,y:542,z:-7140,approach:[6480,685,-6630,0],radius:823,units:[1,0,1]},
 {id:'squad',type:'patrol',name:'夜海伏击',task:'击破包夹的影刃猎手',x:6480,y:629,z:-620,approach:[6480,629,-168,0],radius:804,units:[0,1,0]},
 {id:'city',type:'city',name:'海城守卫',task:'保护中枢，击落进攻编队',x:BAY.x,y:235,z:416,approach:[BAY.x,340,1008,0],radius:905,units:[0,0,1]}
]
export const SECTORS=[...SITES,...GROUND_SITES]
export const sectorOf=site=>site?.plain?.index??SITES.indexOf(site)
export const nearbySite=p=>SECTORS.find(s=>range(s,p)<s.radius)
// An unqualified file is the shareable build. Explicit routes work equally
// well from a file and from a web server.
export function startMission(game,{hash,protocol}){
 const entry=hash||(protocol==='file:'?'#ground':'')
 if(entry==='#ground'){
    game.enterFrontier(GROUND_SITES[0])
    game.combat.systems.select(3)
 }
 if(entry==='#combat')game.enterCombat()
 if(entry==='#frontier'||entry==='#blade'||entry==='#boss'){
    game.enterFrontier(SITES[0])
    if(entry!=='#frontier')game.combat.systems.select(3)
    if(entry==='#boss')game.action('bosses')
 }
}
export function randomPatrol(i,j){
 const seed=hash(i,j,31925111),r=random(seed)
 if(r()<.16)return null
 const x=(i+.21+.58*r())*2420,z=(j+.21+.58*r())*2420
 if(SECTORS.some(s=>range(s,{x,z})<1790))return null
 const y=Math.max(navigateHeight(x,z)+155,490+318*r())
 return {id:'wing-'+i+'-'+j,type:'patrol',name:'游猎编队 '+String(seed%89+10),
    task:'击退巡逻队或加速脱离',x,y,z,radius:858+116*r(),units:r()<.42?[0,1,0]:[0,0],seed}
}
// Only a local 3x3 neighbourhood is generated. Results are independent of
// the order sectors are visited, including negative or very large coordinates.
export function patrols(p){
 const arr=[],x=Math.floor(p.x/2420),z=Math.floor(p.z/2420)
 for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
   const s=randomPatrol(i,j)
   if(s)arr.push(s)
 }
 return arr
}
export function hardpoints(site){
 const {x,y,z}=site
 if(site.type==='ship')return [
   {x,y:y-19,z,w:148,h:20,d:39},
   {x:x-64,y:y+15,z:z-16,w:31,h:24,d:14},
   {x:x-76,y:y+52,z:z-16,w:12,h:21,d:9},
   {x:x+14,y:y-14,z:z+49,w:77,h:13,d:11},
   {x:x+14,y:y-14,z:z-49,w:77,h:13,d:11}]
 if(site.type==='fort')return [
   {x,y:y-11,z,w:81,h:14,d:60},
   ...[-1,1].map(s=>({x:x+s*57,y:y+14,z:z-20,w:15,h:22,d:17}))]
 if(site.type==='forge')return [
   {x,y:y-16,z,w:65,h:22,d:57},
   {x,y:y-50,z,w:34,h:15,d:32},
   ...[-1,1].map(s=>({x:x+51*s,y:y+31,z:z-16,w:12,h:32,d:12}))]
 if(site.type==='city')return [{x,y:y-18,z,w:13,h:16,d:13}]
 return []
}
const obstacles=SITES.flatMap(hardpoints)
// Airspace structures only exist in Frontier. A free-flight pad underneath
// a fortress is safe again when the combat layer has been turned off.
export function combatRoof(x,z){
 let top=-Infinity
 for(const a of obstacles){
    if(Math.abs(x-a.x)<a.w+17&&Math.abs(z-a.z)<a.d+17)top=Math.max(top,a.y+a.h)
 }
 return top
}
function within(a,p,m){
 return Math.abs(p.x-a.x)<a.w+m&&Math.abs(p.y-a.y)<a.h+m&&Math.abs(p.z-a.z)<a.d+m
}
export function solidSite(p){
 if(p.y>619||p.y<181)return false
 return obstacles.some(a=>within(a,p,0))
}
export function collideSites(f){
 const p=f.p
 if(p.y>634||p.y<172)return
 for(const a of obstacles){
   if(!within(a,p,7.8))continue
   let axis='y',depth=Infinity
   for(const [coord,half] of [['y',a.h],['x',a.w],['z',a.d]]){
      const overlap=half+7.8-Math.abs(p[coord]-a[coord])
      if(overlap<depth){axis=coord;depth=overlap}
   }
   const sign=p[axis]<a[axis]?-1:1
   p[axis]+=sign*(depth+.01)
   if(axis==='y'){
     if(sign*p.vertical<0)p.vertical=0
     if(sign*p.pitch<0)p.pitch=0
   }else{
     p.speed=Math.min(p.speed,14);p.throttle=Math.min(p.throttle,14)
     p.sideSpeed*=.3;p.reverse*=.3
   }
 }
}
export function turretPosition(site){
 return {x:site.x+(site.type==='ship'?53:0),y:site.y+19,z:site.z+(site.type==='ship'?4:0)}
}
export class Frontier{
 constructor(cleared=new Set()){
    this.cleared=cleared
    this.current=null;this.guide=null;this.distant=[]
    this.cooldowns=new Map()
    this.scan=0;this.message='';this.notice=0
    this.integrity=100;this.last=null;this.protectedHit=0
    this.repairs=0;this.loss='';this.pursuit=0;this.count=0
 }
 banner(text,duration=2.65){this.message=text;this.notice=duration}
 approach(f,site){
    const [x,y,z,yaw]=site.approach
    if(site.plain)f.deployPlain(site.plain.index)
    else{
       f.reset(zoneAt(x,z))
       Object.assign(f.p,{x,y,z,yaw})
    }
    f.target=null;f.flash=0
    this.guide=site
    this.cleared.delete(site.id)
 }
 begin(b,site,preview=false){
    this.current=site;this.last=site;this.integrity=100;this.pursuit=0;this.levelOut=false
    this.guide=null;this.loss=''
    const f=b.flight,p=f.p
    const piloted=!!f.auto
    if(piloted){
       f.auto=null;p.throttle=0;p.speed=Math.min(p.speed,84)
       b.view.aimPitch=p.pitch
    }
    f.target=null
    b.time=0;b.waveTime=0;b.score=0;b.fired=0;b.hits=0;b.kills=0;b.damageTaken=0
    b.rollCall=site.units.length
    const dir=preview?p.yaw:bearing(p,site)
    const realm=REALMS[sectorOf(site)]??realmAt(site)
    const rng=random(site.seed??hash(site.x,site.z,571))
    b.enemies=site.units.map((kind,i)=>{
       if(site.plain)return groundEnemy(b,site,kind,i,preview)
       const turret=kind===4,raid=site.type==='patrol'
       const behind=!preview&&raid&&i===1
       const spread=[.34,.48,.3,.72,.51][realm.index]
       const yaw=dir+(behind?2.53:i===0?0:i===1?-spread:spread+.12)
       const d=preview?(i===0?149:210+i*16):Math.min(439,Math.max(172,range(p,site)*.48))+i*36
       const high=preview&&site.type==='fort'?-14:preview&&site.type==='ship'?-24:0
       const x=p.x+Math.sin(yaw)*d,z=p.z-Math.cos(yaw)*d
       const level=i?16+rng()*26+(realm.id==='ice'?34:realm.id==='sea'?-95:0):0
       const y=clamp(Math.max(navigateHeight(x,z)+60,groundAt(x,z)+91,p.y+high+level),108,CEILING-36)
       const e=inhabit(b.createEnemy(kind,turret?turretPosition(site):{x,y,z},i),realm)
       e.fixed=turret;e.flanker=i===1&&(realm.id==='night'||raid);e.tactic=rng()*TAU
       e.attack=(preview?2.91:3.66)+i*1.06
       e.radius=kind===1?208:137+i*29
       e.evasion=0;e.evadeWait=1.3+i*1.2;e.volleyCount=0
       return e
    })
    b.select(b.enemies[0])
    if(!preview){
       this.banner('雷达告警　/　'+site.name+'　·　'+b.enemies.length+' 个目标',2.2)
       b.emit('contact')
       // Free flight keeps its heading until the pilot elects to engage.
       const landed=p.grounded&&site.plain
       b.manual=piloted||landed?0:1.55
       b.disengaged=!piloted&&!landed
    }
 }
 route(b,site){
    if(this.current&&site!==this.current)this.leave(b,false)
    this.guide=site
    this.cooldowns.delete(site.id)
    const [x,y,z]=site.approach
    const target={x,y,z,k:zoneAt(x,z),name:site.name}
    b.flight.setTarget(target,true)
    if(site.plain){
       b.flight.land(site.plain.pad,combatRoof)
       b.flight.target=null
    }
    b.disengaged=true
    this.banner('领航　/　'+site.name)
 }
 leave(b,success){
    const site=this.current
    if(!site)return
    if(success){
       this.cleared.add(site.id)
       // Limit transient bookkeeping even after very long roaming sessions.
       if(this.cleared.size>128){
         const old=[...this.cleared].find(id=>id.startsWith('wing-'))
         if(old)this.cleared.delete(old)
       }
       this.count++
       const stats=b.flight.stats
       const reward=Math.round(b.armor*3+b.accuracy*4+(site.type==='city'?this.integrity*6:0))
       b.score+=reward
       stats.battles++;stats.sectors+=site.seed==null?1:0;stats.fieldScore+=b.score
       this.banner(site.name+'　/　作战完成　+'+b.score.toLocaleString('en-US'),4.3)
       b.emit('secured')
       this.repairs=9
    }else{
       this.cooldowns.set(site.id,18)
       this.banner('已脱离追击　·　继续巡航')
       b.emit('escape')
    }
    b.enemies=[];b.shots=[];b.intermission=0;b.select(null)
    b.buffer={}
    b.systems.blade.reset(b.systems.weapon===3)
    b.manual=0;b.disengaged=false;b.recover=0
    this.current=null;this.pursuit=0
    if(success&&SECTORS.includes(site))b.emit('bossOffer',REALMS[sectorOf(site)])
 }
 objectiveHit(b,amount){
    if(this.current?.type!=='city'||b.intermission)return
    this.integrity=Math.max(0,this.integrity-amount)
    this.protectedHit=.55
    b.effect(this.current,'spark',3,.46);b.emit('shieldHit')
    if(this.integrity<=0){this.loss='城市中枢失守';b.finish(false)}
 }
 step(b,dt,u){
    const f=b.flight,p=f.p
    this.notice=Math.max(0,this.notice-dt);this.protectedHit=Math.max(0,this.protectedHit-dt)
    if(this.guide&&!f.auto)this.guide=null
    if(this.current&&!b.intermission&&p.grounded&&p.platform?.plain!=null&&
       this.current.plain?.index!==p.platform.plain)this.leave(b,false)
    if(this.current){
       if(!b.intermission){
          const away=u.boost&&!p.grounded
          if(away){
             if(!b.disengaged)this.levelOut=b.tracking&&!b.manual&&!f.auto&&b.view.aimPitch<0
             b.disengaged=true
          }
          else if((u.fire||u.alt||b.systems.blade.queue.length)&&!f.auto)b.disengaged=false
          // Drop an assisted downward firing solution when breaking away.
          // Never override the pilot's own pitch or vertical-jet input.
          if(!away||u.looked||u.pitch||u.climb||u.turn||p.jumping||f.turnaround)this.levelOut=false
          if(this.levelOut)b.view.aimPitch*=Math.exp(-5.1*dt)
          const nearest=Math.min(...b.enemies.map(e=>dist(e,p)))
          const far=dist(this.current,p)>1620||nearest>1020
          this.pursuit=far?this.pursuit+dt:0
          if(this.pursuit>.29)this.leave(b,false)
       }
       return
    }
    if(this.repairs>0){this.repairs-=dt;b.armor=Math.min(100,b.armor+dt*6)}
    this.scan-=dt
    if(this.scan>0)return
    this.scan=.17
    for(const [id,t] of this.cooldowns)if(t<=.17)this.cooldowns.delete(id);else this.cooldowns.set(id,t-.17)
    const sector=Math.floor(p.x/2420)+','+Math.floor(p.z/2420)
    if(sector!==this.sector){this.distant=patrols(p);this.sector=sector}
    if(f.auto?.type==='land'||f.hop>0||u.boost&&p.speed>165)return
    const pool=[...SECTORS,...this.distant]
    let site=null,nearest=Infinity
    for(const s of pool){
       if(this.cleared.has(s.id)||this.cooldowns.has(s.id))continue
       if(this.guide&&f.auto&&s!==this.guide)continue
       if((p.grounded||p.jumping)&&(!s.plain||s.plain.index!==p.platform?.plain))continue
       if(s.plain&&Math.abs(p.y-s.y)>430)continue
       const d=Math.hypot(range(p,s),Math.max(0,Math.abs(p.y-s.y)-620))
       if(d<s.radius&&d<nearest){site=s;nearest=d}
    }
    if(site)this.begin(b,site)
 }
}
