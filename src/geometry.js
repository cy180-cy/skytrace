import * as T from 'three'
import {TAU,PI,lerp,clamp} from './math.js'
import {vec,rgb,shader,atm} from './graphics.js'
// Shared mesh writer. All non-moving components of a structure or articulated
// part are drawn in a single batch. RGB is display-referred, alpha is a tag.
export class MeshWriter{
 constructor(){
  this.p=[];this.i=[];this.c=[]
 }
 v(x,y,z,color=0xffffff,tag=0,shade=1){
  const q=this.p.length/3
  this.p.push(x,y,z)
  if(typeof color==='number')this.c.push((color>>16&255)/255*shade,(color>>8&255)/255*shade,(color&255)/255*shade,tag)
  else this.c.push(color.x*shade,color.y*shade,color.z*shade,tag)
  return q
 }
 tri(i,j,k){this.i.push(i,j,k)}
 quad(a,b,c,d){this.i.push(a,b,c,a,c,d)}
 // transform a just-written part in its own coordinate system
 move(start,x,y,z,yaw=0,pitch=0,roll=0,sx=1,sy=1,sz=1){
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch),e=Math.cos(roll),f=Math.sin(roll)
  for(let j=start;j<this.p.length;j+=3){
    let u=this.p[j]*sx,v=this.p[j+1]*sy,w=this.p[j+2]*sz
    let X=u*e-v*f,Y=(v*e+u*f)*c-w*d,Z=(v*e+u*f)*d+w*c
    this.p[j]=x+X*a+Z*b;this.p[j+1]=y+Y;this.p[j+2]=z+Z*a-X*b
  }
 }
 // Loft between two horizontal rings (clockwise seen from below).
 column(x,y,z,rb,rt,h,color,sides=8,tag=0,angle=0,lean=0,ratio=1,cap=true){
  const n=this.p.length/3
  for(let j=0;j<sides;j++){
    const a=TAU*j/sides+angle,u=Math.cos(a),v=Math.sin(a)*ratio
    this.v(x+u*rb,y,z+v*rb,color,tag,.86)
    this.v(x+lean+u*rt,y+h,z+v*rt,color,tag)
    let a1=n+j*2,b=n+(j+1)%sides*2
    this.quad(a1,a1+1,b+1,b)
    if(cap&&j>0&&j+1<sides){
      this.tri(n,a1,b)
      this.tri(n+1,b+1,a1+1)
    }
  }
 }
 box(x,y,z,w,h,d,color,tag=0,yaw=0,pitch=0,roll=0){
  const start=this.p.length,n=start/3
  for(let j=0;j<8;j++)this.v(j&1?w/2:-w/2,j&2?h/2:-h/2,j&4?d/2:-d/2,color,tag)
  this.quad(n,n+2,n+3,n+1);this.quad(n+4,n+5,n+7,n+6)
  this.quad(n,n+1,n+5,n+4);this.quad(n+2,n+6,n+7,n+3)
  this.quad(n,n+4,n+6,n+2);this.quad(n+1,n+3,n+7,n+5)
  this.move(start,x,y,z,yaw,pitch,roll)
 }
 beam(a,b,w,color,tag=0,h=w){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
  this.box((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,h,Math.hypot(dx,dy,dz),color,tag,Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)))
 }
 // Closed rectangular ring about the local Y axis.
 ring(x,y,z,r,w,h,col,n=48,tag=0,pitch=0,roll=0,yaw=0,start=0,end=TAU){
  const off=this.p.length,base=off/3
  for(let j=0;j<=n;j++){
    const a=lerp(start,end,j/n),c=Math.cos(a),s=Math.sin(a)
    for(let k=0;k<4;k++){
      const R=k===0||k===1?r-w*.5:r+w*.5
      this.v(c*R,k===0||k===3?-h/2:h/2,s*R,col,tag)
    }
    let l=base+j*4
    if(j){for(let k=0;k<4;k++)this.quad(l-4+k,l-4+(k+1)%4,l+(k+1)%4,l+k)}
  }
  this.quad(base,base+1,base+2,base+3)
  const e=base+n*4;this.quad(e,e+3,e+2,e+1)
  this.move(off,x,y,z,yaw,pitch,roll)
 }
 // A closed armour panel extruded along z. Winding is normalized by the
 // material, permitting builders to mirror either side of a rig.
 plate(x,y,z,pts,d,col,tag=0,bevel=.07){
  let mx=0,my=0
  for(let a of pts){mx+=a[0];my+=a[1]}
  let n=pts.length,l=this.p.length/3
  mx/=n;my/=n
  for(let k=0;k<4;k++){
   let t=(k===0||k===3)?bevel:0,dep=[-.5,-.32,.32,.5][k]
   for(let a of pts)this.v(x+lerp(a[0],mx,t),y+lerp(a[1],my,t),z+dep*d+(a[2]||0),col,tag,k===1?.89:1)
   if(k>0)for(let j=0;j<n;j++){
     let a=l+k*n+j,b=l+k*n+(j+1)%n;this.quad(a-n,b-n,b,a)
   }
  }
  for(let j=1;j<n-1;j++){this.tri(l,l+j+1,l+j);this.tri(l+3*n,l+3*n+j,l+3*n+j+1)}
 }
 // Rounded octagonal cross-section with optional change of scale and centre
 // from one height to the next.
 loft(lines,col,tag=0){
  const n=this.p.length/3
  for(let [j,[y,w,d,x=0,z=0,t=.23,shade=1]] of lines.entries()){
    const a=w*.5,b=d*.5
    for(let [u,v] of [[1,t-1],[1,1-t],[1-t,1],[t-1,1],[-1,1-t],[-1,t-1],[t-1,-1],[1-t,-1]]){
     this.v(x+u*a,y,z+v*b,col,tag,shade)
    }
    if(j>0)for(let k=0;k<8;k++){
      let p=n+j*8+k,q=n+j*8+(k+1)%8;this.quad(p-8,p,q,q-8)
    }
  }
  const end=n+(lines.length-1)*8
  for(let k=1;k<7;k++){this.tri(n,n+k,n+k+1);this.tri(end,end+k+1,end+k)}
 }
 crystal(x,y,z,r,h,col,tag=1,n=6,lean=0){
  const i=this.p.length/3
  this.column(x,y,z,r,r*.81,h*.72,col,n,tag,0,lean*.72)
  const a=this.v(x+lean,y+h,z,col,tag,1.4)
  for(let j=0;j<n;j++)this.tri(i+j*2+1,a,i+(j+1)%n*2+1)
 }
 geometry(normals=false){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('surface',new T.Float32BufferAttribute(this.c,4))
  g.setIndex(this.i)
  if(normals)g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
 }
 mesh(mat,normals=false){return new T.Mesh(this.geometry(normals),mat)}
}
export const solidVert=`
 attribute vec4 surface;
 varying vec4 paint;
 varying vec3 wp,local;
 void main(){
   paint=surface;local=position;
   vec4 vertex=vec4(position,1.);
   #ifdef USE_INSTANCING
      vertex=instanceMatrix*vertex;
   #endif
   vec4 w=modelMatrix*vertex;
   wp=w.xyz;
   gl_Position=projectionMatrix*viewMatrix*w;
 }
`
export const hardNormal=`
 vec3 faceNormal(vec3 p){
   vec3 dx=dFdx(p);
   vec3 dy=dFdy(p);
   return normalize(cross(dx,dy));
 }
`
export const buildingMat=shader(solidVert,atm+hardNormal+`
 varying vec4 paint;
 varying vec3 wp,local;
 void main(){
   vec3 n=faceNormal(wp);
   vec3 v=normalize(cameraPosition-wp);
   float type=paint.w;
   vec2 uv=(local.xz+vec2(.4,1.)*local.y)*.044;
   float grain=texture2D(stone,uv).a;
   float pits=texture2D(crag,uv*.14).b;
   float lit=sunshine(wp,n)*pilotShade(wp,n)*skylight(wp);
   vec3 c=surfaceLight(paint.rgb,n,1.,lit)*(.807+.174*grain+.134*pits);
   float h=max(0.,dot(n,normalize(v+sun)));
   float fres=pow(1.-max(dot(v,n),.0),3.);
   c+=haze*(.19*fres+.05);
   c+=light*(pow(h,34.)*.25)*lit;
   if(type>.5 && type<1.5)c=paint.rgb*(1.13+.12*sin(clock*2.+local.y*.04));
   if(type>1.5&&type<2.5){
     vec3 r=reflect(-v,n);
     vec3 env=mix(mix(shadow,vec3(.102,.134,.172),.76),mix(horizon,skyblue,.39),smoothstep(-.16,.077,r.y));
     env+=puff*(.057+.272*smoothstep(.361,.753,texture2D(mist,r.xz*.619+r.y*.243).r));
     env+=light*(1.-smoothstep(.021,.129,abs(r.y-.163)))*.488;
     vec3 metal=paint.rgb*(vec3(.547,.48,.32)+env*.837);
     c=mix(c,metal,.69)+light*pow(h,144.)*.922*lit+fres*env*.375;
     c*=.836+.18*grain+.115*pits;
   }else if(type>2.5){
     vec3 r=reflect(-v,n);
     float rays=.5+.5*sin(42.*r.y+4.6*texture2D(mist,r.xy*1.113+clock*.001).g);
     float bands=smoothstep(.57,.85,rays)*.176;
     float vein=texture2D(crag,uv*.33+clock*.002).a;
     vec3 gem=paint.rgb*mix(.333,1.171,vein);
     gem*=.855+.287*sin(clock*.735+local.y*.023+vein*.33);
     c=gem+light*pow(h,61.)*.62+puff*(.062+bands+.49*fres)+paint.rgb*max(0.,r.y)*.205;
   }
   vec3 d=wp-pilot;
   c*=1.-.49*exp(-dot(d.xz,d.xz)*.038)*smoothstep(-20.,-2.,d.y)*step(d.y,.0);
   vec3 shoulder=max(c-.8,vec3(.0));
   c=min(c,vec3(.8))+shoulder/(1.+shoulder*3.11);
   gl_FragColor=vec4(air(c,wp),1.);
 }
`,{}, {side:T.DoubleSide})
export function disposeGroup(obj){
 obj.traverse(o=>{if(o.geometry && !o.geometry.userData.shared)o.geometry.dispose()})
 obj.removeFromParent()
}
