import {clamp,damp,toward,ramp,lerp,smooth,wrap,PI,TAU,range,dist,angle,bearing,timer} from './math.js'
import {REGIONS,groundAt,eachIsland,radius,surface,zoneAt,course,spawnAt,padFor,nearestPad,PLAINS,plainLanding,archSection,runwayAt} from './world.js'
import {legState,deployAt,setDown,onFoot,WALK,speedOf} from './locomotion.js'
import {FOOT} from './rig.js'
import {BAY,SEA,inBay,bayArrival,bayPads,cityHeight,avoidFacades,bayApproach,bayHandoff,underSpan} from './bay.js'
export {FOOT}
export const FLOOR=SEA+12,CEILING=2580,TOP_SPEED=238,CRUISE=148
export const MACH=340,JET_MAX=480,JET_CRUISE=272,CHANGE_TIME=1.38
export const IDLE={thrust:0,strafe:0,turn:0,pitch:0,climb:0,boost:false,brake:false}
// Time includes missed gates. Medal limits vary with the amount of climbing
// and the tightness of the turns in each course.
export const LIMITS=[[27,35,46],[29,38,49],[30,39,50],[28,36,47]]
export function rank(k,seconds){
 const t=Math.round(seconds*100)
 return 'SABC'[LIMITS[k].filter(limit=>t>100*limit).length]
}
export function arrival(k,from){
 const a=padFor(k,from)
 return {x:a.x-38,y:a.y+150,z:a.z+132,k,name:REGIONS[k].site,site:true}
}
export function freshStats(){return {km:0,fast:0,ports:0,landings:0,arches:0,skims:0,races:0,tours:0,sorties:0,downs:0,victories:0,combatBest:0,battles:0,sectors:0,fieldScore:0,fieldKills:0,
  bossMask:0,duelWins:0,duelBest0:0,duelBest1:0,duelBest2:0,duelBest3:0,duelBest4:0,
  best:[0,0,0,0],traces:[null,null,null,null]}}
export function startState(k=0,from=null){
 return {...spawnAt(k,from),speed:0,throttle:0,yaw:0,pitch:0,bank:0,roll:0,turn:0,vertical:0,boost:0,
   ...legState(),jet:0,jetTarget:false,shock:0,supersonic:false}
}
export function navigateHeight(x,z){
 let h=groundAt(x,z)
 eachIsland(x,z,1,c=>{
   if(Math.abs(x-c.x)<c.rx*1.64&&Math.abs(z-c.z)<c.rz*1.64){
     const r=radius(c,x,z)
     if(r<1.26)h=Math.max(h,c.y+14,surface(c,x,z,Math.min(r,1))+9)
   }
   if(c.type==='arch'&&Math.abs(x-c.x)<303&&Math.abs(z-c.z)<148)h=Math.max(h,c.y+488)
   if(c.type!=='hub')return
   let r=Math.hypot(x-c.x,z-c.z)
   if(r<113)h=Math.max(h,c.y+[390,325,325,421][c.k])
   if(r<184&&Math.abs(z-c.z)<65)h=Math.max(h,c.y+274)
   if(r<171&&r>115){
     for(let j=0;j<8;j++){
       if(j===3)continue
       const a=PI*j/4
       if(Math.hypot(x-c.x-Math.cos(a)*139,z-c.z-Math.sin(a)*139)<20)h=Math.max(h,c.y+85)
     }
   }
 })
 return h
}
function pathAltitude(p,target,remaining,roof){
 let result=target.y,step=Math.min(600,remaining)
 const dx=(target.x-p.x)/(remaining+.0001),dz=(target.z-p.z)/(remaining+.0001)
 for(let s=0;s<=step;s+=31){
   const x=p.x+dx*s,z=p.z+dz*s
   let h=navigateHeight(x,z)
   if(roof)h=Math.max(h,roof(x,z))
   if(s>40)for(const w of [-37,37])h=Math.max(h,navigateHeight(p.x+dx*s+w*dz,p.z+dz*s-w*dx))
    const slope=Math.max(0,s-78)*.48
    result=Math.max(result,h+72-slope)
 }
 return Math.min(CEILING-1,Math.max(result,bayApproach(p,target,remaining)))
}
// An ordinary altitude planner assumes that the air above the pilot is free.
// Detect overhead rock on handoff and leave the tunnel before trying to climb.
function escapeRoute(p,goal){
 if(inBay(p))return bayHandoff(p,goal)
 let exit=null
 eachIsland(p.x,p.z,1,c=>{
   let dx=p.x-c.x,dz=p.z-c.z
   if(c.type!=='arch'||Math.abs(dx)>266||Math.abs(dz)>151)return
   const a=archSection(c,dx)
   // An imported or manually placed pilot may start *inside* solid rock.
   // Project to the nearest free face before taking over the controls. Leave
   // all legitimate approaches, including the passage below the roof, alone.
   const side=dz-a.center,height=p.y-c.y
   if(Math.abs(side)<a.half&&height>Math.max(0,a.bottom)&&height<a.top){
      const horiz=a.half-Math.abs(side),above=a.top-height
      if(horiz<above){
         p.z=c.z+a.center+(side<0?-1:1)*(a.half+14)
      }else p.y=c.y+a.top+FOOT+3
      p.speed=0;p.throttle=0;p.vertical=0;p.pitch=0;p.boost=0
      return
   }
   if(Math.abs(dx)>163)return
   if(Math.abs(dz-a.center)>a.half+19||p.y>c.y+a.bottom+4||p.y<c.y-2)return
   const dir=Math.abs(dz)>96?Math.sign(dz):goal.z<c.z?-1:1
   exit={x:c.x,y:c.y+154,z:c.z+dir*176,c,dir}
 })
 return exit
}
export class Flight{
 constructor({stats=freshStats(),emit=()=>{}}={}){
   this.stats=stats;this.emit=emit
   this.time=0;this.odometer=0;this.region=0
   this.mode='free';this.visits=0;this.race=null;this.assist=true
   this.reset(0)
 }
 reset(k=this.region,keepMode=false,from=null){
   this.p=startState(k,from)
   this.region=k;this.turnaround=null;this.roll=null;this.skid=0
   this.hop=0;this.edgeDash=false;this.contact=0;this.auto=null;this.target=arrival(k,this.p)
   this.skim=0;this.skimGap=0;this.skimAward=0;this.sweep=0
   this.flash=.65;this.approachTimer=0;this.archAt=-20
   if(!keepMode){this.mode='free';this.race=null}
   this.emit('warp',k)
 }
 note(text){this.emit('note',text)}
 warp(k){
   this.reset(k)
   this.note(REGIONS[k].name+'  /  '+REGIONS[k].site)
 }
 deploy(k=this.region){
   this.reset(k)
   deployAt(this.p,k)
 }
 deployPlain(index){
   const c=PLAINS[index]
   this.reset(c.k)
   deployAt(this.p,c.k,c.pad)
   this.target=null
 }
 deployBay(padKey){
   this.reset(BAY.k)
   deployAt(this.p,BAY.k,bayPads.find(pad=>pad.key===padKey)||bayPads[0])
   this.target=bayArrival()
 }
 cancelMode(){
   if(this.mode==='tour')this.note('远航已结束')
   else if(this.race)this.note('已退出竞速')
   this.mode='free';this.race=null;this.auto=null
   this.target=inBay(this.p)?bayArrival():arrival(this.region,this.p)
 }
 startRace(k=this.region){
   this.reset(k)
   const gates=course(k)
   this.race={k,gates,index:0,elapsed:0,penalty:0,missed:0,trace:[],nextSample:0,best:this.stats.best[k]||0,splits:[],perfect:0}
   this.mode='race';this.target=gates[0]
   this.p.throttle=103
   this.emit('startRace',this.race)
 }
 rewindGate(){
    const r=this.race
    if(!r)return
    const before=r.gates[r.index-1]||spawnAt(r.k)
    const to=this.target
    const p=this.p
    Object.assign(p,before===to?spawnAt(r.k):{x:before.x,y:before.y,z:before.z})
    p.yaw=bearing(p,to);p.pitch=Math.atan2(to.y-p.y,range(p,to));p.speed=83;p.throttle=103;p.bank=0;p.turn=0;p.vertical=0
    p.sideSpeed=p.reverse=0
    this.roll=this.turnaround=null;p.roll=0;this.skid=0;p.boost=0;p.shock=0;p.supersonic=false
    this.flash=.62;r.penalty+=3;r.missed++
    this.emit('warp',r.k);this.emit('miss',r.index)
 }
 startTour(){
    if(this.race)this.cancelMode()
    this.mode='tour';this.visits=0;this.nextTour=this.region
    this.target=arrival(this.region,this.p)
    this.cruise(true);this.emit('startTour')
 }
 setTarget(t,fly=false){
    if(this.mode!=='free')this.cancelMode()
    this.target=t;this.auto=null
    if(fly)this.cruise(true)
    else this.note('已标记  ·  '+t.name)
 }
 cruise(force=false){
    if(this.race){this.note('竞速期间请手动操控');return}
    if(this.auto&&!force){this.auto=null;this.p.throttle=this.p.speed*.68;this.note('已接管飞行');return}
    if(!this.target){
      const local=inBay(this.p)?bayArrival():arrival(this.region,this.p)
      this.target=dist(this.p,local)>245?local:arrival((this.region+1)%4,this.p)
    }
    if(this.p.grounded||this.p.jumping)this.takeoff()
    this.unfold()
    this.auto={type:'cruise',goal:this.target,exit:escapeRoute(this.p,this.target)}
    this.roll=null;this.turnaround=null
    this.note('自动领航  ·  '+this.target.name)
 }
 land(destination=null,roof=null){
    if(this.race){this.note('退出竞速后可着陆');return}
    if(this.p.grounded||this.p.jumping){this.takeoff();return}
    if(this.auto?.type==='land'){this.auto=null;this.p.throttle=0;this.note('取消着陆');return}
    const pad=destination??plainLanding(this.p)??nearestPad(this.p,3,roof)??nearestPad(this.p,7,roof)
    if(!pad){this.note('附近没有可用泊台');return}
    this.hop=0
    this.unfold()
    this.auto={type:'land',goal:pad,roof,exit:escapeRoute(this.p,pad)}
    this.turnaround=null;this.roll=null
    this.emit('landing',pad)
 }
 takeoff(edge=false){
   const p=this.p
   if(!p.grounded&&!p.jumping)return
   const moving=p.walk>2
   this.edgeDash=edge&&p.dash>.15
   if(this.edgeDash)p.boost=p.dash
   p.dashHeld=false
   p.grounded=false;p.jumping=false;p.parkYaw=undefined;p.ignition=1;p.impact=0
   p.reverse=Math.max(0,-p.walk)
   p.throttle=moving?Math.max(70,p.walk):0;p.speed=Math.max(0,p.walk);p.walk=0
   p.vertical=Math.max(8,p.vertical);p.platform=null
   this.auto=null;this.hop=edge?.89:1.42
   this.emit('takeoff',edge)
 }
 unfold(){
   if(this.p.jetTarget){
     this.p.jetTarget=false
     this.p.throttle=Math.min(this.p.throttle,CRUISE)
     this.emit('unfold')
   }
 }
 transform(){
   const p=this.p
   if(p.jetTarget){this.unfold();return}
   if(p.grounded||p.jumping)this.takeoff()
   this.auto=null;p.jetTarget=true
   p.throttle=Math.max(p.throttle,118)
   this.emit('fold')
 }
 maneuver(type,dir=1){
   if(this.p.grounded||this.p.jumping||this.roll||this.turnaround)return
   this.auto=null
   if(type==='flip'){
      this.turnaround={time:0,yaw:this.p.yaw,dir}
      this.roll={time:0,duration:1.09,dir}
   }else this.roll={time:0,duration:.775,dir}
   this.emit('maneuver',type)
 }
 get goal(){return this.auto?.goal||this.target}
 get status(){
    let p=this.p
    if(p.jumping)return '跳跃'
    if(p.grounded){
       if(p.speed<.1)return '已着陆'
       if(p.dashHeld&&p.dash>.04)return '喷气前冲'
       if(p.speed>WALK+.1)return '减速'
       if(Math.abs(p.sideSpeed)>Math.abs(p.walk))return p.sideSpeed<0?'左移':'右移'
       return p.walk<0?'后退':'行走'
    }
    if(this.auto?.exit)return this.auto.exit.bridge?'驶离桥下':'出洞'
    if(this.auto)return this.auto.type==='land'?'进场着陆':'自动领航'
    if(this.hop>0)return '起飞'
    if(p.jet>0&&p.jet<1)return p.jetTarget?'变形中':'展开中'
    if(this.turnaround)return '反转'
    if(this.roll)return '横滚'
    if(p.speed>=MACH)return '超音速'
    if(p.jetTarget)return p.boost>.29?'战机加力':'战机巡航'
    if(p.boost>.29)return '加力'
    if(this.skim>50)return '掠地'
    if(p.speed<2&&p.reverse>1)return '后退'
    if(p.speed<2&&Math.abs(p.sideSpeed)>1)return p.sideSpeed<0?'左移':'右移'
    if(p.speed<2)return Math.abs(p.vertical)>4?(p.vertical>0?'爬升':'下降'):'悬停'
    if(p.throttle<p.speed-32)return '减速'
    return '巡飞'
 }
 update(dt,input=IDLE){
   if(dt<=0)return
   // Keep each integration step below three metres, including afterburner.
   const n=Math.ceil(dt*(this.p.speed>264?180:90)), h=dt/n
   for(let i=0;i<n;i++)this.step(h,input)
 }
 step(dt,u){
   let p=this.p
   this.time+=dt
   this.flash=damp(this.flash,0,5.8,dt)
   this.sweep=damp(this.sweep,0,3.4,dt)
   this.contact=Math.max(0,this.contact-dt)
   p.impact=Math.max(0,p.impact-dt*2.15)
   p.stepPulse=Math.max(0,p.stepPulse-dt*4.25)
   p.ignition=Math.max(0,p.ignition-dt*.85)
   p.shock=Math.max(0,p.shock-dt*.85)
   const walking=onFoot(this,dt,u)
   // E is shared. A ground jump stays a jump across lift-off until
   // the pilot releases the key and presses it again to brake in flight.
   p.jumpHeld=u.brake&&(walking||p.jumpHeld)
   if(walking)return
   if(p.dash>0)p.dash=p.dash<.001?0:damp(p.dash,0,11,dt)
   const brake=u.brake&&!p.jumpHeld
   p.gait=damp(p.gait,0,8,dt)
   if(brake&&p.jetTarget)this.unfold()
   const prior=p.jet
   if(!p.jetTarget||this.hop<.96)p.jet=toward(p.jet,p.jetTarget?1:0,dt/CHANGE_TIME)
   if(prior!==p.jet&&(p.jet===1||p.jet===0)){
      this.emit('lock',p.jet)
   }
   const aero=ramp(.25,1,p.jet)
   const strafe=u.strafe||0
   if(this.auto&&(u.thrust||strafe||u.looked||Math.abs(u.turn)>.09||Math.abs(u.pitch)>.09||u.climb||u.boost||brake)){
      this.auto=null;p.throttle=clamp(p.speed,0,CRUISE);this.note('手动接管')
   }
   const prev={x:p.x,y:p.y,z:p.z}
   const aiming=Number.isFinite(u.aimPitch)
   let turn=u.turn,pitch=aiming?u.aimPitch:u.pitch*1.12,vertical=u.climb*86
   let boost=u.boost&&!brake&&!(u.thrust<0&&!p.jetTarget),stop=brake
   let spin=0,extra=0,snap=false
   this.hop=u.climb<0?0:Math.max(0,this.hop-dt)
   if(this.hop>0){
     vertical=Math.max(40+this.hop*22,vertical)
     if(!this.edgeDash)boost=false
   }
   if(this.auto){
     const a=this.auto
     if(a.exit&&(p.z-a.exit.c.z)*a.exit.dir>(a.exit.bridge?31:149)){a.exit=null;a.replan=0}
     const g=a.exit||a.goal,d=range(p,g),landing=!a.exit&&a.type==='land'
     const delta=angle(bearing(p,g)-p.yaw)
     turn=d<1.4?0:clamp(delta*3.6,-1,1)
     if(d<105)p.yaw+=clamp(delta,-2.7*dt,2.7*dt)*ramp(1,28,d)
     let top=landing?g.y+FOOT:g.y
     // Replan at 10 Hz and reserve climb time when crossing a ridge.
     if(a.exit){
       a.safe=g.y
       p.speed=Math.min(p.speed,84*(1-ramp(.44,1.72,Math.abs(delta))))
     }else if(!a.replan||a.replan<this.time){
       a.replan=this.time+.095
       a.safe=pathAltitude(p,{...g,y:top},d,a.roof)
     }
     let want=lerp(top,a.safe,ramp(14,landing?92:139,d))
     if(landing&&p.jet>0)want=Math.max(want,top+9*ramp(0,.67,p.jet))
     const deltaY=want-p.y
     vertical=clamp(deltaY*(landing&&d<14?1.49:1.86),-85,113)
     pitch=clamp(vertical*.003,-.19,.29)*ramp(12,104,d)
     const aimed=1-ramp(.17,1.57,Math.abs(delta))
     let cap=a.exit?87:landing?123:this.mode==='tour'?213:176
     if(deltaY>45)cap*=clamp(1.12-deltaY*.005,.18,1)
     // A quick course change can start below a cliff with residual boost.
     // Arrest forward travel before the climb, then turn to the approach.
     if(deltaY>150||Math.abs(delta)>1.25) p.speed=toward(p.speed,0,dt*194)
     if(deltaY>285&&d>90)p.speed=Math.min(p.speed,34)
     p.throttle=Math.min(cap,d*(d>72?1.12:1.35))*aimed
     if(inBay(p)&&d>60&&deltaY>54&&p.y<617){p.throttle=0;p.speed=0}
     if(d<116)p.speed=Math.min(p.speed,Math.min(123,d*1.55)*aimed)
     if(d<14){
       snap=true
       p.x=damp(p.x,g.x,2.34,dt);p.z=damp(p.z,g.z,2.34,dt)
       p.speed=0;p.throttle=0
     }
     if(!a.exit&&d<1.25&&Math.abs(top-p.y)<.82&&(!landing||p.jet===0)){
       p.x=g.x;p.z=g.z;p.y=top;p.throttle=0;p.speed=0;p.vertical=0
       this.auto=null
       if(landing){
         setDown(p,g);this.stats.landings++
         p.parkYaw=g.port?-PI*.76:p.yaw
         if(g.port){
           this.stats.ports|=1<<g.k
           if(this.mode==='free'&&this.target?.site&&this.target.k===g.k)this.target=null
         }
         this.emit('landed',g);return
       }
       this.arrive(g)
       return
     }
   }else{
     if(u.thrust>0 && p.throttle<49)p.throttle=49
     const limit=lerp(CRUISE,JET_CRUISE,aero)
     p.throttle=clamp(p.throttle+u.thrust*(79+52*aero)*dt,0,limit)
     if(p.jetTarget&&u.thrust>=0)p.throttle=Math.max(p.throttle,lerp(118,215,aero))
     if(stop)p.throttle=0
     const r=this.race
     if(r && this.assist&&!strafe&&!aiming){
       const d=range(p,this.target),dy=this.target.y-p.y
       // A gentle centering force near a gate. Steering always has priority.
       if(d>12&&d<437){
          const t=ramp(440,164,d)
          const delta=angle(bearing(p,this.target)-p.yaw)
          if(Math.abs(delta)<.73){
            if(Math.abs(turn)<.025)turn=clamp(delta*2.85,-.43,.43)*t
            if(!u.climb&&!u.pitch){
              pitch=clamp(Math.atan2(dy,d),-.63,.63)*t
              vertical=clamp(dy*.64,-27,27)*t
            }
          }
       }
     }
   }
   const wasBoost=p.boost
   p.boost=damp(wasBoost,boost?1:0,boost?5.7:4.7,dt)
   if(wasBoost<.26&&p.boost>=.26){this.emit('boost');this.sweep=.94}
   let desired=boost?lerp(TOP_SPEED,JET_MAX,aero):p.throttle
   if(this.hop>0&&!this.edgeDash)desired*=1-ramp(.26,1.24,this.hop)
   p.speed=toward(p.speed,desired,dt*(stop?244+143*aero:boost?166+51*aero:p.speed>desired?131+126*aero:93+32*aero))
   // Lateral jets translate without yawing. Reverse thrust is available
   // from a hover, whereas a folded fighter always keeps forward thrust.
   const manual=!this.auto&&!stop&&!this.turnaround
   const reverse=manual&&!p.jetTarget&&p.jet===0&&u.thrust<0&&p.speed<1
   const sideways=manual?strafe*lerp(49,86,aero)*(reverse?.7071:1):0
   p.sideSpeed=toward(p.sideSpeed,sideways,dt*(sideways?208:285))
   p.reverse=toward(p.reverse,reverse?(strafe?31:44):0,dt*(reverse?133:241))
   if(!p.supersonic&&p.speed>=MACH){
      p.supersonic=true;p.shock=1;this.emit('sonic');this.sweep=1.1
   }else if(p.speed<MACH-25)p.supersonic=false
   const handling=1.65-.58*clamp(p.speed/TOP_SPEED)
   p.turn=damp(p.turn,turn*handling,8.4,dt)
   p.yaw=angle(p.yaw+p.turn*dt)
   p.pitch=damp(p.pitch,pitch,aiming&&!this.auto?14:4.68,dt)
   p.bank=damp(p.bank,-p.turn*.58-p.sideSpeed*.0025,5.4,dt)
   p.vertical=damp(p.vertical,vertical,7.15,dt)
   if(this.roll){
     const r=this.roll
     const t=clamp((r.time+=dt)/r.duration)
     spin=-TAU*r.dir*smooth(t)
     if(!this.turnaround)extra=Math.sin(PI*t)*56*r.dir
     if(t===1)this.roll=null
   }
   if(this.turnaround){
      const r=this.turnaround,t=clamp((r.time+=dt)/1.09)
      p.yaw=angle(r.yaw+PI*r.dir*smooth(t));p.turn=0
      p.pitch+=.022*Math.sin(PI*t)*dt*90
      if(t===1)this.turnaround=null
   }
   p.roll=spin
   let travel=(p.speed*Math.cos(p.pitch)-p.reverse)*dt
   extra+=p.sideSpeed+(u.burst||0)
   if(!snap){
      p.x+=Math.sin(p.yaw)*travel+Math.cos(p.yaw)*extra*dt
      p.z+=-Math.cos(p.yaw)*travel+Math.sin(p.yaw)*extra*dt
   }
   // A tracked target can be directly below the pilot. Keep vertical
   // thrust in control even when the combat sight is aimed against it.
   const lift=Math.sin(p.pitch)*p.speed
   const oppose=aiming&&!this.auto&&lift*(u.climb||(this.hop>0?1:0))<0
   p.y=clamp(p.y+(p.vertical+(oppose?0:lift))*dt,FLOOR,CEILING)
   if(this.auto?.type==='land'&&range(p,this.auto.goal)<22){
      p.stand=damp(p.stand,ramp(23,5,p.y-this.auto.goal.y),5.8,dt)
      p.y=Math.max(p.y,this.auto.goal.y+FOOT)
      p.ground=this.auto.goal.y
   }else{
      p.stand=damp(p.stand,0,4,dt)
      this.collide(prev,dt)
   }
   const delta=dist(prev,p)
   this.odometer+=delta;this.stats.km+=delta/1000
   this.stats.fast=Math.max(speedOf(p)*3.6,this.stats.fast)
   let k=zoneAt(p.x,p.z)
   if(k!==this.region){this.region=k;this.emit('region',k)}
   if(this.race)this.tickRace(dt,prev)
   else if(!this.auto&&this.target&&dist(p,this.target)<88)this.arrive(this.target)
   this.tickSkim(delta,dt)
 }
 arrive(g){
   if(g.site){
     this.stats.ports|=1<<g.k
     this.emit('reached',g)
   }else this.emit('marked',g)
   this.target=null
   if(this.mode==='tour' && g.site){
     this.visits++
     if(this.visits>=4){
       this.stats.tours++;this.mode='free';this.emit('tourDone')
     }else{
       this.nextTour=(g.k+1)%4
       this.target=arrival(this.nextTour,this.p)
       this.auto={type:'cruise',goal:this.target}
     }
   }
 }
 tickSkim(delta,dt){
   let p=this.p,clear=p.y-p.ground
   if(Number.isFinite(clear)&&clear>4&&clear<61&&p.speed>82&&!this.auto){
      this.skimGap=0;this.skim+=delta
      if(this.skim>this.skimAward+130){this.skimAward+=130;this.emit('skim',this.skim)}
      this.stats.skims=Math.max(this.stats.skims,this.skim)
   }else if((this.skimGap+=dt)>.84)this.skim=this.skimAward=0
 }
 collide(prev,dt){
   const p=this.p
   const deck=runwayAt(p.x,p.z,-2)
   if(underSpan(prev)&&underSpan(p)&&p.y>SEA+36.5){
      p.y=SEA+36.5;p.vertical=Math.min(0,p.vertical);p.pitch=Math.min(0,p.pitch)
   }
   if(avoidFacades(p)){
      if((p.speed>51||Math.abs(p.sideSpeed)>39)&&this.contact<=0){this.emit('wall');this.contact=1.25}
      p.speed=Math.min(p.speed,12)
      p.sideSpeed*=.31;p.reverse*=.31
      if(!this.auto)p.throttle=Math.min(p.throttle,24)
      else p.vertical=Math.max(80,p.vertical)
   }
   let top=deck&&p.y>=deck.y-39?deck.y:cityHeight(p.x,p.z,2,p.y+6),wall=null,pen=0
   eachIsland(p.x,p.z,1,c=>{
     let dx=p.x-c.x,dz=p.z-c.z
     if(Math.abs(dx)>c.rx*1.5||Math.abs(dz)>c.rz*1.5)return
     if(c.type==='arch'&&Math.abs(dx)<266&&Math.abs(dz)<145){
       const a=archSection(c,dx)
       const z=dz-a.center,height=p.y-c.y
       const near=Math.abs(z)<a.half+9
       if(near&&height>a.top-14){
         top=Math.max(top,c.y+a.top)
       }else if(near&&height>a.bottom-14&&height>0){
          if(Math.abs(dx)<140&&height<a.bottom+31){
             // Slide along the inside of the opening and angle away from rock.
             p.y=c.y+a.bottom-14;p.vertical=Math.min(0,p.vertical);p.pitch=Math.min(0,p.pitch)
          }else{
             const horizontal=266-Math.abs(dx),longitudinal=a.half+11-Math.abs(z)
             if(horizontal<longitudinal)p.x=c.x+Math.sign(dx)*266.1
             else p.z=c.z+a.center+(z<0?-1:1)*(a.half+11)
             if(p.speed>48&&this.contact<=0){this.emit('wall');this.contact=1.3}
             p.speed=Math.min(p.speed,14)
             if(this.auto)p.vertical=107
             else p.throttle=Math.min(p.throttle,31)
          }
       }else if(near&&height>0&&height<a.bottom-14&&Math.abs(dx)<148&&
             (prev.z-c.z)*dz<=0&&p.speed>25&&this.time-this.archAt>5){
          this.archAt=this.time;this.stats.arches++;this.sweep=.77
          this.emit('arch',this.stats.arches)
       }
     }
     let q=radius(c,p.x,p.z)
     const surfaceY=surface(c,p.x,p.z,Math.min(q,1))
     let drop=(surfaceY-p.y)/c.depth
     const bound=1.04+.073*ramp(0,.15,drop)-.075*ramp(.22,.47,drop)-.55*ramp(.46,.98,drop)-.52*ramp(.98,1.19,drop)
     if(q>bound+.015)return
     if(q<1.025){
       top=Math.max(top,surfaceY)
       if(c.pad&&range(c.pad,p)<c.pad.r+1)top=Math.max(top,c.pad.y)
     }
     if(p.y+4<surfaceY && q<bound && drop<1.17 && p.y<c.y-3 && q>.17){
       let push=(bound-q)*Math.min(c.rx,c.rz)
       if(push>pen){wall=c;pen=push}
     }
     if(c.type==='hub'){
        let d=Math.hypot(dx,dz)
        if(d<116)top=Math.max(top,c.y+(d<50?72:28))
        // Tall central spires have solid cores. The rotating orbital bands are open.
        let core=[23,39,29,34][c.k]
        if(d<core&&p.y<c.y+[251,290,208,359][c.k]&&p.y>c.y) {wall=c;pen=core-d}
     }
   })
   if(wall&&pen>0){
      let dx=p.x-wall.x,dz=p.z-wall.z,r=Math.hypot(dx,dz)||1
      p.x+=dx/r*Math.min(5,pen+.41);p.z+=dz/r*Math.min(5,pen+.41)
      let into=dx*Math.sin(p.yaw)-dz*Math.cos(p.yaw)
      if(into<0){
         if(p.speed>51&&this.contact<=0){
           this.emit('wall');this.contact=1.5
         }
         p.speed=Math.min(p.speed,17)
         p.vertical=Math.max(40,p.vertical)
         if(!this.auto)p.throttle=Math.min(p.throttle,42)
      }
      top=-Infinity
   }
   const clearance=this.hop>0?FOOT:FOOT+2.45
   if(p.y<top+clearance&&p.y>top-40){
      p.y=top+clearance;p.vertical=Math.max(0,p.vertical);p.pitch=Math.max(0,p.pitch)
   }
   p.ground=top
 }
 tickRace(dt,prev){
    const r=this.race,p=this.p,g=this.target
    r.elapsed+=dt
    if(r.elapsed>=r.nextSample&&r.trace.length<3600){
      r.trace.push([+p.x.toFixed(2),+p.y.toFixed(2),+p.z.toFixed(2),+p.yaw.toFixed(3),+p.pitch.toFixed(3),+(p.bank+p.roll).toFixed(3)])
      r.nextSample+=1/12
    }
    const nx=Math.sin(g.angle),nz=-Math.cos(g.angle)
    const a=(prev.x-g.x)*nx+(prev.z-g.z)*nz,b=(p.x-g.x)*nx+(p.z-g.z)*nz
    if(a<=0&&b>0){
      const t=a/(a-b),err=Math.hypot(lerp(prev.x,p.x,t)-g.x,lerp(prev.z,p.z,t)-g.z,lerp(prev.y,p.y,t)-g.y)
      if(err<g.r+2){
        if(err<g.r*.32)r.perfect++
        r.index++;r.splits.push(r.elapsed+r.penalty)
        this.flash=.19;this.sweep=.76
        this.emit('gate',{r,perfect:err<g.r*.32})
        if(r.index===r.gates.length){
          const time=r.elapsed+r.penalty,newBest=!r.best||r.best>time
          this.stats.races++
          if(newBest){
            this.stats.best[r.k]=time
            this.stats.traces[r.k]=r.missed||r.elapsed>295?null:r.trace
          }
          this.race=null;this.mode='free';this.target=null
          this.emit('result',{...r,time,newBest})
        }else this.target=r.gates[r.index]
      }else this.rewindGate()
    }else if(b>48||range(p,g)>1300)this.rewindGate()
 }
}
