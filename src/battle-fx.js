import * as T from 'three'
import {combatMetal,hostile,playerGun,seeker} from './hostiles.js'
import {mount} from './combat.js'
import {FrontierFX} from './frontier-fx.js'
import {SwordFX} from './sword-fx.js'
import {realmModel} from './realm-models.js'
import {walkerModel} from './ground-rig.js'
import {aura,enemyKey,rank,hostileBolt} from './realm-fx.js'
import {vec,shader} from './graphics.js'
import {PI,TAU,clamp,random,ramp} from './math.js'

const blue=[.04,.76,1.51],ice=[.81,1.52,1.98],red=[1.41,.058,.012],gold=[1.61,.64,.098],hot=[1.67,1.29,.71]
const axis=vec(0,0,-1),violet=[.53,.17,1.91],jade=[.02,1.72,1.16]
const local=(v,o)=>vec(v.x-o.x,v.y,v.z-o.z)
// All plasma streaks, targeting rays, rocket contrails and impact fragments
// are emitted into a persistent, bounded buffer. Never create a mesh per hit.
class LightBatch{
 constructor(parent){
   const n=2048,g=new T.BufferGeometry(),indices=[]
   this.positions=new Float32Array(n*12);this.colors=new Float32Array(n*16)
   const uv=[],mode=[]
   for(let i=0;i<n;i++){
     const a=i*4
     indices.push(a,a+1,a+2,a,a+2,a+3)
     uv.push(-1,-1,1,-1,1,1,-1,1)
     mode.push(0,0,0,0)
   }
   g.setIndex(indices)
   const attrib=(key,data,count,usage=T.DynamicDrawUsage)=>g.setAttribute(key,new T.BufferAttribute(data,count).setUsage(usage))
   attrib('position',this.positions,3)
   attrib('tint',this.colors,4)
   attrib('uv',new Float32Array(uv),2,T.StaticDrawUsage)
   attrib('styleId',new Float32Array(mode),1)
   this.geometry=g
   const mat=shader(`
      attribute vec4 tint;
      attribute float styleId;
      varying vec2 q;
      varying float style;
      varying vec4 paint;
      void main(){
        q=uv;style=styleId;paint=tint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
   `,`
      varying vec2 q;
      varying float style;
      varying vec4 paint;
      void main(){
        vec3 c=paint.rgb;
        float k=0.;
        if(style<.5){
          float d=abs(q.y);
          k=.56*(1.-smoothstep(.07,1.,d))+.44*(1.-smoothstep(.14,.32,d));
          c+=vec3(.38)*(1.-smoothstep(.06,.24,d));
        }else if(style<1.5){
          float d=length(q);
          k=pow(max(0.,1.-d),2.);
          c+=vec3(.44)*exp(-47.*d*d);
        }else{
          float d=length(q);
          float rip=.113*sin(q.x*19.+q.y*12.)+.058*cos(q.y*27.-q.x*15.);
          k=(1.-smoothstep(.24,1.,d+rip*.47));
          c*=.73+.38*(1.-d)+rip;
        }
        gl_FragColor=vec4(c,k*paint.w);
      }
   `,{},{side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true})
   const obj=new T.Mesh(g,mat)
   obj.frustumCulled=false;obj.renderOrder=23
   parent.add(obj)
   this.right=vec();this.up=vec();this.dir=vec();this.temp=vec()
 }
 begin(cam){
    this.n=0;this.eye=cam.position
    this.right.setFromMatrixColumn(cam.matrixWorld,0)
    this.up.setFromMatrixColumn(cam.matrixWorld,1)
 }
 quad(a,b,x,y,z,c,opacity,style){
    if(this.n>=2048||opacity<=0)return
    const n=this.n++
    const pos=this.positions,tint=this.colors,styles=this.geometry.attributes.styleId.array
    for(let i=0;i<4;i++){
       const j=n*4+i,sign=i<2?-1:1,v=i===0||i===3?a:b
       pos[j*3]=v.x+sign*x;pos[j*3+1]=v.y+sign*y;pos[j*3+2]=v.z+sign*z
       tint[j*4]=c[0];tint[j*4+1]=c[1];tint[j*4+2]=c[2];tint[j*4+3]=opacity
       styles[j]=style
    }
 }
 line(a,b,width,c,opacity=1){
    const u=this.dir.subVectors(b,a).cross(this.temp.subVectors(this.eye,a)).normalize()
    this.quad(a,b,u.x*width,u.y*width,u.z*width,c,opacity,0)
 }
 glow(p,r,c,opacity=1,ratio=1,style=1){
    const u=this.up
    this.quad(this.dir.copy(p).addScaledVector(this.right,-r),this.temp.copy(p).addScaledVector(this.right,r),u.x*r*ratio,u.y*r*ratio,u.z*r*ratio,c,opacity,style)
 }
 ring(p,r,c,opacity,tilt,thick){
    let last=null
    for(let i=0;i<=44;i++){
       const a=i*TAU/44
       const next=vec(p.x+r*Math.sin(a),p.y+r*Math.cos(a)*Math.sin(tilt),p.z+r*Math.cos(a)*Math.cos(tilt))
       if(last)this.line(last,next,thick,c,opacity)
       last=next
    }
 }
 end(){
    this.geometry.setDrawRange(0,this.n*6)
    for(const name of ['position','tint','styleId']){
       const attr=this.geometry.attributes[name]
       attr.clearUpdateRanges();attr.addUpdateRange(0,this.n*4*attr.itemSize)
       attr.needsUpdate=true
    }
 }
}
export class BattleFX{
 constructor(scene){
   this.root=new T.Group()
   scene.add(this.root)
   this.models=new Map()
   this.sprites=new LightBatch(this.root)
   this.sword=new SwordFX(this.root)
   this.sites=new FrontierFX(this.root)
   this.debris=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshBasicMaterial({color:0xffffff}),96)
   this.debris.frustumCulled=false;this.root.add(this.debris)
   this.piece=new T.Object3D()
   this.debris.count=0
   this.colors=[0x2f3243,0x6f2636,0xe65439,0xff9d38,0x93a2bc].map(v=>new T.Color(v))
   const gun=playerGun(),rocket=seeker(),material=combatMetal()
   this.guns=[-1,1].map(s=>{
     const obj=new T.Mesh(gun,material)
     this.root.add(obj)
     return {obj,s}
   })
   this.rockets=Array.from({length:12},()=>{
      const obj=new T.Mesh(rocket,material)
      this.root.add(obj)
      return obj
   })
 }
 drawEnemy(e,o,t){
    if(e.skin)e={...e,realm:e.skin}
    const key=enemyKey(e)
    if(!this.models.has(key)){
       const model=e.plain?walkerModel(e.realm,e.kind===1):e.realm?realmModel(e.realm,rank(e)):hostile(e.kind)
       this.models.set(key,model);this.root.add(model.root)
    }
    const m=this.models.get(key),fx=this.sprites
    m.root.visible=true;m.pose(e,o,t)
    m.root.updateMatrixWorld(true)
    if(e.realm){aura(e,m,fx,t,o);return}
    const size=e.spec.scale
    const core=vec(0,1,-2.88).applyMatrix4(m.root.matrixWorld)
    fx.glow(core,size*(3.7+e.charge*7),red,.74+e.charge)
    if(e.aim){
       const aim=local(e.aim,o)
       // The red line stops where the enemy last aimed. Drifting away from
       // it after the firing solution freezes is a genuine dodge.
       fx.line(core,aim,(.074+.24*e.charge)*size,e.attack>.45?red:gold,.49+.43*e.charge)
       fx.glow(core,size*(6+6*e.charge),gold,.96,.092)
    }
    for(const {s,arm} of m.sides){
       const base=vec(s*2.64,-3.18,1.94).applyMatrix4(m.root.matrixWorld)
       const end=vec(s*3.64,-9.6-1.71*Math.sin(t*27+e.id+s),4.42).applyMatrix4(m.root.matrixWorld)
       fx.line(base,end,.78*size,red,.82)
       fx.glow(base,3.56*size,gold,1.2)
       const muzzle=vec(.23*s,-1.63,-6.5).applyMatrix4(arm.matrixWorld)
       fx.glow(muzzle,(1.86+e.charge*4.55+(e.delay>0?3.28:0))*size,e.aim?gold:red,.94)
    }
 }
 projectile(shot,o){
    const fx=this.sprites,pos=local(shot,o),dir=vec().copy(shot.v).normalize()
    if(shot.family){hostileBolt(shot,fx,pos,dir);return}
    if(shot.type==='plasma'){
       const tail=pos.clone().addScaledVector(dir,-Math.min(shot.age*337,24))
       fx.line(tail,pos,2.6,violet,.85);fx.line(tail,pos,.74,hot,1.14)
       fx.glow(pos,10,violet,1.04);fx.glow(pos,3.8,gold,1.42,1,2)
       fx.ring(pos,3.7,gold,.82,shot.age*8,.22)
       return
    }
    if(shot.type==='rocket'){
       const rocket=this.rockets[this.activeRockets++]
       if(rocket){
         rocket.visible=true;rocket.position.copy(pos)
         rocket.quaternion.setFromUnitVectors(axis,dir)
       }
       let last=pos.clone().addScaledVector(dir,-1.64)
       fx.glow(last,2.47,hot,1.33);fx.glow(last,4.21,blue,.83)
       for(let i=shot.trail.length-1;i>=0;i--){
         const to=local(shot.trail[i],o),f=(i+1)/shot.trail.length
         fx.line(last,to,.29+.54*(1-f),f>.76?ice:blue,f*.81)
         last=to
       }
    }else{
       const enemy=shot.type==='hostile'
       const len=enemy?12.83:32.41
       const tail=pos.clone().addScaledVector(dir,-Math.min(shot.age*(enemy?152:780),len))
       const r=clamp(pos.distanceTo(fx.eye)*.00226,.207,.89)*(enemy?2.5:1)
       fx.line(tail,pos,2.55*r,enemy?red:blue,.55)
       fx.line(tail,pos,.87*r,enemy?gold:ice)
       fx.glow(pos,enemy?4.17:2.12,enemy?red:blue,1.13)
       fx.glow(pos,enemy?1.83:.81,enemy?hot:ice,1.25)
    }
 }
 particles(f,o,p){
   const fx=this.sprites,a=f.age/f.life,s=f.size
   if(f.type==='damage')return
   if(f.type==='flash'){
     const m=local(mount(p,f.side),o)
     fx.glow(m,1.23*(1-a),ice,1.22);fx.glow(m,2.34,blue,.75*(1-a),.15)
     return
   }
   const pos=local(f,o)
   if(f.type==='chain'){
      const end=local(f.tip,o),n=clamp(Math.ceil(pos.distanceTo(end)/5),5,56)
      const jitter=random((f.seed||13)*1709+Math.floor(f.age*28))
      let last=pos
      for(let j=1;j<=n;j++){
         const q=j/n,w=.25+Math.sin(q*PI)*3.8
         const next=pos.clone().lerp(end,q)
         if(j<n)next.add(vec(jitter()-.5,jitter()-.5,jitter()-.5).multiplyScalar(w*1.7))
         fx.line(last,next,1.36*s,jade,.69*(1-a))
         fx.line(last,next,.38*s,ice,1.63*(1-a))
         if(j%5===2)fx.line(next,next.clone().add(vec(jitter()-.5,jitter()-.5,jitter()-.5).multiplyScalar(14)),.24*s,jade,1-a)
         last=next
      }
      fx.glow(end,11*s,jade,.94*(1-a))
      return
   }
   if(f.type==='magnetic'){
      const q=1-(1-a)**3,fade=(1-a)**1.4
      fx.glow(pos,56*(.25+q),violet,.78*fade)
      fx.glow(pos,24,hot,1.52*fade,1,2)
      fx.ring(pos,s*q,violet,fade,.03,2.7)
      fx.ring(pos,s*q*.93,gold,fade,.03,.69)
      fx.ring(pos,s*q*.64,violet,.73*fade,1.35,.99)
      for(let j=0;j<28;j++){
         const v=vec(Math.sin(j*12),Math.sin(j*42)*.49,Math.cos(j*12)).normalize()
         const r=s*q*(.24+.7*(j%11)/10)
         fx.line(pos.clone().addScaledVector(v,.8*r),pos.clone().addScaledVector(v,r),.39,j%2?gold:violet,fade)
      }
      return
   }
   if(f.type==='landingZone'){
      fx.ring(pos,s*(1.15-.7*a),f.color,.9,.05,.57)
      fx.glow(pos,s*1.5,f.color,.46,.13)
      return
   }
   if(f.type==='deflect'){
      // Keep the centre of the cockpit clear when a round meets the field.
      if(fx.eye.distanceTo(pos)>14){
         fx.ring(pos,1+a*4.1,blue,(1-a)*.87,1.27,.14)
         fx.glow(pos,4.7,ice,.83*(1-a)**2)
         fx.glow(pos,6.31,jade,.62*(1-a),.1)
      }
      return
   }
   if(f.type==='cut'){
      const heavy=f.move===4,clr=heavy?gold:ice
      const polar=heavy?PI/2:f.move===2?.46:-.32
      const width=vec(Math.cos(f.yaw)*Math.cos(polar),Math.sin(polar),Math.sin(f.yaw)*Math.cos(polar))
      const reach=4.9*s*(.35+ramp(0,.5,a))
      fx.line(pos.clone().addScaledVector(width,-reach),pos.clone().addScaledVector(width,reach),.36*s,clr,1-a)
      fx.glow(pos,(4.3+3*a)*s,heavy?gold:blue,(1-a)**2*1.7)
      if(heavy||f.move===3)fx.ring(pos,2+10*a,clr,.8*(1-a),heavy?.12:1.13,.22)
      for(let j=0;j<14;j++){
         const v=vec(Math.sin(j*71),Math.sin(j*43.9),Math.cos(j*56)).normalize()
         const r=(3+j%7)*s*(.11+a)
         fx.line(pos.clone().addScaledVector(v,r*.73),pos.clone().addScaledVector(v,r),.069*s,j%3?clr:gold,1-a)
      }
      return
   }
   if(f.type==='rail'){
      const end=local(f.tip,o),k=1-a
      fx.line(pos,end,3.27*s,violet,.68*k);fx.line(pos,end,.61*s,ice,k*1.77)
      fx.glow(pos,5.1*s,violet,k);fx.glow(end,14*s,violet,k)
      for(let j=0;j<6;j++){
         const start=pos.clone().lerp(end,.02+j*.052+a*.144)
         fx.ring(start,(.83+a*1.86)*s,violet,k*.77,1.49,.137*s)
      }
      return
   }
   if(f.type==='dodge'||f.type==='flare'){
      const flare=f.type==='flare'
      for(let i=-1;i<=1;i++){
         const m=pos.clone();m.y+=i*2
         const end=flare?m.clone().add(vec(i*14*a,17*a*(i%2?1:-1),5*a)):local(p,o)
         if(!flare)end.y+=i*2
         fx.line(m,end,.74,flare?gold:blue,(1-a)*.73)
         fx.glow(end,4.2,flare?gold:ice,1-a)
      }
      return
   }
   if(f.type==='surge'||f.type==='arrive'){
      const q=f.type==='surge'?1-a:a
      fx.ring(pos,(13+q*19)*s,f.color||(f.type==='surge'?gold:red),1-a,.32+q*1.61,.45*s)
      fx.glow(pos,s*(11+q*19),f.color||red,.72*(1-a),.087)
      return
   }
   const big=f.type==='blast'
   const rnd=random((f.seed||4)*9246)
   if(big){
     const r=(1-(1-a)**4)*s
     fx.ring(pos,r*53,hot,(1-a)**3,1.19,.77*s)
     fx.ring(pos,r*39,f.color||red,(1-a)**2,.19,.48*s)
     // Slowly rising, cooling debris behind the hot core of the explosion.
     for(let j=0;j<16;j++){
        const m=pos.clone().add(vec(rnd()-.5,rnd()-.5,rnd()-.5).multiplyScalar(24*r))
        m.y+=a*s*9.4
        const k=rnd()*.24+hazeOut(a)
        const tint=[1.48-1.27*k,.66-.43*k,.11+.13*k]
        if(f.color)for(let i=0;i<3;i++)tint[i]=tint[i]*.39+f.color[i]*(1-k)*.8
        fx.glow(m,(.95+(1-(1-a)**3)*12.3)*s,tint,(1-a)*.91,1,2)
     }
   }
   if(big||f.type==='break'){
      const obj=this.piece,parts=this.debris
      for(let j=0;j<(big?31:9)&&parts.count<96;j++){
         const i=parts.count++,speed=(big?48:23)*s*(.31+rnd())
         const v=vec(rnd()-.5,rnd()-.34,rnd()-.5).normalize()
         obj.position.copy(pos).addScaledVector(v,speed*(.16+f.age))
         obj.position.y-=f.age*f.age*20
         const scale=s*(.51+rnd())*(1-ramp(.57,1,a))
         obj.scale.set(scale*(1.1+rnd()),scale*.36,scale*.77)
         obj.rotation.set(rnd()*21*f.age,j+f.age*6,-f.age*(4+rnd()*6))
         obj.updateMatrix()
         parts.setMatrixAt(i,obj.matrix);parts.setColorAt(i,this.colors[j%5])
      }
   }
   const size=(big?34:4.31)*s
   fx.glow(pos,size*(.28+1.5*a),f.color||gold,(1-a)**3*1.76)
   fx.glow(pos,size*2,hot,(1-a)**5*1.67,.082)
   for(let j=0;j<(big?46:7);j++){
      const dir=vec(rnd()-.5,rnd()-.5,rnd()-.5).normalize()
      const r=(big?64:7.6)*(.25+.86*rnd())*s
      const orb=pos.clone().addScaledVector(dir,r*(1-(1-a)**1.74))
      orb.y-=f.age*f.age*6
      const start=orb.clone().addScaledVector(dir,-r*.18*(1-a))
      fx.line(start,orb,(big?.32:.132)*s,j%3?f.color||gold:hot,1-a*a)
      if(big&&j<18)fx.glow(orb,2.63*s,f.color||red,.92*(1-a))
   }
 }
 equipment(b,o,t,mech,hidePilot){
   const fx=this.sprites,w=b.systems,p=b.flight.p
   if(w.laser){
      const enemy=w.laser.enemy
      const a=local(mount(p,-1),o)
      let end=local(w.laser.tip,o)
      if(enemy?.hp>0){
         end=local(enemy,o);end.lerp(a,enemy.spec.radius/Math.max(a.distanceTo(end),enemy.spec.radius))
      }
      fx.line(a,end,1.22,jade,.72);fx.line(a,end,.41,ice,.97)
      fx.glow(a,2.94,jade,1.11);fx.glow(end,8.1,jade,1.18);fx.glow(end,3.39,ice,.92)
   }
   if(w.charge){
      const m=local(mount(p,1),o),q=w.charge
      fx.glow(m,1.1+q*4.8,violet,1.37);fx.glow(m,q*2.6,ice,1.15)
      for(let i=0;i<9;i++){
         const ang=t*6+i*TAU/9
         const v=vec(Math.sin(ang),Math.cos(ang),Math.sin(ang*2)).multiplyScalar(2.3+.63*Math.cos(13*t+i))
         fx.line(m,m.clone().add(v),.094+q*.123,violet,.54+q*.43)
      }
   }
   this.sword.update(b,o,t,mech,hidePilot,fx)
 }
 update(b,o,cam,t,hidePilot,mech){
   this.root.visible=!!b
   if(!b)return
   const p=b.flight.p,fx=this.sprites
   for(const m of this.models.values())m.root.visible=false
   for(const obj of this.rockets)obj.visible=false
   this.activeRockets=0
   fx.begin(cam)
   this.debris.count=0
   this.sites.update(b.field,p,o,t,fx)
   for(const {s,obj} of this.guns){
     obj.visible=!hidePilot&&!(s===1&&p.blade)
     obj.position.copy(local(mount(p,s),o))
     obj.rotation.set(p.pitch,-p.yaw,p.bank+p.roll,'YXZ')
     if(b.side===s&&b.gunDelay>0)obj.translateZ(.23*b.gunDelay/.074)
   }
   for(const e of b.enemies)this.drawEnemy(e,o,t)
   const fin=b.finisher
   if(fin&&fin.age<.39){
      const e=fin.victim,k=fin.age/.39
      this.drawEnemy({...e,bank:e.bank-k*.67,pitch:e.pitch+.54*k,y:e.y-6*k*k,flash:1-k,aim:null,charge:0},o,t)
      const m=this.models.get(enemyKey(e))
      m.root.scale.multiplyScalar(1-ramp(.42,1,k))
   }
   this.equipment(b,o,t,mech,hidePilot)
   for(const shot of b.shots)this.projectile(shot,o)
   for(const effect of b.effects)if(!hidePilot||effect.type!=='flash')this.particles(effect,o,p)
   if(this.debris.count){this.debris.instanceMatrix.needsUpdate=true;this.debris.instanceColor.needsUpdate=true}
   fx.end()
 }
}
function hazeOut(t){return .86*ramp(.11,.67,t)}
