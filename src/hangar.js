import * as T from 'three'
import {Mecha} from './mech.js'
import {shader,vec,uni,atm,setSky,vertex} from './graphics.js'
import {MeshWriter,buildingMat,hardNormal,solidVert} from './geometry.js'
import {PI,TAU,random} from './math.js'
import {BOOT_HEIGHT} from './rig.js'
// The normalised bounds of a complete turn at the 33 m inspection distance
// and 37 degree vertical field of view. The tall dorsal vanes sit above the
// pilot, so the centre of the projected envelope is above the waist.
const envelopes=[
  {span:1.076,up:.57,down:.38},
  {span:1.108,up:.595,down:.38},
  {span:.948,up:.443,down:.38}
]
export const views=[
  {label:'全身',yaw:PI-.51,pitch:-.061,dist:33,spin:true},
  {label:'头部',yaw:PI-.28,pitch:-.057,dist:10.5,spin:false},
  {label:'背部',yaw:-.38,pitch:-.131,dist:15.5,spin:false}
]
export function frameHangar(c,v,frame,width,height){
  const area=v.area||{left:0,top:0,width,height}
  const near=v.shot>0
  const body=envelopes[frame]
  const fit=near?Math.max(height/area.height,(v.shot===1?.97:1.24)*height/area.width):
    Math.max((body.up+body.down)*height/area.height,body.span*height/area.width)
  const radius=v.dist*fit
  // Widen the lens instead of moving through the maintenance walkway.
  const d=Math.min(radius,33.5),h=-v.pitch
  const anchor=v.shot===1?5.12:v.shot===2?3.44:2.15
  c.fov=2*Math.atan(Math.tan(37*PI/360)*radius/d)*180/PI
  c.position.set(-Math.sin(v.yaw)*Math.cos(h),Math.sin(h),Math.cos(v.yaw)*Math.cos(h)).multiplyScalar(d)
  c.position.y=Math.max(c.position.y+(near?anchor:0),-4.94)
  c.lookAt(0,anchor,0)
  const dx=(width-area.width)/2-area.left
  const bias=near?0:(body.up-body.down)*.5*height/fit
  const dy=(height-area.height)/2-area.top-bias
  c.setViewOffset(width,height,dx,dy,width,height)
  c.updateMatrixWorld()
}
export class Hangar{
 constructor(stage,cfg){
    this.stage=stage
    this.scene=new T.Scene()
    this.mecha=new Mecha(this.scene,cfg)
    this.mecha.root.position.y=BOOT_HEIGHT-5.398
    this.cam=new T.PerspectiveCamera(42,1,.35,360)
    const dome=new T.Mesh(new T.SphereGeometry(280,16,14),shader(vertex,`
      varying vec3 wp;
      void main(){
        vec3 d=normalize(wp-cameraPosition);
        float sky=smoothstep(-.35,.6,d.y);
        vec3 c=mix(vec3(.18,.29,.39),vec3(.024,.086,.16),sky);
        c+=vec3(.07,.155,.219)*exp(-d.y*d.y*8.);
        float u=atan(d.x,d.z)*16./3.14159265;
        c+=vec3(.029,.034,.046)*smoothstep(.79,1.,fract(u));
        gl_FragColor=vec4(c,1.);
      }`,{}, {side:T.BackSide}))
    this.scene.add(dome)
    const deck=new MeshWriter(),walls=new MeshWriter(),rnd=random(887)
    const ground=new T.Mesh(new T.PlaneGeometry(234,234),shader(vertex,atm+`
       varying vec3 wp;
       void main(){
          vec2 a=wp.xz;
          float r=length(a);
          vec2 g=abs(fract(a*.136)-.5)/max(fwidth(a*.136),vec2(.0001));
          float line=1.-min(min(g.x,g.y),1.);
          vec3 c=mix(vec3(.069,.131,.18),vec3(.173,.266,.328),smoothstep(23.,87.,r));
          float glow=pow(max(0.,cos(atan(a.x,a.y)*16.)),9.);
          c+=vec3(.13,.20,.24)*glow*smoothstep(19.,38.,r);
          c+=line*.052;
          c+=vec3(.027,.076,.127)*exp(-r*.018);
          c+=vec3(.046,.084,.082)*smoothstep(3.,14.,r)*exp(-r*.065);
          gl_FragColor=vec4(c,1.);
       }
    `))
    ground.rotation.x=-PI/2;ground.position.y=-5.76
    this.scene.add(ground)
    deck.column(0,-5.84,0,11,10.2,.42,0x304457,96)
    deck.column(0,-5.433,0,7.79,7.77,.057,0x28394b,96)
    deck.ring(0,-5.374,0,6.57,.024,.027,0x87acbf,96)
    deck.ring(0,-5.475,0,10.39,.084,.087,0x7ff6ff,80,1)
    deck.ring(0,-5.39,0,8.31,.046,.032,0xb0dcff,72,1)
    deck.ring(0,-5.391,0,5.8,.073,.04,0x111d29,52)
    for(let i=0;i<64;i++){
       const a=i*TAU/64
       deck.box(9.64*Math.cos(a),-5.36,9.64*Math.sin(a),i%8?.31:1.03,.057,.11,i%8?0xc1d6ef:0xff994b,i%8?0:1,-a)
    }
    for(let i=0;i<12;i++){
       let t=i*PI/6
       deck.ring(0,-5.34,0,7.85,.14,.067,0x6992a1,16,0,0,0,0,t,t+.4)
       deck.ring(0,-5.341,0,7.24,.074,.022,0xff9c4a,12,1,0,0,0,t+.33,t+.38)
       deck.box(Math.cos(t)*7.19,-5.336,Math.sin(t)*7.19,.86,.036,.041,0x152437,0,-t)
       for(let ii=0;ii<8;ii++){
         const a=t+.015*ii+.043
         deck.box(Math.cos(a)*8.82,-5.37,Math.sin(a)*8.82,.367,.042,.088,0x08141a,0,-a-.32)
       }
       for(let j=0;j<6;j++){
         let a=t+j*.031
         deck.box(18*Math.cos(a),-5.64,18*Math.sin(a),1.2,.13,.17,0x77eaff,1,-a)
       }
    }
    for(let i=0;i<16;i++){
       const a=TAU*i/16,r=54
       const box=(x,y,z,w,h,d,col,tag=0,pitch=0)=>{
          const begin=walls.p.length
          walls.box(x,y,z,w,h,d,col,tag,0,pitch)
          walls.move(begin,0,0,0,a)
       }
       box(0,12,r,22,36,1,0x0c1729)
       box(0,3,r-1,19,16,.84,0x213448)
       for(let j=0;j<9;j++){
         box(0,-4.38+j*1.705,r-1.57,18,1.54,.27,j===8?0x334b64:0x263b51)
         box(0,-4.32+j*1.705,r-1.72,.15,1.56,.19,0x071321)
       }
       for(let j=0;j<6;j++){
         box(-7.63+j*3.08,13.5,r-1.37,2.81,2.68,.61,0x64b9d9,j===i%4?0:1)
         box(-7.63+j*3.08,13.25,r-1.73,2.84,.075,.38,0x243849)
       }
       for(let s of [-1,1]){
         box(s*8.88,6,r-2.84,1.7,25,4.38,0x35495e)
         box(s*8.88,5,r-5.09,1.24,23,1.02,0x122638)
         box(s*8.88,7,r-5.68,.25,12,.21,0x86dcff,1)
         box(s*8.84,-2,r-5.4,2.14,8,2.31,0x405161)
         box(s*8.89,-1.29,r-6.67,1.86,1.03,.31,0xec9451,1)
         box(s*8.88,16,r-8.67,1.23,16,1.88,0x374961,0,-.72)
         for(let j=0;j<5;j++)box(s*8.91,2.56+j*.51,r-5.86,.52,.129,.26,0x112a3f)
         box(s*5.81,9.7,r-2.75,4,.27,.38,0xffc377,1)
         box(s*5.77,9.23,r-2.49,5.76,.089,.27,0x6d859b)
       }
       box(0,10.67,r-2.65,16.85,.9,2.63,0x0c1e32)
       box(0,16.71,r-2.4,22.08,2.51,3.02,0x3f5f75)
       box(0,17.05,r-4.19,21.64,.114,.28,0x82cde2,1)
       box(0,4.35,r-12.71,16.5,.63,3.3,0x243643)
       box(0,4.06,r-14.036,16.13,.13,.21,0x80bdcc,1)
       for(let j=0;j<9;j++)box(-8+j*2,5.52,r-14.1,.104,1.89,.11,0x427196)
       box(0,6.44,r-14.1,16.1,.114,.13,0x4b8294)
       for(let j=0;j<2+i%4;j++){
         let x=rnd()*13-6.5,z=25+10*rnd(),w=2+rnd()*1.8,y=-5.76+w*.47
         box(x,y,z,w,w*.94,w,0x1b2e3d)
         box(x,y,z-w*.5,w*.77,w*.68,.18,0x304555)
         box(x,y+.25*w,z-w*.5-.14,w*.48,.104,.079,0xffa95d,1)
       }
    }
    const shell=walls.mesh(shader(solidVert,atm+hardNormal+`
      varying vec4 paint;varying vec3 wp,local;
      void main(){
        if(length(wp.xz)<38. && dot(wp.xz,cameraPosition.xz)>.0)discard;
        vec3 n=faceNormal(wp);
        float h=wp.y;
        vec3 c=paint.rgb*(.52+.41*max(0.,dot(n,normalize(vec3(.1,.8,-.4)))));
        c+=vec3(.01,.032,.059)+vec3(.082,.139,.185)*exp(-sq(h-8.)*.028);
        c+=vec3(.07,.14,.164)*exp(-abs(h+4.)*.33);
        c+=.07*texture2D(stone,(wp.xz+wp.y)*.067).g;
        if(paint.w>.5)c=paint.rgb*.93;
        c=mix(c,vec3(.13,.208,.305),.24+.12*smoothstep(45.,79.,length(wp-cameraPosition)));
        gl_FragColor=vec4(c,1.);
      }
    `,{}, {side:T.DoubleSide}))
    this.scene.add(shell)
    const hangar=deck.mesh(buildingMat);this.scene.add(hangar);hangar.layers.enable(2)
 }
 render(v,t,dt){
    if(v.spin)v.yaw-=dt*.23
    const sc=this.stage,m=this.mecha,c=this.cam
    m.configure(sc.config);m.pose({},t,true)
    frameHangar(c,v,sc.config.frame,innerWidth,innerHeight)
    setSky(0,0,0);uni.sun.value.set(-.63,.75,-.4).normalize()
    uni.pilot.value.copy(this.mecha.root.position)
    uni.clock.value=t
    sc.shadows.update(sc.pipe.renderer,this.scene,vec(0,0,0),m,false)
    sc.pipe.render(this.scene,c,{rush:0,boost:0,bloom:1.1,flash:0})
 }
}
