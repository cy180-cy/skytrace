import * as T from 'three'
import {shader,uni,uniform,vec} from './graphics.js'
import {clamp} from './math.js'
import {preset,autoScale} from './quality.js'
import {CloudSea} from './cloud-sea.js'
export {QUALITY} from './quality.js'
const plane=`varying vec2 passUV; void main(){passUV=uv;gl_Position=vec4(position.xy,0.,1.);}`
const blur=`
  uniform sampler2D src;uniform vec2 axis;
  uniform float extract;
  varying vec2 passUV;
  vec3 fetchBright(vec2 p){
    vec3 c=texture2D(src,p).rgb;
    if(extract>.5){
      float l=dot(c,vec3(.29,.54,.17));
      float high=smoothstep(.857,1.04,l);
      float energy=smoothstep(.78,1.,max(c.g,c.b))*smoothstep(.16,.84,c.b-c.r);
      c*=high*.72+energy*.93;
    }
    return c;
  }
  void main(){
    vec3 a=fetchBright(passUV)*.227027;
    a+=(fetchBright(passUV+axis*1.384615)+fetchBright(passUV-axis*1.384615))*.316216;
    a+=(fetchBright(passUV+axis*3.230769)+fetchBright(passUV-axis*3.230769))*.070270;
    gl_FragColor=vec4(a,1.);
  }
`
const grade=`
  uniform sampler2D src,halo,zbuffer,cloudSea;
  uniform float fogPass;
  uniform float nearZ,farZ,ao,lightShaft,msaa,snow,extinction;
  uniform vec2 texel,sunPos,focus;
  uniform float bloom,boost,rush,flash,burn,fade,night,time,filterMode,exposure,grain;
  varying vec2 passUV;
  float lum(vec3 x){return dot(x,vec3(.299,.587,.114));}
  float linearZ(vec2 uv){
    return nearZ*farZ/(farZ+(nearZ-farZ)*texture2D(zbuffer,uv).x);
  }
  float shade(vec2 dir,float z){
    float a=linearZ(passUV+dir),b=linearZ(passUV-dir);
    float rangeZ=z*(.004+length(dir)*5.);
    float f=(z-a)/rangeZ,g=(z-b)/rangeZ;
    // Opposite taps cancel the gradient on unoccluded sloping surfaces.
    return clamp(f,-.9,1.)*(1.-smoothstep(.9,3.,abs(f)))
          +clamp(g,-.9,1.)*(1.-smoothstep(.9,3.,abs(g)));
  }
  float ambientVisibility(vec2 uv){
    float z=linearZ(uv);
    float vis=1.;
    if(z<3000. && ao>.0){
      vec2 a=texel*clamp(.00248/texel.y,2.1,5.7);
      float k=shade(vec2(a.x,0.),z)+shade(vec2(0.,a.y),z)
            +shade(a*1.67,z)+shade(a*vec2(-1.67,1.67),z);
      k+=.75*(shade(a*vec2(3.2,-.94),z)+shade(a*vec2(.94,3.2),z));
      // Occlusion is a surface detail. Do not ink in distant silhouettes
      // after the alpine fog has already hidden the geometry.
      float visible=1.-snow*smoothstep(.31,1.52,z*extinction);
      vis-=ao*visible*min(.29,max(.0,k*.088-.035))*(1.-smoothstep(1150.,3000.,z));
    }
    return vis;
  }
  float scatter(vec2 uv){
    vec2 ray=sunPos-uv;
    float l=length(ray);
    float a=0.;
    if(lightShaft>.0 && l<1.23){
      float t=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
      for(int i=0;i<12;i++){
        float s=(float(i)+t)*.045;
        vec2 p=clamp(uv+ray*s,.002,.998);
        float d=linearZ(p);
        float b=smoothstep(.56,.95,lum(texture2D(src,p).rgb));
        a+=(.74*b+.26*smoothstep(1050.,4150.,d))*(1.-s);
      }
    }
    return lightShaft*a*.014*max(0.,1.-l*.86);
  }
  float rand(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  // Compact edge-aware resolve for slender wings, roof lines and distant trees.
  vec3 resolve(vec2 uv){
     vec3 c=texture2D(src,uv).rgb;
     vec3 n=texture2D(src,uv+vec2(0.,texel.y)).rgb;
     vec3 s=texture2D(src,uv-vec2(0.,texel.y)).rgb;
     vec3 e=texture2D(src,uv+vec2(texel.x,0.)).rgb;
     vec3 w=texture2D(src,uv-vec2(texel.x,0.)).rgb;
     float a=lum(n),b=lum(s),d=lum(e),f=lum(w);
     float span=max(max(a,b),max(d,f))-min(min(a,b),min(d,f));
     vec2 dir=vec2(a-b,f-d);
     vec3 avg=(n+s+e+w)*.25;
     // The MSAA resolve already preserves edge coverage. A second FXAA pass
     // would soften turbine vanes and small leaves twice.
     float gain=mix(.49,.12,smoothstep(.045,.33,span));
     vec3 result=c+clamp((c-avg)*gain,-.038,.038);
     if(msaa>.5)return result;
     if(span>.108){
        dir=dir*texel*.56/max(.08,max(abs(dir.x),abs(dir.y)));
        vec3 soft=(texture2D(src,uv+dir).rgb+texture2D(src,uv-dir).rgb)*.5;
        result=mix(c,soft,.44);
     }
     return result;
  }
  void main(){
    vec2 uv=passUV;
    vec2 v=uv-.5,d=uv-focus;
    float r=dot(v,v),speed=boost*boost;
    vec3 c=resolve(uv)*ambientVisibility(uv);
    if(rush>.025 && texture2D(zbuffer,uv).x>.11){
      float f=smoothstep(.255,.732,length(d));
      vec2 b=d*f*(speed*.048+rush*.007);
      vec3 smear=vec3(.0);
      for(int i=1;i<=6;i++)smear+=texture2D(src,uv-b*float(i)/6.).rgb;
      c=mix(c,smear/6.,clamp(f*(.45*speed+.17*rush),0.,.65));
    }
    if(fogPass>.5){
       vec4 fog=texture2D(cloudSea,uv);
       float k=smoothstep(22.,72.,linearZ(uv));
       c=c*(1.-fog.a*k)+fog.rgb*k;
    }
    vec3 b=texture2D(halo,uv).rgb*bloom;
    c+=scatter(uv)*vec3(1.,.922,.762);
    c+=b*(vec3(.205,.224,.244)-.137*c);
    vec2 lightDir=sunPos-.5;
    vec2 delta=uv-sunPos;
    delta.x*=texel.y/texel.x;
    float glare=exp(-dot(delta,delta)*6.);
    vec2 streak=vec2(delta.x,delta.y*13.);
    c+=burn*vec3(1.,.81,.61)*(.046*glare+.122*exp(-dot(streak,streak)*12.));
    vec2 orb=v+.59*lightDir;
    c+=burn*vec3(.048,.091,.082)*exp(-dot(orb,orb)*94.);
    c=(c-.43)*(1.066-.027*night)+.433;
    c=mix(vec3(lum(c)),c,1.043);
    c+=vec3(-.006,.003,.016)*(1.-clamp(c.r,0.,1.));
    c*=1.-r*(.255+.17*speed)-r*r*.31;
    c*=exposure;
    // Soft clip the highlights, retaining warm sunlight in white armour.
    vec3 shoulder=max(c-.812,vec3(.0));
    c=min(c,vec3(.812))+shoulder/(1.+shoulder*3.74);
    if(filterMode>.5&&filterMode<1.5)c=mix(vec3(lum(c)),c,.32)*vec3(1.08,.956,.78)+vec3(.035,.016,.031);
    if(filterMode>1.5&&filterMode<2.5)c=mix(vec3(.04,.086,.12),vec3(.965,1.,1.),smoothstep(.0,1.,lum(c)));
    if(filterMode>2.5)c=(c*vec3(.904,1.06,1.12)-vec3(.035,.0,.014))*1.08;
    c+=vec3((rand(uv+fract(time)*.001)-.5)*grain);
    c=mix(c,vec3(.88,.972,1.),min(1.,.72*flash));
    gl_FragColor=vec4(c*fade,1.);
  }
`
export class Pipeline{
 constructor(canvas){
   this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
   this.renderer.info.autoReset=false
   this.scene=new T.Scene()
   this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
   this.blitter=shader(plane,blur,{src:uniform(null),axis:uniform(new T.Vector2()),extract:uniform(0)},{depthWrite:false,depthTest:false})
   this.final=shader(plane,grade,{src:uniform(null),halo:uniform(null),boost:uniform(0),rush:uniform(0),
     zbuffer:uniform(null),nearZ:uniform(.45),farZ:uniform(14500),ao:uniform(1),lightShaft:uniform(1),
     time:uni.clock,night:uni.night,fade:uniform(1),texel:uniform(new T.Vector2()),bloom:uniform(1),
     sunPos:uniform(new T.Vector2()),focus:uniform(new T.Vector2(.5,.5)),
     burn:uniform(0),flash:uniform(0),filterMode:uniform(0),exposure:uniform(1),grain:uniform(.0035),msaa:uniform(0)},{depthWrite:false,depthTest:false})
   this.u=this.final.uniforms
   this.u.fogPass=uniform(0);this.u.cloudSea=uniform(null)
   this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.blitter);this.quad.frustumCulled=false
   this.scene.add(this.quad)
   this.rt=new T.WebGLRenderTarget(2,2,{depthBuffer:true,depthTexture:new T.DepthTexture(2,2,T.UnsignedIntType)})
   this.skyBuffer=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
   this.backMesh=new T.Mesh(this.quad.geometry,shader(plane,`varying vec2 passUV;uniform sampler2D skyLayer;
     void main(){gl_FragColor=texture2D(skyLayer,passUV);}`,{}, {depthWrite:false,depthTest:false}))
   this.backMesh.frustumCulled=false;this.backMesh.renderOrder=-10000
   this.h1=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
   this.h2=this.h1.clone()
   this.sun=vec();this.look=vec();this.scale=1
   this.timeAvg=16;this.frames=0;this.quality=-1;this.elapsed=0
 }
 resize(quality=0,outputWidth=0,outputHeight=0){
   if(this.quality!==quality){this.scale=1;this.quality=quality;this.frames=0}
   const caps=this.renderer.capabilities
   const plan=preset({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,index:quality,scale:this.scale,
     maxSize:Math.min(8192,caps.maxTextureSize),maxSamples:caps.maxSamples,coarse:matchMedia('(pointer: coarse)').matches})
   const x=outputWidth||plan.width,y=outputHeight||plan.height
   this.renderer.setSize(x,y,false)
   const samples=plan.samples
   this.u.msaa.value=samples
   if(this.rt.samples!==samples){this.rt.dispose();this.rt.samples=samples}
   this.rt.setSize(x,y);this.h1.setSize(Math.round(x/4),Math.round(y/4));this.h2.setSize(this.h1.width,this.h1.height)
   const backRatio=plan.sky
   this.skyBuffer.setSize(Math.round(x*backRatio),Math.round(y*backRatio))
   uni.drawSize.value.set(x,y)
   this.u.texel.value.set(1/x,1/y)
   uni.detail.value=plan.detail
   uni.sight.value=plan.sight
 }
 sample(ms){
   if(ms>170||ms<2||this.quality!==0)return
   this.timeAvg+=.048*(ms-this.timeAvg)
   this.frames++
   const k=autoScale(this.scale,this.timeAvg,this.frames)
   if(k!==this.scale){this.scale=k;this.resize(this.quality);this.frames=0}
 }
 drawSky(back,scene,cam){
   this.renderer.setRenderTarget(this.skyBuffer)
   this.renderer.render(back,cam)
   uni.skyLayer.value=this.skyBuffer.texture
   if(this.backMesh.parent!==scene)scene.add(this.backMesh)
 }
 render(scene,cam,fx){
   const r=this.renderer,u=this.u
   r.info.reset()
   r.setRenderTarget(this.rt);r.render(scene,cam)
   if(fx.cabin){
     r.autoClear=false
     r.render(fx.cabin.scene,fx.cabin.camera)
     r.autoClear=true
   }
   u.fogPass.value=cam.far>1000&&uni.detail.value>.55&&uni.coastal.value<.999?1:0
   if(u.fogPass.value){
     this.volume??=new CloudSea()
     u.cloudSea.value=this.volume.render(r,this.rt,cam)
   }
   this.quad.material=this.blitter
   const s=this.blitter.uniforms
   s.src.value=this.rt.texture;s.axis.value.set(.96/this.h1.width,0);s.extract.value=1
   r.setRenderTarget(this.h1);r.render(this.scene,this.camera)
   s.src.value=this.h1.texture;s.axis.value.set(0,.96/this.h1.height);s.extract.value=0
   r.setRenderTarget(this.h2);r.render(this.scene,this.camera)
   this.quad.material=this.final
   u.src.value=this.rt.texture;u.halo.value=this.h2.texture
   u.zbuffer.value=this.rt.depthTexture;u.nearZ.value=cam.near;u.farZ.value=cam.far
   u.ao.value=uni.detail.value<.55?0:1
   cam.getWorldDirection(this.look)
   const facing=this.look.dot(uni.sun.value)
   this.sun.copy(uni.sun.value).multiplyScalar(2048).add(cam.position).project(cam)
   u.sunPos.value.set(.5+.5*this.sun.x,.5+.5*this.sun.y)
   const sunshine=(1-uni.night.value)*(1-uni.overcast.value**2)*fx.bloom
   u.burn.value=clamp((facing-.55)*2.6)*sunshine
   u.lightShaft.value=uni.detail.value<.55||cam.far<900?0:clamp((facing-.32)*1.7)*sunshine
   u.boost.value=fx.boost;u.rush.value=fx.rush;u.flash.value=fx.flash;u.bloom.value=fx.bloom
   u.filterMode.value=fx.filter||0;u.exposure.value=fx.exposure||1
   r.setRenderTarget(null);r.render(this.scene,this.camera)
 }
}
