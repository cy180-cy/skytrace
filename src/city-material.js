import * as T from 'three'
import {solidVert,hardNormal} from './geometry.js'
import {atm,shader} from './graphics.js'
import {SEA} from './bay.js'

// One material per pass. The small fractional part of 'surface' is a
// repeatable building identity, keeping thousands of windows in one batch.
export function cityMaterial(mirror=false){
 const vert=mirror?solidVert.replace('gl_Position=',`w.y=${(SEA*2).toFixed(1)}-w.y;gl_Position=`):
    solidVert.replace('wp=w.xyz;',`
       #ifdef USE_INSTANCING
         w=modelMatrix*instanceMatrix*vec4(position,1.);
       #endif
       wp=w.xyz;
    `)
 return shader(vert,(mirror?'#define REFLECTED\n':'')+atm+hardNormal+`
   varying vec3 local,wp;
   varying vec4 paint;
   float randCell(vec2 v){
      vec3 p=fract(vec3(v.xyx)*vec3(.1031,.103,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
   }
   float ribbon(float x,float period,float width){
      float f=max(.0001,fwidth(x));
      return (1.-smoothstep(width,width+f,abs(mod(x+period*.5,period)-period*.5)))*(1.-smoothstep(period*.25,period,f));
   }
   void main(){
     vec3 n=faceNormal(wp);
     #ifdef REFLECTED
       if(wp.y<${SEA.toFixed(1)})discard;
       n.y=-n.y;
     #endif
     vec3 dir=cameraPosition-wp;
     float d=max(.01,length(dir));dir/=d;
     vec3 r=reflect(-dir,n);
     float tag=floor(paint.a+.001);
     float seed=fract(paint.a);
     float dark=min(1.,night+.46*dusk+.27*overcast);
     vec3 albedo=paint.rgb;
     vec3 c=albedo;
     float shade=1.;
     #ifndef REFLECTED
       shade=skylight(wp)*(.18+.82*sunshine(wp,n))*pilotShade(wp,n);
     #endif
     vec3 bounce=mix(shadow*.59,mix(horizon,skyblue,.55),smoothstep(-.22,.083,r.y));
     float facing=pow(max(0.,dot(r,sun)),38.);
     if(tag==1.){
        c=albedo*(.97+dark*.43);
     }else if(tag==4.){
        c=albedo*(.47+.92*smoothstep(.1,.55,sin(clock*3.7+seed*17.)));
     }else if(tag==2.&&abs(n.y)<.79){
        float v=local.y+119.7;
        vec2 uv=vec2(abs(n.x)>abs(n.z)?local.z:local.x,v);
        uv.x+=seed*182.;
        vec2 grid=uv/vec2(3.2+seed*1.65,4.65+seed*1.03);
        vec2 cell=floor(grid);
        float noise=randCell(cell+13.1*seed);
        float rows=randCell(vec2(cell.y,85.*seed));
        float t=smoothstep(.35,.98,abs(dot(dir,n)));
        float reflected=smoothstep(-.06,.19,r.y+.022*sin(uv.x*.248));
        float clouds=texture2D(mist,r.xz*.47+r.y*.38+clock*.001).g;
        vec3 glass=mix(albedo*(.4+.13*shade),bounce*(.69+.39*clouds),.37+.32*(1.-t));
        glass+=reflected*puff*(clouds*.26-.026);
        glass*=mix(vec3(.25,.4,.57),vec3(.76,.92,1.),shade);
        glass=mix(glass,glass*vec3(.36,.49,.68),night*.81);
        glass+=light*facing*shade*.63;
        float floorBar=ribbon(uv.y,4.65+seed*1.03,.39);
        float pane=ribbon(uv.x,3.2+seed*1.65,.146);
        float mask=1.-max(floorBar,pane);
        vec3 windowColor=mix(vec3(.32,.79,1.),vec3(1.,.71,.345),step(.42,seed+rows*.31));
        float occupied=smoothstep(.67,.79,noise*.75+rows*.38);
        float lit=occupied*mask*(.37+.79*noise)*(.07+dark*.91);
        c=glass*(.72+.19*mask+.14*rows+.057*noise)+windowColor*lit;
        c+=albedo*.05*floorBar+light*.084*ribbon(uv.y,30.,.5)*shade;
     }else{
        if(tag==3.&&n.y>.72){
          vec2 uv=local.xz;
          float stripes=ribbon(uv.x,12.,.032)+ribbon(uv.y,12.,.032);
          vec3 tex=texture2D(stone,uv*.044).rgb;
          albedo*=.817+.33*tex.b-.19*stripes;
          albedo+=vec3(.048,.063,.082)*ribbon(uv.x,36.,.56);
          albedo*=1.-wetness*.24;
        }
        c=surfaceLight(albedo,n,.93,shade);
        c*=.84+.16*smoothstep(-68.,24.,wp.y);
        c+=bounce*(.043+pow(1.-abs(dot(dir,n)),4.)*.16);
        if(tag==3.&&n.y>.7){
           float pool=smoothstep(.36,.72,texture2D(mist,local.xz*.024).g);
           c=mix(c,bounce,wetness*pool*.23);
           c+=light*facing*shade*(.14+wetness*.46);
        }
     }
     #ifdef REFLECTED
       gl_FragColor=vec4(mix(c,haze,.49*smoothstep(880.,4000.,d)),1.);
     #else
       gl_FragColor=vec4(air(c,wp),1.);
     #endif
   }
 `,{},{side:T.DoubleSide,forceSinglePass:true})
}
