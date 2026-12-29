import * as T from 'three'
import {AlloyWriter} from './armour.js'
import {hardNormal} from './geometry.js'
import {uni,uniform,vec,shader} from './graphics.js'
import {Avionics} from './avionics.js'
import {PI,TAU,clamp,lerp,ramp} from './math.js'

const basalt=0x182432,steel=0x607382,grey=0x45505d,graphite=0x283646,black=0x08101b,
 gold=0xffb756,red=0xd94c32,white=0xe6fbff,ice=0x80eeff,teal=0x28baaf
// The cabin uses a short lens and its own depth range. Rendering on top of
// the world into the same MSAA target keeps the silhouettes antialiased and
// retains all of the exterior depth information for haze and shafts.
const lens=`
 varying vec2 tc;
 varying vec4 paint;
 varying vec3 pos;
 attribute vec4 surface;
 void main(){
   vec4 view=modelViewMatrix*vec4(position,1.);
   gl_Position=projectionMatrix*view;
   // Keep depth affine in 1/w so intersecting panels pass the correct test.
   gl_Position.z=-.839*gl_Position.w-.83;
   tc=uv;paint=surface;pos=view.xyz;
 }
`
const interior=hardNormal+`
 varying vec4 paint;
 varying vec3 pos;
 uniform sampler2D stone;
 uniform vec3 cabinSun,light,skyblue;
 uniform float night;
 void main(){
    vec3 n=faceNormal(pos),v=normalize(-pos);
    vec2 uv=vec2(pos.x+.34*pos.z,pos.y+.43*pos.z);
    float rough=texture2D(stone,uv*vec2(.997,.189)).r;
    float key=max(0.,dot(n,cabinSun));
    float shine=pow(max(0.,dot(n,normalize(cabinSun+v))),46.);
    float rim=pow(1.-clamp(dot(v,n),0.,1.),3.);
    vec3 c=paint.rgb*(vec3(.365,.419,.487)+.24*n.y+light*(.56*key))*(.9+.16*rough);
    c+=vec3(.146,.193,.217)*max(0.,n.y)*(.77+.23*rough)+light*shine*.43+rim*vec3(.11,.14,.17);
    c+=vec3(.027,.087,.121)*smoothstep(2.,9.,-pos.y)*max(0.,.34-n.y);
    c*=1.-.29*night;
    if(paint.a>.5)c=paint.rgb*1.18;
    gl_FragColor=vec4(c,1.);
 }
`
const monitor=`
 varying vec2 tc;
 uniform sampler2D panel;
 uniform float layer;
 void main(){
    vec4 c=texture2D(panel,tc);
    if(layer<.5){
       float effect=.95+.05*smoothstep(0.,.014,min(min(tc.x,tc.y),min(1.-tc.x,1.-tc.y)));
       c.rgb=c.rgb*effect+vec3(.011,.024,.037)*tc.y;
    }
    gl_FragColor=c;
 }
`
function struts(b){
 for(const s of [-1,1]){
   // An overhead bow carries the canopy locks. Each post angles outwards
   // below eye level, leaving the forward sight line and both tapes clear.
   const pts=[[8.4,10.77,-15.27],[11.98,8.32,-15.9],[13.88,4.63,-16.5],[15.24,-3.37,-16.32],[12.1,-7.13,-15.11]]
   const bow=pts.map(([x,y,z])=>[x*s,y,z])
   for(let j=1;j<bow.length;j++){
     const a=bow[j-1],c=bow[j]
     const edge=(p,x,z)=>[p[0]+s*x,p[1],p[2]+z]
     b.beam(a,c,1.02,black,0,.88)
     b.beam(edge(a,-.12,.34),edge(c,-.12,.34),.67,grey,0,.42)
     b.beam(edge(a,-.48,-.08),edge(c,-.48,-.08),.14,steel,0,.87)
     b.beam(edge(a,.56,.12),edge(c,.56,.12),.166,basalt,0,.44)
     b.beam(edge(a,-.366,.598),edge(c,-.366,.598),.067,gold,0,.053)
     if(j>1)b.beam(edge(a,.282,.51),edge(c,.282,.51),.116,black,0,.124)
     b.box(a[0],a[1],a[2]+.23,1.119,.62,.929,basalt,0,0,0,s*.23)
     b.box(a[0],a[1],a[2]+.714,.47,.13,.074,j===2?gold:ice,1,0,0,s*.23)
   }
   for(let k=0;k<8;k++){
     let y=3.61-.798*k,x=14.04+.137*k
     b.box(s*(x-.08),y,-15.82,.19,.19,.221,k===1||k===6?gold:black)
     b.box(s*(x-.09),y,-15.683,.076,.101,.027,k===4?teal:steel)
   }
   b.beam([s*12,8.33,-15.96],[s*22.9,5.58,-16.1],1.05,black,0,.7)
   b.beam([s*12,8.23,-15.56],[s*22.9,5.43,-15.66],.54,steel,0,.16)
   b.beam([s*14.68,2.54,-16.51],[s*19.42,-3.28,-13.42],.34,basalt)
   b.beam([s*14.52,2.723,-16.411],[s*19.42,-3.28,-13.18],.13,steel)
   b.beam([s*12.94,-3.72,-14.21],[s*23.33,-1.96,-11.74],1.36,black,0,1.08)
   b.beam([s*12.94,-3.06,-14.21],[s*23.33,-1.3,-11.74],.245,steel)
   b.plate(0,0,-15.86,[[11.44*s,-6.9],[16*s,-2.68],[22*s,-3.15],[29*s,-11.72],[9.5*s,-11.85]],1.08,graphite)
   b.beam([s*3.8,-5.12,-15.93],[s*12.85,-4.81,-14.58],1.4,black,0,.63)
   b.beam([s*3.8,-4.81,-15.93],[s*12.85,-4.51,-14.58],.7,grey,0,.176)
   b.plate(0,0,-17.37,[[5*s,-10.4],[7*s,-5.61],[11.6*s,-5.25],[16*s,-7.59],[18*s,-13.8],[1.5*s,-13.8]],1.34,basalt)
   b.beam([s*6.62,-5.11,-15.01],[s*11.76,-4.67,-14.39],.068,ice,1,.083)
   for(let i=0;i<5;i++){
     const x=11.37+.55*i
     b.box(x*s,-5.46+.092*i,-13.46,.436,.389,.216,black)
     b.box(x*s,-5.42+.092*i,-13.32,.26,.209,.071,i===0?gold:i===1?teal:steel,i<2?1:0)
   }
   // Curved foot of the instrument cowling, with a row of split fasteners.
   b.beam([s*4.59,-4.96,-15.83],[s*4.84,-9.49,-15.53],.49,graphite,0,.29)
   for(let i=0;i<7;i++){
     b.box(s*(.673+i*.59),-4.757,-15.69,.427,.137,.051,i<5?ice:gold,1)
   }
 }
 b.box(0,-11.06,-18.93,32,9.16,1.68,black)
 b.plate(0,0,-16.39,[[-6.47,-8.61],[-4.46,-4.67],[-3.96,-4.36],[3.96,-4.36],[4.46,-4.67],[6.47,-8.61]],1.25,graphite)
 b.box(0,-4.438,-16.43,8.12,.22,1.47,grey)
 b.box(0,-4.353,-16.37,6.72,.05,1.02,black)
 b.box(0,-4.82,-15.72,8.95,.56,.22,black)
 b.box(0,-4.79,-15.48,.9,.25,.06,gold,1)
 for(let s of [-1,1]){
    b.beam([s*4.36,-4.668,-15.83],[s*5.68,-6.89,-14.52],.189,steel)
    b.beam([s*4.31,-4.75,-15.719],[s*5.49,-6.83,-14.469],.06,gold)
 }
}
function display(scene,mat,panel,index){
 const group=new T.Group(),s=index-1,mid=!s
 const w=mid?6.87:5.19,h=mid?3.47:3.04
 group.position.set(s*7.93,mid?-6.99:-6.65,mid?-15.49:-14.38)
 group.rotation.set(.23,-s*.299,s*.068,'YXZ')
 scene.add(group)
 const b=new AlloyWriter()
 b.box(0,0,-.212,w+1.69,h+1.13,.764,graphite)
 b.box(0,0,.105,w+.42,h+.446,.319,black)
 b.box(0,0,.268,w+.123,h+.123,.07,steel)
 for(let side of [-1,1]){
    for(let k=0;k<5;k++){
       const y=(k-2)*.678,x=side*(w*.5+.52)
       b.box(x,y,.164,.457,.425,.266,black)
       b.box(x,y,.334,.347,.294,.094,k===3?gold:grey)
       b.box(x,y,.393,.175,.04,.031,k===0?ice:white,k===0?1:0)
    }
    for(let y of [-1,1]){
       const z=b.p.length
       b.column(0,0,0,.159,.139,.23,steel,8)
       b.move(z,side*(w*.5+.57),y*(h*.5+.289),.17,0,PI/2)
       b.box(side*(w*.5+.57),y*(h*.5+.289),.434,.159,.036,.036,black,0,0,0,.54)
    }
 }
 for(let i=0;i<9;i++){
    b.box((i-4)*w*.096,h/2+.306,.15,w*.079,.163,.167,black)
    b.box((i-4)*w*.096,h/2+.302,.257,w*.064,.075,.057,i%4?steel:gold,i%4?0:1)
 }
 group.add(b.mesh(mat))
 const geometry=new T.PlaneGeometry(w,h)
 const u=geometry.attributes.uv
 for(let i=0;i<u.count;i++)u.setX(i,(index+.003+.994*u.getX(i))/3)
 const face=new T.Mesh(geometry,panel)
 face.position.z=.314;group.add(face)
 return group
}
function control(scene,mat,s){
 const b=new AlloyWriter()
 b.column(0,-1.14,0,.651,.486,2.8,black,8)
 b.column(0,.19,0,.542,.574,1.36,graphite,10)
 for(let i=0;i<6;i++)b.ring(0,.297+.156*i,0,.535,.085,.078,black,12)
 b.box(0,1.77,0,s>0?1.35:2.61,1.15,1.11,graphite)
 b.box(0,2.35,.03,s>0?1.063:2.42,.24,.97,steel)
 b.box(0,1.84,.602,s>0?.86:2.27,.784,.16,black)
 if(s>0){
   b.box(0,2.471,.051,.577,.274,.568,red)
   b.box(-.301,1.849,.869,.292,.469,.332,grey)
   b.box(.162,1.921,.733,.213,.157,.061,gold,1)
 }else{
   for(let i=-3;i<=3;i++)b.box(i*.262,1.84,.751,.119,.51,.122,i>1?gold:i<0?ice:steel,i===1?0:1)
 }
 const mesh=b.mesh(mat)
 scene.add(mesh);return mesh
}
export class Cockpit{
 constructor(){
   this.scene=new T.Scene()
   this.camera=new T.PerspectiveCamera(2*Math.atan(10/16)*180/PI,1,.35,78)
   this.sun=vec()
   this.readout=new Avionics()
   const mat=shader(lens,interior,{cabinSun:uniform(this.sun)},{side:T.DoubleSide})
   const panel=shader(lens,monitor,{panel:uniform(this.readout.instruments.texture),layer:uniform(0)})
   const b=new AlloyWriter()
   struts(b);this.scene.add(b.mesh(mat))
   this.panels=[0,1,2].map(k=>display(this.scene,mat,panel,k))
   this.controls=[-1,1].map(s=>control(this.scene,mat,s))
   const glass=shader(lens,monitor,{panel:uniform(this.readout.glass.texture),layer:uniform(1)},{transparent:true,depthWrite:false})
   this.hud=new T.Mesh(new T.PlaneGeometry(25.6,12.16),glass)
   this.hud.position.set(0,.64,-19.8);this.scene.add(this.hud)
 }
 update(p,t,v,viewCam,force,combat){
   const cam=this.camera,aspect=viewCam.aspect
   cam.aspect=aspect;cam.updateProjectionMatrix()
   this.scene.scale.x=clamp(aspect/1.778,.265,1.55)
   this.hud.scale.x=clamp(1.778/aspect,1,1.05)
   const jet=ramp(.06,1,p.jet||0),compact=aspect<1.08
   const gaugeHeight=clamp(.23+.85*aspect,.56,1)
   for(const panel of this.panels){
      panel.scale.y=gaugeHeight
      panel.position.y=(panel===this.panels[1]?-6.99:-6.65)+1.44*(1-gaugeHeight)
   }
   // Subtle parallax only from deliberate free look and steering.
   cam.rotation.set(clamp(v.pitch||0,-.61,.61)*.25,-clamp(v.yaw||0,-1.3,1.3)*.23,0,'YXZ')
   cam.position.set(p.turn*.129,.125*jet,0)
   this.sun.copy(uni.sun.value).transformDirection(viewCam.matrixWorldInverse)
   this.controls[0].position.set(-9.36,-8.11,-10.44)
   this.controls[1].position.set(9.45,-8.13,-10.63)
   this.controls[0].rotation.x=-.47*clamp(p.speed/340)
   this.controls[1].rotation.set(p.pitch*.34,0,-p.turn*.287)
   this.readout.update(p,t,v.goal,force,compact,combat)
 }
}
