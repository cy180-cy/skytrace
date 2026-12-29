import * as T from 'three'
import {shader,uniform,uni,vec} from './graphics.js'
import {random,clamp} from './math.js'

// One small tile of cellular noise, generated once. All components repeat
// exactly in three dimensions, including across a floating-origin change.
function volume(){
 const n=48,m=6,step=n/m,rnd=random(947421)
 const grid=new Float32Array(m*m*m*3)
 for(let i=0;i<grid.length;i++)grid[i]=.13+.74*rnd()
 const data=new Uint8Array(n*n*n*2)
 for(let z=0,k=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++,k+=2){
    const a=x/step,b=y/step,c=z/step,i=a|0,j=b|0,l=c|0
    let dist=2
    for(let w=l-1;w<=l+1;w++)for(let v=j-1;v<=j+1;v++)for(let u=i-1;u<=i+1;u++){
      const h=3*((u+m)%m+m*((v+m)%m+m*((w+m)%m)))
      const dx=u+grid[h]-a,dy=v+grid[h+1]-b,dz=w+grid[h+2]-c
      dist=Math.min(dist,dx*dx+dy*dy+dz*dz)
    }
    data[k]=255*clamp(1.12-Math.sqrt(dist))
    data[k+1]=rnd()*255
 }
 const v=new T.Data3DTexture(data,n,n,n)
 v.format=T.RGFormat;v.type=T.UnsignedByteType
 v.wrapR=v.wrapS=v.wrapT=T.RepeatWrapping
 v.minFilter=v.magFilter=T.LinearFilter;v.unpackAlignment=1;v.needsUpdate=true
 return v
}
const fragment=`
 precision highp sampler3D;
 varying vec2 rayUV;
 uniform sampler3D cells;
 uniform sampler2D mist,depth;
 uniform vec3 eye,sun,light,shadow,puff,haze;
 uniform vec2 film;
 uniform mat3 basis;
 uniform float clock,detail,night,dusk,coastal;
 uniform vec2 clipRange;
 float sat(float x){return clamp(x,0.,1.);}
 float cloudAt(vec3 p){
   vec3 q=p+vec3(3.2*clock,0.,clock*.73);
   vec2 bank=texture2D(mist,q.xz*.000384).rg;
   float top=125.+201.*(bank.g-.39);
   float sea=clamp((top-q.y)*.0065,-.72,1.)*.76+bank.x*.5;
   // There is clear air around the bases. Beyond the flight deck a low
   // shoulder of vapour breaks against the islands and the arch entrance.
   vec2 local=mod(p.xz+3240.,6480.)-3240.;
   vec2 valley=(local+vec2(157.,1617.))/vec2(361.,161.);
   float veil=1.-dot(valley,valley)-pow(abs((p.y-513.)/128.),2.);
   vec2 shelf=(local+vec2(-163.,2727.))/vec2(505.,325.);
   float ridge=1.-dot(shelf,shelf)-pow(abs((p.y-513.)/173.),2.);
   float edge=smoothstep(550.,1330.,length(local));
   float stray=(bank.r*1.47+bank.g*.46-.75-abs(p.y-387.)*.00283)*edge;
   float cap=max(max(.7*veil,.905*ridge),stray);
   float shape=max(sea,cap);
   if(shape<.025)return 0.;
   vec2 n=texture(cells,q*.00102).rg;
   vec2 n2=texture(cells,q*.00216+n.g*.007+vec3(.38,.45,.11)).rg;
   vec2 n3=texture(cells,q*.00419+n2.g*.013-vec3(clock*.0007)).rg;
   float f=n.r*.51+n2.r*.277+n3.r*.153+n.g*.06;
   float m=shape+f-.886;
   return smoothstep(.0,.64,m)*sat(m*2.48+.14);
 }
 void main(){
   vec3 ray=basis*vec3((2.*rayUV-1.)*film,-1.);
   float z=texture2D(depth,rayUV).r;
   float stop=clipRange.x*clipRange.y/(clipRange.y+(clipRange.x-clipRange.y)*z);
   stop=min(1420.,stop*length(ray)-2.);
   ray=normalize(ray);
   float dy=abs(ray.y)<.0001?.0001:ray.y;
   float a=(745.-eye.y)/dy,b=(-195.-eye.y)/dy;
   float lo=max(12.,min(a,b)),hi=min(stop,max(a,b));
   if(hi<lo){gl_FragColor=vec4(0.);return;}
   float lit=sat(dot(ray,sun)),glow=pow(lit,9.);
   float skip=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
   int steps=detail>1.5?26:detail>1.23?21:detail>.9?15:10;
   float count=float(steps);
   vec3 sum=vec3(0.);
   float trans=1.;
   vec3 ambient=mix(shadow,puff,.17+.12*dusk)*(.83-.21*night);
   vec3 bright=mix(puff,light,.23+.26*dusk);
   float seg=(hi-lo)/count;
   for(int i=0;i<26;i++){
     if(i>=steps||trans<.036)break;
     float f=(float(i)+.344+skip*.312)/count;
     float lengthStep=seg*(.39+f*1.22);
     float t=mix(lo,hi,f*(.39+.61*f));
     vec3 p=eye+t*ray;
     float d=cloudAt(p);
     if(d<.007)continue;
     float grad=cloudAt(p+sun*61.);
     float key=sat(.713+(d-grad)*1.18-grad*.57);
     float scatter=.15+.7*key+.13*smoothstep(-145.,181.,p.y);
     vec3 col=mix(ambient,bright,scatter);
     col+=(.095+.162*glow)*light*key*(1.-d*.83);
     col=mix(col,haze,.26*smoothstep(132.,1410.,t));
     float vol=d*(1.-smoothstep(890.,1420.,t));
     vol*=mix(.0092,.0049,smoothstep(160.,440.,p.y));
     float ratio=1.-exp(-lengthStep*vol);
     sum+=col*ratio*trans;
     trans*=1.-ratio;
   }
   gl_FragColor=vec4(sum,1.-trans)*(1.-coastal);
 }
`
export class CloudSea{
 constructor(){
   const material=shader(`
      varying vec2 rayUV;
      void main(){rayUV=uv;gl_Position=vec4(position.xy,0.,1.);}
   `,fragment,{cells:uniform(volume()),eye:uniform(vec()),film:uniform(new T.Vector2()),
     basis:uniform(new T.Matrix3()),depth:uniform(null),clipRange:uniform(new T.Vector2())},{depthWrite:false,depthTest:false})
   this.u=material.uniforms
   this.target=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
   this.pass=new T.Mesh(new T.PlaneGeometry(2,2),material)
   this.pass.frustumCulled=false
   // A small reconstruction filter at cloud resolution suppresses the
   // sampling pattern without smearing the full-resolution cockpit or land.
   this.smoothTarget=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
   this.smooth=new T.Mesh(this.pass.geometry,shader(material.vertexShader,`
     varying vec2 rayUV;uniform vec2 stepUV;uniform sampler2D layer;
     void main(){
       vec2 d=stepUV,diag=vec2(d.x,-d.y);
       vec4 v=texture2D(layer,rayUV);
       vec4 m=texture2D(layer,rayUV+d)+texture2D(layer,rayUV-d)
             +texture2D(layer,rayUV+diag)+texture2D(layer,rayUV-diag);
       gl_FragColor=.24*v+.19*m;
     }
   `,{layer:uniform(this.target.texture),stepUV:uniform(new T.Vector2())},{depthWrite:false,depthTest:false}))
   this.smooth.frustumCulled=false
 }
 render(r,rt,camera){
    const d=uni.detail.value
    const scale=d>1.49?.31:d>1.23?.284:d>.9?.247:.196
    this.target.setSize(Math.ceil(rt.width*scale),Math.ceil(rt.height*scale))
    const u=this.u
    const pv=camera.projectionMatrix.elements
    u.film.value.set(1/pv[0],1/pv[5]);u.basis.value.setFromMatrix4(camera.matrixWorld)
    u.depth.value=rt.depthTexture;u.clipRange.value.set(camera.near,camera.far)
    u.eye.value.copy(camera.position)
    u.eye.value.x+=uni.offset.value.x;u.eye.value.z+=uni.offset.value.y
    r.setRenderTarget(this.target);r.render(this.pass,camera)
    this.smoothTarget.setSize(this.target.width,this.target.height)
    this.smooth.material.uniforms.stepUV.value.set(.769/this.target.width,.769/this.target.height)
    r.setRenderTarget(this.smoothTarget);r.render(this.smooth,camera)
    return this.smoothTarget.texture
 }
}
