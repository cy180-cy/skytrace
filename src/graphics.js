import * as T from 'three'
import {lerp,ramp,random,TAU} from './math.js'
import {REGIONS,climate,CELL} from './world.js'
import {marineWeight} from './bay.js'
import stoneURL from '../assets/stone.png'
import fogURL from '../assets/mist.png'
import cloudURL from '../assets/vapor.png'
import cragURL from '../assets/crag.png'
export const vec=(x,y,z)=>new T.Vector3(x,y,z)
export const rgb=hex=>vec((hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255)
export const uniform=value=>({value})
export const uni={
 clock:uniform(0),sun:uniform(vec(-.4,.6,-.7)),zenith:uniform(vec()),skyblue:uniform(vec()),
 horizon:uniform(vec()),puff:uniform(vec()),shadow:uniform(vec()),light:uniform(vec()),haze:uniform(vec()),
 dusk:uniform(0),night:uniform(0),snow:uniform(0),detail:uniform(1),sight:uniform(4450),offset:uniform(new T.Vector2()),
 overcast:uniform(0),precip:uniform(0),squall:uniform(0),foggy:uniform(0),flurry:uniform(0),
 lightning:uniform(0),coastal:uniform(0),wetness:uniform(0),extinction:uniform(.000278),
 stone:uniform(null),mist:uniform(null),cloud:uniform(null),crag:uniform(null),pilot:uniform(vec(0,555,0)),wind:uniform(0),
 castMap:uniform(null),selfMap:uniform(null),castProj:uniform(new T.Matrix4()),selfProj:uniform(new T.Matrix4()),mapStep:uniform(1/2048),
 skyLayer:uniform(null),drawSize:uniform(new T.Vector2(1,1))
}
export const atm=`
 uniform vec3 sun, zenith, skyblue, horizon, puff, shadow, light, haze;
 uniform float clock, night, dusk, snow, detail, sight, wind;
 uniform float overcast,precip,squall,foggy,flurry,lightning,coastal,wetness,extinction;
 uniform vec2 offset;
 uniform sampler2D skyLayer;
 uniform vec2 drawSize;
 uniform vec3 pilot;
 uniform sampler2D mist, stone, crag;
 uniform sampler2D castMap, selfMap;
 uniform mat4 castProj,selfProj;
 uniform float mapStep;
 float shade5(sampler2D tex,vec3 p,float stepSize,float bias){
   vec2 d=vec2(stepSize,0.);
   float b=p.z-bias;
   float a=step(texture2D(tex,p.xy).r,b)*.28;
   a+=step(texture2D(tex,p.xy+d.xy).r,b)*.18;
   a+=step(texture2D(tex,p.xy-d.xy).r,b)*.18;
   a+=step(texture2D(tex,p.xy+d.yx).r,b)*.18;
   a+=step(texture2D(tex,p.xy-d.yx).r,b)*.18;
   return 1.-a;
 }
 float sunshine(vec3 world,vec3 normal){
    vec3 p=(castProj*vec4(world+normal*mapStep*2500.,1.)).xyz*.5+.5;
    float f=smoothstep(.37,.498,max(abs(p.x-.5),abs(p.y-.5)));
    return mix(shade5(castMap,p,mapStep,.00031+mapStep*.48),1.,f);
 }
 float selfShade(vec3 w,vec3 n){
    vec3 p=(selfProj*vec4(w+n*.021,1.)).xyz*.5+.5;
    return shade5(selfMap,p,1./1280.,.0005);
 }
 float pilotShade(vec3 w,vec3 n){
    if(dot(w-pilot,w-pilot)>900.)return 1.;
    vec3 p=(selfProj*vec4(w+n*.023,1.)).xyz*.5+.5;
    vec3 v=abs(p-.5);
    float q=smoothstep(.39,.497,max(v.x,max(v.y,v.z)));
    return mix(.35+.65*shade5(selfMap,p,.0018,.0008),1.,q);
 }
 float satur(float x){return clamp(x,0.,1.);}
 float sq(float x){return x*x;}
 float fourth(float x){return x*x*x*x;}
 float pow8(float x){return fourth(x)*fourth(x);}
 vec2 perp(vec2 v){return vec2(-v.y,v.x);}
 // A single moving cloud shadow field, projected towards the sun, links
 // the brightness of the pilot's armour, treetops, cliffs and deck.
 float skylight(vec3 p){
    vec2 q=p.xz+offset+sun.xz*(1040.-p.y)/max(.28,sun.y);
    vec2 drift=vec2(4.3,.89)*clock;
    vec3 n=texture2D(mist,(q+drift)*.00045).rgb;
    float d=smoothstep(.347,.741,.68*n.r+.32*n.g);
    return (1.-d*.39*(1.-smoothstep(740.,1150.,p.y))*(1.-night*.82))*(1.-overcast*.38);
 }
 // Aerial perspective increases sharply under the cloud inversion.
 vec3 air(vec3 color,vec3 p){
   vec3 v=p-cameraPosition;float d=max(.001,length(v));v/=d;
   // Prevent intervening close props from covering the mech in orbit view.
   vec3 viewToPilot=pilot-cameraPosition;
   float boom=length(viewToPilot);
   if(boom>9. && d<boom-1. && p.y>pilot.y-5.65){
      float proximity=length(viewToPilot-v*boom);
      float hide=(1.-smoothstep(9.,18.,proximity))*smoothstep(.6,4.,boom-d);
      if(hide>fract(dot(floor(gl_FragCoord.xy),vec2(.75487,.56984))))discard;
   }
   float facing=max(dot(v,sun),0.);
   float low=(1.-smoothstep(-165.,230.,p.y))*(1.-coastal);
   float depth=d*extinction+low*(1.15+.00035*d)*(1.-.63*snow);
   float fog=1.-exp(-depth*(.68+depth*.27));
   vec3 fc=mix(haze,puff,.27+.24*pow8(facing));
   fc+=light*(.084*pow8(facing)+.107*pow(pow8(facing),3.))*(1.-night*.7);
   color=mix(color,fc,fog);
   // Dissolve the edge of the streamed world into the actual sky pixel.
   // This removes white cut-out silhouettes in front of darker cloud banks.
   vec3 behind=texture2D(skyLayer,gl_FragCoord.xy/drawSize).rgb;
   float edge=smoothstep(sight*.485,sight*.985,d);
   // A mountain which has lost its surface contrast must also lose its
   // silhouette. Otherwise a passing fog bank produces solid grey cutouts.
   float veil=snow*smoothstep(.72,.99,fog)*smoothstep(1100.,2580.,d);
   return mix(color,behind,1.-(1.-edge)*(1.-veil));
 }
 vec3 surfaceLight(vec3 base,vec3 n,float ao,float sunlit){
   float l=max(0.,dot(n,sun));
   vec3 bounce=mix(vec3(.58,.64,.75),vec3(.99,1.05,1.14),satur(n.y*.55+.5));
   vec3 irradiance=(mix(vec3(.255,.32,.398),skyblue*.54,.34)+.15)*bounce;
   irradiance*=1.-night*.34;
   return base*(irradiance*(.79+.21*sunlit)+light*(.81*l+.075)*ao*sunlit)*(.68+.32*ao)*(1.-.116*overcast+.24*lightning);
 }
`
export async function textures(){
 const loader=new T.TextureLoader()
 const t=await Promise.all([stoneURL,fogURL,cloudURL,cragURL].map(url=>loader.loadAsync(url)))
 t.forEach((m,i)=>{
   m.colorSpace=T.NoColorSpace
   if(i!==2)m.wrapS=m.wrapT=T.RepeatWrapping
   m.anisotropy=i===0||i===3?8:i===2?2:1
 })
 uni.stone.value=t[0];uni.mist.value=t[1];uni.cloud.value=t[2];uni.crag.value=t[3]
}
const skies=REGIONS.map(r=>r.sky.map(rgb)),suns=REGIONS.map(r=>vec(...r.sun).normalize())
const slots=['zenith','skyblue','horizon','puff','shadow','light','haze']
const deep=[0x050b25,0x163768,0x788fc2,0x7e95bf,0x202a50,0x89b9fa,0x2c4174].map(rgb)
const polar=[0x060f32,0x174578,0x86c5ed,0x92b9e8,0x162958,0xc0eaff,0x4573af].map(rgb)
const squall=[0x202b48,0x536783,0xcfdbe5,0xafc0d4,0x364960,0xb5cede,0x8598ac].map(rgb)
const marine=[0x13529a,0x45ace5,0xffefd3,0xfffbf2,0x6989b6,0xffeccb,0x9fcce2].map(rgb)
const sunrise=[0x5654a1,0xee8779,0xffc874,0xffd9b1,0x985982,0xffbd67,0xfca77c].map(rgb)
const mid=vec()
// High, cold air can be clear beneath an overcast sky. A genuine fog bank
// still closes in, with a continuous transition as the pilot crosses a border.
export function airExtinction(cold,sea,fog,rain,flakes){
 const normal=.000278-.000103*sea+.00148*fog
 const alpine=.000126+.00021*fog+.000048*flakes+.00049*fog*ramp(.32,.97,fog)
 return lerp(normal,alpine,cold)+.00016*rain
}
export function setSky(x,z,style=-1,weather=null){
 const w=style>=0?[0,1,2,3].map(i=>+(i===style)):climate(x,z)
 const dynamic=style<0&&weather
 const sea=uni.coastal.value=marineWeight(x,z)
 const cold=uni.snow.value=w[1]
 const fall=dynamic?(weather.exposure??1):1
 uni.precip.value=dynamic?weather.rain*fall:0
 uni.flurry.value=dynamic?weather.snowfall*fall:0
 uni.foggy.value=dynamic?weather.fog*fall:0
 uni.extinction.value=airExtinction(cold,sea,uni.foggy.value,uni.precip.value,uni.flurry.value)
 uni.squall.value=dynamic?weather.storm*fall:0
 uni.overcast.value=dynamic?weather.cover*(fall*.78+.22):0
 uni.wind.value=dynamic?weather.gust:0
 uni.wetness.value=dynamic?weather.wetness:0
 uni.lightning.value=dynamic?weather.flash*weather.storm:0
 if(dynamic){
   const s=weather.solar
   const moon=cold*s.night
   const cloudTint=uni.overcast.value**1.36*.93*(1.-.52*moon*(1.-uni.squall.value))
   uni.sun.value.set(s.x,s.y,s.z).normalize()
   uni.night.value=s.night
   uni.dusk.value=s.dusk
   for(let j=0;j<7;j++){
      const c=uni[slots[j]].value.copy(skies[0][j])
      c.lerp(skies[1][j],cold).lerp(skies[2][j],.32*w[2]).lerp(skies[3][j],.19*w[3])
      c.lerp(marine[j],sea).lerp(sunrise[j],s.dusk).lerp(deep[j],s.night).lerp(polar[j],moon)
      mid.copy(squall[j]).multiplyScalar((1.-.61*s.night)*(1.-.27*uni.squall.value))
      c.lerp(mid,cloudTint)
      c.addScaledVector(skies[1][j],uni.lightning.value*(j===5?.46:.19))
   }
   for(let j=0;j<3;j++)uni[slots[j]].value.lerp(uni.haze.value,.34*uni.foggy.value)
   return
 }
 for(let j=0;j<7;j++){
   const c=uni[slots[j]].value.set(0,0,0)
   for(let k=0;k<4;k++)if(w[k])c.addScaledVector(skies[k][j],w[k])
 }
 uni.sun.value.set(0,0,0)
 for(let k=0;k<4;k++)uni.sun.value.addScaledVector(suns[k],w[k])
 uni.sun.value.normalize()
 uni.night.value=w[3];uni.dusk.value=w[2]
}
export function shader(vs,fs,extra={},opts={}){
 return new T.ShaderMaterial({uniforms:{...uni,...extra},vertexShader:vs,fragmentShader:fs,...opts})
}
export const vertex=`
 varying vec3 wp,wn;varying vec2 vUv;
 void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;wn=mat3(modelMatrix)*normal;vUv=uv;gl_Position=projectionMatrix*viewMatrix*w;}
`
export function dome(scene){
 const sky=new T.Mesh(new T.SphereGeometry(10500,40,20),shader(vertex,atm+`
   varying vec3 wp;
   float wisps(vec2 p){
     vec3 a=texture2D(mist,p).rgb;
     vec3 b=texture2D(mist,p*2.61-.063*a.xy).bgr;
     return dot(a,vec3(.46,.17,.06))+dot(b,vec3(.13,.12,.06));
   }
   vec3 upper(vec3 d){
     float y=max(d.y,.0);
     float s=max(0.,dot(d,sun));
     vec3 c=mix(skyblue,zenith,1.-exp(-y*2.8));
     c=mix(horizon,c,1.-exp(-y*7.));
     float h=max(.02,y+.065);
     vec2 p=d.xz/h*.12+(cameraPosition.xz+offset+vec2(clock*6.,0.))*.000026;
     // wispy cirrus, stretched along the prevailing wind
     vec2 a=vec2(p.x*.87-.11*p.y,p.y*2.42);
     float f=wisps(a*.65);
     float wispy=smoothstep(.46,.79,f+texture2D(mist,a*4.).r*.07);
     float bands=smoothstep(.38,.75,texture2D(mist,p*.57+.385).g);
     c=mix(c,puff,(.48*wispy+.09*bands)*smoothstep(0.,.17,y)*(1.-night*.8));
     float cloudy=wisps(p*.67+vec2(.4,.6));
     float ridge=cloudy*1.13-.438-y*.87+.15*texture2D(mist,p*3.).r;
     float coverage=smoothstep(.13,.26,ridge+.22*overcast)*(1.-smoothstep(.12,.55,y));
     c=mix(c,mix(puff,shadow,smoothstep(.14,.36,ridge)*.63),coverage*.74);
     if(overcast>.1){
       vec2 cell=d.xz/(.14+y)*.51+(cameraPosition.xz+offset+clock*vec2(32.,8.))*.00024;
       float n=wisps(cell)+.15*wisps(cell*3.21);
       vec3 shelf=mix(shadow,puff,smoothstep(.24,.86,n)*.71);
       float sheet=smoothstep(.69,.89,n+overcast*.55);
       c=mix(c,shelf,sheet*overcast*smoothstep(0.,.22,y));
     }
     vec3 beam=light*(.155*pow8(s)+.16*pow(s,26.)+.29*pow(s,95.)+.34*pow(s,410.));
     c+=beam*(1.-night*.65)*(1.-overcast*.94);
     if(night>.001){
       vec2 star=d.xz/(y+.45)*.94;
       float r=texture2D(mist,star).a;
       float pts=pow(r,29.)+pow(texture2D(mist,star*.41).a,42.);
       vec2 az=vec2(atan(d.z,d.x),d.y);
       float aur=sin(az.x*3.+clock*.11)*.105 + sin(az.x*7.-clock*.13)*.04;
       float ribbon=exp(-abs(.31-y+aur)*14.)+exp(-abs(.37-y+aur*.83)*17.)*.5;
       float flicker=texture2D(mist,vec2(az.x*.42,az.y*.028+clock*.003)).r;
       float opening=1.-overcast;
       float veil=mix(1.4,2.28,snow)*(1.-.8*foggy*snow);
       c+=night*opening*smoothstep(.07,.3,y)*(pts*vec3(.95,.9,1.)+vec3(.06,.69,.53)*ribbon*flicker*flicker*veil);
     }
     float disc=smoothstep(.99965-.00021*night,.99975-.00019*night,s);
     return mix(c,mix(vec3(1.32,1.32,1.18),vec3(.86,.96,1.),night),disc*(1.-smoothstep(.23,.81,overcast)));
   }
   // Intersect a shallow, noisy bank in world space. Phase-separated samples
   // produce parallax when descending below the floating cliffs.
   vec3 lower(vec3 d){
     float y=max(-d.y,.008);
     vec2 a=cameraPosition.xz+offset;
     vec2 flow=vec2(clock*4.,clock*.9);
     float h=max(15.,cameraPosition.y+165.);
     vec2 uv=(a+d.xz*h/y+flow)*.00029;
     vec3 n=texture2D(mist,uv*.61).rgb;
     uv+=(n.r-.6)*d.xz*.26/(y+.2);
     vec3 n2=texture2D(mist,uv*2.75).rgb;
     vec3 n3=texture2D(mist,uv*7.+n2.rg*.14).rgb;
     float f=n.r*.63+.24*n2.g+.13*n3.b;
     float top=smoothstep(.24,.74,f);
     float contrast=dot(n2-.5,vec3(.09,.06,.14))+dot(n3-.5,vec3(.05,.09,.045));
     vec3 c=mix(shadow*.81,puff,clamp(top*.91+contrast,.0,1.));
     float ray=pow8(max(dot(normalize(vec3(d.x,.04,d.z)),sun),0.));
     c+=light*(ray*.12+.015);
     return mix(mix(haze,puff,.42),c,smoothstep(.005,.59,y));
   }
   void main(){
     vec3 d=normalize(wp-cameraPosition);
     vec3 c=upper(d);
     if(d.y<.035)c=mix(lower(d),c,smoothstep(-.13,.035,d.y));
     // In dense air the sky and the horizon clouds must lose contrast
     // together with the islands, or the opaque fog reads as a flat shape.
     float bank=snow*smoothstep(.36,.97,foggy)*(1.-.83*smoothstep(.03,.65,d.y));
     c=mix(c,mix(haze,puff,.32),.84*bank);
     gl_FragColor=vec4(c,1.);
   }
 `,{}, {side:T.BackSide,depthWrite:false,depthTest:false}))
 sky.frustumCulled=false;sky.renderOrder=-1000;scene.add(sky)
 return sky
}
// Axial clouds use world up and retain their depth while banking. The sky
// ring fills the horizon and the nearby banks scroll in repeating cells.
export function clouds(scene){
 const rnd=random(3011),sets=[]
 const material=shader(`
   attribute vec4 cloudPos;
   attribute vec4 phase;
   varying vec2 vUv;
   varying vec3 lightData;
   varying float alpha, tone;
   uniform vec2 offset;uniform float clock,detail;
   uniform vec3 sun;
   void main(){
     float band=phase.w;
     float range=cloudPos.w;
     vec3 center=cloudPos.xyz;
     float w=phase.y;
     vec2 drift=vec2(clock,clock*.22)*phase.z;
     if(band<1.5){
       vec2 dp=mod(center.xz-(cameraPosition.xz+offset)+drift+range*.5,range)-range*.5;
       center.xz=cameraPosition.xz+dp;
       float d=length(dp);
       alpha=smoothstep(.095,.41,d/w)*(1.-smoothstep(.31,.49,d/range))*(band<.5?.87:.52);
       if(detail<.55 && phase.x>3.5)alpha*=.46;
     }else{
       center.xz+=cameraPosition.xz;
       center.y+=cameraPosition.y*.34;
       alpha=.97;
     }
     vec3 n=normalize(cameraPosition-center);
     vec3 r=normalize(vec3(n.z,.00001,-n.x));
     vec3 up=normalize(mix(vec3(0.,1.,0.),cross(n,r),.9));
     float flip=dot(r,sun)>0.?-1.:1.;
     vec3 p=center+r*(position.x*flip*w)+up*(position.y*w*.6);
     float cell=floor(phase.x);
     vUv=(vec2(mod(cell,3.),floor(cell/3.))+.003+uv*.994)/vec2(3.,2.);
     lightData=vec3(max(0.,dot(-n,sun)),band,length(cameraPosition-center));
     tone=center.y;
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }
 `,atm+`
   varying vec2 vUv; varying vec3 lightData; varying float alpha,tone;
   uniform sampler2D cloud;
   void main(){
     vec4 b=texture2D(cloud,vUv);
     float a=b.a*alpha*(lightData.y<1.5?1.-coastal:1.);
     if(lightData.y<1.5)a*=1.-snow*.44*smoothstep(65.,315.,tone);
     a*=1.-.92*snow*smoothstep(.36,.97,foggy)*smoothstep(400.,2250.,lightData.z);
     if(a<.009)discard;
     float s=lightData.x;
     float sh=clamp(.05+.28*b.g+.68*b.r-.14*b.b,0.,1.);
     vec3 c=mix(shadow,puff,sh);
     c*=.935;
     c+=light*(.054*b.r+.083*fourth(s)*(.38+b.r))*(1.-.48*night);
     if(lightData.y>1.5){
       c=mix(c,haze,.23);
       c+=light*pow8(s)*.09;
     }else{
       c=mix(c,haze,smoothstep(1100.,3900.,lightData.z)*.62);
       if(lightData.y<.5)c=mix(c,puff,.045);
     }
     gl_FragColor=vec4(c,a);
   }
 `,{}, {transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
 const base=new T.PlaneGeometry(1,1)
 for(let band=0;band<4;band++){
    let count=[150,55,47,42][band],p=[],q=[]
    for(let i=0;i<count;i++){
      let size=[6800,5300,0,0][band]
      let x,z,y,w
      if(band<2){
        x=rnd()*size;z=rnd()*size
        w=band?(190+rnd()*630):(760+rnd()*960)
        y=band?(120+rnd()**2*395):(-155+rnd()*225)
      }else{
        const a=TAU*(i+rnd()*.51)/count,r=band===2?6150:8250
        x=Math.sin(a)*r;z=Math.cos(a)*r
        y=band===2?70+rnd()*780:435+rnd()**2*1365
        w=band===2?1460+rnd()*1480:2450+rnd()*1780
      }
      p.push(x,y,z,size)
      q.push(Math.floor(rnd()*6),w,rnd()*7+3,band)
    }
    const g=new T.InstancedBufferGeometry()
    g.index=base.index;g.attributes={...base.attributes}
    g.setAttribute('cloudPos',new T.InstancedBufferAttribute(new Float32Array(p),4))
    g.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array(q),4))
    g.instanceCount=count
    const m=new T.Mesh(g,material);m.frustumCulled=false;m.renderOrder=-100-band
    scene.add(m);sets.push(m)
 }
 return sets
}
