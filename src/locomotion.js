import {RIG,BOOT_HEIGHT,FOOT} from './rig.js'
import {clamp,lerp,damp,wrap,angle,ramp,PI} from './math.js'
import {avoidFacades} from './bay.js'
import {carriers,onPlatform,PLAINS,plainHeight} from './world.js'

export const WALK=30,SPRINT=90,JUMP=18.8,GRAVITY=23.6
// The old running gait is now the normal full-speed stride. Beyond it the
// thrusters carry the chassis, so the feet never cycle at jet speed.
const runWeight=speed=>ramp(12.8,WALK,speed)
export const speedOf=p=>p.grounded||p.jumping?p.speed:Math.hypot(p.speed,p.sideSpeed||0,p.reverse||0)
export function legState(){
 return {grounded:false,platform:null,ground:-1e6,stand:0,walk:0,stride:.25,gait:0,
   sideSpeed:0,reverse:0,stepForward:1,stepRight:0,dash:0,dashHeld:false,
   jumping:false,jumpHeld:false,impact:0,ignition:0,stepSide:1,stepPulse:0}
}
export function deployAt(p,k,pad=carriers[k].pads[0]){
 Object.assign(p,{x:pad.x,y:pad.y+FOOT,z:pad.z,grounded:true,platform:pad,ground:pad.y,stand:1})
}
export function setDown(p,pad){
 Object.assign(p,{grounded:true,platform:pad,stand:1,ground:pad.y,impact:1,walk:0,
   sideSpeed:0,reverse:0,stepForward:1,stepRight:0,dash:0,dashHeld:false,
   jumping:false,turn:0,boost:0,gait:0,stride:.25,roll:0,pitch:0,bank:0})
}
function strideLength(speed){return lerp(9.2,15.2,runWeight(speed))}
// A stride is measured in travelled metres, not seconds. Each foot spends
// exactly the ground travel of its supporting arc moving backwards.
export function onFoot(f,dt,u){
 const p=f.p
 if(!p.grounded&&!p.jumping)return false
 if(u.climb>0){f.takeoff();return false}
 if(p.grounded&&u.brake&&!p.jumpHeld){
   p.jumping=true;p.grounded=false;p.vertical=JUMP;p.impact=0
   f.emit('jump')
 }
 // Shift alone fires the forward jets. Allow steering with the side keys,
 // while pulling back cuts thrust and gives priority to reversing.
 const firing=!!u.boost&&u.thrust>=0
 const thrust=firing?1:u.thrust
 const side=(u.strafe||0)*(firing?.52:1)
 const input=Math.abs(u.turn)>.045||Math.abs(thrust)>.025||Math.abs(side)>.025
 if(input)p.parkYaw=undefined
 if(Number.isFinite(p.parkYaw))p.yaw=angle(p.yaw+angle(p.parkYaw-p.yaw)*(1-Math.exp(-dt*2.4)))
 p.turn=damp(p.turn,u.turn*(p.jumping?1.08:1.88),10,dt)
 p.yaw=angle(p.yaw+p.turn*dt)
 p.bank=damp(p.bank,0,9,dt);p.pitch=damp(p.pitch,0,9,dt)
 // View-relative movement. Accelerate the vector as a whole so e.g. W+D
 // never exceeds the speed of W, even while reversing or releasing a key.
 const magnitude=Math.hypot(thrust,side)
 const scale=(firing?SPRINT:WALK)/Math.max(1,magnitude)
 const df=thrust*scale-p.walk,ds=side*scale-p.sideSpeed
 const reversing=p.walk*thrust+p.sideSpeed*side<0
 const accel=firing?422:p.jumping?(magnitude?54:6):
   p.speed>WALK+.1||p.dash>.05?672:!magnitude?244:reversing?346:195
 const portion=Math.min(1,accel*dt/Math.max(.000001,Math.hypot(df,ds)))
 p.walk+=df*portion;p.sideSpeed+=ds*portion
 const slide=p.platform?.plain!=null?(u.burst||0):0
 const forward=p.walk*dt,lateral=(p.sideSpeed+slide)*dt
 p.speed=Math.hypot(p.walk,p.sideSpeed+slide)
 const sin=Math.sin(p.yaw),cos=Math.cos(p.yaw)
 const lastX=p.x,lastZ=p.z
 p.x+=sin*forward+cos*lateral;p.z+=-cos*forward+sin*lateral
 if(p.platform?.city&&avoidFacades(p,true)){
   // Resolve the velocity as well as the position. Otherwise a full-power
   // launch into a wall stores momentum and throws the pilot out on release.
   const vx=(p.x-lastX)/dt,vz=(p.z-lastZ)/dt
   p.walk=sin*vx-cos*vz;p.sideSpeed=cos*vx+sin*vz
   p.speed=Math.hypot(p.walk,p.sideSpeed)
 }
 if(firing&&!p.dashHeld){f.emit('dash');p.stepPulse=0}
 p.dashHeld=firing
 p.dash=damp(p.dash,firing?ramp(0,14,p.speed):Math.min(1,Math.abs(slide)/80),firing||slide?21:17,dt)
 if(p.dash<.001)p.dash=0
 if(p.speed>.1){
   const dx=p.x-lastX,dz=p.z-lastZ
   p.stepForward=damp(p.stepForward,(sin*dx-cos*dz)/(p.speed*dt),24,dt)
   p.stepRight=damp(p.stepRight,(cos*dx+sin*dz)/(p.speed*dt),24,dt)
 }
 const previous=p.y
 if(p.platform?.plain!=null){
    p.ground=plainHeight(PLAINS[p.platform.plain],p.x,p.z)
    if(!p.jumping)p.y=p.ground+FOOT
 }
 if(p.jumping){
    p.y+=p.vertical*dt-.5*GRAVITY*dt*dt;p.vertical-=GRAVITY*dt
 }
 const distance=Math.hypot(p.x-lastX,p.z-lastZ,p.y-previous)
 f.odometer+=distance;f.stats.km+=distance*.001;f.stats.fast=Math.max(f.stats.fast,p.speed*3.6)
 if(!onPlatform(p.platform,p.x,p.z,1.5)){
   f.takeoff(true);return true
 }
 const turnStep=Math.abs(p.turn)*1.3
 p.gait=damp(p.gait,ramp(0,2,Math.max(turnStep,p.speed))*(1-p.dash),18,dt)
 if(p.jumping){
   if(p.y<=p.ground+FOOT){
     p.y=p.ground+FOOT;p.vertical=0;p.jumping=false;p.grounded=true
     p.impact=1;f.emit('touchdown')
   }
 }else{
   const before=p.stride
   p.stride=wrap(before+Math.max(turnStep,Math.min(WALK,p.speed))*(1-p.dash)*dt/strideLength(p.speed),1)
   if(!firing&&p.dash<.24&&Math.floor(before*2)!==Math.floor(p.stride*2)){
      p.stepSide=p.stride<.5?1:-1
      p.stepPulse=1;f.emit('step',p.speed)
   }
 }
 return true
}
export function chassisDrop(p){
 const w=p.gait||0,run=runWeight(p.speed||0)
 const phase=(p.stride||0)*4*PI
 const compress=(p.impact||0)**2
 const step=(.38+.34*run+(.108+.12*run)*Math.cos(phase-1.1))*w*(p.jumping?.25:1)
 return (lerp(step,.63,p.dash||0)+.98*compress)*(p.stand||0)
}
// Two-link inverse kinematics in the sagittal plane. The ankle cancels
// both joint angles during the support phase so the whole sole stays flat.
export function legPose(p,side){
 const r=RIG,w=p.gait||0,run=runWeight(p.speed||0)
 const phase=wrap((p.stride||0)+(side<0?.5:0),1)
 const support=lerp(.47,.33,run),swing=clamp((phase-support)/(1-support))
 const direction=p.stepForward??Math.sign(p.walk||1),right=p.stepRight||0
 const reach=strideLength(p.speed||0)*support
 const a=phase<support?phase/support-.5:.5-swing+Math.sin(swing*2*PI)*.19
 let z=direction*reach*a*w
 let lift=Math.sin(PI*swing)**2*w*(1.22+1.15*run)
 let toe=-.54*Math.sin(PI*swing)*Math.sin(2*PI*swing)*w*direction
 const dash=p.dash||0
 z=lerp(z,.79+side*1.51,dash)
 lift=lerp(lift,side<0?.28:.65,dash)
 toe=lerp(toe,side<0?-.066:-.34,dash)
 if(p.jumping){
    const u=ramp(0,2.4,p.y-p.ground-FOOT)
    z=lerp(z,side*1.47,u);lift=lerp(lift,side<0?1.8:1.12,u)
    toe=lerp(toe,side>0?-.74:-.21,u)
 }
 // Sliding left/right opens the leading hip and brings the other boot
 // underneath. Limit extension in 3D before solving the two-link chain.
 const height=BOOT_HEIGHT+r.hipY-r.sole-chassisDrop(p)-lift
 const span=(r.thigh+r.shin)**2-height*height
 const neutral=height*Math.tan(r.stance*(1-.48*w))
 const outward=clamp(neutral+.52*w*Math.abs(right)-side*right*reach*a*w*.64+.34*dash,.075,2.68)
 const footX=Math.min(outward,Math.sqrt(Math.max(0,span-z*z)))
 const maxZ=Math.sqrt(Math.max(0,span-footX*footX))
 z=clamp(z,-maxZ,maxZ)
 const spread=Math.atan2(footX,height)
 const down=Math.hypot(height,footX)
 const knee=-Math.acos(clamp((down*down+z*z-r.thigh*r.thigh-r.shin*r.shin)/(2*r.thigh*r.shin),-1,1))
 const hip=Math.atan2(-z,down)-Math.atan2(r.shin*Math.sin(knee),r.thigh+r.shin*Math.cos(knee))
 return {hip,knee,ankle:-hip-knee+toe,spread,swing:z*.18,lift,footX:side*(.782+footX),footZ:z}
}
