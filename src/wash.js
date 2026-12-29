import * as T from 'three'
import {shader,uniform,vec} from './graphics.js'
import {PI,TAU,random,ramp} from './math.js'
import {FOOT} from './rig.js'
import {legPose,WALK} from './locomotion.js'
import {MACH} from './flight.js'
const translucent={transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}
// An impulse is fixed to the contact point while the pilot accelerates away.
// A soft annulus rolls across the deck with small, ballistic grit above it.
function sprayGeometry(){
 const b=new T.BufferGeometry(),p=[],uv=[],index=[]
 const rng=random(345)
 for(let i=0;i<86;i++){
    const dir=rng()*TAU,seed=rng()
    for(let j=0;j<4;j++){
       p.push(Math.cos(dir),seed,Math.sin(dir));uv.push(j&1,j>>1)
    }
    const k=i*4
    index.push(k,k+1,k+2,k+1,k+3,k+2)
 }
 b.setIndex(index);b.setAttribute('position',new T.Float32BufferAttribute(p,3));b.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 return b
}
function spray(scene,mesh){
 const life=uniform(0),power=uniform(0),extra={life,power}
 const obj=new T.Group()
 const wave=new T.Mesh(new T.PlaneGeometry(2,2).rotateX(-PI/2),shader(`
    varying vec2 q;
    void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,`
    varying vec2 q;uniform float life,power;
    uniform sampler2D mist;uniform vec3 light,puff;
    void main(){
       float d=length(q),front=.098+.78*sqrt(life);
       if(d>1.)discard;
       vec2 drift=q*(1.34-life*.43);
       vec3 a=texture2D(mist,drift).rgb;
       float noise=.56*a.r+.235*a.g+.205*texture2D(mist,drift*3.63).b;
       float dist=abs(d-front-.173*(noise-.5));
       float haze=exp(-8.*dist)*(noise+.203)+.21*exp(-3.*d);
       float ring=exp(-dist*67.)+.227*exp(-abs(d-front*.642)*82.);
       float alpha=(1.-life)*(1.-smoothstep(.81,1.,d));
       vec3 color=mix(puff,vec3(.51,.87,1.),.31+.3*power);
       gl_FragColor=vec4(color+.15*light,(haze*.76+.29*ring)*alpha*min(power+.26,1.));
    }
 `,extra,translucent))
 wave.renderOrder=12;obj.add(wave)
 const g=new T.Mesh(mesh,shader(`
   uniform float life,power;
   varying float fade,seed;varying vec2 coord;
   void main(){
     seed=position.y;coord=uv;
     float f=min(1.,life*(1.03+seed*.85));
     float distance=(.06+f*(1.44-f*.57))*(.42+seed*.67);
     vec3 p=vec3(position.x*distance,.74*f*(1.-f)*(.41+seed),position.z*distance);
     vec4 v=modelViewMatrix*vec4(p,1.);
     float size=.29+1.95*power;
     v.xy+=(uv-.5)*min(size,1.45)*(.61+.4*f)*(.5+seed);
     gl_Position=projectionMatrix*v;
     fade=(1.-f)*(.23+.33*power);
   }
 `,`
    varying vec2 coord;varying float fade,seed;
    uniform vec3 light,puff;uniform sampler2D mist;
    void main(){
      vec2 q=coord-.5;
      float m=texture2D(mist,q*.75+seed).g;
      float a=1.-smoothstep(.05,.54,length(q)+.23*(m-.51));
      vec3 c=mix(puff,light,.24)+.12;
      gl_FragColor=vec4(c,fade*a);
    }
 `,extra,translucent))
 g.frustumCulled=false;g.renderOrder=13;obj.add(g)
 obj.visible=false;scene.add(obj)
 return {obj,power,life,at:vec(),start:-100,len:1}
}
export class WakeEffects{
 constructor(scene){
   const mesh=sprayGeometry()
   // Two heel trails per interval last half a second. Retain six pairs
   // plus the initial impulse so they fade instead of popping out in view.
   this.pool=Array.from({length:13},()=>spray(scene,mesh));this.curr=0
   this.front=new T.Mesh(new T.CylinderGeometry(1,.061,1,112,23,true).translate(0,.5,0).rotateX(PI/2),
      shader(`
        varying vec2 v;
        void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,`
        varying vec2 v;uniform float energy,clock;
        uniform sampler2D mist;uniform vec3 puff,light;
        void main(){
           vec2 radial=vec2(cos(v.x*6.283185),sin(v.x*6.283185));
           vec2 uv=radial*(.31+.47*v.y)+vec2(0.,clock*.053);
           vec3 m=texture2D(mist,uv).rgb;
           float n=.61*m.r+.21*m.b+.18*texture2D(mist,uv*4.8+clock*.037).r;
           float u=v.y-.168*(n-.5);
           float rim=exp(-abs(u-.658)*67.)+.56*exp(-abs(u-.728)*116.);
           float shaft=texture2D(mist,radial*2.63+v.y*.061).r;
           float clouds=smoothstep(.081,.59,u)*(1.-smoothstep(.641,.94,u))*(n+.285);
           float a=energy*(.38*rim+.54*clouds*(.61+shaft*.84));
           gl_FragColor=vec4(mix(puff,vec3(.782,.914,1.),.61)+light*.19,a);
        }
      `,{energy:uniform(0)},translucent))
   this.front.visible=false;this.front.renderOrder=14;scene.add(this.front)
   this.lastPulse=0;this.lastTouch=0;this.lastLift=0
 }
 emit(p,t,strength,side=0){
   const a=this.pool[this.curr++%this.pool.length]
   const floor=Number.isFinite(p.ground)&&p.ground>-1e4?p.ground:p.y-FOOT
   const boot=side?legPose(p,side):null
   const lateral=boot?.footX||0,reach=boot?-boot.footZ:0
   a.at.set(p.x+lateral*Math.cos(p.yaw)+reach*Math.sin(p.yaw),floor+.315,p.z+lateral*Math.sin(p.yaw)-reach*Math.cos(p.yaw))
   a.start=t;a.len=.325+.77*strength
   a.power.value=strength;a.obj.scale.setScalar(1.62+strength*19.25)
 }
 update(p,t,o,reset,hide){
   if(reset||t<this.time){
      for(let a of this.pool)a.start=-100
      this.dashing=false
   }
   if((reset||p.ignition>this.lastLift)&&p.ignition>.1)this.emit(p,t-(1-p.ignition)/.85,1)
   if((reset||p.impact>this.lastTouch)&&p.impact>.1)this.emit(p,t-(1-p.impact)/2.15,.59)
   if(p.grounded&&p.dashHeld){
     if(!this.dashing)this.emit(p,t,.56)
     else if(p.speed>WALK&&t-this.lastSkate>.084){
       this.emit(p,t,.224,p.stepSide||1)
       this.emit(p,t,.224,-(p.stepSide||1))
       this.lastSkate=t
     }
     if(!this.dashing)this.lastSkate=t
   }else if(p.grounded&&p.stepPulse>this.lastPulse&&p.speed>2)this.emit(p,t,.084+.115*ramp(4,WALK,p.speed),p.stepSide)
   this.dashing=p.grounded&&p.dashHeld
   this.lastPulse=p.stepPulse;this.lastLift=p.ignition;this.lastTouch=p.impact;this.time=t
   for(let a of this.pool){
     const age=(t-a.start)/a.len
     a.obj.visible=age>=0&&age<1
     if(a.obj.visible){
       a.obj.position.copy(a.at).sub(o)
       a.life.value=age
     }
   }
   const burst=1-p.shock,wing=ramp(MACH-48,MACH+10,p.speed)*ramp(MACH+46,MACH+2,p.speed)
   const g=this.front
   g.visible=!hide&&(p.shock>0||wing>.01)
   if(g.visible){
     const front=burst<1?burst:0
     g.position.set(p.x-o.x,p.y,p.z-o.z)
     g.rotation.set(p.pitch,-p.yaw,p.bank+p.roll,'YXZ')
     g.translateZ(-8+front*15)
     const size=12+front*22
     g.scale.set(size,size*.891,14+front*4.2)
     g.material.uniforms.energy.value=.24*wing+ramp(0,.124,front)*ramp(.94,.19,front)
   }
 }
}
