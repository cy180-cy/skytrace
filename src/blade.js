import {angle,bearing,clamp,dist,lerp,ramp,range} from './math.js'
import {CEILING,FLOOR} from './flight.js'
import {FOOT} from './rig.js'
import {onPlain,plainHeight} from './world.js'

// Blade local +Y runs from the palm to the tip. The renderer and hit tests
// sample the same moving edge in metres, independently of display frame rate.
export const LENGTH=18.6,APPROACH=190,LINK=.55
export const CUTS=[
  null,
  {name:'横斩',duration:.32,wind:.18,end:.61,damage:82,start:[1.62,.32,.06],finish:[-1.37,-.20,-.28]},
  {name:'回撩',duration:.31,wind:.17,end:.62,damage:96,start:[-1.30,-.33,-.32],finish:[1.51,.64,.36]},
  {name:'破空斩',duration:.42,wind:.23,end:.66,damage:158,start:[1.78,.76,.42],finish:[-1.58,-.38,-.40]},
  {name:'重劈',duration:.53,wind:.32,end:.66,damage:232,start:[.54,1.43,1.47],finish:[-.35,-.73,1.19]}
]
const REST=[1.51,.31,-.09],CABIN=[.29,.58,-.68],NARROW=[.03,.56,-.65]
// The open guard sits beside the wing in chase view. In the cockpit,
// carry the blade along the right of the canopy, clear of the gunsight.
const guard=v=>v.index===2&&!v.back?(v.aspect<1.26?NARROW:CABIN):REST
export function arc(move,phase,rest=REST,from){
   const cut=CUTS[move],sweep=ramp(cut.wind,cut.end,phase)
   const load=from?ramp(0,cut.wind,phase):1,relax=ramp(.71,1,phase)
   return cut.start.map((v,i)=>{
      const edge=lerp(v,cut.finish[i],sweep)
      return lerp(from?lerp(from[i],edge,load):edge,rest[i],relax)
   })
}
function bladePose(move,phase,pitch,rest,from){
   if(!move)return {move,phase,pitch,angles:rest,weight:0,sweep:0}
   const cut=CUTS[move],sweep=ramp(cut.wind,cut.end,phase)
   const load=ramp(0,cut.wind,phase),relax=ramp(.71,1,phase)
   const angles=arc(move,phase,rest,from)
   return {move,phase,pitch,angles,rest,weight:load*(1-relax),sweep}
}
export function bladeDirection(yaw,pitch,[side,elevation]){
   const right=Math.sin(side)*Math.cos(elevation),up=Math.sin(elevation),ahead=Math.cos(side)*Math.cos(elevation)
   const forward=ahead*Math.cos(pitch)-up*Math.sin(pitch)
   return {x:Math.cos(yaw)*right+Math.sin(yaw)*forward,
           y:up*Math.cos(pitch)+ahead*Math.sin(pitch),
           z:Math.sin(yaw)*right-Math.cos(yaw)*forward}
}
const pitchTo=(p,e)=>Math.atan2(e.y-p.y,range(p,e))
const at=(p,v,s)=>({x:p.x+v.x*s,y:p.y+v.y*s,z:p.z+v.z*s})
const dot=(p,e,v)=>(e.x-p.x)*v.x+(e.y-p.y)*v.y+(e.z-p.z)*v.z

export class Sword{
 constructor(b){
   this.b=b
   this.queue=[]
   this.cancelInput()
   this.swing=null
 }
 reset(equipped){
   this.cancelInput()
   this.swing=null
   this.idle(equipped)
 }
 idle(equipped){
   const p=this.b.flight.p,v=this.b.view,rest=guard(v)
   if(!equipped||p.jet>=.28)p.blade=null
   else if(p.blade?.angles!==rest)p.blade=bladePose(0,0,v.aimPitch??p.pitch,rest)
 }
 cancelInput(){
   this.queue.length=0;this.link=0;this.chain=0;this.held=false
 }
 // Capture button edges before the fixed simulation ticks. This also keeps a
 // complete three-click sequence when several clicks land in one slow frame.
 read(u,equipped){
   if(this.b.view.back){this.queue.length=0;return}
   if(u.slash)this.push('rush')
   if(equipped){
      for(const action of u.melee||[])this.push(action)
      if(u.fire&&!this.held)this.push('light')
   }
   this.held=!!u.fire
 }
 push(action){
   if(this.queue.length<3)this.queue.push(action)
 }
 start(action){
   const b=this.b,f=b.flight,p=f.p,e=b.target
   const move=action==='heavy'?4:this.link&&this.chain<3?this.chain+1:1
   const cut=CUTS[move]
   this.chain=move;this.link=LINK
   // A manual pilot always keeps control of translation. J explicitly asks
   // for a gap closer. Assisted tracking may close on a visible target.
   const auto=b.tracking&&!b.manual&&!b.disengaged
   const facing=e&&e.hp>0&&Math.abs(angle(bearing(p,e)-p.yaw))<.86&&
      Math.abs(pitchTo(p,e)-(b.view.aimPitch??p.pitch))<.94
   const gap=facing?dist(p,e)-e.spec.radius:Infinity
   const ground=p.grounded&&e?.plain&&p.platform?.plain===e.plain.index
   const approach=(action==='rush'||auto)&&!f.auto&&(ground||!p.grounded)&&!p.jumping&&gap<=APPROACH&&b.sight(p,e)
   const travel=approach?Math.max(0,gap-12)/550:0
   const wind=cut.wind*cut.duration
   const from=p.blade?.angles??guard(b.view)
   this.swing={move,cut,from,target:approach?e:null,rush:action==='rush',elapsed:0,extra:Math.max(0,travel-wind),
      hit:new Set(),cutting:false,phase:0}
   if(approach&&!ground){p.throttle=0;p.speed=Math.min(p.speed,35)}
   b.emit('slash',move)
 }
 advance(a,dt){
   const b=this.b,f=b.flight,p=f.p,e=a.target
   if(!e||a.phase>a.cut.wind+.12)return
   const ground=p.grounded&&e.plain&&p.platform?.plain===e.plain.index
   if(e.hp<=0||f.auto||(p.grounded&&!ground)||p.jumping||(!a.rush&&(!b.tracking||b.manual||b.disengaged))||Math.abs(angle(bearing(p,e)-p.yaw))>1.04){
      a.target=null;return
   }
   const d=dist(p,e),step=clamp(d-e.spec.radius-12,0,dt*550)
   if(!step)return
   const to={x:lerp(p.x,e.x,step/d),y:clamp(lerp(p.y,e.y,step/d),FLOOR,CEILING),z:lerp(p.z,e.z,step/d)}
   if(ground){
      if(!onPlain(e.plain,to.x,to.z,2)){a.target=null;return}
      to.y=plainHeight(e.plain,to.x,to.z)+FOOT
      if(b.blocked(to)){a.target=null;return}
      p.ground=to.y-FOOT;p.dash=1
      f.odometer+=step;f.stats.km+=step*.001
      Object.assign(p,to)
      return
   }
   if(b.blocked(to)){a.target=null;return}
   const old={x:p.x,y:p.y,z:p.z}
   Object.assign(p,to);f.collide(old,dt)
 }
 strike(a,pose){
   const b=this.b,p=b.flight.p,heavy=a.move===4
   const edge=bladeDirection(p.yaw,pose.pitch,pose.angles)
   const forward=bladeDirection(p.yaw,pose.pitch,[0,0])
   // The broad sweep is resolved as a capsule from the projected wrist to
   // the tip. Keep its root independent of cosmetic hover and wing poses.
   const wrist=at(at(p,forward,2.65),edge,1.65)
   wrist.x+=Math.cos(p.yaw)*1.95;wrist.z+=Math.sin(p.yaw)*1.95
   for(const e of [...b.enemies]){
      if(a.hit.has(e)||e.hp<=0||dot(p,e,forward)<0)continue
      const reach=clamp(dot(wrist,e,edge),0,LENGTH)
      const contact=at(wrist,edge,reach)
      if(dist(contact,e)>e.spec.radius+(heavy?2.4:1.7)||!b.sight(p,e))continue
      if(a.hit.size)b.fired++
      a.hit.add(e)
      const d=Math.max(.01,dist(p,e)),t=clamp(1-e.spec.radius/d)
      const hit={x:lerp(p.x,e.x,t),y:lerp(p.y,e.y,t),z:lerp(p.z,e.z,t)}
      b.impact(e,{...hit,type:'sword',damage:a.cut.damage})
      b.effect(hit,'cut',heavy?1.65:a.move===3?1.28:1,heavy?.33:.24,{move:a.move,yaw:p.yaw})
      if(!e.spec.boss&&!e.fixed){
         e.stun=heavy?.83:.48;e.attack=Math.max(e.attack,1.25);e.aim=null;e.burst=e.charge=0
      }
      if(a.hit.size===1)b.emit('bladeHit',a.move)
   }
 }
 step(dt,equipped,boost){
   const b=this.b,f=b.flight,p=f.p
   if(!this.swing&&this.link>0){
      this.link=Math.max(0,this.link-dt)
      if(!this.link)this.chain=0
   }
   if(this.queue.length&&!boost&&!b.view.back){
      if(p.jetTarget)f.unfold()
      if(p.jet<=.24&&(!this.swing||this.swing.phase>=.71))this.start(this.queue.shift())
   }
   const a=this.swing,pitch=b.view.aimPitch??p.pitch
   if(!a){
      this.idle(equipped)
      return
   }
   a.elapsed+=dt
   const wind=a.cut.duration*a.cut.wind
   a.phase=a.elapsed<wind+a.extra?a.cut.wind*a.elapsed/(wind+a.extra):clamp((a.elapsed-a.extra)/a.cut.duration)
   this.advance(a,dt)
   const aim=a.target?.hp>0?lerp(pitch,pitchTo(p,a.target),1-ramp(.71,1,a.phase)):pitch
   const pose=p.blade=bladePose(a.move,a.phase,aim,guard(b.view),a.from)
   if(a.phase>=a.cut.wind&&a.phase<=a.cut.end){
      if(!a.cutting){a.cutting=true;b.fired++;b.emit('swing',a.move)}
      this.strike(a,pose)
   }
   if(a.phase>=1)this.swing=null
 }
}
