import * as T from 'three'
import {AlloyWriter} from './armour.js'
import {ramp,lerp} from './math.js'

// All sections are authored on the mech's longitudinal (+Y) axis. The
// spine rotates with the torso, so +Z becomes the upper side of the jet.
const SHELL=1,PAINT=2,BLACK=3,LAMP=4,GOLD=5,STEEL=6,GLASS=7,AMBER=8,W=0xffffff
function build(parent,material,draw){
 const writer=new AlloyWriter()
 draw(writer)
 const part=writer.mesh(material);parent.add(part)
 return part
}
// Split the bevelled wing along swept, parallel rails. Each rigid leaf
// nests under its neighbour when folded. Cutting the existing triangles
// keeps the panel seams, pinstripes and leading edges joined at full span.
function slidingSections(parent,material,draw,edges,along){
 const writer=new AlloyWriter(),group=new T.Group()
 parent.add(group);draw(writer)
 const vertices=writer.p,paint=writer.c,ids=writer.i
 const points=writer.lip.map((rim,j)=>[vertices[j*3],vertices[j*3+1],vertices[j*3+2],
    paint[j*4],paint[j*4+1],paint[j*4+2],paint[j*4+3],rim])
 function cut(poly,limit,sign){
   let out=[]
   for(let j=0;j<poly.length;j++){
      const a=poly[j],b=poly[(j+1)%poly.length]
      const da=(along(a)-limit)*sign,db=(along(b)-limit)*sign
      if(da>=0)out.push(a)
      if(da*db<0)out.push(a.map((v,k)=>lerp(v,b[k],da/(da-db))))
   }
   return out
 }
 for(let j=1;j<edges.length;j++){
   const b=new AlloyWriter()
   for(let i=0;i<ids.length;i+=3){
      const poly=cut(cut([points[ids[i]],points[ids[i+1]],points[ids[i+2]]],edges[j-1],1),edges[j],-1)
      if(poly.length<3)continue
      const base=b.p.length/3
      for(const a of poly){
        b.p.push(a[0],a[1],a[2]);b.c.push(a[3],a[4],a[5],a[6]);b.lip.push(a[7])
      }
      for(let k=2;k<poly.length;k++)b.tri(base,base+k-1,base+k)
   }
   if(b.p.length){
     const mesh=b.mesh(material)
     mesh.userData.offset=-(edges[j-1]+edges[j])*.5
     group.add(mesh)
   }
 }
 return group
}
function slidingWing(parent,material,s,frame){
 const sweep=5.26/[7.71,8.66,6.73][frame]
 return slidingSections(parent,material,b=>deltaPanel(b,s,frame),
   [-5.06,-3.8,-2.54,-1.28,-.02,1.24,2.5,3.76],a=>a[1]+s*sweep*a[0])
}
function nest(group,amount,zBias){
 for(const panel of group.children){
   const shift=(1-amount)*panel.userData.offset
   panel.position.set(0,shift,shift*zBias)
 }
}
function cover(b){
 b.loft([[-2.54,2.68,1.41,0,-.1],[-.89,3.63,2.03],[1.04,3.12,2.21],[2.61,2.14,1.72,0,-.06]],W,SHELL)
 b.loft([[-1.56,1.36,.18,0,.78,.41],[-.98,2.29,.67,0,.99,.49],[.42,2.11,1.23,0,1.12,.56],
   [1.38,1.68,1.01,0,.96,.48],[2.36,.51,.17,0,.77,.46]],W,GLASS)
 b.loft([[-.916,2.35,.69,0,1,.49],[-.845,2.36,.73,0,1,.49]],W,GOLD)
 b.loft([[.94,1.95,1.19,0,1.044,.53],[1.023,1.925,1.166,0,1.036,.53]],W,BLACK)
 for(const s of [-1,1]){
   b.beam([s*1.08,-.92,1.21],[s*.88,1.18,1.176],.049,W,GOLD)
   b.beam([s*.88,1.18,1.176],[s*.17,2.29,.818],.048,W,GOLD)
   b.beam([s*.44,-.79,1.385],[s*.357,.39,1.752],.048,W,STEEL)
   b.plate(0,0,.78,[[s*1.27,-1.92],[s*1.66,-.96],[s*1.26,1.42],[s*1.14,-.52]],.23,W,PAINT)
   b.beam([s*1.58,-.84,.64],[s*1.27,1.238,.641],.149,W,BLACK)
   b.beam([s*1.58,-.84,.73],[s*1.27,1.238,.74],.059,W,LAMP)
   b.plate(0,0,-.55,[[s*.23,-2.398],[s*.94,-2.11],[s*1.17,1.67],[s*.36,2.31]],.64,W,BLACK)
 }
}
function canard(b,s){
   b.plate(0,0,.28,[[s*.91,-1.48],[s*3.96,-2.44],[s*3.82,-1.73],[s*1.37,.41]],.22,W,SHELL)
   b.beam([s*1.64,.14,.396],[s*3.8,-1.76,.396],.065,W,PAINT)
   b.beam([s*2.25,-1.94,.41],[s*3.77,-2.318,.41],.049,W,LAMP)
   b.plate(0,0,.413,[[s*1.55,-.11],[s*2.14,-.48],[s*2.66,-1.437],[s*1.59,-1.246]],.057,W,BLACK)
}
function radome(b){
 b.loft([[-2.56,2.39,1.83],[-1.76,2.17,1.65],[.85,1.22,1.18,0,-.19],[3.27,.14,.21,0,-.47]],W,SHELL)
 b.loft([[.83,1.285,1.21,0,-.18],[1.24,1.09,1.064,0,-.23]],W,BLACK)
 b.loft([[1.22,1.102,1.09,0,-.23],[1.35,1.049,1.018,0,-.248]],W,GOLD)
 b.loft([[1.345,1.05,1.03,0,-.248],[2.86,.389,.416,0,-.422],[3.36,.078,.12,0,-.474]],W,PAINT)
 b.column(0,3.31,-.46,.053,.018,.74,W,STEEL,8)
 for(let s of [-1,1]){
   b.beam([s*.84,-2.218,.906],[s*.449,.798,.42],.074,W,PAINT)
   b.beam([s*.688,-1.91,.889],[s*.491,-.794,.712],.046,W,LAMP)
   b.beam([s*.109,-2.218,.942],[s*.057,.723,.452],.043,W,STEEL)
   b.plate(0,0,0,[[s*.31,-2.22,.934],[s*.632,-2.18,.926],[s*.372,-.53,.664]],.067,W,BLACK)
   for(let i=0;i<4;i++)b.box(s*.438,-1.662-i*.124,.89+.019*i,.108,.062,.083,W,i===3?LAMP:GOLD,0,-.16,s*.29)
   b.beam([s*1.086,-1.667,.079],[s*.62,.819,-.118],.063,W,BLACK)
   b.beam([s*1.077,-1.63,-.095],[s*.877,-.524,-.178],.089,W,GOLD)
 }
}
// The dorsal spine is a sliding engine rail, with separate hot and cool
// panels. A narrow centre gap leaves the two exhausts readable from behind.
function engineRail(b,s){
 const panel=(z,d,tag,pts)=>b.plate(0,0,z,pts.map(([x,y,h])=>[s*x,y,h]),d,W,tag)
 b.loft([[-3.47,1.72,1.3,1.58*s,.24],[-2.83,2.48,2.1,s*1.67,.29,.46],
   [.26,2.71,1.91,1.82*s,.38,.41],[2.83,2.11,1.33,s*1.89,.34,.31],[4.58,1.01,.68,s*1.56,.03]],W,BLACK)
 panel(1.03,.51,SHELL,[[.136,-3.51],[.63,-2.59,.16],[.592,.75,.2],[1.36,3.85,-.46],[.185,3.38,-.32]])
 panel(1.361,.16,PAINT,[[.253,-2.476],[.439,-2.34],[.41,.482],[.84,2.73,-.24],[.326,1.688]])
 panel(1.29,.23,SHELL,[[.681,-1.68],[2.08,-1.496],[2.73,.642,-.09],[1.62,3.69,-.67],[.61,1.03]])
 panel(1.415,.12,STEEL,[[.78,-1.21],[1.68,-1.07],[1.93,.51],[.922,.937]])
 for(let j=0;j<6;j++)b.box(s*(1.19+j*.031),.55-.266*j,1.524,.792,.155,.11,W,j===5?LAMP:BLACK,0,0,-s*.148)
 panel(.756,.68,SHELL,[[2.18,-2.698],[2.962,-2.729],[3.942,-.316],[2.49,2.68],[2.43,.08]])
 panel(1.17,.114,PAINT,[[2.59,-2.583],[2.87,-2.431],[3.619,-.218],[3.106,.801]])
 b.beam([s*.1,-2.951,1.259],[s*.1,1.09,1.367],.074,W,LAMP)
 b.beam([s*2.48,-1.511,1.081],[s*2.83,.62,1.159],.072,W,GOLD)
 panel(-.59,.56,STEEL,[[.23,-3.92],[1.592,-3.283],[1.614,2.825],[.16,3.995]])
 panel(-.915,.233,SHELL,[[.12,-3.038],[1.403,-2.616],[1.29,.949],[.52,2.87],[.092,2.791]])
}
function deltaPanel(b,s,f){
 const span=[7.71,8.66,6.73][f]
 const p=(d,z,style,points)=>b.plate(0,0,z,points.map(([x,y,h])=>[s*x*span,y,h]),d,W,style,.037)
 p(.372,0,BLACK,[[0,1.39],[.17,1.61],[1,-3.92],[.96,-4.62],[.295,-4.97],[0,-4.08]])
 for(const k of [-1,1]){
    p(.123,k*.23,SHELL,[[.012,.693],[.18,1.445],[.944,-3.689],[.874,-4.12],[.3,-4.38],[.073,-3.012]])
    p(.077,k*.32,PAINT,[[.158,1.117],[.282,.583],[.92,-3.61],[.673,-2.515],[.386,-1.313]])
    p(.065,k*.329,STEEL,[[.088,-.117],[.166,.321],[.423,-1.838],[.209,-1.098]])
    p(.086,k*.315,BLACK,[[.127,-2.563],[.224,-1.592],[.496,-2.271],[.739,-3.879],[.31,-3.97]])
    p(.084,k*.37,SHELL,[[.188,-2.72],[.229,-1.908],[.483,-2.396],[.66,-3.638],[.314,-3.692]])
    p(.059,k*.244,PAINT,[[.291,-4.51],[.76,-4.273],[.675,-4.673],[.304,-4.827]])
    p(.07,k*.291,LAMP,[[.295,-4.616],[.621,-4.474],[.588,-4.612],[.327,-4.712]])
    p(.061,k*.34,GOLD,[[.571,-3.043],[.84,-3.52],[.944,-3.78],[.7,-3.6]])
    for(let j=0;j<3;j++){
      const x=.28+j*.046
      p(.061,k*.44,j===0?PAINT:BLACK,[[x,-2.384],[x+.022,-2.415],[x+.083,-3.343],[x+.06,-3.328]])
    }
 }
 b.beam([s*span*.18,1.512,.109],[s*span*.98,-3.97,.13],.095,W,GOLD)
 b.beam([s*span*.95,-4.45,.142],[s*span*.99,-3.91,.142],.104,W,s<0?AMBER:LAMP)
}
function vTail(b,s){
 const panel=(t,z,pts,paint)=>b.plate(0,0,z,pts.map(([x,y])=>[s*x,y]),t,W,paint)
 panel(.296,0,[[0,1.99],[1.199,1.046],[3.137,-1.956],[3.039,-2.882],[.17,-2.18]],BLACK)
 for(let sign of [-1,1]){
   panel(.109,sign*.184,[[.232,1.535],[1.04,.796],[2.94,-1.98],[2.906,-2.51],[.33,-1.825]],SHELL)
   panel(.064,sign*.269,[[.64,.672],[.846,.516],[2.447,-1.708],[.997,-1.136]],PAINT)
   panel(.051,sign*.261,[[1.68,-.828],[2.858,-1.954],[2.808,-2.393],[2.01,-2.131]],PAINT)
   b.beam([s*.51,-1.402,sign*.276],[s*2.475,-2.11,sign*.277],.04,W,LAMP)
 }
}
// The two nose sections nest one inside the other. The spars rotate out
// of the wing roots and the split tail locks after the nozzles translate.
export class Airframe{
 constructor(root,material,frame){
   const part=fn=>build(root,material,fn)
   this.nose=slidingSections(root,material,radome,[-2.62,-.924,.94,2.473,4.12],p=>p[1])
   this.cowl=slidingSections(root,material,cover,[-2.705,-.91,.91,2.705],p=>p[1])
   this.frame=frame
   this.sides=[-1,1].map(s=>({s,rail:slidingSections(root,material,b=>engineRail(b,s),[-4.05,-1.89,.29,2.47,4.65],p=>p[1]),
     wing:slidingWing(root,material,s,frame),fin:part(b=>vTail(b,s)),fore:part(b=>canard(b,s))}))
   this.pose(0,0)
 }
 pose(t,bank){
   const latch=ramp(.045,.41,t),slide=ramp(.17,.76,t),nose=ramp(.38,.97,t),fan=ramp(.27,.9,t),fin=ramp(.51,1,t)
   this.cowl.position.set(0,lerp(1.874,4.71,slide),lerp(.247,.32,slide))
   this.nose.position.set(0,lerp(1.908,9.32,nose),lerp(.136,.27,nose))
   nest(this.nose,nose,.035);nest(this.cowl,slide,.043)
   for(const a of this.sides){
     const {s,rail,wing,fin:rudder,fore}=a
     nest(rail,slide,.04)
     rail.position.set(s*lerp(-1.872,0,latch),lerp(1.98,-2.02,slide),lerp(.155,.42,latch))
     fore.position.set(s*lerp(-2.294,0,slide),lerp(2.812,4.71,slide),lerp(.46,.32,slide))
     const swivel=ramp(.096,.756,t)
     wing.position.set(s*lerp(1.17,2.28,swivel),lerp(2.632,.94,swivel),lerp(.66,1.05,swivel))
     const inc=[1.188,1.18,1.258][this.frame]
     wing.rotation.set(0,s*lerp(-.257,-.047,swivel),s*lerp(inc,-.027,swivel)+bank*.025,'ZYX')
     nest(wing,fan,.084)
     rudder.position.set(s*lerp(-1.46,2.43,fin),lerp(1.623,-4.07,fin),lerp(.376,1.43,fin))
     rudder.rotation.y=-s*lerp(.05,1.126,fin)
   }
 }
}
