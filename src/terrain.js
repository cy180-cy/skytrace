import * as T from 'three'
import {REGIONS,edge,surface,radius,eachIsland,CELL,archSection} from './world.js'
import {PI,TAU,clamp,lerp,random,hash,noise,range,ramp} from './math.js'
import {vec,rgb,uni,shader,atm} from './graphics.js'
import {MeshWriter,hardNormal,solidVert,disposeGroup,buildingMat} from './geometry.js'
import {structures} from './landmarks.js'
import {Canopy} from './foliage.js'
import {plainScenery,fieldCover} from './plain-scenery.js'

const terrainMat=shader(`
 attribute vec4 surface;
 varying vec3 wp,local,smN;
 varying vec4 paint;
 void main(){
   wp=(modelMatrix*vec4(position,1.)).xyz;
   local=position;smN=normal;paint=surface;
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
`,atm+hardNormal+`
 varying vec3 wp,local,smN;
 varying vec4 paint;
 vec4 triplanar(vec3 coord,vec3 weight){
   return weight.x*texture2D(stone,coord.zy)+weight.y*texture2D(stone,coord.xz)+weight.z*texture2D(stone,coord.xy);
 }
 void main(){
   vec3 v=normalize(cameraPosition-wp);
   vec3 face=faceNormal(wp);
   vec3 n=normalize(smN);
   if(dot(n,face)<0.)n=-n;
   float grass=max(0.,paint.a);
   n=normalize(mix(n,face,.322-.21*grass));
   #ifdef FROSTLINE
   vec3 slope=n;
   #endif
   vec3 w=abs(n);w=w*w*w;w/=max(.0001,w.x+w.y+w.z);
   vec3 p=local*.023;
   p.y+=p.z*.16+p.x*.11;
   float dist=distance(wp,cameraPosition);
   vec4 rock=triplanar(p*vec3(.58,.32,.58),w);
   vec4 grit=triplanar(p*vec3(2.3,3.6,2.3)+rock.r*.19,w);
   vec4 closeup=texture2D(stone,local.xz*.16);
   // The normal field is projected down three axes, retaining its scale on
   // steep canyon walls, cliff undercuts and the walkable summit.
   vec3 rel=local*vec3(.0078,.0061,.0078);
   rel.y+=.14*rel.z+.071*rel.x+.071*(rock.g-.5);
   vec4 px=texture2D(crag,rel.zy);
   vec4 py=texture2D(crag,rel.xz);
   vec4 pz=texture2D(crag,rel.xy);
   vec4 slab=px*w.x+py*w.y+pz*w.z;
   vec3 gradient=vec3(0.,px.g-.5,px.r-.5)*w.x+vec3(py.r-.5,0.,py.g-.5)*w.y+vec3(pz.r-.5,pz.g-.5,0.)*w.z;
   float fibre=dot(rock,vec4(.34,.26,.16,.34))+(.40*grit.a+.18*grit.g);
   float cracks=(smoothstep(.16,.4,rock.a)*.7+.3)*(.78+.22*smoothstep(.15,.42,grit.a));
   vec3 base=paint.rgb;
   float moss=smoothstep(.58,.93,n.y+rock.r*.24-.1);
   float coverage=smoothstep(.21,.55,grass+grit.r*.37-.16)*moss;
   vec3 cliff=mix(base,vec3(.267,.293,.345),.81*grass);
   cliff=mix(cliff*.52,cliff*1.36,smoothstep(.47,1.18,fibre))*cracks;
   cliff+=vec3(.03,.057,.095)*(.9-rock.b);
   // Thin ledges and deep bedding seams follow the same tilted plane on
   // every face, including the tapering underside and outcrops.
   float band=p.y*3.11+.88*rock.r+.32*grit.g;
   float seam=smoothstep(.0,.112,min(fract(band),1.-fract(band)));
   float fissure=smoothstep(.11,.38,rock.a+.28*(grit.r-.5));
   cliff*=(.84+.14*grit.b+.1*closeup.r)*(.82+.18*seam)*(.67+.33*fissure);
   float soak=texture2D(mist,p.xz*.21+rock.r*.076).r;
   cliff*=(.78+.31*smoothstep(.21,.73,soak))*(.54+.79*slab.a+.155*slab.b);
   cliff=mix(cliff,cliff*vec3(1.26,1.069,.852),.65*rock.g);
   float bandMoisture=texture2D(mist,vec2(local.x+local.z,local.y*.29)*.0208+slab.a*.044).r;
   float soil=smoothstep(.414,.713,-min(.0,paint.a)*.382+.392*soak+.35*bandMoisture+.28*slab.b-.12);
   float lichen=(.15+.83*smoothstep(-.37,.58,n.y+.16*rock.b))*soil;
   vec3 blanket=mix(vec3(.141,.272,.137),vec3(.577,.731,.218),smoothstep(.13,.794,rock.r+grit.g*.27-.154));
   blanket=mix(blanket,vec3(.688,.316,.111),dusk);
   blanket=mix(blanket,vec3(.066,.31,.348),night);
   blanket=mix(blanket,vec3(.794,.852,.914),snow);
   cliff=mix(cliff,blanket*(.68+.49*slab.a),lichen*.882);
   vec3 green=base*(.429+.376*rock.r+.59*grit.g+.148*closeup.g);
   green=mix(green,green*vec3(.59,.821,.767),smoothstep(.41,.817,soak)*.83*(1.-snow));
   green+=vec3(.005,.033,.0)*(1.-snow);
   green*=.91+.17*smoothstep(.23,.81,slab.a);
   vec3 color=mix(cliff,green,coverage);
   #ifdef GROUND_ZONE
   // A pair of curved vehicle tracks converge into the landing lane.
   vec2 g=local.xz;
   float track=min(abs(g.x+.17*g.y+48.*sin(g.y*.009)),abs(g.x-.17*g.y-48.*sin(g.y*.009)));
   track=min(track,abs(length(g+vec2(0.,24.))-127.));
   float wear=1.-smoothstep(6.,21.,track+11.*(grit.g-.5)+4.*(closeup.g-.5));
   vec3 earth=mix(vec3(.38,.28,.154),vec3(.64,.7,.79),snow);
   earth=mix(earth,vec3(.193,.27,.32),night);
   earth=mix(earth,vec3(.55,.427,.272),coastal);
   color=mix(color,earth*(.5+.56*slab.a+.23*closeup.b),wear*.74*coverage);
   float pad=(1.-smoothstep(14.5,15.,abs(g.x)))*(1.-smoothstep(180.,199.,abs(g.y)));
   float joint=step(.974,fract(g.y*.14))+.4*step(.94,fract(g.x*.113));
   vec3 inset=vec3(.28,.32,.37)*(.55+.27*rock.r+.31*slab.b+.22*closeup.r-.23*joint);
   color=mix(color,inset,pad*(.79+.068*grit.g));
   #endif
   float variation=.08*(grit.g-.5)+.25*(grit.a-.46);
   float relief=(1.-.63*coverage)*(1.-.67*smoothstep(1170.,3900.,dist));
   vec3 uneven=gradient-n*dot(gradient,n);
   n=normalize(n+uneven*1.097*relief+vec3(variation,(rock.b-.55)*.24,(rock.r-.52)*.27));
   float ao=(.72+.28*smoothstep(.05,.52,rock.a))*(.844+.26*slab.b);
   float lit=sunshine(wp,n)*pilotShade(wp,n)*skylight(wp);
   color=surfaceLight(color,n,ao,lit);
   // Damp exposed strata and river edges catch a thinner glint than grass.
   vec3 H=normalize(sun+v);
   float spec=pow(max(0.,dot(n,H)),34.+68.*soak);
   float wet=(1.-coverage)*smoothstep(.33,.74,bandMoisture+.16*soak);
   float sheen=pow(1.-clamp(dot(n,v),0.,1.),3.);
   color+=wet*lit*(light*spec*.35+mix(horizon,skyblue,.39)*.124*sheen);
   color+=.066*coverage*light*lit*pow(max(0.,dot(-v,sun)),4.);
   float rim=1.-max(.0,dot(n,v));
   color+=vec3(.022,.032,.049)*(.87+.92*rim);
   color+=light*(.105*pow8(max(0.,dot(normalize(sun+v),n)))*(.18+snow));
   #ifdef FROSTLINE
   // Snow collects on ridges and shelves. Exposed basalt, hard ice and
   // powder respond differently to light, including on the moon's lee side.
   float top=smoothstep(-151.,-8.,local.y);
   vec2 drainage=local.xz*.008+local.y*vec2(.00068,-.00047);
   vec3 flow=texture2D(mist,drainage+.052*slab.rg).rgb;
   float grain=(slab.a-.535)*.71+(rock.r-.51)*.38+(grit.g-.55)*.19;
   float catchment=.69*slope.y+.18*face.y+.117*grass+.087*top+grain+.39*(flow.g-.48);
   float pack=smoothstep(.235,.512,catchment);
   // Expose the windward ribs without peppering flat snowfields with noise.
   float scoured=(1.-smoothstep(.29,.83,slope.y))*smoothstep(.524,.706,flow.b-.62*grain);
   pack*=1.-scoured*.78;
   float frost=smoothstep(.51,.721,flow.r+.33*(flow.b-.5)+.14*grain);
   float falloff=smoothstep(-.72,-.13,slope.y);
   float ice=frost*falloff*(.28+.72*top);
   float pocket=smoothstep(.49,.62,slab.a+.24*(rock.a-.58)+.12*(grit.g-.56));
   float snowLine=(1.-smoothstep(.16,.50,abs(slope.y)))*pocket*top;
   pack=max(pack,snowLine*(.14+.4*frost));
   float sunFace=satur(dot(n,sun));
   float side=satur(dot(n,vec3(-.79,.146,-.595))*.5+.5);
   float up=satur(.53*slope.y+.47*n.y);
   float skyLight=satur(.38*up+.419*side+.41*sunFace*lit+.11*top);
   float scatter=(.84+.16*ao+.27*grain)*(.916+.084*lit);
   vec3 alpine=mix(vec3(.25,.434,.676),vec3(.937,.985,1.),skyLight);
   vec3 powder=mix(vec3(.539,.704,.866),vec3(.986,1.,1.035),skyLight);
   powder=mix(powder,powder*vec3(.86,.82,.94)+sunFace*vec3(.263,.124,.025),dusk);
   powder+=light*(.185*sunFace*lit+.05*sheen);
   powder=mix(powder,alpine,night)*scatter*(1.-.09*squall+.19*lightning);
   vec3 glacier=mix(vec3(.085,.277,.459),vec3(.50,.918,1.),satur(.63*skyLight+.28*flow.g+.28*grain));
   glacier*=mix(1.19,.85,night)*(.65+.57*slab.a);
   glacier+=light*(.18*sheen+.42*spec*lit);
   vec3 rockLight=color*(.79+.27*side)+night*vec3(.048,.098,.159)*(.46+side+.66*up)*(.38+slab.a);
   rockLight+=vec3(.08,.16,.22)*sheen*falloff*(.22+.78*top);
   color=mix(mix(rockLight,glacier,.91*ice),powder,pack);
   #ifdef GROUND_ZONE
   // On the flats the crust is compacted in the tracks and the runway
   // shows through. Keep the blue shadows even in full daylight.
   float crust=.43*slab.a+.25*rock.r+.21*flow.r+.11*grit.g;
   vec3 fieldSnow=mix(vec3(.55,.73,.88),vec3(.94,.97,1.),smoothstep(.24,.82,crust));
   fieldSnow*=.83+.17*lit+.13*(closeup.r-.5);
   fieldSnow=mix(fieldSnow,fieldSnow*vec3(.58,.75,.91),night);
   fieldSnow=mix(fieldSnow,glacier*(.73+.21*grit.g),.38*wear);
   fieldSnow=mix(fieldSnow,inset*vec3(1.27,1.49,1.68),pad*(.67+.10*grit.r));
   color=mix(color,fieldSnow,coverage*.96);
   #endif
   if(paint.a< -1.5){
     float tip=satur(-paint.a-2.);
     float facet=satur(.39+.31*face.x+.27*face.z+.34*dot(face,sun));
     color=mix(vec3(.086,.299,.50),vec3(.643,.948,1.),facet);
     color*=mix(.78,1.13,tip)*(1.-night*.24)*(.85+.28*slab.a);
     color+=light*(.34*sheen+.48*pow8(max(0.,dot(face,H))));
   }
   #endif
   vec3 d=wp-pilot;
   color*=1.-.52*exp(-dot(d.xz,d.xz)*.028)*smoothstep(-28.,-1.,d.y)*step(d.y,.0);
   gl_FragColor=vec4(air(color,wp),1.);
 }
`,{}, {side:T.DoubleSide})
// Keep the coating tied to each island across cell changes, LOD swaps
// and camera presets. Other valleys retain the original terrain shader.
const snowMat=shader(terrainMat.vertexShader,terrainMat.fragmentShader,{},{
 defines:{FROSTLINE:1},side:T.DoubleSide
})
const fieldMat=[false,true].map(snow=>shader(terrainMat.vertexShader,terrainMat.fragmentShader,{},{
   defines:snow?{GROUND_ZONE:1,FROSTLINE:1}:{GROUND_ZONE:1},side:T.DoubleSide
}))
const rockMaterial=c=>c.plain?fieldMat[+(c.k===1)]:c.k===1?snowMat:terrainMat
const treeMat=shader(`
 attribute vec4 surface;varying vec4 paint;varying vec3 wp;
 uniform float clock;
 void main(){
   paint=surface;
   wp=(modelMatrix*vec4(position,1.)).xyz;
   wp.x+=sin(clock*1.65+.46*wp.x+.35*wp.z)*.18*clamp(paint.w,0.,1.);
   gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }
`,atm+hardNormal+`
 varying vec4 paint;varying vec3 wp;
 void main(){
   // Coarse cones only cast sun shadows through the foliage cards.
   if(paint.a>3.)discard;
   vec3 n=faceNormal(wp);
   vec3 base=paint.rgb;
   vec2 flow=wp.xz+wp.y*.66;
   float l=texture2D(stone,flow*.119).g;
   vec3 c=surfaceLight(base,normalize(n+vec3(.0,.29,.0)),.95,sunshine(wp,n)*.86+.14)*(.91+.26*l);
   c+=.085*paint.a*light*max(.0,n.y)+vec3(.013,.026,.038);
   if(night>.1)c+=night*.37*paint.rgb*max(0.,paint.a);
   gl_FragColor=vec4(air(c,wp),1.);
 }
`,{}, {side:T.DoubleSide})
const fallMat=shader(`
 attribute vec4 surface; varying vec4 paint; varying vec3 wp;
 void main(){paint=surface;wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}
`,atm+`
 varying vec4 paint;varying vec3 wp;
 void main(){
   vec2 p=paint.xy;
   float t=clock+.027*paint.a;
   float drop=max(0.,p.y);
   // Streaks accelerate with the square root of the drop. The lower plume
   // breaks up into a translucent, wind-blown mist outside the main curtain.
   float travel=sqrt(drop+24.)*.286;
   vec2 drift=texture2D(mist,vec2(p.x*.842+.042*t,drop*.004-t*.084)).rg-.5;
   float v=(p.x-.5)+drift.x*(.128+.19*smoothstep(68.,350.,drop));
   float curl=.018*sin(travel*2.73-1.72*t);
   float a=v+curl;
   float r=texture2D(mist,vec2(a*1.56+paint.a,travel*.28-.207*t)).b;
   float jets=texture2D(stone,vec2(a*2.72+.027*drift.y,travel*.54-.656*t)).a;
   float filament=texture2D(mist,vec2(a*4.63,travel*.814-.938*t)).r;
   float f=r*.414+jets*.359+filament*.351;
   float span=abs(v);
   float crest=.175+.121*f-.055*smoothstep(41.,256.,drop);
   float core=1.-smoothstep(crest-.066,crest+.051,span);
   float eddy=smoothstep(.36,.79,r+.28*drift.y)*(1.-smoothstep(.109,.477,span));
   float vapor=(1.-smoothstep(.158,.504,span))*(.145+smoothstep(0.,219.,drop)*.389);
   float spray=pow(smoothstep(.39,.87,filament),2.)*vapor;
   float alpha=(core*(.513+.46*smoothstep(.32,.81,f))+eddy*.28+spray*.64+vapor*.192)*paint.z;
   if(alpha<.013)discard;
   vec3 teal=mix(vec3(.155,.572,.722),vec3(.318,.794,.845),r);
   teal=mix(teal,vec3(.169,.353,.627),night);
   vec3 c=mix(teal,puff,smoothstep(.282,.879,f)*.854+.133);
   c+=light*(pow(smoothstep(.31,.992,jets),3.)*.17+.043);
   c=mix(puff*.884,c,core*.87+.13);
   c*=.824+.176*sunshine(wp,vec3(0.,0.,1.));
   gl_FragColor=vec4(air(c,wp),min(.972,alpha));
 }
`,{}, {transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
const palette=REGIONS.map(k=>({stone:k.rock.map(rgb),turf:k.grass.map(rgb),tree:k.leaves.map(rgb)}))
function tint(arr,u){
 let t=clamp(u)*2
 return t<=1?arr[0].clone().lerp(arr[1],t):arr[1].clone().lerp(arr[2],t-1)
}
function meshRock(c,lod){
 const b=new MeshWriter(),pal=palette[c.k],rand=random(c.seed+435)
 const n=c.plain?[168,96,52,36][lod]:[124,70,36,20][lod],rows=c.plain?[65,30,16,9][lod]:[34,18,10,5][lod]
 // centre -> rim, stitched to vertical folded walls and a tapering keel
 let last=0
 for(let r=0;r<=rows;r++){
   let ring=b.p.length/3
   for(let j=0;j<n;j++){
     let a=j/n*TAU
     let f=r/rows
     if(r>0&&r<rows){
       f+=.48*(rand()-.5)/rows
       a+=1.25*(rand()-.5)/n
     }
     const q=f*edge(c,a),u=q*Math.cos(a),v=q*Math.sin(a)
     const x=u*c.rx,z=v*c.rz
     const y=surface(c,c.x+x,c.z+z,f)-c.y
     let wet=noise(u*3.7,v*3.7,c.seed+351)*.305+noise(u*11,v*11,c.seed)*.115
     let col=tint(pal.turf,.54+wet+.07*y/c.amp)
     const cap=clamp(.94-.64*ramp(.86,1,f)+.08*rand())
     if(c.k===1 && c.tall)col.lerp(rgb(0xeef8ff),.5)
     b.v(x,y,z,col,cap,.9+.15*rand())
     if(r>0){let k=(j+1)%n
       b.quad(last+j,last+k,ring+k,ring+j)
     }
   }
   last=ring
 }
 const fold=Array.from({length:n},(_,j)=>noise(j*.48,1,c.seed)*.61+rand()*.4)
 const lines=[[.014,1.022],[.049,1.04],[.119,1.06],[.18,1.051],[.245,1.009],[.37,.986],[.42,.896],[.46,.923],[.54,.858],[.62,.803],[.74,.657],[.87,.412],[.95,.28],[1.16,.036]]
 for(let [id,[q,R]] of lines.entries()){
   if(lod>=2&&[2,4,7,9,12].includes(id))continue
   if(lod===3&&[1,3,6,10].includes(id))continue
   const ring=b.p.length/3
   for(let j=0;j<n;j++){
      const a=j/n*TAU,f=fold[j]
      let rad=edge(c,a)*(R+(.025+q*.055)*(rand()-.5)+f*.12*Math.min(1,q*13))
      const x=c.rx*Math.cos(a)*rad+c.rx*.116*q*Math.sin(c.phase+q*2),z=c.rz*Math.sin(a)*rad+c.rz*.088*q*Math.cos(c.phase+q*3)
      let u=c.x+Math.cos(a)*edge(c,a)*c.rx,v=c.z+Math.sin(a)*edge(c,a)*c.rz
      const y=surface(c,u,v,1)-c.y-c.depth*q*(1+.105*Math.sin(a*4+c.phase)+.1*f+(rand()-.5)*.092)
      const strata=.45+.13*f+.19*noise(x/55,z/55+q*1.1,c.seed+11)+rand()*.116-.34*q
      let col=tint(pal.stone,strata)
      if(id<2&&f>.17)col.lerp(pal.turf[0],.28)
      b.v(x,y,z,col,-clamp(1-q*1.73),.99-.16*q-(id===5||id===9?.09:0))
      let k=(j+1)%n
      b.quad(last+j,last+k,ring+k,ring+j)
   }
   last=ring
 }
 for(let j=1;j<n-1;j++)b.tri(last,last+j,last+j+1)
 // Each outcrop is an irregular buttress with a sloping cap. Its profile is
 // generated independently so changing detail never scrambles the rim.
 for(let j=0;j<[62,38,16,6][lod];j++){
   let rand=random(c.seed+1193+j*199)
   let a=rand()*TAU,u=Math.cos(a),v=Math.sin(a)
   let f=c.plain?.935+rand()*.06:.83+rand()*.165,scale=(c.plain?251:c.r)*(.026+rand()*.106)
   let x=f*edge(c,a)*u*c.rx,z=f*edge(c,a)*v*c.rz
   const y=surface(c,c.x+x,c.z+z,f)-c.y+scale*(.1+.63*rand())
   if(c.pad&&Math.hypot(x+c.x-c.pad.x,z+c.z-c.pad.z)<c.pad.r+scale+44)continue
   const h=Math.min(c.depth*.65,scale*(3.9+rand()*7.6))
   const col=tint(pal.stone,.25+.44*rand())
   const tip=.18+rand()*.79,sz=scale*(.63+rand()*.84),r=Math.max(4,7-lod)
   const drift=(rand()-.53)*.62,xTilt=rand()-.45,zTilt=rand()-.52
   const rings=[[-h,.28],[-h*.42,.92],[-scale*.42,1],[0,.93],[scale*tip,.43]]
   if(lod>1)rings.splice(2,1)
   const seed=b.p.length/3
   const spread=Array.from({length:r},()=>.81+rand()*.38)
   for(let [l,[dy,ratio]] of rings.entries()){
     const top=l===rings.length-1,cover=top&&j%4>0
     for(let u=0;u<r;u++){
       let phi=a+u/r*TAU+.12*rand()
       const d=ratio*spread[u]*(.94+rand()*.13)
       const dx=scale*Math.cos(phi)*d,dz=sz*Math.sin(phi)*d
       const mid=b.v(x+dx+drift*dy*.43,y+dy+(xTilt*dx+zTilt*dz)*.91+scale*(rand()-.5)*.26,z+dz+zTilt*dy*.24,cover?pal.turf[0]:col,cover?.81:0,lerp(.58,1,l/(rings.length-1)))
       let next=mid+(u===r-1?1-r:1)
       if(l)b.quad(mid-r,next-r,next,mid)
       if(top&&u>0&&u<r-1)b.tri(mid-u,next,mid)
       if(l===0&&u>0&&u<r-1)b.tri(seed,mid,next)
     }
   }
 }
 return b.mesh(rockMaterial(c),true)
}
function crown(b,x,y,z,r,h,col,rnd,lod){
 const off=b.p.length/3,n=lod<1?7:5
 b.v(x,y-.58*h,z,col,4,.51)
 const a=rnd()*3
 for(let l=0;l<2;l++)for(let j=0;j<n;j++){
   const ang=j/n*TAU+a+l*.43
   const R=r*(.75+rnd()*.39)*(1-l*.32)
   b.v(x+Math.cos(ang)*R,y+h*((l-.4)*.64+rnd()*.24),z+Math.sin(ang)*R,col,4,.73+.32*l+rnd()*.18)
 }
 b.v(x,y+.78*h,z,col,4,1.19)
 for(let j=0;j<n;j++){
   let p=off+j+1,q=off+(j+1)%n+1
   b.tri(off,p,q);b.quad(p,p+n,q+n,q);b.tri(p+n,off+n*2+1,q+n)
 }
}
// Anchor the icicles directly on the outer edge of an existing shelf.
// Negative surface weights below -1 mark solid ice in the same draw call.
function iceFringe(b,ring,n,ux,uz,span,seed){
 const rnd=random(seed),p=b.p
 let k=0,best=-Infinity
 for(let i=0;i<n;i++){
   const off=(ring+i)*3,projection=p[off]*ux+p[off+2]*uz
   if(projection>best){best=projection;k=i}
 }
 const start=(ring+k)*3,step=rnd()>.5?1:n-1
 const end=(ring+(k+step)%n)*3,count=3+Math.floor(rnd()*3)
 const edge=Math.hypot(p[end]-p[start],p[end+2]-p[start+2])
 for(let i=0;i<count;i++){
   const t=(i+.22+.54*rnd())/count
   const size=Math.min(span*.122,edge/count*.55)*(.68+.62*rnd())
   const length=span*(.48+1.74*rnd()**2)*(1.-.28*t)
   const x=lerp(p[start],p[end],t)-ux*size*.3,z=lerp(p[start+2],p[end+2],t)-uz*size*.3
   const y=lerp(p[start+1],p[end+1],t)+size*.45
   const base=b.p.length/3,phase=TAU*rnd()
   for(let j=0;j<4;j++){
      const a=phase+j*PI*.5
      b.v(x+size*(Math.cos(a)-.64*ux),y+size*.63,z+size*(Math.sin(a)-.64*uz),0x99d4e8,-2)
      b.v(x+size*(.65*Math.cos(a)+.48*ux),y-.31*length,z+size*(.65*Math.sin(a)+.48*uz),0x99d4e8,-2.36)
   }
   const tip=b.v(x+ux*size*.66,y-length,z+uz*size*.66,0xbaf1ff,-3)
   for(let j=0;j<4;j++){
     const a=base+2*j,next=base+2*((j+1)%4)
     b.quad(a,next,next+1,a+1);b.tri(a+1,next+1,tip)
   }
   b.quad(base,base+2,base+4,base+6)
 }
}
function escarpment(c,lod,b,forest,tips,pal){
 // Rock shelves are cut into the side of the same tapering island. A common
 // seed keeps every silhouette at its proper location during LOD swaps.
 const count=[48,28,13,3][lod]
 for(let j=0;j<count;j++){
   const rand=random(c.seed+3020+881*j),a=rand()*TAU
   const ux=Math.cos(a),uz=Math.sin(a),lip=edge(c,a)
   const span=c.r*(.043+.083*rand()),f=.038+.374*rand()**1.34
   const h=span*(1.7+rand()*3.1)
   const reach=(1.006+rand()*.051-.306*f*f)*lip
   const x=ux*reach*c.rx+.117*c.rx*f*Math.sin(c.phase+f*2)
   const z=uz*reach*c.rz+.088*c.rz*f*Math.cos(c.phase+f*3)
   const y=surface(c,c.x+ux*lip*c.rx,c.z+uz*lip*c.rz,1)-c.y-c.depth*f
   const col=tint(pal.stone,.27+rand()*.414)
   const grassy=j%4!==1 && f<.33
   const n=lod<2?8:5
   const scale=span*(.58+rand()*.57),phase=rand()*TAU
   const levels=lod<2?[[-1,.25,-1.315],[-.583,.82,-.481],[-.26,1,-.19],[-.218,.93,-.1],[-.087,1.019,-.004],[0,.867,0]]:[[-1,.31,-1.22],[-.23,1,-.19],[0,.816,0]]
   const shape=Array.from({length:n},()=>.74+rand()*.382)
   for(let [layer,[dy,q,shift]] of levels.entries()){
     const begin=b.p.length/3
     for(let k=0;k<n;k++){
       const u=phase+TAU*k/n,r=shape[k]*q*(.94+.137*rand())
       const x0=x+Math.cos(u)*r*span+ux*shift*span
       const z0=z+Math.sin(u)*r*scale+uz*shift*span
       const cap=dy===0,py=y+dy*h+span*(rand()-.5)*(cap?.186:.64)
       let l=b.v(x0,py,z0,cap&&grassy?pal.turf[j%2]:col,cap&&grassy?.823:-.45,.564+.084*layer+(cap?.123:0))
       let next=k+1<n?l+1:begin
       if(layer)b.quad(l-n,next-n,next,l)
       if(cap&&k>0&&k<n-1)b.tri(begin,next,l)
       if(layer===0&&k>0&&k<n-1)b.tri(begin,l,next)
     }
   }
   if(c.k===1&&lod<2&&j%3===0&&span>10){
      iceFringe(b,b.p.length/3-2*n,n,ux,uz,span,c.seed+j*941)
   }
   if(grassy&&tips){
      const leaf=pal.tree[j%3]
      for(let k=0;k<(lod?1:3);k++){
         const u=x+(rand()-.5)*span,v=z+(rand()-.5)*scale
         const ht=span*(.45+.91*rand())
         forest.column(u,y-span*.22,v,ht*.048,ht*.021,ht*.74,0x423e38,5)
         tips.plant(u,y-.076*ht,v,ht*.296,ht,c.k===1?pal.tree[0]:leaf,c.k===1||k!==1,lod)
         tips.grass(u,y-.028*ht,v,span*.373,pal.turf[(k+1)%3])
      }
      if(c.k!==1){
        const dx=ux*span*.737,dz=uz*scale*.797
        for(let t=0;t<(lod?3:8);t++){
          const y0=y+span*.032,drop=span*(.531+rand()*2.74)
          const rx=(rand()-.5)*span*1.021
          const sx=x+dx+uz*rx,sz=z+dz-ux*rx
          const p=forest.p.length/3,w=span*(.031+.142*rand())
          for(let r=0;r<=4;r++){
             const q=r/4,cx=sx+q*(rand()-.5)*w+ux*q*span*.27,cz=sz+q*(rand()-.5)*w+uz*q*span*.23
             for(let s of [-1,1])forest.v(cx+s*uz*w*(1-q),y0-q*drop,cz-s*ux*w*(1-q),pal.tree[t%3],.6+q,.924-.294*q)
             if(r){let i=p+2*r;forest.quad(i-2,i-1,i+1,i)}
          }
        }
      }
   }
 }
}
function forest(c,lod){
 const rnd=random(c.seed+22),b=new MeshWriter(),pal=palette[c.k]
 const qty=Math.round([604,322,114,31][lod]*clamp(c.rx*c.rz/37000,.57,1.5))
 const rock=new MeshWriter(),tips=lod<2?new Canopy(c.seed):null
 escarpment(c,lod,rock,b,tips,pal)
 if(c.plain)fieldCover(c,lod,tips,rock,pal)
 for(let j=0;j<qty;j++){
    const rnd=random(c.seed+22+739*j)
    let t=rnd()*TAU,rad=c.plain?.924+rnd()*.068:Math.sqrt(rnd())*.987
    const x=Math.cos(t)*rad*c.rx*edge(c,t),z=Math.sin(t)*rad*c.rz*edge(c,t)
    const y=surface(c,c.x+x,c.z+z,rad)-c.y
    const patch=noise(x/69,z/69,c.seed+46)
      if(c.k===1&&c.tall&&(rad<.52+.19*patch||y>c.amp*.40))continue
    let h=(8+rnd()**2*26)*(c.k===1?.88:1)*(c.plain?1.32:1)
    const f=rnd(),variant=rnd(),a=rnd()
    if(c.pad&&Math.hypot(c.x+x-c.pad.x,c.z+z-c.pad.z)<c.pad.r+21)continue
    if(c.type==='hub'&&rad<.64)continue
    if(patch<-.189 || (c.tall&&rad<.19) ||f<.061){
      if(f<.29 && lod<2){
        let size=rnd()*6+1
        rock.column(x,y-size*1.03,z,size*1.4,size*.68,size*1.7,tint(pal.stone,rnd()*.41+.28),5,0,a*5,.45*size)
      }
      continue
    }
    let col=pal.tree[variant<.43?0:variant<.85?1:variant<.962?2:3]
    const isPine=(c.k===1||f<.58||c.tall)&&!(c.k===3&&variant>.8)
    const wide=h*(.172+.152*a)
    if(lod<2){
       b.column(x,y-3,z,h*.042,h*.024,h*.65+3,0x473534,4)
       // Embedded dark skirts simulate contact shadows where the sun cannot reach.
       b.column(x,y-2.1,z,wide*1.43,wide*.51,2.45,pal.turf[0],5,0,a,wide*.55)
       tips.plant(x,y-.78,z,isPine?wide:h*.386,h,c.k===1?pal.tree[0]:col,isPine,lod)
       if(lod===0&&!c.tall&&c.k!==1){
         for(let i=0;i<4;i++){
           let theta=i*1.57+f
           let gx=x+Math.cos(theta)*wide*1.43,gz=z+Math.sin(theta)*wide*1.43
           tips.grass(gx,surface(c,c.x+gx,c.z+gz)-c.y,gz,2+rnd()*4.5,pal.turf[i%3])
         }
       }
    }
    if(isPine || lod>=2){
      const n=lod<2?2:1
      for(let layer=0;layer<n;layer++){
        let y0=y+(n===1?-.09:.18+.205*layer)*h
        b.column(x,y0,z,wide*(1-.18*layer)*(lod<2?.68:1),.059,(n===1?1.095:.52)*h,c.k===1?pal.tree[layer+1]:col,5,lod<2?4:layer*.5,a+layer*.71,h*.018,1,false)
      }
    }else{
      crown(b,x,y+h*.636,z,h*.228,h*.28,col,rnd,lod)
    }
 }
 return [b.mesh(treeMat),rock.mesh(rockMaterial(c),true),...(tips?[tips.finish()]:[])]
}
function archScape(g,c,lod){
 const b=new MeshWriter(),greenery=new MeshWriter(),water=new MeshWriter(),detail=new MeshWriter()
 const p=palette[c.k],rnd=random(c.seed+719),tips=lod<2?new Canopy(c.seed+12121):null
 const profile=[[0,0],[.018,.51],[.067,.85],[.153,.97],[.245,1],[.45,.98],[.48,.91],[.65,.98],[.901,1.03],[.97,.8],[1,.58],[1,0],[1,-.58],[.95,-.78],[.86,-.93],[.647,-1],[.51,-1.06],[.46,-.959],[.27,-.99],[.15,-.94],[.067,-.78],[.018,-.48]]
 const m=profile.length,n=[104,82,64,44][lod]
 for(let i=0;i<=n;i++){
   const x=-260+i/n*520,v=archSection(c,x)
   for(let j=0;j<m;j++){
     const [s,f]=profile[j]
     const edge=1-.53*ramp(209,265,Math.abs(x))
     const z=v.center+f*v.half*edge+(rnd()-.5)*12
     const top=s>.935
     const u=lerp(v.bottom,v.top,s)+(rnd()-.5)*(top?8:14)
     const color=top?tint(p.turf,.21+.45*rnd()):tint(p.stone,.25+rnd()*.27+s*.24)
     const id=b.v(x+12*(rnd()-.5)*Math.sin(s*PI),u,z,color,top?.88:0,(.46+.51*s)*(1-.17*ramp(93,12,Math.abs(x))))
     let a=j===m-1?id-j:id+1
     if(i)b.quad(id-m,a-m,a,id)
     if((i===0||i===n)&&j>0&&j<m-1){
        if(i)b.tri(id-j,a,id);else b.tri(id-j,id,a)
     }
   }
 }
 // Fractured slabs, overhanging strata, scattered pines, and roots.
 for(let j=0;j<[172,114,76,29][lod];j++){
   const x=(rnd()-.5)*485,zside=j%2?-1:1,v=archSection(c,x)
   const y=lerp(v.bottom,v.top,.15+.73*rnd())
   const z=v.center+zside*v.half*(.75+rnd()*.27)
   let w=4+rnd()**2*21,h=Math.min(.71*(y-v.bottom),w*(1.75+4*rnd()))
   const col=tint(p.stone,rnd()*.45+.16)
   b.column(x,y-h,z,w*.41,w,h,col,5,0,j,w*.18,.85)
   b.column(x+w*.18,y,z,w,w*.51,.61*w,col,5,0,j,-w*.16,.85)
   if(j%3===0&&lod<2){
     const tx=x+(rnd()-.5)*41,cap=archSection(c,tx),ty=cap.top-3
     const tz=cap.center+(rnd()-.5)*cap.half
     let H=11+rnd()*27,leaf=p.tree[j%3]
     greenery.column(tx,ty-9,tz,1.04,.75,H*.5+9,0x483328,5)
     greenery.column(tx,ty+H*.18,tz,H*.168,.15,H*.77,leaf,5,4)
     tips.plant(tx,ty,tz,H*.254,H,leaf,true,lod)
   }
   if(j%2===0&&lod<3){
     // Roots start inside the rounded crest, bend over the nearest edge and
     // break into tapered strands. The arch narrows at both ends.
     const edge=1-.53*ramp(209,265,Math.abs(x)),r=1.013+.031*rnd(),h=24+82*rnd()**2
     for(let k=0;k<3;k++){
       const dx=x+rnd()*5,section=archSection(c,dx)
       const rootY=section.top-10
       const drop=Math.min(h*(.759+.357*Math.sin(j+k)),(section.top-section.bottom)*.78)
       const v0=greenery.p.length/3,n=lod<2?9:5
       for(let i=0;i<=n;i++){
         const u=i/n,dz=.474+(r-.474)*ramp(0,.522,u)
         const z=section.center+zside*section.half*edge*dz+1.3*Math.sin(14*u+j+k)
         const y=rootY-u*drop
         const q=dx-1.74*u+1.443*Math.sin(11*u+j+k)*u
         const w=(1-u)*(.905+1.18*Math.sin(5*u+k)**2)
         for(let side of [-1,1])greenery.v(q+side*w,y,z,p.tree[k],u,.75+.29*Math.cos(k+u*24))
         if(i){const s=v0+i*2;greenery.quad(s-2,s-1,s+1,s)}
         if(tips&&k===0&&i===4)tips.grass(q,y-2.3,z,5.1,p.tree[2])
       }
     }
   }
 }
 const accent=[0x8afde6,0x91fbff,0xffc369,0x71e6ff][c.k]
 for(let s of [-1,1]){
   // Wind ribbons mark the throat without putting an opaque gate in the way.
   for(let side of [-1,1]){
     let x=127*s,v=archSection(c,x)
     let z=v.center+(v.half+12)*side
     const y=113
     detail.column(x,y-16,z,6,4,71,0x253647,8)
     detail.column(x,y+42,z,8.1,7.4,7,0xffaf51,8,2)
     detail.crystal(x,y+49,z,6.4,24,accent,1)
     detail.beam([x,y+21,z],[s*163,y+19,z*.67],4.1,0xc58a48,2)
     for(let j=0;j<4;j++)detail.box(x,y+9*j,z,9.8,2,9.8,accent,1)
   }
   const k=water.p.length/3,w=13+9*rnd()
   const x=s*(164+19*rnd()),v=archSection(c,x),p0=v.top-16
   for(let j=0;j<=28;j++)for(let ii=0;ii<5;ii++){
      const t=j/28,drop=t*t*(p0+c.y+108),z=v.center+v.half*.7+(1-Math.exp(-t*20))*64+t*36
      const a=water.v(x+(ii/4-.5)*w*1.91*(1+t*.58)+7.6*t*t,p0-drop,z+Math.sin(t*12+s)*t*6.6,0)
      water.c.splice(4*a,4,ii/4,drop,1-ramp(.6,1,t),s)
      if(j&&ii)water.quad(a-6,a-5,a,a-1)
   }
 }
 if(tips)g.add(tips.finish())
 const falls=water.mesh(fallMat);falls.renderOrder=6
 g.add(b.mesh(rockMaterial(c),true),greenery.mesh(treeMat),detail.mesh(buildingMat),falls)
}
function waterfall(c,lod){
 const b=new MeshWriter(),rnd=random(c.seed+751)
 const qty=c.type==='hub'?2:1
 for(let k=0;k<qty;k++){
   const a=c.type==='hub'?(.82+k*1.55):c.i<0?.64:2.31
   const u=Math.cos(a),v=Math.sin(a),w=c.r*(.09+.108*rnd()),f=edge(c,a)
   let x=u*c.rx*f,z=v*c.rz*f
   const y=surface(c,c.x+x,c.z+z,1)-c.y
   const n=lod<2?32:16
   let base=b.p.length/3
   for(let j=0;j<=n;j++){
      const t=j/n,drop=t*t*(c.y+168),out=(1.-Math.exp(-t*20))*c.r*.156+t*22
      const r=w*(1.-.41*Math.sin(t*PI)+t*.46)
      for(let m=0;m<5;m++){
         let q=(m/4-.5)*r*1.789+8.3*t*t,alpha=(1-ramp(.5,1,t))
         const h=b.v(x+u*out-v*q,y+4-drop,z+v*out+u*q,0)
         b.c.splice(h*4,4,m/4,drop,alpha,k*32)
         if(j&&m)b.quad(h-6,h-5,h,h-1)
      }
   }
 }
 const mesh=b.mesh(fallMat);mesh.renderOrder=6
 return mesh
}
function buildIsland(c,lod){
 const g=new T.Group()
 g.name=c.key
 g.add(meshRock(c,lod))
 for(let tree of forest(c,lod)){
   if(tree.geometry.index.count)g.add(tree)
   else tree.geometry.dispose()
 }
 if(c.falls && lod<3)g.add(waterfall(c,lod))
 if(c.type==='arch')archScape(g,c,lod)
 const existing=structures(g,c,lod)
 const anim=c.plain?plainScenery(g,c,lod):existing
 g.traverse(o=>{if(o.isMesh&&o.material!==fallMat&&!o.userData.cutout)o.layers.enable(2)})
 return {c,g,lod,anim}
}
export class Landscape{
 constructor(scene){this.scene=scene;this.active=new Map();this.jobs=[];this.last=vec(1e6,0,1e6);this.q=-1}
 update(p,o,detail,force=false){
   let field=uni.sight.value
   if(force||range(p,this.last)>87||detail!==this.q){
     this.q=detail
     this.last.set(p.x,0,p.z)
     this.jobs.length=0
     let keep=new Set()
     eachIsland(p.x,p.z,Math.ceil(field/CELL)+1,c=>{
       const d=range(p,c)-c.r*.8
       if(d>field+120)return
       keep.add(c.key)
       const prev=this.active.get(c.key)
       const bias=detail<.56?.74:detail>1.3?1.21:1
       const thresholds=[960,1980,3090].map(x=>x*bias)
       let lod=thresholds.filter(v=>d>v).length
       if(prev && prev.lod!==lod && Math.abs(d-thresholds[Math.min(prev.lod,lod)])<108 && !force)lod=prev.lod
       if(prev?.lod!==lod)this.jobs.push({d,c,lod,priority:prev?d+250:d})
     })
     for(const [key,part] of this.active)if(!keep.has(key)){disposeGroup(part.g);this.active.delete(key)}
     this.jobs.sort((a,b)=>b.priority-a.priority)
   }
   const t=performance.now()
   while(this.jobs.length){
     const j=this.jobs.pop(),prev=this.active.get(j.c.key)
     const part=buildIsland(j.c,j.lod)
     if(prev)disposeGroup(prev.g)
     this.active.set(j.c.key,part);this.scene.add(part.g)
     if(!force && performance.now()-t>2.7)break
   }
   for(let {g,c,anim} of this.active.values()){
     g.position.set(c.x-o.x,c.y,c.z-o.z)
     if(anim)anim(uni.clock.value)
   }
 }
}
