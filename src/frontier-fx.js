import * as T from 'three'
import {MeshWriter} from './geometry.js'
import {combatMetal} from './hostiles.js'
import {SITES} from './frontier.js'
import {PI,range,TAU} from './math.js'

const hull=0x34435b,steel=0x748ca1,skin=0xb0c7d8,carbon=0x121c2d,deep=0x263449
const chalk=0xe7f5fa,teal=0x17eeff,red=0xcf2a35,orange=0xff9a27,flare=0xff4523
function mast(b,x,y,z,h){
 b.column(x,y,z,1.28,.46,h,hull)
 b.column(x,y+h,z,.69,.55,1.82,flare,7,2)
 for(let i=1;i<4;i++)b.box(x,y+h*.23*i,z,9-i*1.8,.65,1.22,steel)
}
function stripes(b,x,y,z,n,step){
 for(let j=0;j<n;j++)b.box(x+j*step,y,z,step*.48,.23,4,orange,1,-.51)
}
function ship(b){
 // Keel, angled belt and a split runway with visible recessed hangars.
 b.loft([[-41,158,28,0],[-34,217,45,4],[-16,283,64],[-6,296,76],[-3,292,78]],hull)
 b.loft([[-43,130,22,2],[-40,178,39,4],[-36,192,41,3]],carbon)
 b.loft([[-6,287,75],[-2,304,80],[0,298,78]],steel)
 b.loft([[.03,293,75],[.21,291,74]],deep)
 for(const s of [-1,1]){
    b.box(0,.4,28*s,238,.23,.81,chalk)
    b.box(0,.39,30*s,241,.23,.48,orange,2)
    for(let i=-13;i<=13;i++)b.box(i*10,.55,s*33,1.61,.61,1.06,i%3===0?orange:teal,2)
    for(let j=0;j<7;j++){
       const x=-96+32*j
       b.plate(x,-16,s*33,[[-15,8],[14,8],[11,-5],[-10,-8]],4,j===3?red:steel)
       b.box(x,-13,s*35.1,24,4,.78,carbon)
       for(let k=-3;k<=3;k++)b.box(x+k*3.2,-13,s*35.55,1.83,1.16,.55,k===0?flare:orange,2)
       b.beam([x+9,-20,s*32],[x+14,-7,s*38],1.78,hull)
       b.box(x,-30,s*24,18,1.55,2.33,teal,2)
    }
    const z=49*s
    b.loft([[-29,110,12,14,z],[-21,144,21,14,z],[-8,161,22,14,z],[-1,138,17,12,z]],hull)
    b.box(14,-15,z+s*11,133,10,1,carbon)
    b.box(14,-11,z+s*11.6,127,1.12,.74,teal,2)
    b.box(16,-2.1,z,119,4.76,12,skin)
    for(let j=0;j<6;j++){
       const x=-35+j*20
       b.box(x,-.12,z,8.8,3.54,13.34,j===1||j===4?red:steel)
       b.box(x,-14,z+s*11.5,4.9,11,1.9,hull,0,0,0,-.39)
       b.column(x,-30,z,6.53,8.8,9,carbon,12)
       b.column(x,-31,z,5.32,5.95,2,teal,12,2)
    }
    for(let j=0;j<3;j++)b.box(19+j*5,.68,z,1.68,.56,10,hull,0,-.38)
    for(const end of [-1,1]){
       const x=104*end
       b.beam([x,-17,31*s],[end*72,-12,z],6.3,steel)
       b.box(x,-1,36*s,13,3.1,5.6,red)
       b.box(x,-.42,39*s,8.3,1.21,1.22,flare,2)
       b.box(end*118,.37,s*12,16,.19,1.34,chalk,0,-end*s*.51)
    }
 }
 for(let i=0;i<19;i++)b.box(i*12-108,.41,10,6,.21,.73,chalk)
 for(const z of [1,19]){
    b.box(-5,.4,z,224,.16,.46,chalk)
    for(const s of [-1,1])stripes(b,s*116-9,.57,z,7,2.64)
 }
 b.ring(53,.48,4,15.9,.78,.23,orange,48,1)
 b.ring(53,.5,4,13,.38,.28,chalk,48)
 // Armoured bridge and observation slits.
 b.loft([[0,72,28,-63,-16],[12,57,24,-63,-16],[29,36,19,-69,-16]],hull)
 b.loft([[16,47,29,-63,-16],[23,58,32,-63,-16],[27,53,31,-63,-16]],skin)
 b.loft([[27,49,29,-63,-16],[32,56,32,-63,-16]],carbon)
 b.loft([[30,54,32,-63,-16],[31,58,34,-63,-16]],orange,2)
 b.loft([[32,57,33,-63,-16],[36,49,28,-63,-16]],steel)
 for(let i=-4;i<=4;i++)b.box(-64+i*5.3,29.6,.16,1.31,6,3.6,hull)
 for(let i=-2;i<=2;i++)b.box(-62+i*6.2,13,-3,4,2,1.86,flare,2)
 b.loft([[36,23,18,-76,-16],[54,13,11,-76,-16]],steel)
 b.box(-76,54,-16,21,3,15,red)
 mast(b,-76,55,-16,23);mast(b,-56,36,-16,14)
 b.column(-46,36,-16,4.23,3.8,6,carbon)
 b.column(-46,42,-16,4.23,.72,3,skin)
 for(let i=-1;i<=1;i++){
   b.box(-117+i*7,2,-16,5.8,4.7,10,i?steel:red)
   b.box(-117+i*7,4.5,-16,4,.37,1.77,chalk)
 }
}
function fort(b){
 b.loft([[-48,114,89],[-18,154,117],[1,168,129],[3,166,126]],hull)
 b.loft([[3,163,124],[3.38,162,122]],steel)
 b.ring(0,3.7,0,24,.94,.3,orange,36,1)
 for(const s of [-1,1]){
    const x=57*s
    b.loft([[3,36,42,x,-20],[26,26,37,x,-20],[31,32,34,x,-20]],skin)
    b.box(x,32,-20,33,4.85,35,carbon)
    b.box(x,32,-20,34.2,1.05,36,flare,2)
    b.box(x,36,-20,36,4,38,hull)
    b.box(x,38,-20,32,1.2,35,chalk)
    mast(b,x+s*10,39,-30,15)
    for(let j=-2;j<=2;j++){
       b.box(x+j*4,17,-.91,1.8,19,3.66,hull)
       b.box(x+j*4,21,.98,1.1,8,.52,orange,2)
    }
    b.box(0,4.6,s*56,139,3.14,5.6,carbon)
    b.box(0,6.35,s*56,141,.87,3.5,chalk)
    for(let j=0;j<9;j++){
       b.box(-66+j*16.5,6.7,56*s,1.5,1.93,3.7,flare,2)
       b.box(-65+j*16.25,1,62*s,6.7,14,5.3,hull,0,0,0,.26)
    }
    b.box(s*63,4.9,28,23,4,21,deep)
    stripes(b,s*63-8,7.01,28,7,2.8)
    b.box(32*s,3.59,28,.6,.25,39,orange,2)
 }
 for(let j=0;j<8;j++)b.box(0,3.73,29+j*3.25,11,.24,1.27,chalk)
}
function city(b){
 b.column(0,-91,0,3.76,8,59,hull,8)
 b.column(0,-33,0,9,16,24,steel,8)
 b.column(0,-12,0,16.72,13,8,carbon,8)
 b.ring(0,-6,0,14,1.71,2,teal,48,2)
 b.crystal(0,-6,0,6.4,25,teal,2)
 for(let j=0;j<6;j++){
    const x=15*Math.sin(j*TAU/6),z=15*Math.cos(j*TAU/6)
    b.beam([x*.66,-23,z*.66],[x,3,z],3.5,skin)
    b.beam([x,3,z],[x*.72,13,z*.72],1.32,teal,2)
 }
}
// A hanging foundry for the wind port's rock sentries. The central furnace
// and twin chimneys have matching flight and projectile hulls in frontier.js.
function forge(b){
   const rock=0x402b35,rust=0x9c4229,fire=0xff5410,heat=0xffb52b
   b.loft([[-64,39,32],[-46,69,57],[-33,75,65],[-20,126,97],[-9,136,112],[0,126,109]],rock)
   b.loft([[-18,131,104],[-13,136,110],[-11,136,111]],fire,2)
   b.loft([[-10,133,111],[-4,139,117],[-.1,134,110]],carbon)
   b.column(0,-3,0,45,43,6,rust,16)
   b.column(0,2,0,32,31,2.2,fire,24,2)
   b.ring(0,5,0,34,3.5,2.4,heat,48,2)
   b.ring(0,2,0,42,4,4.5,steel,24)
   for(let j=0;j<12;j++){
      const a=j*TAU/12,x=Math.sin(a),z=Math.cos(a)
      b.box(x*49,1,z*48,8,3.7,14,hull,0,a)
      b.box(x*49,3,z*48,3,1,12,orange,2,a)
      b.beam([x*37,-21,z*39],[x*19,-58,z*16],7.8,deep)
      b.beam([x*39,-20,z*41],[x*21,-57,z*18],1.5,fire,2)
      b.beam([x*6,4.3,z*6],[x*31,4.3,z*31],1.4,heat,2,.46)
   }
   for(const s of [-1,1]){
      const x=51*s,z=-16
      b.column(x,-2,z,14,10,14,rust,8)
      b.column(x,10,z,11,7.5,52,carbon,8)
      b.column(x,61,z,7.4,8.9,1.5,heat,12,2)
      for(let i=0;i<4;i++){
         b.ring(x,13+14*i,z,12-i*.81,3,4,rock,8)
         b.ring(x,16+14*i,z,11-i*.81,1.6,1,fire,8,2)
      }
      for(let i=0;i<6;i++){
         const a=i*TAU/6,u=Math.sin(a),v=Math.cos(a)
         b.beam([x+u*10,21,z+v*10],[x+u*7.8,62,z+v*7.8],1.42,fire,2)
      }
      b.box(51*s,1,26,16,7,25,hull)
      stripes(b,51*s-6,4.7,34,6,2.3)
   }
}
function build(site){
 const b=new MeshWriter(),r=new MeshWriter(),mat=combatMetal()
 const type=site.type
 ;({ship,fort,city,forge})[type](b)
 if(type==='forge'){
   for(let j=0;j<8;j++){
      const a=j*TAU/8
      r.ring(0,7.1,0,26,5,3.5,hull,9,0,0,0,0,a,a+.61)
      r.ring(0,9,0,26,2,1,orange,9,2,0,0,0,a+.05,a+.56)
      r.box(22*Math.sin(a),7,22*Math.cos(a),3,3.8,9,carbon,0,a)
   }
 }else if(type==='city'){
   for(let i=0;i<6;i++){
      const a=i*TAU/6
      r.ring(0,5,0,19,.7,1.2,teal,11,2,0,0,0,a,a+.85)
      r.ring(0,1,0,19,.45,.37,teal,11,2,PI/3,0,0,a,a+.79)
   }
 }else{
   const size=type==='fort'?12:7
   r.column(0,0,0,2,1.54,size*.68,hull)
   const start=r.p.length
   r.column(0,0,0,size*.24,size,size*.48,steel,24)
   r.ring(0,size*.48,0,size,.71,.79,skin,32)
   r.beam([0,0,0],[0,size*1.1,0],.62,carbon)
   for(let i=0;i<6;i++)r.beam([0,size*.14,0],[size*Math.sin(i*TAU/6),size*.48,size*Math.cos(i*TAU/6)],.72,hull)
   r.column(0,size*1.1,0,.66,.57,1.37,flare,7,2)
   r.move(start,0,size*.6,0,0,.79)
 }
 const root=b.mesh(mat),rotor=r.mesh(mat)
 if(type==='fort')rotor.position.set(57,39,-20)
 if(type==='ship')rotor.position.set(-61,36,-17)
 root.add(rotor)
 return {root,rotor}
}
export class FrontierFX{
 constructor(root){this.group=new T.Group();root.add(this.group);this.models=new Map()}
 update(field,p,o,t,fx){
    this.group.visible=!!field
    if(!field)return
    for(const site of SITES){
       const d=range(p,site)
       if(!['ship','city','fort','forge'].includes(site.type))continue
       let model=this.models.get(site.id)
       if(d>2970){if(model)model.root.visible=false;continue}
       if(!model){
          model=build(site);this.models.set(site.id,model);this.group.add(model.root)
       }
       const {root,rotor}=model
       root.visible=true;root.position.set(site.x-o.x,site.y,site.z-o.z);rotor.rotation.y=t*(site.type==='city'?.62:1.03)
       const active=field.current===site
       root.material.uniforms.impact.value=active?field.protectedHit:0
       if(site.type==='city'){
          const glow=field.protectedHit>0?[1.64,.34,.07]:[.09,1.27,1.66]
          fx.glow(root.position,40,glow,.79)
          if(active){
             fx.ring(root.position,34+Math.sin(t*1.67),glow,.6,.18,.55)
             fx.glow(root.position,72,glow,.41,.11)
          }
       }else if(site.type==='forge'&&d<1620){
          const hot=[1.74,.26,.02]
          fx.glow(root.position.clone().add(new T.Vector3(0,8,0)),64,hot,.68)
          for(const s of [-1,1]){
             const nozzle=root.position.clone().add(new T.Vector3(51*s,62,-16))
             fx.glow(nozzle,25,hot,.96)
             for(let j=0;j<12;j++){
                const k=(t*.65+j*.293)%1,a=t+j*2.4
                const v=nozzle.clone().add(new T.Vector3(8*Math.sin(a)+k*k*11,44*k,6*Math.cos(a)))
                fx.glow(v,3+3*(1-k),hot,.78*(1-k))
                fx.line(v,v.clone().add(new T.Vector3(-1,-4.8,0)),.83,hot,.8*(1-k))
             }
          }
       }else if(site.type==='ship'&&d<1300){
          for(const s of [-1,1])for(let i=0;i<6;i++){
             const a=root.position.clone().add(new T.Vector3(-35+i*20,-31,s*49))
             fx.glow(a,11,[.04,.72,1.5],.96)
             fx.line(a,a.clone().add(new T.Vector3(-3,-17-2.7*Math.sin(i+t*4),0)),5,[.18,.71,1.26],.58)
          }
       }
    }
 }
}
