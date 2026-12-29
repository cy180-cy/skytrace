import * as T from 'three'
import {DECK,carriers} from './world.js'
import {PI,TAU,random} from './math.js'
import {shader,vertex,atm,uni,uniform} from './graphics.js'
import {MeshWriter,buildingMat} from './geometry.js'

const coal=0x172737,gun=0x36495e,stone=0xa1b0b4,ivory=0xf0e8d4,
 ochre=0xb47a3c,brass=0xffc05a,cyan=0x81fbff,orange=0xf45823
const bays=DECK.bays.map(z=>z-DECK.center)
// One shared, mipmapped deck. Canvas coordinates are in world metres,
// from the north end of the flight line to the arresting section aft.
function paintDeck(){
 const sheet=document.createElement('canvas')
 sheet.width=2048;sheet.height=4096
 const g=sheet.getContext('2d')
 const rnd=random(2146)
 g.translate(sheet.width/2,sheet.height/2)
 g.scale(sheet.width/DECK.width,sheet.height/DECK.length)
 const white='#fff3da',amber='#ffc15e',ink='#18283a',blue='#435d73'
 function bar(x,z,w,l,c,angle=0){
   g.save();g.translate(x,z);g.rotate(angle);g.fillStyle=c;g.fillRect(-w/2,-l/2,w,l);g.restore()
 }
 function type(txt,x,z,h,c,align='center'){
   g.fillStyle=c;g.font='900 100px Arial, sans-serif';g.textAlign=align;g.textBaseline='middle'
   g.save();g.translate(x,z);g.scale(h/100,h/100);g.fillText(txt,0,0);g.restore()
 }
 function arc(z,r,w,c,start=0,end=TAU){
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(0,z,r,start,end);g.stroke()
 }
 bar(0,0,136,480,ink)
 for(let i=-8;i<8;i++)for(let j=-20;j<20;j++){
   const x=i*8.5+4.25,z=j*12+6
   const l=Math.round(32+rnd()*5+(Math.abs(x)>34?11:0))
   bar(x,z,8.43,11.91,'hsl(205,17%,'+l+'%)')
   bar(x,z-5.88,8.19,.095,'#afc3c8')
   bar(x-4.1,z,.08,11.75,'#869aa7')
   for(const s of [-1,1]){
     bar(x+s*3.38,z+5.28,1.0,.13,ink)
     bar(x+s*3.77,z+4.79,.12,.83,ink)
     bar(x+s*3.55,z-5.34,.49,.32,blue)
     bar(x+s*3.55,z-5.34,.29,.12,ink)
   }
   if(rnd()<.46){
     bar(x-2.7,z-4.93,1.24,.25,'#b1bbba')
     for(let a=0;a<6;a++)bar(x-3.2+a*.19,z-4.55,.09,.23,ink)
   }
 }
 for(const s of [-1,1]){
    bar(65*s,0,6,480,ink);bar(62*s,0,.52,480,amber)
    bar(58*s,0,.22,480,white);bar(49*s,0,1.3,480,ink)
    bar(34*s,0,4.2,480,ink);bar(34*s,0,2.3,480,blue)
    bar(31*s,0,.43,480,white);bar(30.25*s,0,.16,480,white)
    bar(23.6*s,0,.28,480,amber);bar(11.8*s,0,.3,480,'#bdc9cf')
    bar(7.9*s,0,.65,480,ink);bar(8*s,0,.16,480,white)
    for(let j=-240;j<240;j+=2.4)bar(s*65,j,.89,6.19,amber,.96*s)
    for(let j=-240;j<240;j+=12){
       bar(34*s,j+6,1.63,11.33,ink);bar(34*s,j+4,.38,6,amber)
       bar(54*s,j+6,3.46,9.6,blue)
       for(let k=0;k<9;k++)bar(54*s,j+2+k,.49,3.06,ink,1.57)
       bar(27*s,j+4,2.9,.34,white)
       bar(28.14*s,j+3,.59,1.68,white)
       for(let a=0;a<3;a++)bar(13.2*s,j+3+a*.64,2.43,.21,'#bacad0')
    }
    for(const z of [-218,-47,57,207]){
      type('0'+(z<0?'2':'1'),s*43,z,8,white)
      type('SKYTRACE',s*43,z+4.1,1.78,ink)
      bar(s*43,z+5.8,8.9,.31,amber)
    }
 }
 for(let z=-232;z<240;z+=12){
    bar(0,z,.58,6.6,white)
    if(Math.abs(z%48)<6)continue
    for(const s of [-1,1])bar(3.3*s,z,4.06,.96,amber,s*.58)
 }
 for(const [i,z] of bays.entries()){
    g.fillStyle='#415872';g.beginPath();g.arc(0,z,24,0,TAU);g.fill()
    arc(z,24,.36,white);arc(z,23.1,.56,ink);arc(z,21.3,2.86,ink)
    arc(z,18.7,.32,white);arc(z,16.25,.34,'#859ea9')
    arc(z,12,.22,'#9cb0b5');arc(z,8.5,.88,ink);arc(z,8.4,.14,white)
    arc(z,4,.14,'#9cb0b5')
    for(let a=0;a<48;a++){
      const t=a*TAU/48
      arc(z,21.37,1.91,a%6<2?amber:blue,t+.007,t+.119)
      arc(z,10,1.16,a%4===0?white:blue,t,t+.023)
      if(a%4===1){
         arc(z,14.61,2.82,'#52697a',t,t+.33)
         arc(z,18.13,.54,amber,t,t+.20)
      }
      if(a%6===0)bar(Math.cos(t)*20,z+Math.sin(t)*20,4.68,.41,ink,t)
    }
    for(const s of [-1,1]){
       bar(s*5.8,z,.64,9.6,white)
       bar(s*14.7,z,.37,5.6,white)
       bar(s*2.72,z-6.36,4.7,.7,amber,s*.34)
       bar(s*2.72,z+5.73,4.7,.7,amber,s*.34)
       for(let a=0;a<6;a++)bar(s*12.45,z-2.5+a,.37,2.6,amber,1.04*s)
    }
    type(i?'B':'A',0,z,7,white)
    type('L A U N C H',0,z+3.66,1.05,white)
    type('C L E A R',0,z-14.26,2.21,white)
    type('0'+(i+1),0,z+14.28,4.06,white)
 }
 const texture=new T.CanvasTexture(sheet);texture.anisotropy=12
 return texture
}
const floorShader=atm+`
 varying vec3 wp,wn;
 varying vec2 vUv;
 uniform sampler2D albedo;
 void main(){
   vec2 p=vec2(vUv.x-.5,.5-vUv.y)*vec2(136.,480.);
   vec3 n=vec3(0.,1.,0.);
   vec3 v=normalize(cameraPosition-wp);
   vec4 micro=texture2D(stone,p*.119);
   vec4 plate=texture2D(crag,p*vec2(.044,.021));
   vec3 base=texture2D(albedo,vUv).rgb;
   float rough=.47*micro.r+.35*plate.a+.18*micro.a;
   vec2 strip=abs(fract(p/vec2(8.5,12.)+.5)-.5);
   float gap=1.-smoothstep(.0,.012,min(strip.x,strip.y));
   float near=1.-smoothstep(28.,111.,distance(wp,cameraPosition));
   n.xz=(micro.rg-.5)*.065*near+plate.gb*.015;
   n=normalize(n);
   float lit=sunshine(wp,n)*pilotShade(wp,n)*skylight(wp);
   vec3 c=surfaceLight(base,n,.97,lit)*(.81+.33*rough);
   float glint=pow(max(0.,dot(n,normalize(sun+v))),59.+124.*rough);
   float veil=pow(1.-max(0.,dot(n,v)),3.);
   c=mix(c,mix(skyblue,horizon,.35),(.11+.23*veil)*(.74+rough*.38)*lit);
   c+=light*glint*lit*.59;
     float pools=wetness*smoothstep(.23,.82,texture2D(mist,p*.054).g);
     c=mix(c*.84,mix(horizon,skyblue,.39),pools*(.073+.37*veil))+.16*c*(1.-wetness);
     c+=light*glint*lit*pools*.55;
   c*=1.-gap*near*.23;
   vec3 d=wp-pilot;
   c*=1.-exp(-dot(d.xz,d.xz)*.084)*.59*(1.-smoothstep(7.,15.,-d.y));
   float along=fract(.022*p.y+clock*.81);
   float chase=(1.-smoothstep(.0,.26,along))*exp(-abs(abs(p.x)-34.)*1.18);
   c+=vec3(.07,.72,.96)*chase;
   gl_FragColor=vec4(air(c,wp),1.);
 }
`
// The outer pylons and the support piers leave a continuous, unobstructed
// 136 × 480 m landing surface. Only the top material is unique to the ship.
function hull(){
 const b=new MeshWriter()
 b.loft([[-47,54,359,0,8],[-34,89,421,0,4],[-18,121,473],[-9,133,480],[-1.22,136,480]],gun)
 b.box(0,-2.41,0,136,5.08,480,gun)
 b.box(0,-1.9,0,137,1.37,480.3,stone)
 b.box(0,-3.5,0,137.4,.33,480.5,brass,2)
 for(let z of bays){
    for(let j=0;j<16;j++){
       const a=j*TAU/16
       b.ring(0,.163,z,21.4,.24,.034,j%4===0?brass:cyan,9,1,0,0,0,a+.074,a+.255)
    }
 }
 for(const s of [-1,1]){
   for(let z=-228;z<240;z+=24){
      b.box(s*68,-1.05,z,3.36,1.72,21.4,coal)
      b.box(s*68,-.36,z,3.24,.78,19.93,ivory)
      b.box(s*68,.094,z,.54,.21,12.32,cyan,1)
      b.box(s*67.7,-8.4,z,3.9,7.53,15.7,stone)
      b.box(s*70,-8.6,z,1.6,4.32,8.2,ochre,2)
      b.beam([s*64,-7,z-10],[s*41,-34,z+5],1.8,coal,0,3.93)
      b.box(s*34,.156,z-8,.44,.064,3.12,cyan,1)
      for(let a=0;a<3;a++){
        b.box(s*61,.155,z-4+a*4,.46,.082,1.14,brass,1)
      }
   }
   for(let z of [-186,0,186]){
      const x=s*57
      b.column(x,-42,z,14,22,28,coal,12)
      b.column(x,-33,z,19,20,12,ivory,12)
      b.ring(x,-39,z,17,.75,2,cyan,16,1)
      b.column(x,-51,z,11,15,9,gun,16)
      b.column(x,-52,z,10,10,2,cyan,16,1)
      b.ring(x,-50,z,13,2.7,3.4,ochre,16,2)
      for(let a=0;a<10;a++){
        const t=a*PI*.2
        b.box(x+17*Math.cos(t),-37,z+17*Math.sin(t),3,13,1.36,stone,0,-t,0,-.38)
      }
   }
   for(const z of [-209,-121,-39,59,172,223]){
     const x=74*s,tall=z===-209||z===59,h=tall?29:10
     b.loft([[-16,16,26,x,z],[-1,13,18,x,z],[3,11,15,x,z],[7,8,9,x,z-2]],gun)
     b.box(x,2.6,z,12,2.53,17,ivory)
     b.box(x,4.1,z,11,.5,14,brass,2)
     b.column(x,4,z,2.6,1.45,h,coal,9)
     b.column(x,4+h,z,1.72,1.42,1.94,brass,9,1)
     b.beam([x-s*2,4,z-6],[x,4+h,z],1.18,ivory)
     b.beam([x-s*2,4,z+6],[x,4+h,z],1.18,ivory)
     b.box(x-s*1.94,4+h*.57,z,1.8,h*.42,2.2,orange)
     if(tall){
       b.column(x,5+h,z,.36,.29,11,coal,8)
       b.box(x,h+16,z,.84,1.17,.8,orange,1)
       b.box(x,h+1,z,11,1.55,1.54,ivory)
       b.box(x,h+1,z+.84,9.8,.89,.26,cyan,1)
       for(let sign of [-1,1]){
         b.beam([x,h,z],[x,2,z+sign*28],.19,gun)
         b.beam([x,h+6,z],[x,1,z+sign*37],.089,coal)
       }
     }
   }
 }
 // Asymmetric control bridge with a glazed observation room and antenna crown.
 const x=-87,z=-57
 b.loft([[-20,33,66,x,z],[4,27,52,x,z],[16,22,46,x-2,z],[47,14,28,x-3,z-8]],gun)
 b.loft([[11,27,46,x-1,z],[28,17,32,x-3,z-5]],ivory)
 b.loft([[40,21,36,x-3,z-9],[48,34,53,x-4,z-11]],stone)
 b.loft([[47,33,53,x-4,z-11],[55,38,59,x-4,z-11]],coal)
 b.box(x-4,55.4,z-11,39,1.47,59,ivory)
 b.box(x-4,48,z-11,34,.73,53,brass,2)
 for(let j=0;j<10;j++)b.box(x+14,52,z-29+j*4.25,.83,3.2,3.7,j%4?0x85dfff:0xffd17c,1)
 for(let j=0;j<6;j++)b.box(x-14+j*4.33,52,z+16.36,3.84,3.2,1,0x7ddde4,1)
 for(let j=0;j<4;j++){
    const h=[24,41,18,13][j]
    b.column(x-4,55,z+j*9-24,1.47,.23,h,coal,8)
    b.column(x-4,55+h,z+j*9-24,.43,.4,1.46,orange,7,1)
 }
 b.box(x-4,67,z-13,19,.74,3,stone)
 return b.mesh(buildingMat)
}
export class Airfield{
 constructor(scene){
   this.group=new T.Group()
   const deck=new T.Mesh(new T.PlaneGeometry(DECK.width,DECK.length),shader(vertex,floorShader,{albedo:uniform(paintDeck())}))
   deck.rotation.x=-PI/2;deck.position.y=.145
   const base=hull();base.layers.enable(2)
   this.group.add(base,deck)
   this.carriers=carriers.map(field=>{
     const ship=this.group.clone()
     scene.add(ship);return {field,ship}
   })
 }
 update(p,o){
   for(const {field,ship} of this.carriers){
      ship.visible=Math.hypot(field.x-p.x,field.z-p.z)<uni.sight.value+240
      ship.position.set(field.x-o.x,field.y,field.z-o.z)
   }
 }
}
