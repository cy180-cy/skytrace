import * as T from 'three'
import {shader,atm,uni,uniform} from './graphics.js'
import {SEA} from './bay.js'
import {clamp,ramp} from './math.js'

const waves=`
 uniform float clock,wind,squall;
 uniform vec2 offset;
 varying vec3 wp,swell;
 void wave(vec2 p,vec2 axis,float k,float amplitude,float speed,inout vec3 state){
   float a=dot(p,axis)*k-clock*speed;
   state.xz+=axis*amplitude*k*cos(a);
   state.y+=amplitude*sin(a);
 }
 void main(){
    // Rings are denser under the pilot. Wave phases stay anchored in global
    // metres while scene coordinates move to keep vertex precision.
    vec2 q=position.xy;
    float edge=max(abs(q.x),abs(q.y));
    vec2 local=cameraPosition.xz+q*(169.+edge*edge*8350.);
    vec2 p=local+offset;
    swell=vec3(0.);
    wave(p,vec2(.928,.371),.073,.384,1.03,swell);
    wave(p,vec2(.65,-.76),.124,.197,1.46,swell);
    wave(p,vec2(-.41,.912),.192,.112,1.891,swell);
    wave(p,vec2(.872,.49),.344,.061,2.155,swell);
    swell*=(.82+wind*.67+squall*1.5)*(1.-smoothstep(610.,2120.,length(local-cameraPosition.xz)));
    wp=vec3(local.x,${SEA.toFixed(1)}+swell.y,local.y);
    gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
`
const water=atm+`
 varying vec3 wp,swell;
 uniform vec4 ship[4],slip;
 uniform float mirrors;
 uniform sampler2D skyline;
 float wake(vec2 delta,float len,float opening,float strength,float variation){
    float z=max(0.,delta.y);
    float edge=abs(delta.x)-z*opening;
    float f=1.-smoothstep(1.,3.7+z*.06,abs(edge+variation));
    return f*strength*smoothstep(0.,13.,z)*(1.-smoothstep(.12*len,len,z));
 }
 void main(){
    vec3 eye=cameraPosition-wp;
    float d=max(.001,length(eye));vec3 v=eye/d;
    vec2 p=wp.xz+offset;
    vec2 waveDir=vec2(1.,.38);
    vec2 windward=p*vec2(.013,.024)-clock*.047*waveDir;
    vec3 a=texture2D(mist,windward).rgb;
    vec3 b=texture2D(mist,vec2(-p.y,p.x)*.047+clock*vec2(.022,-.027)).rgb;
    vec3 c=texture2D(mist,p*vec2(.137,.238)+.118*a.rg+clock*.083*waveDir).rgb;
    vec2 micro=(a.rb-.5)*.118+(b.br-.5)*.081+(c.gb-.5)*.055;
    micro*=(.83+wind+.8*squall)*(1.-smoothstep(290.,2280.,d)*.87);
    vec3 n=normalize(vec3(-swell.x+micro.x,1.,-swell.z+micro.y));
    float facing=clamp(dot(n,v),0.,1.);
    float fres=.116+.839*pow(1.-facing,4.14);
    vec3 r=reflect(-v,n);
    vec3 deep=mix(vec3(.017,.21,.348),vec3(.015,.409,.479),.28+a.r*.56+b.g*.22);
    deep*=mix(vec3(1.),vec3(.17,.32,.47),night);
    deep*=1.-overcast*.48;
    vec3 sky=mix(horizon,skyblue,1.-exp(-max(.01,r.y)*4.8));
    sky=mix(sky,shadow,smoothstep(-.12,.21,-r.y)*.43);
    vec3 water=mix(deep,sky,fres);
    float lit=.74+.26*skylight(wp);
    if(mirrors>.001){
       vec2 uv=gl_FragCoord.xy/drawSize;
       vec2 dr=n.xz*(.04+.075*(1.-facing))+vec2(0.,(.003+.008*a.b)*swell.y);
       vec4 reflection=texture2D(skyline,clamp(uv+dr,.0001,.9999));
       float reflectionMask=mirrors*reflection.a;
       float g=clamp(.22+.51*fres+.24*night,0.,.87);
       water=mix(water,reflection.rgb,reflectionMask*g);
       lit*=1.-reflectionMask*.71;
    }
    float shade=sunshine(wp,n);
    float sunSpot=max(dot(normalize(v+sun),n),0.);
    float gleam=pow(sunSpot,157.)*.368+pow(sunSpot,1440.)*1.27+pow(sunSpot,5380.)*1.12;
    water*=.789+.211*shade;
    water+=light*gleam*lit*(1.-.94*overcast)*(.78+.22*shade);
    float crest=(swell.y*.63+a.r*.57+c.r*.41)*(.64+squall*.36);
    float foam=smoothstep(.92,1.28,crest);
    if(d<1480.){
       vec2 dist=wp.xz-pilot.xz;
       vec2 s=vec2(dot(dist,vec2(slip.y,-slip.x)),-dot(dist,slip.xy));
       float turbulence=3.42*(a.g+b.r-1.);
       foam+=wake(s,147.,.262,slip.z,turbulence);
       foam+=slip.w*(1.-smoothstep(2.,17.,abs(length(dist)-11.+turbulence)));
       if(mirrors>.01)for(int i=0;i<4;i++){
          vec2 delta=wp.xz-ship[i].xy;
          delta.y=-10.-delta.y*ship[i].z;
          foam+=wake(delta,158.,.175,.88*ship[i].w,turbulence);
       }
       foam*=clamp(.4+.84*c.r+.48*b.g,0.,1.2);
    }
    water=mix(water,puff*.88,clamp(foam,0.,1.));
    float airPath=.000253+foggy*.0014+.000225*precip;
    vec3 hazeColor=mix(haze,horizon,.33);
    water=mix(water,hazeColor,1.-exp(-d*airPath));
    vec3 behind=texture2D(skyLayer,gl_FragCoord.xy/drawSize).rgb;
    float fade=smoothstep(4120.,7590.,d);
    float reveal=max(coastal,1.-smoothstep(44.,370.,cameraPosition.y));
    gl_FragColor=vec4(mix(behind,water,(1.-fade)*reveal),1.);
 }
`
export class Ocean{
 constructor(scene,city){
    this.city=city
    this.target=new T.WebGLRenderTarget(1,1,{depthBuffer:true})
    this.saveColor=new T.Color()
    this.u={ship:uniform(city.ships),slip:uniform(new T.Vector4()),mirrors:uniform(0),skyline:uniform(this.target.texture)}
    const mesh=this.mesh=new T.Mesh(new T.PlaneGeometry(2,2,178,178),shader(waves,water,this.u,{side:T.DoubleSide,forceSinglePass:true}))
    mesh.frustumCulled=false
    mesh.renderOrder=50
    scene.add(mesh)
 }
 update(p,camera){
    this.mesh.visible=uni.coastal.value>0||camera.position.y<370
    const skim=1-ramp(18,45,p.y-SEA)
    this.u.slip.value.set(Math.sin(p.yaw),-Math.cos(p.yaw),skim*ramp(12,90,p.speed),skim*(.24+.71*p.boost))
 }
 reflect(renderer,camera){
    this.u.mirrors.value=this.city.active&&this.mesh.visible?uni.coastal.value:0
    if(this.u.mirrors.value<.001)return
    const width=clamp(uni.drawSize.value.x*(uni.detail.value<.6?.212:.38),224,1160)
    this.target.setSize(Math.round(width),Math.max(128,Math.round(width/camera.aspect)))
    const before=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
    renderer.getClearColor(this.saveColor)
    renderer.setClearColor(0,0)
    renderer.setRenderTarget(this.target)
    renderer.render(this.city.reflection,camera)
    renderer.setClearColor(this.saveColor,alpha)
    renderer.setRenderTarget(before)
 }
}
