import {angle,bearing,clamp,dist,lerp,PI,ramp,range,toward} from './math.js'
import {Flight,CEILING,navigateHeight} from './flight.js'
import {groundAt,hubOf,eachIsland,archSection,radius,surface,runwayAt} from './world.js'
import {BAY,inBay,cityHeight,SEA} from './bay.js'
import {Frontier,collideSites,solidSite,combatRoof} from './frontier.js'
import {Arsenal} from './arsenal.js'
import {moveGround,shieldContact} from './ground.js'
import {bestKey,REALMS} from './realms.js'
import {ENTRANCE,summon,entrance,formation,beginVolley,fireVolley,curveTorpedo} from './realm-ai.js'

// All simulation coordinates are absolute world metres. Rendering and targeting
// share the same optical axis even when the camera or the floating origin moves.
export const TYPES=[
 {name:'赤隼',hp:260,scale:1,radius:7.8,value:350,period:4.45,damage:15,wind:1.14,salvo:1},
 {name:'重卫',hp:510,scale:1.31,radius:10.4,value:650,period:4.85,damage:11,wind:1.32,salvo:3},
 {name:'烬王',hp:1760,scale:2.02,radius:16,value:1800,period:3.82,damage:13,wind:1.42,salvo:3,boss:true},
 {name:'玄烬',hp:2850,scale:4.12,radius:31,value:3100,period:3.92,damage:12,wind:1.61,salvo:4,boss:true},
 {name:'防空炮台',hp:462,scale:1.26,radius:12,value:850,period:5.03,damage:10,wind:1.46,salvo:3}
]
export const WAVES=[
 {title:'前哨截击',units:[[0,0,0,115],[0,58,18,163]]},
 {title:'突破重围',units:[[1,0,-6,170],[0,-63,20,147],[0,78,11,188]]},
 {title:'决战烬王',units:[[2,0,12,192]]}
]
export const SHIELD=60,ARMOR=100,ROUNDS=3,RELOAD=4.8,LOCK_RANGE=740
const BOLT_SPEED=780,LOCK_TIME=.56,OVERHEAT=1.78
const point=({x,y,z})=>({x,y,z})
const offset=(p,yaw,x,y,z)=>({x:p.x+x*Math.cos(yaw)+z*Math.sin(yaw),y:p.y+y,z:p.z+x*Math.sin(yaw)-z*Math.cos(yaw)})
const velocity=(a,b,speed)=>{
 const k=speed/Math.max(.001,dist(a,b))
 return {x:(b.x-a.x)*k,y:(b.y-a.y)*k,z:(b.z-a.z)*k}
}
const projectileSpeed=distance=>clamp(distance*1.42,151,342)
// Veteran pilots lead a moving target. Freeze the solution before the shot,
// so a late change of direction can throw the whole salvo off course.
function intercept(e,p){
 if(!e.kind)return point(p)
 const d=dist(e,p)
 const t=.45+d/projectileSpeed(d)
 const forward=p.grounded||p.jumping?p.walk:p.speed*Math.cos(p.pitch)-p.reverse,side=p.sideSpeed
 const up=p.vertical+Math.sin(p.pitch)*p.speed
 const lead=Math.min(t,74/Math.max(1,Math.hypot(forward,side,up)))
 const aim=offset(p,p.yaw,side*lead,up*lead,forward*lead)
 // A tracked strafe describes an arc around the attacker.
 const arc=.5*(side*lead)**2/Math.max(74,d)
 aim.x+=arc*Math.sin(p.yaw);aim.z-=arc*Math.cos(p.yaw)
 return aim
}
export function lens(p,v){
 const first=v.index===2&&!v.back,jet=ramp(.14,.98,p.jet)
 const aspect=v.aspect||1.78,portrait=ramp(.48,.82,aspect)
 const height=first?lerp(4.12,1.55,jet):lerp(9.32,7.26,jet)*Math.pow(clamp(1.38/aspect,1,3.21),.8)*lerp(.64,1,portrait)*(v.zoom||1)*(v.index===1?1.46:v.index===3?.77:1)
 // Keep both engines in frame with the wings folded. Zoom and perspective
 // still follow the pilot's selected view, without any boost oscillation.
 v.height=height;v.offset=0;v.down=0
 // Pull the default chase view out as the feet meet the ground. The
 // reticle and projectile axis stay fixed while the feet clear the HUD.
 const room=9.6*ramp(.81,1.55,aspect)+10.1*(p.stand||0)
 v.dist=lerp(33.24+(v.index===0?room:0),32.86,jet)
 return height
}
function lookAt(p,e,height){
 return clamp(Math.atan2(e.y-p.y,range(p,e))-Math.asin(clamp(height/Math.max(dist(p,e),height+1))),-1.22,1.26)
}
function axis(p,v,d){
 const pitch=v.aimPitch??p.pitch
 return offset(p,p.yaw,0,Math.cos(pitch)*v.height+Math.sin(pitch)*d,Math.cos(pitch)*d-Math.sin(pitch)*v.height)
}
// The two cannon positions are also used by the moving weapon pods.
export function mount(p,side,rocket=false){
 const jet=ramp(.12,.92,p.jet),pitch=p.pitch,bank=p.bank+p.roll
 const lateral=side*(rocket?5.6+jet:3.78+.86*jet),up=rocket?2.5-2.4*jet:1.58-1.95*jet
 const x=lateral*Math.cos(bank)-up*Math.sin(bank),y=up*Math.cos(bank)+lateral*Math.sin(bank)
 const forward=rocket?1.4:4.36+jet
 return offset(p,p.yaw,x,y*Math.cos(pitch)+forward*Math.sin(pitch),forward*Math.cos(pitch)-y*Math.sin(pitch))
}
// First contact of a moving projectile relative to a moving sphere. Testing
// endpoints alone lets a supersonic pass skip the entire collision volume.
export function sweep(a,b,c,d,r){
 const x=a.x-c.x,y=a.y-c.y,z=a.z-c.z
 const dx=b.x-d.x-x,dy=b.y-d.y-y,dz=b.z-d.z-z
 const gap=x*x+y*y+z*z-r*r
 if(gap<=0)return 0
 const approach=-(x*dx+y*dy+z*dz)
 if(approach<=0)return Infinity
 const disc=approach*approach-(dx*dx+dy*dy+dz*dz)*gap
 if(disc<0)return Infinity
 const t=gap/(approach+Math.sqrt(disc))
 return t<=1?t:Infinity
}
// Test the material at altitude, not just the height of the highest roof:
// beams may pass below a floating island or the harbour viaduct.
export function blocked(p){
 const {x,y,z}=p
 if(y<=SEA)return true
 if(y>1260)return false
 if(inBay(p)&&cityHeight(x,z,0,y)>=y)return true
 const deck=runwayAt(x,z)
 if(deck&&y<=deck.y&&y>=deck.y-26)return true
 let hit=false
 eachIsland(x,z,1,c=>{
    if(hit||Math.abs(x-c.x)>c.rx*1.45||Math.abs(z-c.z)>c.rz*1.45)return
    const dx=x-c.x,dz=z-c.z,h=y-c.y
    if(c.type==='arch'&&Math.abs(dx)<266&&Math.abs(dz)<145){
       const a=archSection(c,dx)
       if(Math.abs(dz-a.center)<a.half&&h>=Math.max(0,a.bottom)&&h<a.top)hit=true
    }
    if(c.type==='hub'&&h>0&&h<[251,290,208,359][c.k]&&Math.hypot(dx,dz)<[23,39,29,34][c.k])hit=true
    const r=radius(c,x,z)
    if(r>1.05)return
    const depth=(surface(c,x,z,Math.min(1,r))-y)/c.depth
    if(depth>=0&&depth<1.17&&r<1.013-.075*ramp(.22,.47,depth)-.55*ramp(.46,.98,depth)-.52*ramp(.98,1.19,depth))hit=true
    if(c.pad&&range(c.pad,p)<c.pad.r&&y<=c.pad.y&&h>0)hit=true
 })
 return hit
}
function clearPath(a,b,field){
 if(Math.min(a.y,b.y)>1260)return true
 const n=Math.ceil(dist(a,b)/7)
 for(let k=1;k<n;k++){
    const p={x:lerp(a.x,b.x,k/n),y:lerp(a.y,b.y,k/n),z:lerp(a.z,b.z,k/n)}
    if(blocked(p)||(field&&solidSite(p)))return false
 }
 return true
}
function stagePoint(base){
 if(inBay(base.p))return {x:BAY.x,y:381,z:1010,yaw:.003}
 const h=hubOf(base.region)
 return {x:h.x-79,y:601,z:h.z-260,yaw:-.074}
}
export class Combat{
 constructor(base,view,emit=()=>{},options={}){
   this.emit=emit
   this.view=view
   this.duel=options.duel??null
   this.field=options.frontier&&!this.duel?new Frontier(options.cleared):null
   const inPlace=!!this.field&&!options.site
   this.flight=inPlace?base:new Flight({stats:base.stats})
   const f=this.flight
   if(!inPlace){
      if(this.duel)f.reset(Math.min(this.duel.index,3))
      else if(this.field)this.field.approach(f,options.site)
      else{f.reset(base.region);Object.assign(f.p,stagePoint(base))}
      f.flash=0;f.target=null
   }
   f.emit=emit
   const p=f.p
   this.enemies=[];this.shots=[];this.effects=[]
   this.wave=0;this.nextId=1;this.time=0;this.waveTime=0;this.intermission=0
   this.phase='ready';this.score=0;this.kills=0;this.fired=0;this.hits=0;this.damageTaken=0;this.remainder=0
   // All playable modes use the invulnerable pilot. Damage-enabled battles
   // are retained to regression-test the original interception simulation.
   this.invincible=options.invincible!==false
   this.deflections=0;this.guard=0
   this.armor=ARMOR;this.shield=SHIELD;this.recover=0;this.hurt=0;this.hit=0
   this.heat=0;this.cool=0;this.gunDelay=0;this.missileDelay=0
   this.ammo=ROUNDS;this.reload=0;this.lock=0;this.side=1
   this.tracking=true;this.manual=0;this.trackable=false;this.onTarget=false
   this.systems=new Arsenal(this)
   this.finisher=null;this.rollCall=6;this.disengaged=false;this.steerRate=0
   if(inPlace){
      this.phase='active';this.select(null)
      view.aimPitch??=p.pitch;lens(p,view)
      return
   }
   if(this.duel)summon(this)
   else if(this.field)this.field.begin(this,options.site,true)
   else this.spawn()
   view.aimPitch=lookAt(p,this.target,lens(p,view))
   if(!p.grounded)p.pitch=view.aimPitch
   this.acquire(0)
   if(this.duel)entrance(this,0)
 }
 get active(){return this.phase==='active'}
 get finished(){return this.phase==='won'||this.phase==='lost'}
 get accuracy(){return this.fired?Math.round(this.hits/this.fired*100):0}
 get grade(){
    if(this.phase!=='won')return '—'
    return this.time<59&&this.armor>=88&&this.damageTaken<=60?'S':this.time<90&&this.armor>=52?'A':this.armor>=32?'B':'C'
 }
 get locked(){return !!this.target&&this.lock>=1&&this.trackable}
 get danger(){
   let warning=0
   for(const e of this.enemies)if(e.aim)warning=Math.max(warning,e.charge)
   return warning
 }
 start(){
    if(this.phase==='arrival'){
       this.arrival=1;entrance(this,1)
       this.phase='active';this.emit('engage')
       this.pathTime=0;this.acquire(0)
    }
    if(this.phase==='ready'){this.phase='active';this.emit('engage')}
 }
 toggleLanding(){
    if(this.finished||this.phase==='invitation')return
    this.start()
    this.systems.blade.reset(this.systems.weapon===3)
    this.systems.boost=0;this.flight.p.dodge=0
    if(this.field)this.field.guide=null
    this.flight.land(null,this.field?combatRoof:null)
    if(this.flight.auto?.type==='land')this.view.aimPitch=0
 }
 acceptFinal(){
    if(this.phase!=='invitation')return
    this.wave++;this.phase='active';this.spawn();this.emit('wave',this.wave)
 }
 select(e){
   this.target=e;this.flyby=false;this.lock=0;this.onTarget=false;this.trackable=false;this.pathTime=0
 }
 cycle(){
   if(!this.enemies.length)return
   this.select(this.enemies[(this.enemies.indexOf(this.target)+1)%this.enemies.length])
   this.tracking=true;this.manual=0;this.disengaged=false;this.view.yaw=this.view.pitch=0
 }
 createEnemy(kind,pos,i){
   const p=this.flight.p,spec=TYPES[kind]
   return {...pos,id:this.nextId++,kind,spec,hp:spec.hp,slot:i,
     sign:i===1?1:-1,angle:bearing(p,pos),radius:range(p,pos),
     vx:0,vy:0,vz:0,yaw:bearing(pos,p),pitch:0,bank:0,flash:0,charge:0,aim:null,
     attack:2.6+i*1.34,burst:0,delay:0,rage:false,replan:0,safe:100,stun:0}
 }
 blocked(p){return blocked(p)||!!this.field&&solidSite(p)}
 sight(a,b){return clearPath(a,b,this.field)}
 aim(d){return axis(this.flight.p,this.view,d)}
 muzzle(side,rocket=false){return mount(this.flight.p,side,rocket)}
 spawn(){
   const p=this.flight.p,form=WAVES[this.wave]
   this.waveTime=0;this.intermission=0
   this.enemies=form.units.map(([kind,right,dy,forward],i)=>{
     const spec=TYPES[kind],pos=offset(p,p.yaw,right,dy,forward)
     pos.y=clamp(Math.max(pos.y,navigateHeight(pos.x,pos.z)+46),110,CEILING-42)
     const e=this.createEnemy(kind,pos,i)
     if(spec.boss)e.skin=REALMS[3]
     e.sign=right>0?1:-1
     if(this.wave)this.effect(e,'arrive',spec.scale,.9)
     return e
   })
   this.select(this.enemies[0])
   this.manual=0
 }
 effect(p,type,size,life,props={}){
   this.effects.push({...point(p),type,size,life,age:0,...props})
 }
 acquire(dt){
   const p=this.flight.p,v=this.view
   const error=e=>{
     const yaw=angle(bearing(p,e)-p.yaw)
     return Math.hypot(yaw,lookAt(p,e,v.height)-v.aimPitch)
   }
   if(!this.tracking||this.manual>0){
     let best=this.target,limit=best?error(best):Infinity
     for(const e of this.enemies){
       const gap=error(e)
       if(gap<limit-.047&&gap<.42){best=e;limit=gap}
     }
     if(best!==this.target)this.select(best)
   }
   const e=this.target
   if(!e)return
   const d=dist(p,e),err=error(e)
   this.pathTime-=dt
   if(this.pathTime<=0){this.clear=this.sight(p,e);this.pathTime=.085}
   this.trackable=!!(this.clear&&!v.back&&d<=LOCK_RANGE&&err<.34&&Math.abs(v.yaw)<.23&&Math.abs(v.pitch)<.23)
   this.onTarget=this.trackable&&err<.073+Math.min(.12,e.spec.radius/d)
   const prev=this.lock
   this.lock=toward(prev,this.trackable?1:0,dt/(this.trackable?LOCK_TIME:.25))
   if(this.lock===1&&prev<1)this.emit('armed')
 }
 steer(dt,u){
    const f=this.flight,p=f.p,v=this.view,e=this.target
    const height=lens(p,v)
    if(!Number.isFinite(v.aimPitch))v.aimPitch=p.pitch
    if(u.looked||u.turn||u.pitch||f.turnaround||v.back)this.manual=1.22
    else this.manual=Math.max(0,this.manual-dt)
    if(f.auto){
       // The landing controller owns movement. A combat reticle must not
       // hold its previous pitch or swivel the feet away from the runway.
       v.aimPitch=p.pitch;this.steerRate=0
    }else if(e&&this.tracking&&!this.manual&&!this.disengaged){
      p.parkYaw=undefined
      // Shortest-turn tracking is rate limited, including after a fly-by.
      const yaw=angle(bearing(p,e)-p.yaw)
      // A fighter needs space for a turn. Extend past the target before
      // coming around or the target can sit inside the turning circle forever.
      if(p.speed>86&&Math.abs(yaw)>1.12&&dist(p,e)<p.speed*.53)this.flyby=true
      if(p.speed<65||Math.abs(yaw)<.36||dist(p,e)>Math.max(195,p.speed*1.24))this.flyby=false
      if(this.flyby){u.aimPitch=v.aimPitch=toward(v.aimPitch,0,dt);f.step(dt,u);return}
      const maxRate=lerp(1.95,2.5,ramp(68,176,p.speed))
      this.steerRate=toward(this.steerRate,clamp(yaw*10,-maxRate,maxRate),dt*17.8)
      p.yaw=angle(p.yaw+Math.sign(yaw)*clamp(Math.sign(yaw)*this.steerRate*dt,0,Math.abs(yaw)))
      const goal=lookAt(p,e,height)
      v.aimPitch=toward(v.aimPitch,goal,dt*Math.min(1.88,Math.abs(goal-v.aimPitch)*10))
    }else this.steerRate=0
    u.aimPitch=v.aimPitch
    f.step(dt,u)
 }
 gun(){
   const p=this.flight.p,v=this.view
   this.side*=-1
   const m=mount(p,this.side)
   let goal=axis(p,v,435)
   if(this.onTarget){
     const e=this.target,t=dist(e,m)/BOLT_SPEED
     goal={x:e.x+e.vx*t,y:e.y+e.vy*t,z:e.z+e.vz*t}
   }
   this.shots.push({...m,v:velocity(m,goal,BOLT_SPEED),type:'bolt',age:0,life:1.02,damage:7})
   this.effect(m,'flash',1,.081,{side:this.side})
   this.gunDelay+=.074
   this.heat=clamp(this.heat+.018)
   this.fired++
   if(this.heat===1){this.cool=OVERHEAT;this.emit('overheat')}
   this.emit('cannon',this.side)
 }
 missile(){
   // A single pair follows the sight. If the reticle is empty the pair
   // converges once, then flies straight, never turning toward a stale lock.
   const p=this.flight.p,enemy=this.onTarget||this.locked?this.target:null
   const aimPoint=enemy?null:this.aim(260),pitch=this.view.aimPitch??p.pitch
   const sin=Math.sin(pitch),cos=Math.cos(pitch)
   for(const s of [-1,1]){
      const m=mount(p,s,true)
      const launch=offset(p,p.yaw,s*27,19*cos+48*sin,48*cos-19*sin)
      const v=velocity(m,launch,146)
      this.shots.push({...m,v,type:'rocket',enemy,aimPoint,age:0,life:3.25,damage:49,trail:[point(m)],trace:0})
      this.fired++
   }
   this.ammo--;this.missileDelay=.78
   this.emit('missile')
 }
 weapons(dt,u){
    this.gunDelay=Math.max(-dt,this.gunDelay-dt)
    this.missileDelay=Math.max(0,this.missileDelay-dt)
    if(this.ammo<ROUNDS){
      this.reload+=dt
      if(this.reload>=RELOAD){this.reload=0;this.ammo++}
    }
    if(this.cool>0){
      this.cool=Math.max(0,this.cool-dt);this.heat=this.cool/OVERHEAT
    }else if(this.systems.primary(dt,u)){
      if(this.heat>=1&&!this.cool){this.heat=1;this.cool=OVERHEAT;this.emit('overheat')}
    }else if(this.gunDelay<=0)this.heat=Math.max(0,this.heat-.52*dt)
    if(u.alt&&!this.view.back&&!this.systems.blade.swing)this.systems.secondary()
 }
 updateEnemy(e,dt,p){
    const t=this.waveTime,s=e.spec,phase=t*(e.kind===0?1.14:.77)+e.id*2.4
    const d=dist(p,e)
    e.prev=point(e);e.flash=Math.max(0,e.flash-dt*6)
    if(!this.field&&d>1100){
      // Fast jets can outrun a flight. Re-form ahead with a new tell, keeping
      // damage and IDs. No shot can be fired during the arrival effect.
      Object.assign(e,offset(p,p.yaw,(e.slot-1)*110,10,430+e.slot*56))
      e.y=clamp(Math.max(e.y,navigateHeight(e.x,e.z)+60),120,CEILING-40)
      e.prev=point(e);e.vx=e.vy=e.vz=e.burst=0;e.aim=null;e.attack=2.6+e.slot*.6;e.angle=bearing(p,e)
      this.effect(e,'arrive',s.scale,.92)
      if(e===this.target)this.select(e)
    }
    if(e.stun>0){
       e.stun-=dt
       if(e.plain)shieldContact(this,e,p)
       return
    }
    if(e.realm)e.motion+=dt
    if(e.plain){moveGround(this,e,dt,p);shieldContact(this,e,p)}
    else if(!e.fixed)this.maneuver(e,dt,p,d,phase)
    const city=this.field?.current?.type==='city'?this.field.current:null
    const relay=city&&((e.volleyCount+e.slot)%2===0||e.slot===2)
    const target=relay?city:p
    e.yaw=bearing(e,target);e.pitch=clamp(Math.atan2(target.y-e.y,range(target,e)),-.74,.74)
    e.bank=clamp(-(e.vx*Math.cos(e.yaw)+e.vz*Math.sin(e.yaw))*.005,-.56,.56)
    e.attack-=dt
    if(e.attack<=s.wind&&!e.aim&&!e.burst){
       if(dist(e,target)>750||!this.sight(e,target)){e.attack=s.wind+.17;return}
       e.relay=!!relay;e.aim=relay?point(city):intercept(e,p);this.emit('warn')
    }
    if(e.aim){
      e.charge=clamp(1-e.attack/s.wind)
      if(e.attack>.45&&!e.relay)e.aim=intercept(e,p)
      if(e.attack<=0){
        e.volley=e.aim;e.aim=null;e.charge=0
        e.burst=s.salvo+(e.rage?2:0);e.delay=0
        if(e.realm)beginVolley(this,e)
        e.attack=s.period*(e.rage?.76:1)
        if(this.field)e.volleyCount++
      }
    }
    if(e.burst&&(e.delay-=dt)<=0){
      if(e.realm){fireVolley(this,e);return}
      const side=e.burst%2?1:-1
      const m=offset(e,e.yaw,side*4.33*s.scale,0,6.4*s.scale)
      const speed=projectileSpeed(dist(e,e.volley))
      const goal=e.rage&&e.burst<=2?offset(e.volley,e.yaw,side*18,0,0):e.volley
      this.shots.push({...m,v:velocity(m,goal,speed),age:0,type:'hostile',life:3.2,damage:s.damage,relay:e.relay})
      e.delay=.151;e.burst--
      this.emit('enemyGun')
    }
 }
 maneuver(e,dt,p,d,phase){
    const s=e.spec
    const agile=e.realm?.id==='lava'?.42:e.realm?.id==='night'?1.3:e.kind===0?1:e.rage?.96:.63
    e.angle+=dt*e.sign*agile*(.148+.21*Math.sin(phase*.69))*(e.aim?.31:1)
    if(e.flanker&&!e.aim&&!e.burst){
       const rear=p.yaw+PI+Math.sin(this.time*.73+e.tactic)*.93
       e.angle+=clamp(angle(rear-e.angle),-dt*.64,dt*.64)
    }
    const radius=e.radius+Math.sin(phase)*34+(e.kind===1?32:0)
    const goal=offset(p,e.angle,0,Math.sin(phase*.7)*21+e.slot*11-8,radius)
    if(e.realm)formation(e,p,goal,phase)
    if(this.field){
       e.evadeWait-=dt;e.evasion=Math.max(0,e.evasion-dt)
       if(e.kind===0&&e.evadeWait<=0&&!e.aim&&!e.burst){
          const incoming=this.shots.find(s=>s.type==='rocket'&&s.enemy===e&&dist(s,e)<121)
          if(incoming){
             e.evasion=.43;e.evadeWait=6.9;e.sign*=-1
             incoming.blind=.29
             this.effect(e,'flare',1,.5,{yaw:e.yaw})
          }
       }
       if(e.evasion>0){
          goal.x+=Math.cos(e.yaw)*136*e.sign;goal.z+=Math.sin(e.yaw)*136*e.sign;goal.y+=63
       }
       if(!e.flanker&&this.field.current?.type==='city'&&e.slot===2){
          goal.x=lerp(goal.x,this.field.current.x,.56);goal.z=lerp(goal.z,this.field.current.z,.56)
       }
    }
    e.replan-=dt
    if(e.replan<=0){
      const safePad=e.realm?.id==='sea'?10:s.boss&&this.duel?18:39
      e.safe=Math.max(navigateHeight(goal.x,goal.z),navigateHeight(e.x+e.vx*.38,e.z+e.vz*.38))+safePad*s.scale
      e.replan=.14
    }
    goal.y=clamp(Math.max(goal.y,e.safe),e.realm?.id==='sea'?SEA+10*s.scale:95,CEILING-28)
    for(const other of this.enemies)if(other!==e){
       const r=dist(other,e)
       if(r<58){
         const k=(58-r)/Math.max(r,1)
         goal.x+=(e.x-other.x)*k;goal.z+=(e.z-other.z)*k;goal.y+=(e.y-other.y)*k
       }
    }
    const maxSpeed=this.field?clamp(123+p.speed*.61,123,245):Math.min(286,Math.max(122,p.speed*.52))
    const swift=e.realm?.id==='night'||e.realm?.id==='ice'&&e.dive>.36
    const vmax=swift?Math.min(maxSpeed,115+(e.rage?48:0)):e.evasion>0?171:clamp((d-268)*1.21,42+agile*40,maxSpeed)
    const v=velocity(e,goal,Math.min(vmax,dist(e,goal)*1.53))
    for(const axis of ['x','y','z']){
       const key='v'+axis
       e[key]=toward(e[key],v[axis],dt*(e.evasion>0?845:swift?447:191))
       e[axis]+=e[key]*dt
    }
    e.y=Math.max(e.y,groundAt(e.x,e.z)+(e.realm?.id==='sea'?7:19)*s.scale)
    if(this.field&&solidSite(e)){
       Object.assign(e,e.prev);e.vx=e.vz=0;e.vy=39
       e.safe=e.y+98;e.replan=.6
    }
 }
 impact(e,shot){
   this.hits++;this.hit=.15
   const damage=Math.min(e.hp,shot.damage)
   e.hp-=damage;e.flash=1
   const recent=this.effects.find(x=>x.type==='damage'&&x.id===e.id&&x.age<.18)
   if(recent){recent.amount+=damage;recent.age=Math.min(.12,recent.age);Object.assign(recent,point(e))}
   else this.effect(e,'damage',e.spec.scale,.67,{amount:damage,id:e.id,heavy:damage>=48})
   const threshold=e.spec.hp*.43
   if(e.hp<=threshold&&e.hp+damage>threshold&&e.hp>0){
       e.broken=true;this.effect(e,'break',e.spec.scale,1.16,{seed:e.id+20,color:e.realm?.ink})
       this.emit('break')
   }
   this.effect(shot,'spark',shot.type==='rocket'?2.7:1,.32)
   if(shot.type==='rocket')this.emit('strike')
   if(e.spec.boss&&e.hp<=e.spec.hp*.5&&!e.rage){
      e.rage=true;this.effect(e,'surge',e.spec.scale,1.1,{color:e.realm?.ink});this.emit('rage')
   }
   if(e.hp>0)return
   this.score+=e.spec.value;this.kills++
   if(this.field)this.flight.stats.fieldKills++
   if(e.spec.boss){
      if(this.duel)this.clearTime=this.time
      this.finisher={...point(e),name:e.spec.name,scale:e.spec.scale,age:0,life:.58,victim:e}
   }
   this.effect(e,'blast',e.spec.scale,1.34,{value:e.spec.value,seed:e.id,color:e.realm?.ink})
   this.emit('destroy',e.kind)
   this.enemies.splice(this.enemies.indexOf(e),1)
   if(e===this.target){
      let next=null,best=Infinity
      for(const other of this.enemies){
        const err=Math.abs(angle(bearing(this.flight.p,other)-this.flight.p.yaw))
        if(err<best){next=other;best=err}
      }
      this.select(next)
   }
   if(!this.enemies.length){
     this.intermission=this.field?1.44:this.duel||this.wave===WAVES.length-1?1.35:3.12
     this.recover=0
   }
 }
 damage(amount,contact=this.flight.p){
   if(this.invincible){
      this.deflections++
      if(this.guard<.12)this.emit('deflect')
      this.guard=.26
      this.effect(contact,'deflect',1,.26)
      return
   }
   const through=Math.max(0,amount-this.shield)
   this.shield=Math.max(0,this.shield-amount);this.armor=Math.max(0,this.armor-through)
   this.recover=3.35;this.hurt=.59;this.damageTaken+=amount
   this.emit(through?'armorHit':'shieldHit')
   if(this.armor<=0)this.finish(false)
 }
 moveShots(dt,start,p){
    for(let i=this.shots.length-1;i>=0;i--){
      const shot=this.shots[i],a=point(shot)
      shot.age+=dt
      if(shot.seek&&shot.age<shot.seek)curveTorpedo(shot,p,dt)
      if(shot.type==='rocket'){
        // Unguided pairs converge on the original reticle. Stop steering well
        // before they pass the convergence point, so they fly straight on.
        const target=shot.enemy?.hp>0?shot.enemy:shot.age<.75&&shot.aimPoint
        if(shot.blind>0)shot.blind-=dt
        else if(target){
          const goal=velocity(shot,target,lerp(146,478,ramp(.04,.52,shot.age)))
          const k=1-Math.exp(-dt*(shot.age<.12?3:17))
          for(const axis of ['x','y','z'])shot.v[axis]=lerp(shot.v[axis],goal[axis],k)
        }
        if((shot.trace-=dt)<=0){
          shot.trace+=.021;shot.trail.push(a)
          if(shot.trail.length>17)shot.trail.shift()
        }
      }
      for(const axis of ['x','y','z'])shot[axis]+=shot.v[axis]*dt
      let remove=shot.age>=shot.life
      const relay=shot.relay&&this.field?.current
      if(shot.type==='plasma'){
        // Detonate on the near side of cover, on contact or at the fuse.
        // Use the same swept hit volume as the main cannon at close range.
        let t=this.blocked(shot)?0:remove?clamp(1-(shot.age-shot.life)/dt):Infinity
        for(const e of this.enemies)t=Math.min(t,sweep(a,shot,e.prev,e,e.spec.radius+1))
        if(t!==Infinity){
          this.systems.detonate({x:lerp(a.x,shot.x,t),y:lerp(a.y,shot.y,t),z:lerp(a.z,shot.z,t)})
          remove=true
        }
      }else if(relay&&sweep(a,shot,relay,relay,23)<Infinity){
        this.field.objectiveHit(this,shot.damage*.49);remove=true
      }else if(this.blocked(shot)){
        this.effect(shot,'spark',.76,.23);remove=true
      }else if(shot.type==='hostile'){
        if(this.intermission)remove=true
        else if(sweep(a,shot,start,p,this.invincible?8.5:6.2)<Infinity){
           remove=true;this.damage(shot.damage,shot)
        }
      }else{
        let closest=Infinity,enemy=null
        for(const e of this.enemies){
           const t=sweep(a,shot,e.prev,e,e.spec.radius)
           if(t<closest){closest=t;enemy=e}
        }
        if(enemy){remove=true;this.impact(enemy,shot)}
      }
      if(remove)this.shots.splice(i,1)
      if(this.finished)return
    }
 }
 finish(won){
   if(this.finished)return
   this.phase=won?'won':'lost'
   // Stop the time trial on the killing blow. The slow-motion outro and
   // any inputs during it must not change the recorded result.
   if(this.duel&&this.clearTime!=null)this.time=this.clearTime
   if(won)this.score+=Math.round(this.armor*5+this.accuracy*4+Math.max(0,110-this.time)*9)
   const stats=this.flight.stats
   if(this.duel){
      if(won){
         const k=bestKey(this.duel)
         this.personalBest=!stats[k]||this.time<stats[k]
         if(this.personalBest)stats[k]=this.time
         stats.bossMask|=1<<this.duel.index;stats.duelWins++
      }
   }
   else if(this.field)stats.battles++
   else{stats.sorties++;stats.downs+=this.kills}
   if(won&&!this.duel&&!this.field){stats.victories++;stats.combatBest=Math.max(stats.combatBest,this.score)}
   this.emit(won?'victory':'defeat')
 }
 update(dt,input){
   const p=this.flight.p
   if(this.phase==='invitation'||this.finished)return
   if(this.phase==='arrival'){
      this.arrival=clamp(this.arrival+dt/ENTRANCE)
      entrance(this,this.arrival)
      if(this.arrival<1&&!input.launch&&!input.fire&&!input.melee?.length&&!input.alt&&!input.slash)return
      this.start()
   }
   if(!this.finished)this.systems.blade.read(input,this.systems.weapon===3)
   // An intentional mouse turn owns the heading until G or Tab. This also
   // applies while waiting for launch, and survives the next wave.
   if(input.mouseLook){
      this.tracking=false;this.steerRate=0;this.flyby=false
   }
   if(this.phase==='ready'){
      if(input.fire||input.alt||this.systems.blade.queue.length||input.dodge||input.launch||input.thrust||input.strafe||input.climb||input.boost||input.brake||input.turn||input.pitch)this.start()
      else{
         if(input.looked)this.manual=1.22
         const v=this.view
         const height=lens(p,v)
         if(this.tracking&&!this.manual&&this.target){
           p.yaw=bearing(p,this.target)
           v.aimPitch=lookAt(p,this.target,height)
           if(!p.grounded)p.pitch=v.aimPitch
         }
        this.systems.blade.idle(this.systems.weapon===3)
        this.acquire(0);return
      }
   }
   if(!this.active||dt<0)return
   // Fixed ticks keep a beam's trajectory and the enemy's prediction
   // identical across display refresh rates. One bolt travels at most 4.34 m.
   const step=1/180,u={...input}
   this.remainder+=dt*(this.finisher?.26:1)
   const n=Math.floor((this.remainder+1e-10)/step)
   this.remainder-=n*step
   this.buffer??={}
   for(const k of ['alt','fire','dodge','climb','brake']){
      if(!u[k]&&this.buffer[k])u[k]=this.buffer[k]
      this.buffer[k]=!n&&u[k]
   }
   for(let i=0;i<n&&this.active;i++){
     const start=point(p)
     this.time+=step;this.waveTime+=step
     this.hurt=Math.max(0,this.hurt-step);this.hit=Math.max(0,this.hit-step)
     this.recover=Math.max(0,this.recover-step);this.guard=Math.max(0,this.guard-step)
     if(!this.recover)this.shield=Math.min(SHIELD,this.shield+step*(this.intermission?22:12))
     for(let j=this.effects.length-1;j>=0;j--){
       const fx=this.effects[j]
       if((fx.age+=step)>fx.life)this.effects.splice(j,1)
     }
     if(this.finisher&&(this.finisher.age+=step)>=this.finisher.life)this.finisher=null
     if(this.duel&&this.intermission){
        if((this.intermission-=step)<=0){this.finish(true);break}
        this.moveShots(step,start,p)
        continue
     }
     this.field?.step(this,step,u)
     this.systems.step(step,u)
     this.steer(step,u)
     if(this.field)collideSites(this.flight)
     if(this.intermission&&(this.intermission-=step)<=0){
       if(this.field){this.field.leave(this,true);return}
       else if(this.wave===WAVES.length-1){this.finish(true);break}
       else if(this.wave===WAVES.length-2){
          this.phase='invitation';this.shots.length=0
          this.emit('finalWave');return
       }
       else{this.wave++;this.spawn();this.emit('wave',this.wave)}
     }
     for(const e of this.enemies)this.updateEnemy(e,step,p)
     this.acquire(step)
     this.weapons(step,u)
     u.slash=u.dodge=false
     this.moveShots(step,start,p)
   }
 }
}
