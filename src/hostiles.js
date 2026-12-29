import * as T from 'three'
import {MeshWriter,hardNormal,solidVert} from './geometry.js'
import {shader,atm,uniform} from './graphics.js'
import {PI,TAU} from './math.js'

// A reverse-jointed flight frame with independently suspended legs, forward
// weapons and swept vanes. Local -Z is the nose for all three airframes.
const carbon=0x161b28,iron=0x414a61,blade=0x848da2,red=0xfd3440,wine=0xa3142e
const amber=0xffac43,white=0xffe9d1,plasma=0xff4317,ash=0x293048
export function combatMetal(){
 return shader(solidVert,atm+hardNormal+`
    varying vec3 wp,local;
    varying vec4 paint;
    uniform float impact,charge,fury;
    void main(){
      vec3 n=faceNormal(wp);
      vec3 v=normalize(cameraPosition-wp);
      float fres=pow(1.-clamp(dot(n,v),.0,1.),3.);
      float spec=max(.0,dot(n,normalize(sun+v)));
      float sky=smoothstep(-.17,.37,reflect(-v,n).y);
      vec3 c=paint.rgb;
      vec3 shade=surfaceLight(c,n,1.,.86);
      shade+=c*(.16+.24*night)+mix(shadow,horizon,sky)*(.09+.19*fres);
      shade+=light*(.43*pow(spec,47.)+.41*pow(spec,224.));
      shade+=vec3(.62,.027,.014)*fury*(.22+fres);
      if(paint.w>1.5)shade=c*(1.55+.55*fury+charge*1.3)+vec3(.18,.032,.01);
      else if(paint.w>.5)shade=c*(.89+.31*sky)+.08;
      shade+=vec3(.84,.5,.24)*impact*(.4+fres);
      float mistFactor=clamp(length(cameraPosition-wp)*extinction*.6,.0,.48);
      gl_FragColor=vec4(mix(shade,haze,mistFactor),1.);
    }
 `,{impact:uniform(0),charge:uniform(0),fury:uniform(0)},{side:T.DoubleSide})
}
function barrel(b,x,y,start,end,r,color,tag=0){
 const a=b.p.length
 b.column(0,0,0,r,r*.89,Math.abs(end-start),color,12,tag)
 b.move(a,x,y,start,0,start>end?-PI/2:PI/2)
}
function chassis(k){
 const b=new MeshWriter(),boss=k>=2,tank=k===1,trim=boss?amber:tank?white:red
 // Power spine, overlapping breastplate, central turbine and sensor head.
 b.loft([[-2.1,2.21,2.1],[-1,2.5,2.52],[.13,4,3],[1.8,5.12,3.84],[2.8,3.6,2.61]],carbon)
 b.loft([[-2.4,3.6,2.2],[-1.9,4,2.6],[-1.3,3,2.43]],iron)
 b.loft([[2.68,1.63,1.68,0,-.35],[3.11,2.06,2.3,0,-.49],[4.1,1.9,1.85,0,-.34],[4.52,1.07,1.17]],ash)
 b.plate(0,0,-1.58,[[-1,3.8],[0,4.51],[1,3.8],[.52,3.08],[0,2.89],[-.52,3.08]],.39,carbon)
 b.plate(0,0,-1.83,[[-1.14,3.85],[0,3.61],[1.14,3.85],[0,3.29]],.12,plasma,2)
 b.box(0,3.53,-1.91,.54,.24,.17,white,2)
 b.box(0,.27,1.94,3.8,5.28,1.73,carbon)
 for(let i=0;i<3;i++)b.box(0,-.3-i*.39,-1.45,2.17,.18,.55,iron)
 barrel(b,0,1,-1.44,-2.32,1.15,iron)
 b.ring(0,1,-2.4,.84,.158,.18,trim,18,2,PI/2)
 b.ring(0,1,-2.46,.62,.24,.34,carbon,12,0,PI/2)
 barrel(b,0,1,-2.42,-2.7,.52,plasma,2)
 b.box(0,1,-2.74,.31,.56,.21,white,2)
 for(const s of [-1,1]){
   const plate=(z,pts,d,c,t=0)=>b.plate(0,0,z,pts.map(([x,y,o])=>[s*x,y,o]),d,c,t)
   plate(-.63,[[.71,3.62],[1.03,4.07],[boss?2.68:1.94,boss?6.56:5.04],[1.53,3.46],[.9,2.97]],.39,trim)
   plate(-1.99,[[.2,2.47],[2.77,3.13,.56],[2.55,1.54,.29],[1.04,.53],[.77,1.57]],.59,trim)
   plate(-2.32,[[1.05,1.84],[2.73,2.69,.4],[2.33,2.04,.2],[1.13,1.49]],.14,carbon)
   plate(-2.45,[[1.34,1.88],[2.44,2.45,.38],[1.35,1.69]],.08,plasma,2)
   b.box(1.35*s,-1.9,-1.33,1.48,1.36,.82,wine,0,0,-.22,s*.35)
   // Armoured shoulder and three recessed exhaust vanes.
   b.box(s*3.2,1.93,.16,2.11,2.16,2.42,iron,0,0,0,s*.12)
   plate(0,[[2.24,2.82],[3.3,tank?4.24:3.73],[tank?6.6:5.6,3.15],[5.64,1.22],[3.17,1.48]],3.1,red)
   plate(-1.5,[[2.85,2.83],[5.6,2.59],[5.3,1.53],[3.2,1.73]],.54,carbon)
   for(let i=0;i<3;i++)b.box(s*(3.62+i*.5),2.12,-1.83,.19,.64,.14,i?iron:plasma,i?0:2,0,0,-s*.24)
   b.column(s*2.64,-2.45,1.94,1.02,.83,5.97,iron,8)
   b.column(s*2.64,-2.87,1.94,.81,.92,.54,carbon,10)
   b.column(s*2.64,-3.29,1.94,.39,.73,.54,plasma,10,2)
   if(tank||boss){
     b.box(s*4.31,3.4,1.4,2.74,2.54,4.38,ash,0,0,0,s*.12)
     b.box(s*4.31,3.68,-.96,2.87,1.83,.56,iron)
     for(const row of [-1,1])for(let j=0;j<3;j++){
        barrel(b,s*(3.54+j*.78),3.62+.39*row,-1.24,-1.53,.33,carbon)
        barrel(b,s*(3.54+j*.78),3.62+.39*row,-1.53,-1.58,.17,plasma,2)
     }
   }
 }
 return b.geometry()
}
function vanes(k,s){
 const b=new MeshWriter(),boss=k>=2,tank=k===1
 const wing=(z,pts,d,c,t=0)=>b.plate(0,0,z,pts.map(([x,y,o])=>[s*x,y,o]),d,c,t)
 const tip=tank?7.7:boss?11.62:9.86,y=boss?7.09:tank?3.9:5.87
 wing(0,[[0,-1.2],[1.1,1.41],[tip,y,2.7],[tip-2,y-2.7,2.02],[2,.23]],1.34,carbon)
 wing(-.45,[[.34,.87],[tip-2,y-.15,2.1],[tip+.57,y+.7,3],[tip-.92,y-.89,2.3],[2.1,.36]],.75,boss?amber:red)
 wing(-.88,[[1.52,1.15],[tip+.17,y+.43,2.7],[tip-1.43,y-.65,2.5]],.17,plasma,2)
 wing(.35,[[.48,-.1],[3.1,.66],[tip+.03,1.5,2.35],[tip-1.55,.19,2],[2,-1.36]],.85,iron)
 wing(-.13,[[1.07,-.81],[4.21,-.26],[tip-.1,1.36,2.3],[tip-2,-.11,1.5],[3.74,-.92]],.25,wine)
 wing(.28,[[1.25,-.45],[3.5,-.92],[tip-1.28,-2.81,2.77],[4.23,-2.67],[1.25,-1.72]],.84,carbon)
 wing(-.24,[[3.29,-1.19],[tip-1.23,-2.73,2.7],[4.7,-2.32]],.31,red)
 if(k===3){
    // Three articulated golden pikes behind each primary wing.
    for(let j=0;j<3;j++){
       const y=7.6-j*4.4,x=12+j*1.24
       wing(2.1,[[2,1],[6,y-.42],[x+1.4,y+.8],[x-.96,y-1.27],[5,y-2.19]],1.33,carbon)
       wing(1.25,[[4,1],[x+1.56,y+1.43],[x-1.93,y-.93],[6,y-1.12]],.84,amber)
       wing(.81,[[6,y*.62],[x+1.28,y+1.1],[x-2.2,y-.53]],.37,plasma,2)
       b.ring(s*(6.42+j),y*.66,.52,.89,.29,.28,red,12,2,PI/2)
    }
 }
 if(boss){
    wing(1.49,[[.4,.3],[3.43,-1.6],[8.02,-7.6],[6.28,-7.36],[1.15,-3.82]],1.14,red)
    wing(.85,[[1.85,-1.61],[7.69,-7.21],[3.62,-4.46]],.55,amber,2)
    wing(1.43,[[.6,-.33],[2.56,-3.2],[3.88,-9.84],[1.08,-4.9]],.86,iron)
 }
 return b.geometry()
}
function leg(k,s){
 const b=new MeshWriter()
 b.loft([[0,1.89,2.27],[-1.82,1.44,1.79,s*.55,-.18],[-2.44,1.07,1.49,s*.76,-.3]],ash)
 b.box(s*.7,-2.13,-.81,1.7,1.58,1.71,k===1?white:red,0,0,.37)
 b.loft([[-2.64,1.89,2.29,s*.75],[-3.28,2.11,2.59,s*.84,.57],[-5.89,1.37,1.83,s*1.36,1.34]],iron)
 b.beam([s*.91,-2.83,-.77],[s*1.35,-5.55,.43],.79,carbon)
 b.beam([s*.91,-2.83,-1.21],[s*1.35,-4.46,-.44],.22,plasma,2)
 b.box(s*1.41,-5.76,.97,1.46,.97,2.71,carbon,0,0,-.53)
 b.column(s*1.26,-6.35,1.9,.44,.66,.91,plasma,8,2)
 return b.geometry()
}
function cannon(k,s){
 const b=new MeshWriter()
 b.box(0,-.89,0,1.69,3.35,1.95,carbon,0,0,0,s*.24)
 b.box(.23*s,-1.6,-1.44,2.12,2.27,3.37,k>=2?amber:wine)
 for(const dy of k===1?[-.71,.71]:[0]){
   barrel(b,.22*s,-1.63+dy,-2.5,-5.94,.84,iron)
   barrel(b,.22*s,-1.63+dy,-4.71,-6.27,.91,carbon)
   barrel(b,.22*s,-1.63+dy,-6.2,-6.45,.54,plasma,2)
   b.box(.22*s,-.8+dy,-5.31,.28,.19,1.55,amber,2)
 }
 return b.geometry()
}
function halo(){
 const b=new MeshWriter()
 for(let i=0;i<12;i++){
   const a=i*TAU/12,end=a+TAU/12-.022
   b.ring(0,0,0,8.22,.52,.37,carbon,9,0,PI/2,0,0,a,end)
   b.ring(0,0,-.2,8.25,.16,.22,amber,9,2,PI/2,0,0,a,end)
   b.ring(0,0,.31,8.87,.1,.2,red,6,2,PI/2,0,0,a,a+.22)
   b.box(Math.cos(a)*8.42,-Math.sin(a)*8.42,0,1.32,.23,.53,white,0,0,0,-a)
 }
 return b.geometry()
}
function battery(){
 const deck=new MeshWriter(),gun=new MeshWriter()
 deck.column(0,-15,0,13.2,11,6,carbon,12)
 deck.column(0,-9,0,11.2,8.21,5,iron,12)
 deck.ring(0,-7,0,10.31,.41,.85,red,36,2)
 deck.column(0,-4,0,7,6,4,ash,12)
 gun.loft([[-4,14.4,11],[-1.3,16.8,14],[4,13.4,12],[5.6,8.3,8]],iron)
 gun.box(0,1,-6.88,6.6,4.1,1.8,carbon)
 gun.box(0,1,-7.84,4.95,1.21,.63,plasma,2)
 for(const s of [-1,1]){
   gun.box(s*6.1,1,-.51,4.14,6.4,14.09,red)
   for(let j=0;j<2;j++){
      const y=2.48-2.96*j
      barrel(gun,s*5.91,y,-6,-14,1.26,carbon)
      barrel(gun,s*5.91,y,-11.86,-15,1.32,blade)
      barrel(gun,s*5.91,y,-15,-15.38,.91,plasma,2)
   }
   for(let j=-1;j<=1;j++)gun.box(s*8.16,.92,j*3.36,1.43,6.6,1.63,ash)
 }
 return {deck:deck.geometry(),gun:gun.geometry()}
}
const stock=new Map()
export function hostile(kind){
 if(kind===4){
    if(!stock.has(kind))stock.set(kind,battery())
    const g=stock.get(kind),mat=combatMetal(),root=new T.Group()
    const deck=new T.Mesh(g.deck,mat),gun=new T.Mesh(g.gun,mat)
    root.add(deck,gun)
    return {root,sides:[],pose(e,o,t){
       root.position.set(e.x-o.x,e.y,e.z-o.z);root.scale.setScalar(e.spec.scale)
       root.rotation.y=-e.yaw
       gun.rotation.x=e.pitch;gun.position.z=e.delay>0?e.delay*6.8:0
       mat.uniforms.impact.value=e.flash;mat.uniforms.charge.value=e.charge
    }}
 }
 if(!stock.has(kind))stock.set(kind,{
   hull:chassis(kind),crown:kind>=2?halo():null,
   sides:[-1,1].map(s=>({s,arm:cannon(kind,s),leg:leg(kind,s),wing:vanes(kind,s)}))
 })
 const g=stock.get(kind),mat=combatMetal(),root=new T.Group()
 function fit(geo,x,y,z){
    const obj=new T.Mesh(geo,mat)
    obj.position.set(x,y,z);root.add(obj);return obj
 }
 fit(g.hull,0,0,0)
 const crown=g.crown&&fit(g.crown,1e-4,1.1,4.39)
 const sides=g.sides.map(({s,wing,leg,arm})=>({s,wing:fit(wing,s*2.45,2,2.52),leg:fit(leg,s*1.24,-1.93,0),arm:fit(arm,s*4,1.35,0)}))
 return {root,sides,pose(e,o,t){
   const a=t*2+e.id,f=e.rage?1:0
   root.position.set(e.x-o.x,e.y+.42*Math.sin(a),e.z-o.z)
   root.rotation.set(e.pitch*.77,-e.yaw,e.bank,'YXZ')
   root.scale.setScalar(e.spec.scale)
   mat.uniforms.impact.value=e.flash;mat.uniforms.charge.value=e.charge;mat.uniforms.fury.value=f
   if(crown){
      crown.rotation.z=t*(.27+f*.58)
      crown.scale.setScalar(kind===3?1.39+e.charge*.13:1)
   }
   for(const {s,leg,wing,arm} of sides){
     leg.rotation.set(-.16+s*.16*Math.sin(a)+e.bank*.22,s*.13,s*.093+e.bank*.25)
     wing.scale.setScalar(e.broken&&s<0?.62:1)
     wing.rotation.z=s*(.024*Math.sin(a)+e.charge*.14+f*.24)
     wing.rotation.y=s*(-.16-.09*Math.cos(a*.72))
     arm.rotation.x=-.18+.04*s*Math.sin(a)+e.charge*.19
     arm.position.z=e.delay>0?e.delay*4.44:0
   }
 }}
}

export function playerGun(){
 const b=new MeshWriter()
 barrel(b,0,0,3.7,.24,.36,carbon)
 barrel(b,0,0,.81,.15,.42,blade)
 barrel(b,0,0,.32,.06,.43,ash)
 barrel(b,0,0,.14,0,.29,0x53faff,2)
 b.loft([[-.56,.76,3.62,0,2.95],[-.37,1.14,4,0,3],[.46,1.1,3.97,0,3],[.64,.62,3.27,0,3]],0xb5ccdf)
 b.box(0,.62,2.87,.31,.14,3.05,carbon)
 b.box(0,.697,2.57,.113,.06,2.17,0x68faff,2)
 b.box(0,.03,4.6,1.66,1.11,1.49,iron)
 for(const s of [-1,1]){
   b.box(s*.54,.14,2.8,.15,.55,3.2,ash)
   for(let j=0;j<4;j++)b.box(s*.62,.07,2.4+.38*j,.12,.65,.17,blade,0,0,-.3)
 }
 return b.geometry()
}
export function seeker(){
 const b=new MeshWriter()
 barrel(b,0,0,1.66,-1.03,.34,white)
 barrel(b,0,0,-1,-1.7,.3,red)
 barrel(b,0,0,1.87,1.49,.34,0xff9149,2)
 for(const s of [-1,1]){
    b.box(s*.46,0,1.16,.75,.1,.92,iron)
    b.box(0,s*.46,1.16,.1,.75,.92,iron)
 }
 return b.geometry()
}
