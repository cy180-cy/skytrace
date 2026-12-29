import * as T from 'three'
import {shader,atm,uni,vec} from './graphics.js'
import {MeshWriter,hardNormal} from './geometry.js'
import {hubOf} from './world.js'
import {random,PI,TAU,ramp,clamp} from './math.js'

// Flocks follow closed routes, anchored to distant world cells, and have
// independent wingbeats. The local clock is shared with the scene and photo UI.
function swifts(){
 const w=new MeshWriter(),rnd=random(41041)
 for(let j=0;j<18;j++){
    const k=Math.floor(j/2),s=(j%2?1:-1),scale=.7+.65*rnd()
    const off=w.p.length/3
    const x=s*(6*k+7*rnd()),y=4*rnd()-2,z=9*k+9*rnd()
    const add=(a,b,c,h)=>w.v(x+a*scale,y+b*scale,z+c*scale,0x22384a,h)
    const p=add(0,0,-2.23,0),q=add(0,.29,-.09,0),r=add(0,-.24,1.76,0)
    for(let sign of [-1,1]){
      const a=add(sign*.43,0,-.31,0),b=add(sign*2.26,.43,-1.06,.42)
      const c=add(sign*5.12,.51,.43,1.74),d=add(sign*2.19,.29,.33,.414)
      const e=add(sign*.37,0,.95,0),f=add(sign*1.15,-.08,2.53,.04)
      w.tri(p,q,a);w.quad(a,b,d,e);w.tri(b,c,d);w.quad(q,a,e,r);w.tri(r,e,f)
    }
    for(let i=off;i<w.p.length/3;i++){
       w.c[i*4]=rnd()*.055+.087;w.c[i*4+1]=j;w.c[i*4+2]=1.37*k
    }
 }
 const bird=w.mesh(shader(`
    attribute vec4 surface;uniform float clock;
    varying vec3 wp;varying float shade;
    void main(){
      vec3 p=position;
      float j=surface.g,t=clock+j*1.648;
      float glide=smoothstep(-.45,.65,sin(t*1.117));
      float flap=mix(.37,sin(clock*(7.+.98*sin(j))+j*4.269),glide);
      p.y+=flap*surface.a+sin(.87*t)*1.94;
      p.z+=sin(t*.436)*2.41;
      p.x+=2.26*sin(t*.57);
      wp=(modelMatrix*vec4(p,1.)).xyz;
      shade=surface.r+flap*.052+surface.a*.019;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }
 `,atm+`
   varying vec3 wp;varying float shade;
   void main(){
      vec3 c=vec3(.74,.87,1.)*(shade+.004+night*.54);
      gl_FragColor=vec4(air(c,wp),1.);
   }
 `,{}, {side:T.DoubleSide}))
 return bird
}
export class Flocks{
 constructor(scene){
   const sw=swifts()
   this.groups=[]
   for(let k=0;k<4;k++)for(let j=0;j<2;j++){
     const obj=sw.clone()
     obj.scale.setScalar(j===0?1.06:.77)
     scene.add(obj)
     this.groups.push({k,j,obj,h:hubOf(k)})
   }
 }
 update(o,t,p){
   for(const {k,j,obj,h} of this.groups){
     obj.visible=Math.abs(h.x-p.x)<3950&&Math.abs(h.z-p.z)<4650
     if(!obj.visible)continue
     const a=t*(j?.064:-.078)+k*1.21+(j?.55:2.29)
     const x=h.x+(j?688:481)*Math.cos(a)
     const z=h.z-(j?1758:489)+Math.sin(a)*(j?272:168)
     const y=(j?814:633)+Math.sin(a*2.1)*46
     obj.position.set(x-o.x,y,z-o.z)
     obj.rotation.set(.055*Math.sin(t*.56+k),Math.atan2(-Math.sin(a)*(j?688:481),Math.cos(a)*(j?272:168))+(j?PI:0),.22*Math.cos(a*2.18),'YXZ')
   }
 }
}
