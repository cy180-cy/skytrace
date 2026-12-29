import {clamp,dist,lerp,ramp,PI,TAU} from './math.js'
import {SEA} from './bay.js'
import {inhabit} from './realms.js'

export const ENTRANCE=2.65
export function summon(b){
   const realm=b.duel,p=b.flight.p
   const [x,y,z,gap]=realm.arena
   Object.assign(p,{x,y,z,yaw:0,pitch:0})
   const e=inhabit(b.createEnemy(3,{x,y:y+12,z:z-gap},0),realm,true)
   e.radius=gap-19;e.attack=2.84;e.evadeWait=5;e.evasion=0
   e.end={x:e.x,y:e.y,z:e.z}
   b.phase='arrival';b.arrival=0;b.rollCall=1;b.enemies=[e]
   b.select(e)
   return e
}
// Each entrance is a real approach to the same position that the fight uses.
// No attack, clock, ammunition or city defence is advanced during the reveal.
export function entrance(b,t){
   const e=b.target,r=b.duel.id,end=e.end,h=1-ramp(0,.87,t),beat=Math.sin(t*PI)
   e.entry=t;e.x=end.x;e.y=end.y;e.z=end.z;e.pitch=e.bank=0;e.yaw=PI
   switch(r){
     case 'sky':
       e.y+=88*h;e.z-=205*h;e.yaw+=.59*h
       break
     case 'ice':
       e.x-=178*h;e.y+=108*h+beat*23;e.z-=135*h
       e.yaw+=.98*h;e.bank=-.35*beat;e.pitch=-.28*beat
       break
     case 'lava':
       e.y-=135*h;e.z-=44*h;e.pitch=-.35*h
       break
     case 'night':
       e.x+=Math.sin(t*TAU*1.7)*h*132;e.y+=37*h;e.z-=235*h;e.bank=1.1*h
       break
     case 'sea':
       e.y=lerp(SEA-31,end.y,1-h)+52*beat*beat
       e.z-=51*h;e.pitch=.77*h-.23*beat
   }
   e.yaw+=Math.sin(t*PI)*.045
   e.prev={x:e.x,y:e.y,z:e.z}
}

// Steering is constrained by the same terrain and weapon physics as the
// ordinary dogfight. Local offsets are perpendicular to the attack heading.
export function formation(e,p,goal,phase){
   const k=e.realm.id,boss=e.spec.boss,t=e.motion,wind=e.spec.wind
   const dive=ramp(wind+.83,.03,e.attack)
   const towards=Math.sin(e.angle),across=Math.cos(e.angle)
   const slide=(side,back)=>{
      goal.x+=across*side+towards*back;goal.z+=towards*side-across*back
   }
   const cast=1-ramp(0,.93,t-(e.lastCast??-5))
   e.dive=clamp(dive+cast)
   switch(k){
     case 'sky':
       if(boss){
          slide(21*Math.sin(t*.56),0)
          goal.y=p.y+17+8*Math.sin(t*.7)
       }else{
          slide(Math.sin(phase*1.28)*54*e.sign,0)
          goal.y+=Math.sin(phase)*17
       }
       break
     case 'ice':
       goal.y+=Math.sin(phase*.7)*15+56-93*e.dive
       slide(21*Math.sin(phase*.9),-72*e.dive)
       break
     case 'lava':
       goal.y=p.y+(boss?10:0)+18*e.dive
       slide(0,-Math.min(58,e.radius*.3)-15*e.dive)
       break
     case 'night':
       slide(e.sign*(boss?104:67)*Math.sin((t+e.id)*1.52),-e.dive*(boss?105:59))
       goal.y+=22*Math.sin(t*2.16+e.id)
       break
     case 'sea':
       // Fold below the flight path, then crest as the torpedoes are released.
       e.dive=.5+.5*Math.sin(1.51*t+e.slot*2.6)
       goal.y=p.y+(boss?32:14)-(boss?125:138)*e.dive
       slide(34*Math.sin(t*1.2+e.slot),-36*e.dive)
       break
   }
}
function shift(p,yaw,side,up,ahead=0){
   return {x:p.x+Math.cos(yaw)*side+Math.sin(yaw)*ahead,y:p.y+up,z:p.z+Math.sin(yaw)*side-Math.cos(yaw)*ahead}
}
function motion(from,to,speed){
   const k=speed/Math.max(.01,dist(from,to))
   return {x:(to.x-from.x)*k,y:(to.y-from.y)*k,z:(to.z-from.z)*k}
}
export function beginVolley(b,e){
   const boss=e.spec.boss
   e.lastCast=e.motion
   // Group shots in patterns. Relay shots use the same telegraph but retain
   // their original damage budget, even when an effect has multiple trails.
   e.volleySize=e.burst=boss?e.spec.salvo+(e.rage?2:0):e.relay?e.spec.salvo:
     Math.max(e.spec.salvo,({sky:2,ice:3,lava:2,night:2,sea:2})[e.realm.id])
   if(boss)b.emit('bossSkill',e.realm.id)
}

// Individual salvos have different origins, flight paths, cadences and tells.
// The player's shield intercepts them through the ordinary swept collision path.
export function fireVolley(b,e){
   const n=e.volleySize,i=n-e.burst,s=e.spec,boss=s.boss,scale=s.scale
   const side=i%2?1:-1,yaw=e.yaw,form=e.realm.id
   const target=e.volley,spread=e.relay||!i?0:side*Math.ceil(i*.5)
   let pos=shift(e,yaw,side*2*scale,0,4*scale),goal=target,speed=clamp(dist(e,target)*1.45,163,325),delay=.145
   switch(form){
     case 'sky':
       pos=shift(e,yaw,side*(boss?6.8+(i%3)*2.35:3.2)*scale,scale*(i%3-1),scale*3.8)
       goal=shift(target,yaw,-spread*4,0)
       delay=.117
       break
     case 'ice':
       if(!e.fixed)pos=shift(e,yaw,0,1.1*scale,5.6*scale)
       goal=shift(target,yaw,spread*(boss?10:14),spread*1.4)
       speed*=.93;delay=.046
       break
     case 'lava':{
       goal=shift(target,yaw,spread*11,0,spread?Math.cos(i*2)*14:0)
       pos=shift(goal,yaw,side*16,117+(boss?68:0)+i*6,-28)
       speed=boss?179:148
       delay=.23
       b.effect(goal,'landingZone',boss?13:7,dist(pos,goal)/speed,{color:e.realm.ink})
       break
     }
     case 'night':
       pos=shift(e,yaw,side*(boss?41:e.plain?4:12),-side*(boss?29:e.plain?1:8),0)
       goal=shift(target,yaw,spread*3,spread*3)
       speed=392;delay=.079
       break
     case 'sea':
       pos=shift(e,yaw,side*4.5*scale,0,2.2*scale)
       if(!e.relay)goal=shift(target,yaw,side*(boss?93:55),22)
       speed=boss?157:173;delay=.184
       break
   }
   const v=motion(pos,goal,speed)
   const shot={...pos,v,age:0,type:'hostile',family:form,ink:e.realm.ink,elite:!!boss,life:4.65,damage:s.damage,relay:e.relay}
   if(form==='sea'&&!e.relay){
      shot.seek=dist(pos,target)/speed*.65;shot.speed=speed
   }
   b.shots.push(shot)
   e.delay=delay;e.burst--
   b.emit('enemyGun')
}
export function curveTorpedo(shot,p,dt){
   const v=motion(shot,p,shot.speed),gain=1-Math.exp(-dt*5.6)
   shot.v.x=lerp(shot.v.x,v.x,gain);shot.v.y=lerp(shot.v.y,v.y,gain);shot.v.z=lerp(shot.v.z,v.z,gain)
}
