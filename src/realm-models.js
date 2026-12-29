import * as T from 'three'
import {MeshWriter,solidVert,hardNormal} from './geometry.js'
import {shader,uniform,vec} from './graphics.js'
import {detailArmor} from './realm-trim.js'
import {PI,TAU,ramp} from './math.js'

// Local -Z faces the pilot. Every joint is one rigid mesh. Identical
// creatures share vertex buffers but maintain separate poses and damage.
const midnight=0x0b152b,carbon=0x17263c,steel=0x506886,silver=0xabbfce
const ivory=0xf6f5e6,gold=0xf2a435,bronze=0x91532c,white=0xebfeff
const shapes=new Map()
const plate=(b,pts,z,d,c,t=0)=>b.plate(0,0,z,pts,d,c,t,.055)
function horn(b,base,tip,r,col,tag=0,taper=.014,sides=6){
   const [x,y,z]=base,dx=tip[0]-x,dy=tip[1]-y,dz=tip[2]-z
   const i=b.p.length
   b.column(0,0,0,r,taper,Math.hypot(dx,dy,dz),col,sides,tag)
   b.move(i,x,y,z,Math.atan2(dx,dz),Math.atan2(Math.hypot(dx,dz),dy))
}
function shell(b,sections,c,tag=0,n=10){
   // Consecutive elliptical cross-sections along the spine of a creature.
   let prev
   for(const [z,w,h,y=0,x=0] of sections){
      const next=[]
      for(let j=0;j<n;j++){
         const a=j*TAU/n
         next.push(b.v(x+w*Math.cos(a),y+h*Math.sin(a),z,c,tag,.9+.1*Math.sin(a)))
      }
      if(prev)for(let j=0;j<n;j++){
         const k=(j+1)%n;b.quad(prev[j],next[j],next[k],prev[k])
      }
      if(!prev||z===sections.at(-1)[0])for(let j=1;j<n-1;j++)b.tri(next[0],next[j],next[j+1])
      prev=next
   }
}
function eye(b,x,y,z,r,c,trim=gold){
   horn(b,[x,y,z+.22*r],[x,y,z-.06*r],r*1.15,midnight,0,r,16)
   b.ring(x,y,z-.12*r,r*.89,r*.2,r*.28,trim,20,1,PI/2)
   b.ring(x,y,z-.24*r,r*.65,r*.13,r*.14,c,20,2,PI/2)
   horn(b,[x,y,z],[x,y,z-.49*r],r*.48,c,2,.24*r,10)
   b.box(x,y,z-.49*r,r*.22,r*.44,r*.08,white,2)
   if(r<1.03)return
   const rings=r>1.8?12:6
   b.ring(x,y,z-.26*r,r*.73,r*.05,r*.12,steel,32,0,PI/2)
   for(let j=0;j<rings;j++){
      const u=j*TAU/rings,v=u+TAU/rings
      b.ring(x,y,z-.235*r,r*1.02,.13*r,.17*r,j%3===0?trim:carbon,4,0,PI/2,0,0,u+.04,v-.065)
      const a=u+.113
      b.box(x+r*Math.cos(a),y-r*Math.sin(a),z-.339*r,.083*r,.123*r,.083*r,silver,1,0,0,-a)
      if(r>1.8){
         b.ring(x,y,z-.371*r,r*.57,.07*r,.08*r,j%2?white:trim,4,2,PI/2,0,0,u+.05,v-.105)
         b.box(x+.89*r*Math.cos(a),y-.89*r*Math.sin(a),z-.29*r,.197*r,.084*r,.065*r,midnight,0,0,0,-a)
      }
   }
}
function wheel(b,r,c,divisions=12){
   for(let j=0;j<divisions;j++){
      const a=j*TAU/divisions,d=TAU/divisions
      b.ring(0,0,0,r,r*.075,r*.06,carbon,10,0,PI/2,0,0,a,a+d-.032)
      b.ring(0,0,-r*.039,r,r*.025,r*.032,c,10,2,PI/2,0,0,a+.03,a+d-.064)
      b.box(Math.cos(a)*r,-Math.sin(a)*r,0,r*.126,r*.025,r*.11,silver,1,0,0,-a)
   }
}
function armor(realm,portrait){
   return shader(solidVert,hardNormal+`
      varying vec3 wp,local;
      varying vec4 paint;
      uniform vec3 sun,haze,ink;
      uniform sampler2D crag;
      uniform float clock,night,extinction,charge,fury,impact,studio,theme;
      void main(){
         vec3 N=faceNormal(wp),V=normalize(cameraPosition-wp);
         vec3 L=normalize(mix(sun,vec3(.65,.91,-.58),studio));
         float facing=abs(dot(N,V));
         float rim=pow(1.-clamp(facing,0.,1.),3.);
         float diffuse=max(0.,dot(N,L));
         float glint=pow(max(0.,dot(N,normalize(L+V))),54.);
         float sky=smoothstep(-.2,.55,reflect(-V,N).y);
         vec3 base=paint.rgb;
         // Local coordinates keep the micro-surface fixed to every hinge.
         vec2 uv=vec2(local.x+.41*local.z,local.y-.73*local.z);
         vec4 rock=texture2D(crag,(uv+vec2(5.7,4.1))*.047);
         float vein=1.-smoothstep(.08,.37,rock.b);
         float micro=(rock.a-.51)*.34+(rock.b-.6)*.14;
         float closeup=1.-smoothstep(.16,.59,length(fwidth(uv)));
         float grain=closeup*micro;
         float facet=max(0.,dot(N,normalize(L+V+vec3(rock.rg-.5,0.)*.14)));
         vec3 c=base*(.55+.37*diffuse+.15*sky-.085*night*(1.-studio));
         c+=vec3(.16,.23,.29)*(sky*.28+rim*.54)+ink*rim*(.082+.14*fury)+glint*.53;
         if(paint.w<1.5){
            if(abs(theme-2.)<.2){
               // Glowing fault lines cross the obsidian plates.
               c*=1.+grain*2.;
               c+=vec3(1.36,.25,.024)*vein*closeup*(.47+fury*.53+charge*.46);
            }else if(abs(theme-1.)<.2){
               c+=grain*vec3(.32,.75,.97)+vein*closeup*vec3(.16,.33,.43);
               c+=pow(facet,36.)*.38+pow(1.-clamp(facing,0.,1.),2.)*ink*.15;
            }else if(theme>3.5){
               float wave=cos(uv.x*1.9+uv.y*3.+rock.g*1.5+clock*1.4);
               c*=1.+grain*.84;
               c+=ink*(.11*pow(facet,11.)+closeup*pow(max(wave,0.),9.)*.09);
            }else{
               c*=1.+grain*.53;
               c+=pow(facet,39.)*.22;
            }
         }
         float glow=.5+.5*cos(clock*4.1+local.z*1.9+local.y*.8);
         if(paint.w>1.5)c=base*(1.32+.38*glow+charge*.86+fury*.41)+ink*.12;
         else if(paint.w>.5)c+=base*.15+ink*(rim*.2+.03);
         c+=fury*vec3(.22,.033,.01)*(.47+rim)+impact*vec3(.83,.52,.31)*(.35+rim);
         float fog=clamp(length(cameraPosition-wp)*extinction*.42,0.,.32)*(1.-studio);
         gl_FragColor=vec4(mix(c,haze,fog),1.);
      }
   `,{theme:uniform(realm.index),ink:uniform(vec(...realm.ink)),studio:uniform(portrait?1:0),impact:uniform(0),charge:uniform(0),fury:uniform(0)},{side:T.DoubleSide})
}
function turret(add,r){
  const ice=r.id==='ice',c=r.core,trim=ice?0xc4efff:gold
  const fixed=add('base')
  fixed.column(0,-15,0,12.6,9.4,10,carbon,12)
  for(let j=0;j<4;j++)fixed.ring(0,-8.5+j*1.25,0,11-j*.69,.71,.61,j===2?c:steel,16,j===2?2:0)
  const b=add('hull')
  b.loft([[-5,12,10],[-2,16,13],[2,13,10],[4,7,6]],ice?0x446baa:steel)
  eye(b,0,.2,-6,2.5,c,trim)
  for(const s of [-1,1]){
     if(ice){
        for(let j=0;j<3;j++){
           const x=s*(3.6+2.36*j)
           horn(b,[x,-2.8,0],[x+s*(j+1),12-2.8*j,-1],2.8,0x69bff6,1)
           horn(b,[x,-2.1,-1.52],[x+s*(j+.76),10-2.8*j,-2.1],1.3,white,2)
        }
     }else{
        b.box(6*s,1,.1,4.4,6.1,13,ivory)
        b.box(7.97*s,1,0,.84,5.2,10.2,gold)
        for(const j of [-1,1]){
           horn(b,[s*6,1+j*1.48,-4],[s*6,1+j*1.48,-14],1.4,carbon,0,1.13)
           eye(b,s*6,1+j*1.48,-14,1.08,c)
        }
     }
  }
}

function sky(add,{core:c},boss,heavy){
   const b=add('hull')
   if(boss){
      b.loft([[-8.1,.8,1],[-5.7,4.1,5],[-3.2,9.7,8],[-.2,12.6,12],[2.3,11.3,9.9],[3,10.7,9]],midnight)
      b.loft([[-6.3,3.8,4.9],[-5.3,6.4,6],[-4.9,5.9,6.5]],gold,1)
      b.loft([[1.1,12.9,11.3],[2.35,14,12.2],[2.93,13.4,11.6]],ivory)
      b.ring(0,3.1,0,5.27,.53,.38,gold,32,1)
      for(let j=0;j<9;j++){
         const a=j*TAU/9,x=Math.cos(a)*3.36,z=Math.sin(a)*3.36
         const h=1.8+.53*(j%4)
         b.column(x,3,z,.95,.78,h,silver,8)
         b.column(x,3+h,z,1.02,.05,1.32,gold,8,1)
         b.box(x,h+2.3,z-.83,.24,.81,.21,c,2)
      }
      b.column(0,3,0,2.54,1.24,4.2,ivory,8)
      b.ring(0,6.9,0,1.65,.42,.62,bronze,16)
      b.column(0,7.2,0,1.51,.15,4.44,gold,8,1)
      b.column(0,11.45,0,.21,.07,1.93,white,6,2)
      eye(b,0,-.1,-5.85,3.1,c)
      const gear=add('wheel',0,.72,2.58)
      wheel(gear,10.4,c,16)
      gear.ring(0,0,.22,11.1,.17,.19,gold,72,1,PI/2)
      for(const s of [-1,1]){
         const a=add('wing',4.35,.39,0,s)
         plate(a,[[-1,1.7],[4,2.61],[14,1.48,3.8],[11.7,-.64,2],[4,-2.2],[.36,-3.1]],0,6.5,carbon)
         plate(a,[[0,1.72],[4,2.81],[14.65,1.81,4],[12.4,.68,3.9],[2,.52]],-2.77,1.63,ivory)
         plate(a,[[.09,-1.81],[14.14,1.19,3.5],[10.41,-.9,1.9],[3,-2.49]],-3.31,.71,gold)
         plate(a,[[.5,.2],[9,.87,2],[4,-.31],[1,-.83]],-3.59,.28,c,2)
         for(let j=0;j<3;j++){
            const x=2.8+3.47*j,z=.6*j-.5,h=[5.6,3.7,5.1][j]
            a.column(x,1,z,1.35,1.16,h-1,ivory,8)
            a.ring(x,h-.27,z,1.5,.41,.54,steel,12)
            a.column(x,h,z,1.46,.05,j===2?3.75:1.13,gold,8)
            a.box(x,h-1.45,z-1.18,.38,1.29,.12,c,2)
            for(let l=0;l<3;l++)a.box(x-.69+.68*l,.78,z-3.9,.39,.3,.45,c,2)
            horn(a,[x,-.96,z-1.5],[x,-1.18,z-5.47],1.55,steel,0,1.26,12)
            eye(a,x,-1.18,z-5.46,1.03,c)
            horn(a,[x,-1,z],[x-.36,-6.91+j*1.09,z+1.1],1.4,bronze)
            a.ring(x,-2.66,z+.24,1.42,.38,.46,c,10,2)
         }
         const vane=add('fin',3.64,-2.43,-1.9,s)
         plate(vane,[[0,0],[2,.28],[7,-3.12],[5,-3.21],[1,-1.84]],0,1.54,ivory)
         plate(vane,[[1.36,-.42],[9.73,-5.1],[3,-2.8]],-.83,.34,gold,1)
         vane.beam([.45,-.56,-.89],[5.6,-3.56,-.89],.18,c,2)
         const face=add('armor',0,0,0,s)
         plate(face,[[.7,3.25],[5.36,4.04],[5.07,.8],[3.1,-1.25],[2.52,1.35]],-4.72,1.41,ivory)
         plate(face,[[2,2.82],[5.86,5.97],[4.3,2.2],[2.8,.99]],-5.69,.65,gold,1)
         plate(face,[[1.51,-2.75],[5.15,-.46],[3.98,-3.15],[.76,-6.2]],-4.43,.96,silver)
      }
      return
   }
   // Carrier interceptors: a slim nose, swept split wings and twin turbines.
   shell(b,[[-7,.25,.18],[-3,1.21,.83],[-.4,1.84,1.55],[3.7,1.43,.86],[6,.56,.31]],ivory)
   shell(b,[[-4.7,.15,.17,.37],[-1.22,.86,.83,1],[1.24,.55,.4,1.31]],midnight)
   b.beam([0,.57,-4.54],[0,1.81,-1.22],.17,c,2)
   eye(b,0,-.26,-3.22,.79,c)
   for(const s of [-1,1]){
      const w=add('wing',.79,.11,.29,s)
      plate(w,[[0,1,-2],[3,1.39],[11,2.6,4],[9.71,1.47,3],[2,-1.54],[0,-1,-2]],0,1.7,carbon)
      plate(w,[[.63,1.21,-1],[3,1.84],[11.3,2.98,4],[6.31,1.26,1.66],[1.51,.16]],-.77,.61,ivory)
      plate(w,[[1.32,.29],[11.37,2.9,4],[7,.69,1.6],[2,-.83]],-1.02,.41,gold,1)
      w.beam([1.46,-.64,-1],[7.56,1.13,.81],.19,c,2)
      horn(w,[1.17,-.19,-3.71],[1.17,-.19,4],.64,steel,0,1.3)
      eye(w,1.17,-.19,-3.73,.65,c)
      plate(w,[[.51,.16],[2,1],[4.65,5.42,2],[3.86,1.1],[2,.3]],2.96,.65,gold)
      if(heavy)eye(w,3.7,.18,-1.2,1.25,c)
   }
}

function ice(add,{core:c},boss,heavy){
   const dark=0x17376b,facet=0x338cdb,glace=0x8ad5ff,frost=0xe4fcff
   const b=add('hull')
   shell(b,[[-4.33,1.35,1.52,1.24],[-1.85,3.08,3.46],[1.2,2.9,2.71],[4.66,1.66,1.63,-.96]],dark)
   for(let j=0;j<5;j++){
      const y=1.4-j*.95,z=-3.44+j*.42
      b.loft([[y-1,1.82,1.34,0,z],[y,3.41-j*.31,2.32,0,z+.07],[y+.22,2.95,1.71,0,z+.2]],j%2?glace:frost)
      horn(b,[0,1.79-j*.15,j*1.42-.71],[0,6.17-j*.8,j*1.96+.45],.98,j%2?facet:glace,1)
   }
   const h=add('head',0,1.75,-3.23)
   shell(h,[[.68,1.45,1.39,.11],[-1.97,1.45,2.13,1.22],[-3.77,1.87,1.33,1.73],[-6.07,1.12,.71,1.14],[-6.64,.74,.43,1.18]],facet)
   shell(h,[[-2.99,1.81,.93,2.05],[-4.85,1.47,.66,2.1],[-6.9,.51,.21,1.28]],frost)
   horn(h,[0,2.3,-4.68],[0,4.61,-3],.69,c,2)
   plate(h,[[-.64,1.28],[0,2.52],[.64,1.28],[0,.61]],-6.47,.42,glace,1)
   horn(h,[0,.36,-3.72],[0,.13,-6.36],.73,dark,0,.56)
   h.box(0,.49,-6.46,1.61,.28,.32,c,2)
   for(const s of [-1,1]){
      horn(h,[s*1.04,2.38,-3.75],[s*(boss?4.7:3.52),5.76,.16],.88,glace,1)
      horn(h,[s*1.21,2.5,-4],[s*3.28,5.1,-1.1],.45,white,2)
      horn(h,[s*1.32,1.44,-4],[s*4.56,2.13,-.9],.72,frost)
      horn(h,[s*.99,1.1,-4],[s*2.4,-.19,-2.65],.51,glace,1)
      horn(h,[s*.42,1.39,-6.19],[s*1.87,2.05,-4.86],.36,midnight,0,.45)
      horn(h,[s*.46,1.48,-6.37],[s*1.93,2.17,-5],.125,c,2,.26)
      for(let j=0;j<4;j++)horn(h,[s*(.71+j*.156),.85,-6.39+j*.38],[s*(.69+j*.156),.16,-6.52+j*.31],.16,white)
      const w=add('wing',1.84,1.07,-.11,s)
      const tip=boss?18:heavy?13:11,k=tip/18
      // A radial fan of separate, faceted ice membranes between wing fingers.
      const elbow=[6.16*k,5.86*k,1.41],tips=[[tip,.54,4.03],[tip*.79,-2.14,5.22],[tip*.49,-4.1,5.56],[tip*.16,-4.56,5.95]]
      horn(w,[0,0,0],elbow,1.55,dark,0,.85)
      horn(w,[0,.53,-.75],[6.2*k,6.32*k,.86],1.12,frost,0,.62)
      horn(w,[5*k,4.93*k,1.26],[10.49*k,10.4*k,2.96],1.38,glace,1)
      horn(w,[4*k,3.93*k,.93],[6.75*k,9.94*k,1.39],1.09,c,2)
      for(let j=0;j<tips.length;j++){
         const v=tips[j],u=tips[j+1]||[0,-.63,1]
         const mid=[(u[0]+v[0])*.47,(u[1]+v[1])*.43+1.35,(u[2]+v[2])*.5]
         plate(w,[elbow,v,mid],.17,.35,j%2?facet:glace)
         plate(w,[elbow,mid,u],.12,.25,j%2?glace:0x4a9bdb)
         horn(w,elbow,v,.73,dark,0,.063)
         horn(w,[elbow[0],elbow[1]+.11,.76],[v[0],v[1]+.22,v[2]-.14],.39,frost,1)
         horn(w,[elbow[0]+.21,elbow[1]-.18,.86],[mid[0],mid[1],mid[2]-.12],.13,c,2)
      }
      for(let j=0;j<(boss?6:3);j++){
         const x=(6+j*1.71)*k,y=5.87*k-j*.73
         horn(w,[x,y,1.58+j*.42],[x+5.6*k,y+3.14*k-j*.25,2.63+j*.38],.81,j%2?glace:white,1)
      }
      const a=add('arm',1.65,-.63,-1.72,s)
      horn(a,[.22,0,0],[2.3,-2.88,.32],1.36,facet,0,.91)
      horn(a,[2.3,-2.88,.32],[2.93,-4.08,-2.22],1.07,frost,0,.82)
      for(let j=0;j<3;j++)horn(a,[2.47+.48*j,-4,-2.09],[2.1+.54*j,-5.12,-3.32],.33,c,1)
      horn(a,[1.97,-2.68,.18],[3.16,-1.17,2.82],.78,glace,1)
      const cheek=add('armor',0,0,0,s)
      for(let j=0;j<3;j++){
         horn(cheek,[1.21,1.27-j*.99,-2.72],[4.73-j*.28,3.48-j*1.43,1.05],1.11,j%2?facet:frost,1)
      }
   }
   // Segments share endpoints under the moving parent joint.
   for(let j=0;j<(boss?6:3);j++){
      const tail=add('tail'+j,0,j?0:-1,j?2.7:3.51)
      const r=1.66-j*.244
      horn(tail,[0,0,0],[0,0,2.81],r,dark,0,r*.86)
      horn(tail,[0,.75*r,0],[0,2.2*r,2.62],r*.58,glace,1)
      horn(tail,[0,-.5*r,0],[0,-.74*r,2.65],.58*r,frost,0,.3*r)
      if(boss&&j===5)for(const s of [-1,1])horn(tail,[0,0,1.62],[2*s,1.8,5.83],.72,c,1)
   }
}

function lava(add,{core:c},boss,heavy){
   const rock=0x2f2433,basalt=0x48363d,red=0x9e3026,char=0x160f20,ember=0xfe7b16
   const b=add('hull')
   b.loft([[-5,3.1,2.46],[-3,5.6,3.51],[1,8.21,4.76],[3.5,10.23,5.76],[4.9,6.7,4.5]],char)
   eye(b,0,1.22,-3.04,2.41,c,ember)
   b.ring(0,1.22,-3.41,1.02,.29,.11,gold,10,2,PI/2)
   for(let j=0;j<3;j++){
      const w=2.41-.32*j,y=-1.24-j*1.18
      plate(b,[[-w,y+.61],[0,y],[w,y+.61],[w-.52,y-.29],[0,y-1.26],[-w+.52,y-.29]],-2.14,.93,basalt)
      b.beam([-w,y+.76,-2.59],[0,y+.07,-2.7],.129,c,2)
      b.beam([w,y+.76,-2.59],[0,y+.07,-2.7],.129,c,2)
   }
   const h=add('head',0,4.42,-1.37)
   h.loft([[-1.2,1.9,2,0,-.45],[.16,3.26,2.9],[1.86,2.99,2.1],[2.38,1.39,1.53]],basalt)
   plate(h,[[-1.58,1.18],[0,.74],[1.58,1.18],[1,.22],[0,-.6],[-1,.22]],-1.36,.51,char)
   horn(h,[0,.23,-1.66],[0,-1.43,-1.96],.58,red)
   for(const s of [-1,1]){
      h.beam([0,.41,-1.72],[s*1.4,.93,-1.73],.24,ember,2)
      horn(h,[1.14*s,1.17,0],[2.86*s,2.51,-.33],.77,rock,0,.5)
      horn(h,[2.86*s,2.51,-.33],[3.34*s,boss?5.6:3.6,.78],.53,ember,1)
      const sh=add('armor',0,0,0,s)
      plate(sh,[[.89,3.52],[4.39,5.87],[6.02,3.84],[4.12,.23],[2.85,-1.2],[2.29,1.89]],-1.9,2.31,basalt)
      plate(sh,[[1.24,3.42],[5.46,6.84],[6.48,4.52],[3.31,2.67]],-3.11,.47,red)
      plate(sh,[[1.18,3.35],[4.59,5.21],[3.22,3.16]],-3.45,.22,ember,2)
      for(let j=0;j<(boss?5:2);j++){
         const x=2.3+j*1.52
         const z=1.8+j*.42
         horn(sh,[x,2,z],[x+1.78,9.79-j*.97,z+1.12],1.53,rock,0,.43)
         horn(sh,[x+.62,4.23,z-1.15],[x+1.85,9.94-j*.97,z+.89],.45,c,2)
         horn(sh,[x+1.43,8.65-j*.97,z+.77],[x+2.63,11.17-j*.97,z+1],.78,red)
      }
      const a=add('arm',5.2,2.87,0,s)
      a.loft([[2.83,3.8,3.1,1],[1.58,6.29,6.45,1.38],[-.4,5.3,4.57,1.8],[-2.15,3,3,2.22]],basalt)
      a.box(2.11,-2.89,0,2.41,4.81,2.31,c,2,0,.17,.14)
      const width=boss?3.38:heavy?3.05:2.37
      a.loft([[-2.11,3.46,3.07,2.76,-.1],[-3.55,2*width,6.06,2.96,-1.15],[-6.11,5.39,5.71,2.33,-2.41],[-6.83,4.31,4.1,1.85,-2.62]],rock)
      plate(a,[[.3,-2.57],[3.56,-1.94],[6.17,-3.59],[4.2,-5.45],[2.21,-6.12]],-4.03,1.48,red)
      plate(a,[[.2,-2.66],[3.56,-2.11],[4.7,-3.04],[2.71,-5.83]],-4.71,.73,basalt)
      for(let j=0;j<4;j++){
         a.box(.26+1.13*j,-6.7,-4.03,1.16,2.23,2.18,j%2?basalt:rock,0,0,.13,.09)
         a.box(.25+1.13*j,-6.81,-5.18,.82,.22,.13,c,2)
      }
      eye(a,3.06,-3.73,-4.95,1.04,ember,red)
      for(let j=0;j<3;j++){
         const x=3.87+j*.48
         horn(a,[x,-5+.52*j,-2.6],[x+2.91,-3.56+1.52*j,-2.81],.76,basalt)
         a.beam([x-.26,-5+.61*j,-4.26],[x+1.11,-4+.84*j,-3.91],.17,c,2)
      }
      const leg=add('leg',1.55,-3.8,.56,s)
      leg.loft([[0,3.36,3],[ -1.84,3.02,3.14,.41,-.14],[-3.24,2.26,2.33,.74,-1]],rock)
      leg.column(.72,-4.8,-.89,.99,1.34,2.08,ember,8,2)
      leg.loft([[-3.26,3.2,4.01,.8,-1],[-4.12,3.49,3.64,.95,-.41],[-6.71,2.42,2.78,1.25,.23]],basalt)
      leg.box(1.3,-7,-.9,2.93,1.59,4.85,rock)
      leg.beam([.41,-4.07,-2.31],[1.29,-6.96,-2.8],.23,c,2)
      if(boss)for(let j=0;j<3;j++){
         const chip=add('stone'+j,11.91+j*.87,3.75-j*3.81,.27-j*.49,s)
         chip.loft([[-1.44,.31,.64],[-.06,2.72-j*.55,2.34],[1.11,1.83-j*.29,1.41,.16],[1.41,.53,.7]],basalt)
         chip.beam([-.66,-.66,-.81],[.62,.81,-.91],.13,c,2)
      }
   }
}

function assemble(r,rank){
   const pieces=[]
   const add=(key,x=0,y=0,z=0,s=1)=>{
      const b=new MeshWriter()
      pieces.push({key,x:s*x,y,z,s,b})
      return b
   }
   if(rank==='tower')turret(add,r)
   else ({sky,ice,lava,night,sea})[r.id](add,r,rank==='boss',rank==='guard')
   if(rank!=='tower')detailArmor(pieces,r,rank,{plate,horn})
   return pieces.map(({key,x,y,z,s,b})=>{
      if(s<0)b.move(0,0,0,0,0,0,0,-1)
      return {key,x,y,z,s,geo:b.geometry()}
   })
}
export function realmModel(realm,rank,portrait=false){
   const key=realm.id+':'+rank,id=realm.id,boss=rank==='boss',tower=rank==='tower'
   if(!shapes.has(key))shapes.set(key,assemble(realm,rank))
   const mat=armor(realm,portrait),root=new T.Group()
   let spine=root
   const parts=shapes.get(key).map(g=>{
      const m=new T.Mesh(g.geo,mat)
      m.position.set(g.x,g.y,g.z)
      if(g.key.startsWith('tail')){spine.add(m);spine=m}
      else root.add(m)
      return {...g,m}
   })
   const wide=rank==='guard'?1.13:1
   return {root,mat,parts,sides:[],pose(e,o,t){
      const q=e.charge||0,a=t*(boss?1:1.42)+(e.id||0)*1.83,fire=e.rage?1:0
      const dive=e.dive||0,k=e.spec.scale
      const reveal=1-ramp(.05,.85,e.entry??1),hit=e.flash||0
      root.position.set(e.x-o.x,e.y+(tower?0:.49*Math.sin(a*2.8)),e.z-o.z)
      root.rotation.set(tower?0:e.pitch*.64,-e.yaw,tower?0:e.bank*.85,'YXZ')
      root.scale.set(k*wide,k,k)
      mat.uniforms.impact.value=hit
      mat.uniforms.charge.value=q
      mat.uniforms.fury.value=fire
      const pace=fire?1.31:1
      for(const {key,m,s,x,y,z} of parts){
         const rot=m.rotation
         if(key==='wheel'){
            rot.z=t*(.31+.52*fire)+reveal*1.14
            m.scale.setScalar((1-.36*reveal)*(1+.054*q))
         }else if(key==='wing'){
            m.scale.setScalar(e.broken&&s<0?.8:1)
            if(id==='sky'){
               rot.z=s*(.055*Math.sin(a*2.14)+.17*q+.91*reveal)
               m.position.x=x*(1-.62*reveal)
               m.position.z=z+(e.delay>0?e.delay*3:0)
            }else if(id==='ice'){
               rot.z=s*(.43*Math.sin(a*3.7*pace)+.26*q+.73*reveal-.21*dive)
               rot.y=-s*(.16+.13*Math.cos(a*3.7)-.28*q)
            }else if(id==='night'){
               rot.z=s*(.087*Math.sin(a*2)+.25*q-.38*dive+.71*reveal)
               rot.y=s*(-.41+.24*q+.14*Math.sin(a*1.9))
            }else{
               rot.z=s*(.28*Math.sin(a*2.84)+.16*q+.24*reveal)
               rot.x=.24*Math.cos(a*2.84)-.16*dive
            }
         }else if(key==='head'){
            rot.y=.12*Math.sin(a*1.2)
            rot.x=(id==='night'?.04:.36)*q-(id==='ice'?.28:.09)*dive+.05*Math.sin(a*3.7)+.18*reveal
         }else if(key==='arm'){
            if(id==='lava'){
               rot.x=2.08*q+.73*reveal+.21+.12*Math.sin(a*1.84+s)
               rot.z=s*(.06+.22*q)
               m.position.y=y+1.55*q
            }else if(id==='night'){
               rot.x=.19+.58*q+.21*Math.sin(a*2.9+s)
               rot.z=s*(.16+.38*q-.79*dive+.08*Math.cos(a*3.1))
               rot.y=s*(.24+.33*dive)
            }else rot.x=.18*Math.sin(a*2.96+s)+.66*dive
         }else if(key==='leg'){
            rot.x=.14*Math.sin(a*2.26+s)-.17-.19*q
            rot.z=s*(.12+.16*fire+.11*q)
         }else if(key==='fin'){
            rot.z=-s*(.23+.13*Math.sin(a*2.36)+.67*q)
         }else if(key.startsWith('stone')){
            const j=Number(key.at(-1))
            rot.set(a+j,a*.76+j*2,a*.43)
            m.position.set(x+s*.61*Math.sin(a*2+j),y+1.23*Math.sin(a*2.73+j)+q*3,z+.52*Math.cos(a+j))
         }else if(key.startsWith('tail')){
            const j=Number(key.at(-1))
            rot.y=.34*Math.sin(a*2.16-.67*j)
            rot.x=.15+.16*Math.sin(a*3-.55*j)+.04*fire
         }else if(key.startsWith('tendril')){
            const j=Number(key.at(-1))
            rot.z=s*(.38*Math.sin(a*2.52-j*.78)+.24*q+.14*j)
            rot.x=.22*Math.sin(a*2.42+j*.78)
            rot.y=s*(.36*Math.sin(a*1.93+j*.78)+q*.39)
         }else if(tower&&key==='hull'){
            rot.x=e.pitch;m.position.z=z+Math.max(e.delay,0)*5
         }
      }
   }}
}

function night(add,{core:c},boss,heavy){
   const voidBlack=0x0d0b21,armor=0x252043,shellBlue=0x4a4483,purple=0x7d42db,edge=0xdbceff
   const b=add('hull')
   b.loft([[-4.6,2.84,2.17],[-3.9,4,2.36],[-2,2.9,2.71],[1.11,5.43,3.79],[3.4,6.44,3.57],[4,3,2.5]],voidBlack)
   eye(b,0,.79,-1.93,1.26,c,shellBlue)
   const h=add('head',0,3.87,-.47)
   h.loft([[-.51,1.74,1.6],[.91,2.42,2.07],[2.01,1.91,1.92],[2.74,.77,1.16]],armor)
   plate(h,[[-1.27,1.34],[0,1.56],[1.27,1.34],[.82,.19],[0,-.39],[-.82,.19]],-1.18,.24,voidBlack)
   plate(h,[[-1.12,1.19],[0,.96],[1.12,1.19],[0,.51]],-1.36,.14,c,2)
   horn(h,[0,.42,-1.22],[0,-.66,-1.32],.53,shellBlue)
   for(let j=0;j<3;j++)b.box(0,-1.36-.7*j,-1.43,2.25,.42,.48,shellBlue)
   if(boss){
      const moon=add('wheel',0,2.75,5.82)
      for(let j=0;j<4;j++){
         const a=j*PI*.5
         moon.ring(0,0,0,10.78,.35,.54,shellBlue,21,1,PI/2,0,0,a+.13,a+1.36)
         moon.ring(0,0,-.38,10.34,.13,.08,c,24,2,PI/2,0,0,a+.03,a+1.1)
         moon.box(10.6*Math.cos(a),-10.6*Math.sin(a),0,2.15,2.19,.48,purple,0,0,0,PI/4)
         moon.box(10.6*Math.cos(a),-10.6*Math.sin(a),-.27,1.28,1.38,.11,c,2,0,0,PI/4)
      }
   }
   for(const s of [-1,1]){
      horn(h,[.5*s,1.27,-.9],[3.29*s,boss?5.14:3.47,1.33],.6,purple,1)
      horn(h,[.5*s,1.37,-1.32],[2.66*s,boss?4.74:3.36,.64],.235,c,2)
      const sh=add('armor',0,0,0,s)
      plate(sh,[[.34,2.42],[4.6,4.17],[2.46,.46],[.82,-1.19]],-1.81,.81,shellBlue)
      plate(sh,[[.48,1.86],[4.33,3.74],[2.53,1.42],[1.61,.22]],-2.32,.39,armor)
      plate(sh,[[.67,1.71],[3.74,3.26],[1.16,1]],-2.54,.18,c,2)
      plate(sh,[[1.14,-2.38],[2.46,-2.38],[5.3,-7.67],[2.31,-5.86]],-.83,1.52,armor)
      sh.beam([2,-3.27,-1.61],[4.98,-7.33,-1.58],.17,c,2)
      const a=add('arm',3.31,2.57,0,s)
      a.box(.58,-.51,0,2.41,2.85,2.88,voidBlack,0,0,0,.22)
      plate(a,[[-1.27,.93],[3.68,3.42],[2.82,.38],[4.28,-1.49],[.02,-.67]],-.27,3.45,shellBlue)
      plate(a,[[-1.11,.56],[3.25,3.21],[1.69,.55],[3.42,-1.32],[.21,-.48]],-2.05,.39,voidBlack)
      a.beam([.69,.94,-2.26],[2.78,2.67,-2.18],.17,c,2)
      a.beam([.71,0,0],[1.24,-3.19,-.67],1.35,armor)
      a.beam([1.25,-2.76,-.74],[1.82,-5.18,-2.54],1.94,shellBlue)
      a.box(1.82,-5.26,-2.86,1.36,1.37,1.44,voidBlack)
      const len=boss?12.7:heavy?8.6:6.4
      a.beam([.64,-5.56,-2.63],[3.26,-4.88,-3.44],.48,purple,1)
      a.beam([2.6,-6.71,-3.22],[3.57,-3.41,-3.62],.47,silver,1)
      plate(a,[[2.69,-4.59],[5.33,-3.55,0],[len,1.95,1.48],[len-2,-1.45,1.04],[4.11,-5.87]],-3.63,.68,purple,1)
      plate(a,[[2.83,-4.64],[6.84,-2.88],[len,1.95,1.48],[len-1.88,-.63,1.03],[4.62,-5.36]],-3.99,.31,c,2)
      const w=add('wing',1.44,1.9,2.19,s)
      for(let j=0;j<(boss?4:2);j++){
         const x=(boss?15:10)+j*.24,y=(boss?10:7)-j*4.12
         plate(w,[[1,1.27-j],[x*.54,y*.47+.91],[x,y,3.1],[x*.61,y*.37-.89],[2,-1.37-j]],1+j*.34,1.16,armor)
         plate(w,[[2.23,.21-j],[x*.51,y*.47+.41],[x,y,3.1],[x*.71,y*.59-1.11]],.22+j*.34,.63,shellBlue)
         plate(w,[[x*.47,y*.51-.53],[x,y,3.1],[x*.71,y*.59-.7]],-.07+j*.34,.34,c,2)
      }
      eye(w,4,1.49,-.67,.84,c,edge)
      const leg=add('leg',1.01,-3.69,0,s)
      leg.loft([[0,2.07,2.38],[-2.78,1.62,2,.62,-.21],[-4.44,1.98,2.36,.63,.27],[-7.34,1.06,1.21,1.28,1.32]],armor)
      leg.box(1.19,-7.55,.32,1.34,1.31,3.48,voidBlack,0,0,-.42)
      plate(leg,[[.04,-2.8],[1.95,-1.85],[1.82,-4.13],[1.43,-7.6]],-.98,.43,shellBlue)
      leg.beam([.56,-3.44,-1.37],[1.36,-6.77,-1.23],.14,c,2)
   }
}

function sea(add,{core:c},boss,heavy){
   const hide=0x103854,teal=0x12898c,deep=0x202454,jade=0x19ccb3,bone=0x98eee4
   const b=add('hull')
   // A plated abyssal whale and its smaller ray escorts share a forked crest.
   shell(b,[[-7.4,1.38,1.3,.18],[-5.63,3.94,2.47,.54],[-2,5.33,3.75,.39],[1,4.83,3.68,.16],[5.22,2.66,2.11],[9.41,1.2,1.21,-.55]],hide,0,14)
   shell(b,[[-7.31,1.21,.49,-.67],[-4.6,3.91,1.07,-1.36],[-.72,4.14,1.74,-1.75],[5.61,2.53,1.06,-.74]],bone,0,12)
   shell(b,[[-7.61,1.62,.23],[-6.34,3.24,.66,-.11],[-4.21,4.48,.41,-.69]],midnight)
   for(let j=0;j<5;j++){
      const z=-3.41+j*2.15,sz=1.46-j*.16
      horn(b,[0,2.86-.15*j,z],[0,6.78-j*.54,z+3.86],sz,j%2?jade:teal,1)
      horn(b,[0,3.21-.15*j,z-1.28],[0,6.78-j*.54,z+3.73],sz*.48,c,2)
   }
   if(boss){
      horn(b,[0,2.44,-3.41],[0,7.83,-10.62],1.24,gold,1)
      horn(b,[0,2.98,-4.69],[0,7.83,-10.62],.46,c,2)
   }
   eye(b,0,1.6,-6.65,.81,c,bone)
   for(const s of [-1,1]){
      const brow=add('armor',0,0,0,s)
      horn(brow,[1.06,1.22,-6.99],[4.23,2.86,-2.73],.66,deep,0,.72)
      horn(brow,[1.24,1.31,-7.21],[4.28,3.16,-3.33],.34,c,2,.23)
      horn(brow,[3.27,.97,-3.91],[6.42,5.17,1.74],1.03,teal)
      for(let j=0;j<5;j++){
         const x=.36+j*.579,z=-7.53+j*.22
         horn(brow,[x,.37,z],[x,-.41-j*.078,z-.11],.16,white,1)
         horn(brow,[4.06,.78,-4+j*1.41],[5.31,-1.52,-1+j*1.51],.5,teal,1)
      }
      const w=add('wing',3.38,.33,-1.15,s)
      const len=boss?15.6:heavy?10:9
      plate(w,[[0,1.54],[4.56,2.43],[len,4.72,5.1],[len*.79,1.21,5.9],[6,-1.47,5.43],[1,-2.11,4.87]],0,2.66,teal)
      plate(w,[[0,1.47],[len,4.72,5.1],[len*.61,1.23,3.16],[3.57,-1.61,2.86]],-1.03,1.43,deep)
      plate(w,[[.09,1.39],[len,4.72,5.1],[len*.53,2.22,2.22]],-1.98,.57,bone,1)
      for(let j=0;j<6;j++){
         const x=1+j*len*.122,y=1.18+x*.18,z=x*.36-2.09
         horn(w,[x,y,z],[x+1.22,y-2.87+j*.05,z+2.86],.28,c,2)
         horn(w,[x,.34+x*.18,z+2.6],[x+4.48,-4.22+j*.82,z+5.93],.85,teal)
      }
      if(boss)for(let j=0;j<3;j++){
         const tentacle=add('tendril'+j,2.55+j*.84,-1.43+j*.43,-4.33+j*1.13,s)
         const length=10.13+j*2.26
         const seg=[[0,0,0],[1.51,-2.1,-2.27],[4,-4.2,-3.68],[length*.72,-5.1+j*.53,-3.21],[length,-4.43+j*.49,-1.16],[length+1.91,-3.41+j*.36,-3.12]]
         for(let k=1;k<seg.length;k++){
            const a=seg[k-1],d=seg[k]
            horn(tentacle,a,d,.62-k*.074,hide,0,.62-(k+1)*.074,9)
            horn(tentacle,[a[0],a[1]+.14,a[2]-.46+k*.049],[d[0],d[1]+.14,d[2]-.38+k*.049],.09,c,2,.073)
         }
         horn(tentacle,seg[5],[length+1.93,-2.35+j*.36,-4.61],.47,jade,2)
      }
   }
   for(let j=0;j<3;j++){
      const tail=add('tail'+j,0,j?0:-.41,j?2.43:8.37)
      horn(tail,[0,0,0],[0,0,2.71],1.6-j*.43,teal,0,1.28-j*.43)
      if(j===2)for(const s of [-1,1]){
         horn(tail,[0,0,2.13],[6.41*s,2.39,5.67],1.31,hide)
         horn(tail,[0,.49,1.81],[6.41*s,2.39,5.67],.44,c,2)
      }
   }
}
