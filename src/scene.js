import * as T from 'three'
import {uni,textures,dome,clouds,setSky,vec} from './graphics.js'
import {Landscape} from './terrain.js'
import {Mecha} from './mech.js'
import {Pipeline} from './post.js'
import {SunShadows} from './sun.js'
import {JetFX,CourseFX} from './effects.js'
import {BattleFX} from './battle-fx.js'
import {solidSite} from './frontier.js'
import {Flocks} from './wildlife.js'
import {Airfield} from './runway.js'
import {City} from './city.js'
import {cameraReach,cityHeight,inBay,SEA} from './bay.js'
import {Ocean} from './ocean.js'
import {WeatherFX} from './precipitation.js'
import {Cockpit} from './cockpit.js'
import {chassisDrop} from './locomotion.js'
import {CELL,groundAt} from './world.js'
import {damp,clamp,lerp,PI,ramp,angle} from './math.js'
export class Stage{
 constructor(canvas,config){
   this.pipe=new Pipeline(canvas)
   this.config=config
   this.scene=new T.Scene()
   this.backdrop=new T.Scene()
   this.camera=new T.PerspectiveCamera(52,1,.45,14500)
   this.origin=vec()
   this.land=new Landscape(this.scene)
   this.airfield=new Airfield(this.scene)
   this.city=new City(this.scene)
   this.ocean=new Ocean(this.scene,this.city)
   this.weatherFX=new WeatherFX(this.scene)
   this.sky=dome(this.backdrop)
   this.atmosphere=clouds(this.scene)
   this.backdrop.add(...this.atmosphere.slice(2))
   this.mech=new Mecha(this.scene,config)
   this.jets=new JetFX(this.scene,this.mech)
   this.gates=new CourseFX(this.scene)
   this.birds=new Flocks(this.scene)
   this.shadows=new SunShadows()
   this.follow=0;this.tilt=0
   this.target=vec()
   this.resize()
 }
 resize(){
   this.camera.aspect=innerWidth/innerHeight
   this.camera.updateProjectionMatrix()
   this.pipe.resize(this.config.quality)
 }
 async init(){await textures()}
 update(p,t,dt,view,force=false,combat=null){
   const o=this.origin,cam=this.camera,m=this.mech
   o.set(Math.round(p.x/CELL)*CELL,0,Math.round(p.z/CELL)*CELL)
   uni.clock.value=t;uni.offset.value.set(o.x,o.z)
   setSky(p.x,p.z,view.style??-1,view.weather)
   const speed=ramp(3,154,p.speed)*(1-p.stand),hover=(1-speed)*(1-p.stand)
   const morph=ramp(.1,.87,p.jet||0)
   m.root.position.set(p.x-o.x,p.y+hover*.155*Math.sin(t*2.33)-chassisDrop(p),p.z-o.z)
   uni.pilot.value.copy(m.root.position)
   m.root.rotation.set(p.pitch-lerp(.477*speed,PI*.5,morph),-p.yaw,p.bank+p.roll,'YXZ')
   m.pose(p,t)
   this.land.update(p,o,uni.detail.value,force)
   this.airfield.update(p,o)
   this.city.update(p,o,t)
   this.birds.update(o,t,p)
   this.positionCamera(p,view,t,dt,force)
   const fin=combat?.finisher
   const cinema=fin&&!view.photo&&this.config.motion!==false
   const opening=combat?.phase==='arrival'&&!view.photo&&this.config.motion!==false
   if(opening){
      const e=combat.target,u=combat.arrival,k=1-ramp(.61,1,u)
      const target=vec(e.x-o.x,Math.max(SEA+3,e.y),e.z-o.z)
      const side=[1,-1,1,-1,1][combat.duel.index]
      const yaw=side*lerp(.58,.03,ramp(0,.89,u))
      const d=lerp(208,154,ramp(0,.63,u))*clamp(1.44/cam.aspect,1,3.4)
      const eye=target.clone().add(vec(Math.sin(yaw)*d,d*(.14-.21*u),Math.cos(yaw)*d))
      eye.y=Math.max(SEA+14,eye.y)
      const from=cam.quaternion.clone()
      cam.position.lerp(eye,k)
      cam.lookAt(target)
      cam.quaternion.slerp(from,1-k)
   }else if(cinema){
      const phase=fin.age/fin.life,k=ramp(0,.3,phase)*(1-ramp(.62,1,phase))
      const target=vec(fin.x-o.x,fin.y,fin.z-o.z)
      const yaw=fin.victim.yaw+.67*(phase-.5)
      const d=42*fin.scale*clamp(1.23/cam.aspect,1,2.35)
      const eye=target.clone().add(vec(Math.sin(yaw)*d,d*(.11-.23*phase),-Math.cos(yaw)*d))
      const from=cam.quaternion.clone()
      cam.position.lerp(eye,k)
      cam.lookAt(target)
      cam.quaternion.slerp(from,1-k)
      cam.fov=lerp(cam.fov,43,k);cam.updateProjectionMatrix()
   }else if(combat?.field&&view.index!==2&&!view.photo){
      const a=this.target,c=cam.position
      const dx=c.x-a.x,dy=c.y-a.y,dz=c.z-a.z
      const n=Math.ceil(c.distanceTo(a)/3)
      let limit=1
      for(let i=1;i<=n;i++){
         if(!solidSite({x:p.x+dx*i/n,y:p.y+dy*i/n,z:p.z+dz*i/n}))continue
         limit=Math.max(0,(i-1.1)/n);break
      }
      this.baseBoom=force?limit:Math.min(limit,damp(this.baseBoom??1,limit,11,dt))
      c.lerp(a,1-this.baseBoom)
      this.nearWall||=c.distanceTo(a)<10
   }else this.baseBoom=1
   this.ocean.update(p,cam)
   this.weatherFX.update(p,o,view.weather)
   this.sky.position.copy(cam.position)
   cam.updateMatrixWorld()
   const first=view.index===2&&!view.back&&!view.photo&&!cinema&&(!opening||combat.arrival>.94)
   this.inCabin=first
   if(first){
     this.cockpit??=new Cockpit()
     this.cockpit.update(p,t,view,cam,force,combat)
   }
   m.root.visible=!view.clean&&(!opening||combat.arrival>.89&&cam.position.z>m.root.position.z+12)
   this.jets.update(p,t,cam,o,force,first||this.nearWall||!m.root.visible)
   if(first)this.jets.motes.visible=true
   this.shadows.update(this.pipe.renderer,this.scene,o,m,force)
   if(first||this.nearWall)m.root.visible=false
   if(combat)this.battleFX??=new BattleFX(this.scene)
   this.battleFX?.update(combat,o,cam,t,!m.root.visible,m)
 }
 positionCamera(p,v,t,dt,force){
   const c=this.camera,ratio=c.aspect,rush=ramp(20,146,p.speed)*(1-p.stand),jet=ramp(.14,.98,p.jet||0)
   const widen=clamp(1.38/ratio,1,3.21)
   const special=v.photo||v.script
   const direct=Number.isFinite(v.aimPitch)&&!special
   if(force||special||direct||v.index===2){this.follow=p.yaw;this.tilt=p.pitch}
   this.follow=p.yaw+angle(this.follow-p.yaw)*Math.exp(-dt*8.3)
   this.tilt=damp(this.tilt,p.pitch,8.6,dt)
   const f=v.index===1?1.46:v.index===3?.77:1
   const zf=(v.zoom||1)*f
   let d=(v.dist??(30.91+.69*rush-3.32*jet))*widen*zf
   let x=v.offset??(8.76-6.56*rush)*(1-jet)*clamp((ratio-.86)/.861)*zf*(v.index===1?.4:1)
   let y=v.height??(6.53+1.81*rush+4.27*jet)*Math.pow(widen,.8)*zf
   const yaw=this.follow+(v.back?PI:v.yaw||0)
   const tilt=direct?v.aimPitch:this.tilt
   const pitch=clamp((v.back?-tilt:tilt)+(v.pitch||0),-1.36,1.36)
   const first=v.index===2&&!v.back&&!v.photo
   if(first){x=0;d=jet*-4.5;y=lerp(4.12,1.55,jet)}
   if(v.photo){x=0;y=0}
   let z=d*Math.cos(pitch)+y*Math.sin(pitch)
   // The boom follows the physical position. Foot travel, actuator impacts,
   // afterburner and Mach transitions never perturb the lens or the horizon.
   this.target.set(p.x-this.origin.x,p.y,p.z-this.origin.z)
   c.position.set(-Math.sin(yaw)*z+Math.cos(yaw)*x,y*Math.cos(pitch)-Math.sin(pitch)*d,Math.cos(yaw)*z+Math.sin(yaw)*x).add(this.target)
   // Bend the boom up before it can sink under a ridge or a landing pad.
   const harbour=inBay(p)
   const worldX=c.position.x+this.origin.x,worldZ=c.position.z+this.origin.z
   const ground=harbour&&worldZ>-1480?cityHeight(worldX,worldZ,0,p.y):groundAt(worldX,worldZ)
   let dy=0
   if(ground>c.position.y-3&&ground<c.position.y+105&&!first&&(!harbour||ground<p.y-3)){
     dy=ground+3-c.position.y;c.position.y+=dy
   }
   this.nearWall=false
   if(harbour&&!first&&!special){
     const dx=c.position.x-this.target.x,up=c.position.y-p.y,dz=c.position.z-this.target.z
     const limit=cameraReach(p,dx,up,dz)
     const scale=this.boom=force?limit:Math.min(limit,damp(this.boom??1,limit,10,dt))
     c.position.lerp(this.target,1-scale)
     this.nearWall=scale<.985&&scale*Math.hypot(dx,up,dz)<10
   }else this.boom=1
   let roll=v.photo?v.roll||0:p.bank*(first?.58:this.config.motion?.18:.05)+(v.roll||0)+(first&&this.config.motion?p.roll:0)
   const correction=direct?0:Math.atan2(dy,Math.max(3,d))
   c.rotation.set(clamp(pitch-(v.photo||first?0:v.down??(.141+.15*jet))-correction,-1.54,1.54),-yaw,roll,'YXZ')
   c.fov=v.fov??(first?78:51+rush*5)
   c.updateProjectionMatrix()
 }
 render(p,view={}){
   const fx=this.config.motion&&!view.photo
   this.ocean.reflect(this.pipe.renderer,this.camera)
   this.pipe.drawSky(this.backdrop,this.scene,this.camera)
   this.pipe.render(this.scene,this.camera,{bloom:this.config.bloom?1:0,rush:fx?ramp(52,174,p.speed):0,boost:fx?p.boost:0,flash:view.flash||0,filter:view.filter||0,exposure:view.exposure,cabin:this.inCabin?this.cockpit:null})
 }
}
