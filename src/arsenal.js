import {clamp,dist,PI} from './math.js'
import {Sword} from './blade.js'

export const WEAPONS=[
 {name:'双联机炮',short:'机炮',icon:'cannon',alt:'双发导弹',symbol:'rocket',desc:'左键连射，右键发射一对导弹，瞄准后追踪'},
 {name:'脉冲激光',short:'激光',icon:'laser',alt:'连锁闪电',symbol:'boost',desc:'左键持续照射，右键放电，最多连击四个目标'},
 {name:'电磁轨道炮',short:'电磁炮',icon:'rail',alt:'磁暴弹',symbol:'pulse',desc:'左键蓄力贯穿，右键发射范围爆破弹'},
 {name:'弧光剑',short:'光剑',icon:'sword',alt:'重劈',symbol:'sword',desc:'左键轻击连斩 · 右键重劈'}
]
export const CHARGE=1.16,DASH=1.15,ALT_TIME=[.78,1.65,2.45,0],BLAST_RADIUS=105
// Distance to the near surface of a sphere along a unit ray.
function ray(a,v,e){
 const x=e.x-a.x,y=e.y-a.y,z=e.z-a.z
 const d=x*v.x+y*v.y+z*v.z
 const delta=e.spec.radius**2-(x*x+y*y+z*z-d*d)
 return delta<0||d<0?Infinity:Math.max(0,d-Math.sqrt(delta))
}
export class Arsenal{
 constructor(b){
    this.b=b;this.weapon=0;this.charge=0;this.latch=false
    this.blade=new Sword(b);this.dashWait=0;this.boost=0;this.dodge=0
    this.laser=null;this.beamTime=0;this.laserSound=0;this.wait=0
    this.altWait=[0,0,0,0]
 }
 select(i){
    if(!(i>=0&&i<WEAPONS.length))return
    if(this.weapon!==i){this.blade.reset(i===3);this.b.buffer={}}
    this.weapon=i;this.charge=0;this.latch=false;this.laser=null;this.beamTime=0
 }
 secondary(){
    const b=this.b,i=this.weapon
    if(i===0){
       if(b.ammo&&!b.missileDelay)b.missile()
       return
    }
    if(i===3||this.altWait[i])return
    this.altWait[i]=ALT_TIME[i]
    if(i===1)this.discharge()
    else this.plasma()
 }
 discharge(){
    const b=this.b,a=b.muzzle(-1),r=460
    const aim=b.onTarget?b.target:b.aim(r),d=Math.max(.001,dist(a,aim))
    const v={x:(aim.x-a.x)/d,y:(aim.y-a.y)/d,z:(aim.z-a.z)/d}
    // Strike the first visible surface, then jump only to distinct foes
    // that can see the previous impact. Copy positions before taking kills.
    let end=r,first=null
    for(const e of b.enemies){
       const t=ray(a,v,e)
       if(t<end){end=t;first=e}
    }
    for(let t=1;t<=end;t+=3)if(b.blocked({x:a.x+v.x*t,y:a.y+v.y*t,z:a.z+v.z*t})){
       first=null;end=t;break
    }
    b.emit('chain')
    if(!first){
       b.effect(a,'chain',1,.22,{tip:{x:a.x+v.x*end,y:a.y+v.y*end,z:a.z+v.z*end}})
       b.fired++
       return
    }
    const visited=new Set()
    let source=a
    for(let e=first;e&&visited.size<4;){
       const tip={x:e.x,y:e.y,z:e.z},k=visited.size
       visited.add(e)
       b.effect(source,'chain',1-k*.12,.34,{tip,seed:e.id})
       b.fired++
       b.impact(e,{...tip,type:'chain',damage:[90,71,57,43][k]})
       if(e.hp&&!e.fixed&&!e.spec.boss){
          e.stun=.49;e.attack=Math.max(e.attack,e.spec.wind+.3)
          e.vx=e.vy=e.vz=e.burst=e.charge=0;e.aim=null
       }
       source=tip
       e=null
       let gap=175
       for(const next of b.enemies){
          const reach=dist(source,next)
          if(!visited.has(next)&&reach<gap&&b.sight(source,next)){e=next;gap=reach}
       }
    }
 }
 plasma(){
    const b=this.b,a=b.muzzle(1),speed=337
    const e=b.onTarget&&b.target
    const lead=e?Math.min(1.25,dist(a,e)/speed):0
    const aim=e?{x:e.x+e.vx*lead,y:e.y+e.vy*lead,z:e.z+e.vz*lead}:b.aim(410)
    const d=Math.max(.01,dist(a,aim)),k=speed/d
    const v={x:(aim.x-a.x)*k,y:(aim.y-a.y)*k,z:(aim.z-a.z)*k}
    b.shots.push({...a,v,type:'plasma',age:0,life:Math.min(720,d)/speed})
    b.effect(a,'flash',1,.1,{side:1})
    b.fired++;b.emit('plasma')
 }
 detonate(p){
    const b=this.b
    b.effect(p,'magnetic',BLAST_RADIUS,.66)
    b.emit('magnetic')
    let hits=0
    for(const e of [...b.enemies]){
       const gap=Math.max(0,dist(p,e)-e.spec.radius)
       if(gap>BLAST_RADIUS||!b.sight(p,e))continue
       if(hits++)b.fired++
       b.impact(e,{...p,type:'magnetic',damage:Math.round(166-96*gap/BLAST_RADIUS)})
    }
 }
 raycast(rail,power=1){
    const b=this.b,r=rail?980:460,a=b.muzzle(rail?1:-1)
    const aim=b.onTarget?b.target:b.aim(r)
    const d=Math.max(.001,dist(a,aim))
    const v={x:(aim.x-a.x)/d,y:(aim.y-a.y)/d,z:(aim.z-a.z)/d}
    const candidates=b.enemies.map(e=>({e,d:ray(a,v,e)})).filter(t=>t.d<r).sort((a,b)=>a.d-b.d)
    let end=rail?r:candidates[0]?.d??r
    const at=t=>({x:a.x+v.x*t,y:a.y+v.y*t,z:a.z+v.z*t})
    for(let t=3;t<=end;t+=5)if(b.blocked(at(t))){end=t;break}
    const tip=at(end)
    let hits=0
    for(const c of candidates){
       if(c.d>end)break
       b.impact(c.e,{...at(c.d),type:rail?'rail':'laser',damage:rail?Math.round(40+power**1.65*284):10})
       hits++
       if(!rail)break
    }
    b.fired+=Math.max(1,hits)
    if(rail)b.effect(a,'rail',.65+power,.32,{tip})
    else this.laser={tip,enemy:hits?candidates[0].e:null}
 }
 primary(dt,u){
    const b=this.b
    const fire=!!(u.fire&&!b.view.back&&!this.blade.swing)
    if(!fire)this.latch=false
    if(this.weapon===2){
       if(fire&&!this.latch&&!this.wait){
          if(!this.charge)b.emit('charge')
          this.charge=clamp(this.charge+dt/CHARGE)
          if(this.charge<1)return true
       }
       if(this.charge){
          this.raycast(true,this.charge)
          b.heat=clamp(b.heat+.13+this.charge*.28)
          this.latch=fire;this.charge=0;this.wait=.39;b.emit('rail')
          return true
       }
       return false
    }
    if(!fire)return false
    if(this.weapon===0){
       if(b.gunDelay<=0)b.gun()
       return true
    }
    if(this.weapon===1){
       if(!this.laserSound){b.emit('laser');this.laserSound=.175}
       if(!this.beamTime){this.raycast(false);this.beamTime=.067}
       b.heat=clamp(b.heat+dt*.38)
       return true
    }
    return false
 }
 step(dt,u){
    const b=this.b,f=b.flight,p=f.p
    for(let i=1;i<=2;i++)this.altWait[i]=Math.max(0,this.altWait[i]-dt)
    for(const key of ['beamTime','laserSound','dashWait','wait'])this[key]=Math.max(0,this[key]-dt)
    if(!u.fire||b.cool||b.view.back){this.laser=null;this.beamTime=0}
    if(u.dodge&&!this.dashWait&&!this.blade.swing&&!p.jumping&&(!p.grounded||p.platform?.plain!=null)){
       this.dodge=Math.sign(u.dodge);this.dashWait=DASH;this.boost=.32;f.auto=null
       b.emit('evade',this.dodge)
       b.effect(p,'dodge',1,.35,{yaw:p.yaw,dir:this.dodge})
    }
    this.boost=Math.max(0,this.boost-dt)
    u.burst=this.dodge*Math.sin(this.boost/.32*PI)*211
    p.dodge=u.burst/211
    this.blade.step(dt,this.weapon===3,this.boost)
    if(this.blade.swing){this.charge=0;this.laser=null}
 }
}
