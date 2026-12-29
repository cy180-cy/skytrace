import * as T from 'three'
import {TAU,PI,ramp} from './math.js'
import {SEA} from './bay.js'

const pearl=[1.32,1.52,1.64],plume=[.3,.87,1.23]
export const enemyKey=e=>(e.realm||e.skin?(e.realm||e.skin).id+'-'+rank(e):e.kind)+':'+e.slot
export const rank=e=>e.plain?(e.kind?'walker':'hound'):e.spec.boss?'boss':e.fixed?'tower':e.kind===1?'guard':'scout'
export function aura(e,model,fx,t,o){
   const boss=e.spec.boss,k=e.spec.scale,c=e.realm.ink,id=e.realm.id
   const h=model.root.position,q=e.charge
   const at=(x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(model.root.matrixWorld)
   const front=e.plain?[0,.59,-7.23]:e.fixed?[0,0,-7]:({sky:boss?[0,0,-7.2]:[0,-.14,-4.8],ice:[0,2.7,-10.1],night:[0,.86,-2.4],lava:[0,1.33,-4],sea:[0,1.62,-7.14]})[id]
   const core=at(...front)
   fx.glow(core,k*(2.6+q*5.2),c,.55+.37*q)
   if(e.aim){
      const aim=new T.Vector3(e.aim.x-o.x,e.aim.y,e.aim.z-o.z)
      const warn=e.attack>.4?c:pearl
      if(id==='lava'){
         const above=aim.clone();above.y+=boss?185:112
         fx.ring(aim,4+23*(1-q),c,.8,.055,.9)
         fx.line(above,aim,1.44,c,.4)
         fx.glow(above,12+9*q,c,.89)
      }else if((id==='sky'||id==='night')&&boss){
         for(const s of [-1,1]){
            const from=at(s*(id==='sky'?10:8),id==='sky'?-1:-3,-5)
            fx.line(from,aim,.31+q*.38,warn,.44+q*.42)
            fx.glow(from,5+q*13,c,.83)
         }
      }else{
         fx.line(core,aim,k*(.092+.18*q),warn,.46+.4*q)
         fx.glow(core,k*(4.7+q*5),c,.87,.12)
      }
   }
   if(e.plain){
      const run=ramp(10,38,Math.hypot(e.vx,e.vz))
      if(run>0)for(const s of [-1,1]){
         const heel=at(s*(e.kind?5.93:3.2),-5.16,4)
         const trail=heel.clone()
         trail.x-=e.vx*.23;trail.z-=e.vz*.23
         trail.y+=k*(.9+Math.sin(e.tread*TAU+s)*.6)
         fx.line(heel,trail,k*(id==='night'?1.75:1.22),c,run*(id==='night'?.41:.23))
         fx.glow(heel,k*4.3,c,run*.54)
      }
      return
   }
   if(e.fixed)return
   if(id==='sky'&&!boss)for(const s of [-1,1]){
      const from=at(s*1.87,-.21,4.32),to=at(s*1.87,-1,10.8+.5*Math.cos(t*19))
      fx.line(from,to,k*1.1,c,.76);fx.glow(from,3.6*k,c,.92)
   }
   if(id==='night'){
      for(const s of [-1,1]){
         const base=at(s*2,0,2)
         const end=base.clone()
         end.x-=e.vx*.32;end.y-=e.vy*.32+6*k;end.z-=e.vz*.32
         fx.line(base,end,k*1.45,c,.32)
         fx.line(base,end,k*.26,c,.84)
      }
   }
   if(!boss)return
   // Colour-coded orbiting weapon banks, ice motes, embers and sea spray.
   const u=e.entry??1,entry=1-ramp(.63,1,u),power=(e.rage?1:.4)+q+entry
   const span=12*k
   if(id==='sky'){
      for(let j=0;j<6;j++){
         const a=t*(e.rage?1.73:.61)+j*TAU/6
         const p=at(11.9*Math.cos(a),11.9*Math.sin(a)+.62,2.5)
         fx.glow(p,5+q*6,c,.76)
      }
   }
   if(id==='sea'&&u<1){
      const water=h.clone();water.y=SEA+2
      for(let j=0;j<3;j++)fx.ring(water,31+67*u+j*13,plume,.84*entry,.006,1.48)
   }
   if(id==='night'&&q>.15)for(const s of [-1,1]){
      const a=at(11*s,10,-1),b=at(-11*s,-10,-1)
      fx.line(a,b,.89,c,q*.8)
      fx.glow(a,8,c,.89*q)
   }
   for(let j=0;j<24;j++){
      const a=TAU*j/24+t*(id==='night'?2:.29)
      const r=span*(.67+.35*Math.sin(j*1.68)+.43*entry)
      const f=(t*.43+j*.319)%1
      const p=h.clone()
      p.x+=r*Math.cos(a);p.z+=r*Math.sin(a)
      p.y+=(f-.5)*span*2*(id==='ice'?-1:1)
      if(id==='lava')p.y-=16
      const opacity=Math.sin(f*PI)*power*.52
      fx.glow(p,k*(.35+(j%5)*.16),c,opacity)
      if(id==='ice'||id==='lava'){
         const tip=p.clone();tip.y+=id==='ice'?4.35:-4.5
         fx.line(p,tip,.39,c,opacity)
      }
   }
   if(u<1){
      for(let j=0;j<2;j++){
         const pos=h.clone()
         pos.y+=k*(18*u-9-4*j)
         fx.ring(pos,span*(.63+u*.87+j*.16),c,entry*.64,.076,.77)
      }
   }
   return core
}
export function hostileBolt(shot,fx,pos,dir){
   const c=shot.ink,r=shot.elite?1.4:.76
   const tail=pos.clone().addScaledVector(dir,-Math.min(shot.age*230,14))
   switch(shot.family){
     case 'lava':
       fx.glow(pos,9*r,c,1.1);fx.glow(pos,3*r,pearl,.89,1,2)
       fx.line(tail,pos,4*r,c,.86);break
     case 'ice':
       fx.line(tail,pos,2.6*r,c,.83);fx.line(tail,pos,.72*r,pearl,.96)
       fx.glow(pos,3*r,c,.85);break
     case 'night':{
       const a=pos.clone(),b=pos.clone()
       const s=Math.sign(dir.y)||1
       a.x+=r*7;a.y+=s*r*7;b.x-=r*7;b.y-=s*r*7
       fx.line(a,b,2*r,c,.8);fx.line(a,b,.54*r,pearl,.94)
       fx.glow(pos,9*r,c,.68);break
     }
     default:
       fx.line(tail,pos,2.34*r,c,.69);fx.line(tail,pos,.86*r,pearl,.83)
       fx.glow(pos,r*4.26,c,.82)
       if(shot.family==='sea')fx.ring(pos,r*2.12,c,.88,PI/2,.24)
   }
}
