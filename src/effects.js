import * as T from 'three'
import {TAU,PI,ramp,lerp,clamp,random,wrap,angle,damp,dist} from './math.js'
import {MeshWriter,buildingMat} from './geometry.js'
import {WakeEffects} from './wash.js'
import {shader,uni,uniform,rgb,vec,atm} from './graphics.js'
const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true}
const square=new T.PlaneGeometry(2,2)
square.userData.shared=true
function aura(parent,width,height,color,bright=1,order=17){
 const obj=new T.Mesh(square,shader(`
   varying vec2 p; uniform vec2 wh;
   void main(){
     vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
     center.xy+=position.xy*wh;
     gl_Position=projectionMatrix*center;p=position.xy;
   }
 `,`
   uniform vec3 glow;uniform float jetPower;
   varying vec2 p;
   void main(){
     float d=length(p),h=max(0.,1.-d);
     vec3 c=glow*(.49*h*h*h+.44*exp(-d*6.5))+vec3(1.)*exp(-d*d*59.)*.87;
     gl_FragColor=vec4(c*jetPower*(1.-smoothstep(.62,1.,d)),1.);
   }
 `,{wh:uniform(new T.Vector2(width,height)),glow:uniform(color),jetPower:uniform(bright)},additive))
 obj.frustumCulled=false;obj.renderOrder=order
 parent.add(obj);return obj
}
const cone=new T.CylinderGeometry(.03,.55,1,32,28,true).translate(0,.5,0).rotateX(PI/2)
cone.userData.shared=true
function plume(parent,c){
 let o=new T.Mesh(cone,shader(`
   varying vec2 coord;uniform float clock,heat;
   void main(){
     coord=uv;
     vec3 q=position;
     float diamonds=sin(uv.y*25.-min(uv.y*11.,1.)*.32*sin(clock*26.));
     q.xy*=1.+.146*diamonds*smoothstep(.0,.13,uv.y);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
   }
 `,`
   varying vec2 coord;uniform vec3 jet;uniform float clock,heat;
   void main(){
     float r=coord.y;
     float bands=sin((r*r-r*1.73)*44.+clock*16.)*.099+.833;
     float a=(1.-r)*(1.-r)*bands;
     float k=pow(max(0.,cos(25.*r-.27*sin(clock*23.))),6.);
     vec3 gas=mix(jet,vec3(.196,.278,1.),smoothstep(.284,.764,r));
     gl_FragColor=vec4((gas*(1.31+.27*k)+vec3(.5)*a+vec3(.32)*k)*a*heat,1.);
   }
 `,{jet:uniform(c),heat:uniform(.8)},additive))
 o.renderOrder=16;parent.add(o);return o
}
// A very short pressure cone travels aft when the engines enter afterburner.
// It is built in the flight frame so looking back or orbiting shows the
// expanding cone from the side instead of a fixed graphic on the screen.
function pressure(scene,fire){
 const g=new T.CylinderGeometry(1,.29,1,96,16,true).translate(0,.5,0).rotateX(PI/2)
 const obj=new T.Mesh(g,shader(`
   varying vec2 data;varying vec3 world;
   void main(){
     data=uv;vec4 vertex=modelMatrix*vec4(position,1.);
     world=vertex.xyz;
     gl_Position=projectionMatrix*viewMatrix*vertex;
   }
 `,`
   varying vec2 data;varying vec3 world;
   uniform float clock,energy;uniform vec3 fire;
   uniform sampler2D mist;
   void main(){
     float t=data.y;
     vec2 ang=vec2(sin(data.x*6.2831853),cos(data.x*6.2831853));
     vec2 q=ang*(.51-.27*t)+vec2(.014,-.011)*clock;
     float v=texture2D(mist,q).g;
     float fine=texture2D(mist,q*2.8+v*.142).r;
     float trail=texture2D(mist,ang*2.1+t*.028).g;
     float ring=t-.117*v-.041*fine;
     float width=.072+.171*fine;
     float band=1.-smoothstep(.0,width,abs(ring-.551));
     float shock=exp(-246.*abs(ring-.55))+.43*exp(-286.*abs(ring-.39));
     vec3 c=mix(fire,vec3(.884,.949,1.),.66);
     float plume=(.327*band*band+.325*shock)*(.333+v+trail*.17);
     plume+=.175*pow(trail,3.)*sin(t*3.14159265);
     gl_FragColor=vec4(c*plume*energy,1.);
   }
 `,{energy:uniform(0),fire:uniform(fire)},additive))
 obj.visible=false;obj.renderOrder=12;scene.add(obj)
 return obj
}
// A strip built from past attachment point positions, not a screen-space
// streak. It persists through sharp turns and origin changes.
class Wake{
 constructor(scene,fire,tip){
   this.tip=tip
   this.len=tip?43:34
   let g=new T.BufferGeometry()
   const pos=new Float32Array(this.len*6),uv=new Float32Array(this.len*4),idx=[]
   this.nodes=Array.from({length:this.len},()=>vec())
   this.last=-1
   for(let i=0;i<this.len;i++){
      uv.set([0,i/(this.len-1),1,i/(this.len-1)],i*4)
      let j=i*2
      if(j)idx.push(j-2,j-1,j,j-1,j+1,j)
   }
   this.attr=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage)
   g.setAttribute('position',this.attr);g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(idx)
   this.alpha=uniform(0)
   const m=shader(`
     varying vec2 c;
     void main(){c=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
   `,`
     varying vec2 c;uniform vec3 fire;uniform float alpha;
     void main(){
       float k=abs(c.x*2.-1.);
       float f=1.-c.y;
       vec3 col=mix(fire,vec3(.29,.41,1.),c.y*.84);
       col=col*(.63*exp(-6.*k)+.25*(1.-k)*(1.-k)) + vec3(.88,.93,1.)*exp(-34.*k);
       gl_FragColor=vec4(col*alpha*f*f,1.);
     }
   `,{fire:uniform(fire),alpha:this.alpha},additive)
   this.obj=new T.Mesh(g,m);this.obj.frustumCulled=false;this.obj.renderOrder=15;scene.add(this.obj)
   this.pt=vec();this.dir=vec();this.camera=vec();this.side=vec();this.center=vec()
 }
 update(t,node,cam,origin,amt,speed,force){
   const h=node.getWorldPosition(this.pt).add(origin)
   const history=this.nodes
   if(force||this.last<0||t<this.last||history[0].distanceTo(h)>58){
      for(let p of history)p.copy(h)
      this.last=t
   }
   const step=this.tip?.019:.012
   let n=Math.min(this.len-1,Math.floor((t-this.last)/step))
   if(n>0){
      for(let i=this.len-1;i>=n;i--)history[i].copy(history[i-n])
      for(let i=0;i<n;i++)history[i].lerpVectors(h,history[n],i/n)
      this.last+=step*n
   }
   this.obj.visible=amt>.012
   if(!this.obj.visible)return
   this.alpha.value=amt
   const camera=this.camera.copy(cam.position).add(origin)
   const pos=this.attr.array
   for(let i=0;i<this.len;i++){
      const p=i===0?h:history[i]
      const f=i/(this.len-1)
      const dir=this.dir.subVectors(history[Math.min(this.len-1,i+1)],i>1?history[i-1]:h)
      let side=this.side.subVectors(p,camera).cross(dir).normalize()
      let w=(this.tip?.19:1.14)*(.77+speed*.47)*(1-.39*f)
      const x=p.x-origin.x,z=p.z-origin.z,j=i*6
      pos[j]=x-side.x*w;pos[j+1]=p.y-side.y*w;pos[j+2]=z-side.z*w
      pos[j+3]=x+side.x*w;pos[j+4]=p.y+side.y*w;pos[j+5]=z+side.z*w
   }
   this.attr.needsUpdate=true
 }
}
const moteCount=560
function wind(scene){
 const rnd=random(906)
 const g=new T.BufferGeometry()
 let coords=[],meta=[],uv=[],idx=[]
 for(let i=0;i<moteCount;i++){
   let p=[rnd(),rnd(),rnd()],a=rnd(),j=i*4
   for(let k=0;k<4;k++){
     coords.push(...p);meta.push(a)
     uv.push(k&1,k>1?1:0)
   }
   idx.push(j,j+1,j+2,j+1,j+3,j+2)
 }
 g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('size',new T.Float32BufferAttribute(meta,1))
 g.setIndex(idx)
 const obj=new T.Mesh(g,shader(`
    attribute float size;varying float a;
    uniform vec3 velocity;uniform float speed,clock,night,snow;
    uniform vec2 offset;
    varying vec2 c;
    void main(){
      vec3 eye=cameraPosition+vec3(offset.x,0.,offset.y);
      vec3 p=mod(position*124.+clock*vec3(2.,-1.8-4.*snow,0.)-eye+62.,124.)-62.;
      float fade=1.-smoothstep(36.,62.,length(p));
      a=fade*(.53*speed+.46*night+.73*snow+.21*size);
      vec4 mv=viewMatrix*vec4(cameraPosition+p+velocity*uv.y*(.22+size*size),1.);
      mv.x+=(uv.x-.5)*(.041+.059*size+.026*speed);
      mv.y+=(uv.y-.5)*(.051+.079*size);
      c=uv;gl_Position=projectionMatrix*mv;
    }
 `,`
    varying float a;varying vec2 c;
    void main(){gl_FragColor=vec4(vec3(.76,.91,1.)*a*(1.-abs(c.y*2.-1.)),1.);}
 `,{velocity:uniform(vec()),speed:uniform(0)},additive))
 obj.frustumCulled=false;obj.renderOrder=21;scene.add(obj)
 return obj
}
export class JetFX{
 constructor(scene,mech){
    this.scene=scene;this.mech=mech
    const fire=mech.mat.uniforms.ufire.value
    this.sides=mech.sides.map(()=>({
       engine:aura(scene,2.76,2.76,fire),
       flare:aura(scene,5.46,.297,fire,.9),
       jet:plume(scene,fire),foot:aura(scene,1.46,1.46,fire),vernier:plume(scene,fire),
       spark:aura(scene,.96,.96,fire),wake:new Wake(scene,fire,false),slip:new Wake(scene,fire,true)
    }))
    this.motes=wind(scene)
    this.wash=new WakeEffects(scene)
    this.wave=pressure(scene,fire)
    this.charged=false;this.burst=-10
    this.q=new T.Quaternion()
    this.rear=new T.Quaternion()
    this.direction=new T.Euler(0,0,0,'YXZ')
    this.lower=new T.Quaternion().setFromAxisAngle(vec(1,0,0),PI/2)
    this.tmp=vec()
 }
 update(p,t,cam,o,force=false,hide=false){
    const dash=(p.dash||0)*p.stand
    const speed=ramp(10,182,p.speed),amt=Math.max(p.boost,dash)
    const jet=ramp(.39,.94,p.jet||0),ignition=p.ignition||0
    this.wash.update(p,t,o,force,hide)
    if(force){this.charged=p.boost>.272;this.burst=-10}
    if(!this.charged&&p.boost>.272){this.burst=t;this.charged=true}
    if(p.boost<.18)this.charged=false
    const progress=(t-this.burst)/.71,wave=this.wave
    wave.visible=!hide&&progress>0&&progress<1&&p.stand<.3
    if(wave.visible){
      wave.position.copy(this.mech.root.position)
      wave.rotation.set(p.pitch,-p.yaw,p.bank+p.roll,'YXZ')
      wave.translateZ(-2+progress*9)
      const size=6.3+progress*19.2
      wave.scale.set(size,size*.881,8+6.34*progress)
      wave.material.uniforms.energy.value=ramp(0,.172,progress)*ramp(1,.26,progress)*(.31+.69*speed)
    }
    for(let i=0;i<2;i++){
      const side=this.mech.sides[i],fx=this.sides[i],{nozzle,tip,ankle}=side
      const strength=hide?0:1-p.stand+dash
      const glow=(.285+speed*.416+amt*.446+.033*Math.sin(t*42+i)+ignition*1.29)*strength
      nozzle.getWorldPosition(fx.engine.position)
      fx.jet.position.copy(fx.engine.position)
      fx.flare.position.copy(fx.engine.position)
      fx.jet.quaternion.copy(nozzle.getWorldQuaternion(this.q))
      fx.jet.scale.set(.841+amt*.17,.841+amt*.17,1.45+speed*2.79+amt*5.924+dash*4.1+ignition*8.8+jet*2.45+.137*Math.sin(t*46+i))
      fx.jet.material.uniforms.heat.value=glow*.9
      fx.engine.material.uniforms.jetPower.value=glow
      fx.flare.material.uniforms.jetPower.value=glow*.48
      tip.getWorldPosition(fx.spark.position)
      fx.spark.material.uniforms.jetPower.value=(speed*.64+.24)*strength
      ankle.getWorldPosition(fx.foot.position)
      fx.foot.position.add(this.tmp.set(0,-.946+.896*dash,-.22+1.05*dash).applyQuaternion(ankle.getWorldQuaternion(this.q)))
      fx.foot.material.uniforms.jetPower.value=glow*.82*(1-jet)
      fx.vernier.position.copy(fx.foot.position)
      fx.vernier.quaternion.copy(this.q).multiply(this.lower)
      if(dash>0){
         this.direction.set(.062,-p.yaw+side.s*.097,0,'YXZ')
         fx.vernier.quaternion.slerp(this.rear.setFromEuler(this.direction),ramp(0,.68,dash))
      }
      const heat=.37+.13*speed+.09*amt+.29*ignition
      fx.vernier.scale.set(heat,heat,.733+2.676*speed+3.4*amt+3.2*dash+7.6*ignition+.164*Math.cos(t*17+i))
      fx.vernier.material.uniforms.heat.value=glow*.803*(1-jet)
      fx.wake.update(t,nozzle,cam,o,(speed*.61+amt*.58)*strength,speed,force)
      fx.slip.update(t,tip,cam,o,(speed*.94+amt*.29)*strength,speed,force)
    }
    this.motes.visible=!hide
    let u=this.motes.material.uniforms
    u.speed.value=speed+amt
    // Air passes parallel to actual travel, independent of the hull's lean.
    u.velocity.value.set(-Math.sin(p.yaw)*Math.cos(p.pitch),-Math.sin(p.pitch),Math.cos(p.yaw)*Math.cos(p.pitch)).multiplyScalar(speed*2.29+amt*5.85)
 }
}
function makeGate(){
 let b=new MeshWriter()
 for(let i=0;i<6;i++){
    let a=i*TAU/6
    b.ring(0,0,0,1,.031,.039,0xffffff,20,0,PI/2,0,0,a+.066,a+PI/3-.066)
    b.ring(0,0,0,1.073,.011,.019,0xffffff,14,1,PI/2,0,0,a+.12,a+.68)
    for(let j=0;j<5;j++){
      let t=a+.18+j*.128
      b.box(Math.cos(t)*1.064,Math.sin(t)*1.064,0,.049,.012,.038,0xffffff,1,0,0,t)
    }
    let mark=b.p.length
    b.plate(0,0,0,[[.885,0],[1.12,-.058],[1.055,0],[1.12,.058]],.023,0xffffff)
    b.move(mark,0,0,0,0,0,a)
 }
 const obj=b.mesh(shader(`
 attribute vec4 surface;varying float dim;
 void main(){dim=surface.w;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,`
 varying float dim;uniform vec3 color;uniform float power;
 void main(){gl_FragColor=vec4(color+vec3(.11*dim),power*(1.-.28*dim));}
 `,{color:uniform(rgb(0xffbe4b)),power:uniform(1)},{transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}))
 const rim=new T.Mesh(square,shader(`
 varying vec2 p;
 void main(){p=position.xy*1.22;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,0.,1.);}
 `,`
 varying vec2 p;uniform vec3 color;uniform float power,clock;
 void main(){
   float d=length(p),k=abs(d-1.);
   float glow=exp(-k*25.)*.55+exp(-k*9.)*.112;
   float ray=1.-smoothstep(.0,.13,abs(d-fract(clock*.68)));
   gl_FragColor=vec4(color*power*(glow+.09*ray*d),1.);
 }
 `,{color:obj.material.uniforms.color,power:obj.material.uniforms.power},additive))
 obj.renderOrder=8;rim.renderOrder=9;obj.add(rim)
 return obj
}
export class CourseFX{
 constructor(scene){
   this.gates=Array.from({length:7},()=>{let g=makeGate();scene.add(g);return g})
   this.ghost=new T.Group()
   const b=new MeshWriter()
   b.loft([[-2,.84,.9],[.24,2.6,1.9],[1.94,1,1]],0xffffff)
   for(let s of [-1,1]){
     b.beam([s*.74,.81,.4],[s*6.8,2.5,3.8],.72,0xffffff)
     b.beam([s*.5,.28,.1],[s*4.5,-1.1,2.8],.59,0xffffff)
     b.beam([s*.73,-.53,0],[s*1.12,-3.15,1.5],.86,0xffffff)
     aura(this.ghost,1.5,1.5,rgb(0xc296ff)).position.set(s*.83,.46,1.14)
   }
   this.ghost.add(b.mesh(new T.MeshBasicMaterial({color:0xd3a6ff,transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide})))
   scene.add(this.ghost)
 }
 update(f,t,o,hide,ghost=true){
    const r=f.race,p=f.p
    for(let i=0;i<this.gates.length;i++){
       let m=this.gates[i],g=r?.gates[r.index+i]
       if(!g||hide){m.visible=false;continue}
       m.visible=true
       m.position.set(g.x-o.x,g.y,g.z-o.z);m.scale.setScalar(g.r)
       m.rotation.set(0,-g.angle,t*.26,'YXZ')
       m.material.uniforms.color.value.copy(rgb(i?0x59e7fe:r.index===r.gates.length-1?0x8affac:0xffb639))
       m.material.uniforms.power.value=i?clamp(.8-i*.117,.13,.76):.98
    }
    const trace=r&&f.stats.traces[r.k],clock=r?(r.elapsed+r.penalty)*12:0
    const a=trace?.[Math.floor(clock)],b=trace?.[Math.floor(clock)+1]
    this.ghost.visible=!!(a&&b&&ghost&&!hide)
    if(this.ghost.visible){
       const get=n=>lerp(a[n],b[n],clock%1)
       this.ghost.position.set(get(0)-o.x,get(1),get(2)-o.z)
       this.ghost.rotation.set(get(4),-(a[3]+angle(b[3]-a[3])*(clock%1)),get(5),'YXZ')
       this.ghost.visible=Math.hypot(get(0)-p.x,get(1)-p.y,get(2)-p.z)>16
    }
 }
}
