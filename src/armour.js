import * as T from 'three'
import {MeshWriter,hardNormal} from './geometry.js'
import {shader,atm,uniform,rgb} from './graphics.js'
import {lerp} from './math.js'

// Each actuator is one indexed draw, with actual chamfers and recessed seams.
// The extra channel modulates the clear-coat response only on bevels and lips.
export class AlloyWriter extends MeshWriter {
 constructor(){super();this.lip=[];this.rim=0}
 v(x,y,z,c,k,s=1){
   this.lip.push(this.rim)
   return super.v(x,y,z,c,k,s)
 }
 geometry(){
   const g=super.geometry()
   g.setAttribute('lip',new T.Float32BufferAttribute(this.lip,1))
   return g
 }
 box(x,y,z,w,h,d,c,k=0,yaw=0,pitch=0,roll=0){
   const size=Math.min(w,h,d)
   if(size<.114||k===4||k===8)return super.box(x,y,z,w,h,d,c,k,yaw,pitch,roll)
   const start=this.p.length,t=Math.min(.055,.18*size)
   const corner=Math.min(.46,2*t/Math.min(w,d))
   const rings=[[-h*.5,w-1.7*t,d-1.7*t,corner*.72],[-h*.5+t,w,d,corner],[h*.5-t,w,d,corner],[h*.5,w-1.7*t,d-1.7*t,corner*.72]]
   this.loft(rings.map(([y,w,d,b])=>[y,w,d,0,0,b]),c,k)
   for(let i=start/3;i<this.lip.length;i++)this.lip[i]=i<start/3+8||i>=start/3+24?.64:.18
   this.move(start,x,y,z,yaw,pitch,roll)
 }
 plate(x,y,z,p,depth,col,tag=0,bevel=.07){
   if(depth<.095||bevel===0||tag===4||tag===8)return super.plate(x,y,z,p,depth,col,tag,bevel)
   let cx=0,cy=0,cz=0,n=p.length
   for(const [u,v,w=0] of p){cx+=u/n;cy+=v/n;cz+=w/n}
   const start=this.p.length/3
   const etched=depth>.161 && (tag===1||tag===3) && n>=4
   const edge=Math.min(.057,.19*depth)
   const half=depth*.5
   const end=etched?[[bevel+.102,half,0,1],[bevel+.082,half-.012,0,.48],[bevel+.059,half,0,.7]]:[]
   let sections=[...end,[bevel,half,.74,1],[0,half-edge,.86,.99]]
   const full=[...sections.map(([s,d,r,h])=>[s,-d,r,h]),...sections.reverse()]
   for(let [i,[s,d,r,f]] of full.entries()){
     this.rim=r
     for(const [u,v,w=0] of p)this.v(x+lerp(u,cx,s),y+lerp(v,cy,s),z+lerp(w,cz,s)+d,col,tag,f)
     if(i>0)for(let j=0;j<n;j++){
       const a=start+i*n+j,b=start+i*n+(j+1)%n
       this.quad(a-n,b-n,b,a)
     }
   }
   this.rim=0
   const last=start+(full.length-1)*n
   for(let j=1;j<n-1;j++){this.tri(start,start+j+1,start+j);this.tri(last,last+j,last+j+1)}
 }
}
export function armour(palette){
 const colors=Object.fromEntries(['shell','trim','frame','fire','metal'].map(n=>['u'+n,uniform(rgb(palette[n]))]))
 return shader(`
    attribute vec4 surface;
    attribute float lip;
    varying vec3 wp,local;
    varying vec4 paint;
    varying float rim;
    void main(){
       wp=(modelMatrix*vec4(position,1.)).xyz;
       local=position;rim=lip;paint=surface;
       gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }
 `,atm+hardNormal+`
    varying vec3 wp,local;
    varying vec4 paint;
    varying float rim;
    uniform vec3 ushell,utrim,uframe,ufire,umetal;
    uniform float finish,reactor;
    // The reflection changes with the four actual skies. White cloud bands,
    // a dark land strip and the suspended work lights are separate lobes.
    vec3 reflected(vec3 r,float rough){
       float spread=.036+rough*.11;
       float cloud=texture2D(mist,r.xz*.56+r.y*.17).g;
       vec3 top=mix(mix(haze,puff,.51),skyblue,smoothstep(-.07,.87,r.y));
       top=mix(top,puff,.48*smoothstep(.51,.79,cloud));
       vec3 low=mix(vec3(.032,.058,.087),mix(shadow,skyblue,.24)*.7,smoothstep(-.42,.37,-r.y));
       vec3 env=mix(low,top,smoothstep(-spread,spread,r.y-.048));
       env+=vec3(.43,.53,.66)*(1.-smoothstep(.014,spread+.044,abs(r.y-.13)));
       env+=vec3(.56,.45,.29)*pow(max(0.,dot(r,normalize(vec3(-.65,.55,-.62)))),14.);
       env+=vec3(.69,.87,1.)*pow(max(0.,dot(r,normalize(vec3(.31,.38,.7)))),7.);
       return env*(.98-.33*night);
    }
    void main(){
      int id=int(floor(paint.a+.5));
      vec3 n=faceNormal(wp);
      vec3 v=normalize(cameraPosition-wp);
      vec3 r=reflect(-v,n);
      vec3 c=paint.rgb;
      if(id==1)c*=ushell;
      if(id==2)c*=utrim;
      if(id==3)c*=uframe;
      if(id==5)c*=umetal;
      if(id==6)c*=vec3(.438,.502,.587);
      if(id==7)c*=uframe*.32;
      bool panel=(id==1||id==2);
      float k=id==6||id==5||id==7?.92:(id==3?.54:finish==1.?.86:finish==2.?.29:.26);
      float gloss=clamp(k+.21*rim,.0,1.);
      float ndv=clamp(dot(n,v),0.,1.);
      float fres=pow(1.-ndv,3.6);
      vec2 uv=vec2(local.x+local.z*.67,local.y+local.z*.91);
      float brushed=texture2D(stone,uv*vec2(.073,.91)).g-.55;
      float speck=texture2D(stone,uv*.31).a-.6;
      float scuff=smoothstep(.2,.45,-speck)*.14*rim;
      c*=1.+.076*speck+.086*brushed*gloss;
      float lit=selfShade(wp,n)*sunshine(wp,n)*skylight(wp);
      float key=max(.0,dot(n,sun))*lit;
      float planar=smoothstep(-.49,.81,n.y);
      vec3 env=reflected(r,1.-gloss);
      vec3 fill=mix(vec3(.21,.28,.39),vec3(.63,.742,.835),planar);
      float back=max(0.,dot(n,normalize(vec3(.89,.57,.54))));
      vec3 skyFill=mix(fill,mix(puff,skyblue,.46),.13);
      vec3 diff=skyFill*(.91-.22*night)*(.76+.24*lit)+light*(.64*key+.024)+back*vec3(.27,.248,.218);
      vec3 bright=c*diff;
      float specular=pow(max(0.,dot(n,normalize(v+sun))),mix(36.,167.,gloss));
      vec3 F0=mix(vec3(.032),mix(c,vec3(.64),.16),k*k*.77);
      vec3 spec=env*(F0+(.28+.23*k)*fres);
      bright=bright*(1.-.37*k*k)+spec*(.77+.27*gloss);
      bright+=light*specular*(.28+.76*gloss)*lit;
      float strip=abs(dot(r,normalize(vec3(.12,1.,.53)))-.37);
      float streak=(1.-smoothstep(.012,.042+.085*(1.-gloss),strip))*max(0.,r.x);
      bright+=vec3(.62,.83,1.)*(.038+.39*gloss)*streak;
      bright+=rim*(.047+.066*fres)*vec3(.78,.91,1.)+scuff;
      if(finish>1.5 && panel){
         float w=1.-smoothstep(.2,.78,length(fwidth(uv*10.)));
         vec2 loom=vec2(uv.x+uv.y,uv.y-uv.x)*84.;
         bright*=.79+.161*w*sin(loom.x)*cos(loom.y);
      }
      if(id==7){
        bright=mix(bright,vec3(.019,.077,.126),.25)+ufire*.085;
        bright+=env*(.041+.42*fres)+vec3(.139,.17,.188)*smoothstep(.85,.99,r.y);
      }
      // Soft shoulder prevents the ceramic in direct light from clipping to one white patch.
      vec3 peak=max(bright-.71,vec3(0.));
      bright=min(bright,vec3(.71))+peak/(1.+peak*2.52);
      if(id==4){
        float wave=1.-smoothstep(.091,.23,abs(fract(.089*abs(local.x)+.043*local.y-clock*.58)-.5));
        bright=ufire*(.973+.164*wave+.277*reactor)+.115+wave*(.103+.157*reactor);
      }
      if(id==8)bright=vec3(1.,.57,.124);
      gl_FragColor=vec4(bright,1.);
    }
 `,{...colors,finish:uniform(0),reactor:uniform(0)},{side:T.DoubleSide})
}
