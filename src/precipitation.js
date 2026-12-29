import * as T from 'three'
import {uni,shader,vec,uniform} from './graphics.js'
import {random,clamp} from './math.js'
import {SEA} from './bay.js'
import {MeshWriter,solidVert} from './geometry.js'

// Each droplet occupies a real depth-tested position. Wrap the field around
// the observer using the same origin as the islands, including in the cockpit.
const fallVert=`
 attribute vec4 seed;
 varying vec2 loc;
 varying float fade;
 uniform vec3 travel;
 uniform vec2 offset;
 uniform float clock,wind,snowed,amount,advection;
 void main(){
    vec3 eye=cameraPosition+vec3(offset.x,0.,offset.y);
    vec3 size=vec3(88.,63.,88.);
    float t=clock*(.8+seed.w*.32);
    vec3 speed=mix(vec3(6.5,-37.,-3.8),vec3(2.,-3.8,-1.),snowed);
    vec3 pos=seed.xyz*size;
    pos.y+=t*speed.y;
    pos.xz+=advection*speed.xz*(.92+seed.w*.14);
    pos.xz+=vec2(sin(t*2.25+seed.z*95.),cos(t+seed.x*95.))*snowed*1.24;
    vec3 delta=mod(pos-eye+size*.5,size)-size*.5;
    float range=length(delta);
    float alpha=(1.-smoothstep(21.,39.,range))*smoothstep(2.8,8.6,range);
    fade=alpha*amount*mix(.22,.74,seed.w)*(1.-.21*step(.52,abs(delta.y)/size.y));
    vec4 centre=viewMatrix*vec4(cameraPosition+delta,1.);
    vec3 vecSpeed=mat3(viewMatrix)*(speed-travel);
    vec2 rel=vecSpeed.xy+centre.xy*vecSpeed.z/max(1.,-centre.z);
    vec2 axis=normalize(rel+vec2(.0001,-.0001));
    float width=mix(.018,.093,snowed)*(.62+seed.w*.83);
    float len=mix(.26,.068,snowed)+min(2.12,length(rel)*mix(.024,.0038,snowed));
    centre.xy+=axis*position.y*len+vec2(-axis.y,axis.x)*position.x*max(width,.00081*range);
    loc=position.xy*2.;
    gl_Position=projectionMatrix*centre;
 }
`
const fallFrag=`
 varying vec2 loc;
 varying float fade;
 uniform float night,snowed,lightning;
 void main(){
    float d=dot(loc,loc);
    float v=(1.-smoothstep(.12,1.,d))*fade;
    vec3 tone=mix(vec3(.66,.847,1.),vec3(1.),snowed)+lightning*.28;
    gl_FragColor=vec4(tone,v*mix(.76,1.,snowed));
 }
`
function particles(count,snow){
 const rnd=random(snow?2555:3881)
 const p=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry()
 g.index=p.index;g.attributes={...p.attributes}
 const attr=new Float32Array(count*4)
 for(let j=0;j<attr.length;j++)attr[j]=rnd()
 g.setAttribute('seed',new T.InstancedBufferAttribute(attr,4));g.instanceCount=count
 const sprite=new T.Mesh(g,shader(fallVert,fallFrag,{travel:uniform(vec()),amount:uniform(0),advection:uniform(0),snowed:uniform(+snow)},
    {transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false}))
 sprite.frustumCulled=false;sprite.renderOrder=88;sprite.visible=false
 return sprite
}
function bolt(){
 const b=new MeshWriter(),rnd=random(34203)
 function branch(x,y,z,step,count,thick,dx){
    for(let i=0;i<count;i++){
       const x1=x+dx+(rnd()-.5)*step*2.48,y1=y-step*(rnd()*.87+.65),z1=z+(rnd()-.5)*step
       b.beam([x,y,z],[x1,y1,z1],thick,0xe4f4ff)
       if(thick>1&&i%6===3)branch(x,y,z,step*.55,12,.75,rnd()>.5?22:-22)
       x=x1;y=y1;z=z1
    }
 }
 branch(0,875,0,26,37,2.32,1)
 const mesh=b.mesh(shader(solidVert,`
   uniform float lightning;
   void main(){gl_FragColor=vec4(.68,.851,1.,pow(lightning,1.55));}
 `,{},{transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 mesh.visible=false;mesh.renderOrder=7;return mesh
}
export class WeatherFX{
 constructor(scene){
    this.layers=[particles(19800,false),particles(12800,true)]
    this.arc=bolt();this.bolt=-1
    this.at=vec();scene.add(...this.layers,this.arc)
 }
 update(p,o,weather){
    for(let i=0;i<2;i++){
       const layer=this.layers[i]
       const amount=i?uni.flurry.value:uni.precip.value
       layer.visible=amount>.018
       if(!layer.visible)continue
       const u=layer.material.uniforms
       u.amount.value=amount
       u.advection.value=weather?.advection||0
       const cos=Math.cos(p.yaw),sin=Math.sin(p.yaw)
       const forward=p.grounded||p.jumping?p.walk:p.speed*Math.cos(p.pitch)-p.reverse
       u.travel.value.set(sin*forward+cos*p.sideSpeed,p.vertical+Math.sin(p.pitch)*p.speed,-cos*forward+sin*p.sideSpeed)
       layer.geometry.instanceCount=Math.round((i?12800:19800)*clamp(uni.detail.value,.48,1))
    }
    const v=this.arc
    v.visible=uni.lightning.value>.031
    if(v.visible){
       if(this.bolt!==weather.bolt){
          this.bolt=weather.bolt
          const a=p.yaw+.55*Math.sin(weather.bolt*2.28),d=1750+290*Math.sin(weather.bolt*24.)
          this.at.set(p.x+Math.sin(a)*d,Math.max(SEA,p.y-353),p.z-Math.cos(a)*d)
          v.rotation.y=a+this.bolt*5.4
       }
       v.position.copy(this.at).sub(o)
    }
 }
}
