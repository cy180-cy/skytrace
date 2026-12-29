import {Flight,IDLE,arrival} from './flight.js'
import {lerp,ramp,PI} from './math.js'
import {BAY,bayArrival} from './bay.js'
import {Weather} from './weather.js'
const shots=[
 {k:0,length:15,mode:'launch'},
 {k:3,length:7.5,mode:'cockpit'},
 {k:1,length:9,mode:'land'},
 {k:0,length:7.5,mode:'race'},
 {k:2,length:8,mode:'sunset'}
]
export const duration=shots.reduce((sum,s)=>sum+s.length,0)
const cues=new Set(['maneuver','boost','dash','takeoff','landed','arch','gate','step','touchdown','jump','fold','unfold','lock','sonic'])
export function demoCue(index,t){
 if(index===0){
    if(t<1.27)return ['W','行走']
    if(t<1.97)return ['Shift','喷气前冲']
    if(t<3.59)return ['E','跳跃']
    if(t<6.24)return ['F','垂直起飞']
    if(t<7.72)return ['X','切换战机']
    if(t<10.47)return ['Shift','超音速加力']
    if(t<13.1)return ['','穿越天门']
    return ['Z','左横滚']
 }
 if(index===1)return t<2.36?['5','镜澜海城']:t<4.86?['7','昼夜交替']:['Y','驾驶舱']
 if(index===2)return t<7.21?['F','自动着陆']:['F','垂直起飞']
 if(index===3)return ['L','穿环计时']
 return t<4.15?['','战机巡航']:['X','展开机甲']
}
// All actors and event cues use the same fixed-substep integrator as play.
// The demonstration owns its pilot and logbook. Leaving it restores the
// previous run, including a timed course or a half-finished transformation.
export class Showcase{
 constructor(app){
   this.app=app;this.index=-1;this.dt=0
   this.model=new Flight({emit:(name,data)=>{if(cues.has(name))app.sound.play(name,data)}})
   this.next()
 }
 next(){
   const s=this.segment=shots[++this.index],f=this.model
   if(!s)return false
   this.dt=0
   if(s.mode==='launch')f.deploy(s.k)
   else if(s.mode==='race')f.startRace(s.k)
   else f.warp(s.k)
   if(s.mode==='cockpit'){
     this.weather=new Weather()
     this.weather.cycle=0
     Object.assign(f.p,{x:BAY.x,y:52,z:BAY.z+1990,speed:111})
     f.target=bayArrival()
     f.transform()
   }
   if(s.mode==='land'){
     const g=arrival(s.k)
     Object.assign(f.p,{x:g.x,y:g.y,z:g.z})
     f.land()
   }
   if(s.mode==='sunset'){
     f.p.y=714;f.p.speed=190;f.p.throttle=211;f.p.jet=1;f.p.jetTarget=true
   }
   f.flash=1.31;this.app.force=true
   return true
 }
 step(d){
   if(!this.segment)return null
   if(this.dt+d>this.segment.length+1e-7){
     d-=this.segment.length-this.dt
     if(!this.next())return null
   }
   const f=this.model,s=this.segment,old=this.dt
   const t=this.dt+=d,phase=ramp(0,s.length,t)
   const at=n=>old<n&&t>=n
   const u={...IDLE}
   const v={script:true,gates:s.mode==='race',roll:0,yaw:0,pitch:0,offset:0,dist:30,height:6,fov:51}
   if(s.mode==='launch'){
      if(at(4.31))f.takeoff()
      if(at(6.24))f.transform()
      if(at(13.16))f.maneuver('roll',-1)
      u.thrust=t>.82&&(t<1.29||t>=2.03)?1:0
      u.boost=t>1.29&&t<2.03||t>7.72
      u.brake=t>=1.98&&t<2.13
      const around=ramp(.37,5.84,t),fly=ramp(4.28,6.56,t),jet=ramp(6.27,8.58,t)
      v.yaw=2.747-2.114*around-.592*jet-.09*ramp(10.26,11.7,t)+.52*ramp(12.6,15.8,t)
      v.pitch=-.059+.126*ramp(.78,2.12,t)-.118*ramp(2.16,3.78,t)-.144*ramp(3.98,4.88,t)+.186*fly
      v.dist=24.1+4*ramp(0,2.55,t)+3.56*fly-1.6*jet
      v.height=3.77+.95*around+3.96*fly+2.16*jet
      v.fov=48+5*around+2.3*fly
   }
   if(s.mode==='cockpit'){
      u.thrust=1;u.boost=t>1.48
      this.weather.setHour(17.18+3.58*ramp(.76,6.63,t),true)
      this.weather.advance(d,f.p,BAY.k)
      v.weather=this.weather
      v.index=2;v.fov=78;v.goal=f.goal
   }
   if(s.mode==='land'){
      if(t>7.21&&f.p.grounded)f.takeoff()
      v.yaw=lerp(.924,3.41,phase)
      v.pitch=lerp(-.177,.058,phase)
      v.dist=32.1-7.38*phase+5.33*ramp(6.95,8.27,t)
      v.height=6.72-1.65*phase
      v.fov=49
   }
   if(s.mode==='race'){
      if(at(3.65))f.maneuver('roll',1)
      u.boost=t>2.7
      v.yaw=lerp(-1.397,.018,ramp(0,3.74,t))
      v.pitch=-.035+.047*phase
      v.offset=3.73*(1-phase)
      v.dist=31;v.height=7.5
      v.fov=53
   }
   if(s.mode==='sunset'){
      if(at(4.15))f.transform()
      u.thrust=1
      const orbit=ramp(0,7.62,t),rise=ramp(4.09,6.19,t)
      v.yaw=lerp(-2.66,-.349,orbit)
      v.pitch=-.107+.129*rise
      v.height=10.1-6.131*rise;v.dist=25.2+5.89*Math.sin(PI*orbit)
      v.fov=51
   }
   f.update(d,u)
   v.down=Math.atan2(v.height,v.dist)-.057
   v.flash=Math.max(f.flash,ramp(s.length-.24,s.length,t)*.83)
   return v
 }
}
