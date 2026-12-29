import * as T from 'three'
import {random,TAU,clamp} from './math.js'
import {shader,atm,uniform} from './graphics.js'
import {MeshWriter} from './geometry.js'

// Each sprite encodes foliage light, snow retention and wood vs leaf. They are
// drawn once locally, so this small offline build needs no landscape assets.
function leaves(){
 const atlas=document.createElement('canvas')
 atlas.width=2048;atlas.height=1024
 const g=atlas.getContext('2d'),r=random(898744)
 g.scale(2,2)
 const pigment=(v,snow=0,leaf=1)=>'rgb('+Math.round(255*clamp(v))+','+Math.round(255*clamp(snow))+','+Math.round(255*leaf)+')'
 function line(x,y,a,b,w,v,s,l=1){
    g.strokeStyle=pigment(v,s,l);g.lineWidth=w;g.beginPath()
    g.moveTo(x,y);g.lineTo(a,b);g.stroke()
 }
 for(let type=0;type<8;type++){
   g.save();g.translate(type%4*256,Math.floor(type/4)*256)
   g.beginPath();g.rect(3,3,250,250);g.clip()
   if(type<3){
     // Drooping needles, tiered, with a cap of powder on each fan.
     line(128,254,128,12,5,.54,0,0)
     const layers=12+type*2
     for(let i=layers;i>=0;i--){
        let f=i/layers,rad=(18+96*f)*(.87+.18*r())
        let y=9+f*178
        for(const sign of [-1,1]){
           let slope=.27+r()*.29,spread=rad*(.76+r()*.25)
           const v=.3+.27*(1-f)+r()*.22
           line(128,y,128+spread*sign,y+spread*slope,2.7,.46,0,0)
           for(let j=0;j<46;j++){
             let q=r(),x=128+sign*q*spread,base=y+spread*slope*q*(1.5-.5*q)
             const len=(1-q*.53)*(.28+r()*.69)*(24+f*36)
             line(x,base,x+len*sign*.55,base+len,2+r()*4,v*(.6+r()*.48),0)
             line(x,base+1.3,x+len*sign*.74,base+len*(r()*.55-.46),2+r()*3,v+.23,.4+r()*.6)
           }
           for(let j=0;j<13;j++){
             const q=j/13,x=128+sign*q*spread,base=y+spread*slope*q*(1.5-.5*q)
             line(x,base,x+sign*(5+r()*12),base-r()*14,2.5,v+.19,.5+r()*.5)
           }
        }
     }
   }else if(type<6){
     // Broadleaf branches are shaded from their own tops, preserving the
     // outline of individual clusters in very close passes.
     const lumps=[]
     for(let i=0;i<43;i++){
       const rho=Math.sqrt(r()),a=r()*TAU
       const x=128+Math.cos(a)*rho*92,y=110+Math.sin(a)*rho*79
       const w=22+r()*19,h=w*(.51+r()*.46)
       line(128,248,x,y,3+r()*3,.52,0,0)
       lumps.push({x,y,w,h})
     }
     lumps.sort((a,b)=>a.y-b.y)
     for(let {x,y,w,h} of lumps){
       let tone=.45+.24*r()-.12*y/255
       g.fillStyle=pigment(tone)
       g.beginPath();g.ellipse(x,y,w*.74,h*.77,0,0,TAU);g.fill()
       for(let j=0;j<136;j++){
         const rho=Math.sqrt(r()),a=r()*TAU
         let dx=Math.cos(a)*rho,dy=Math.sin(a)*rho
         const v=tone-.24*dy+.27*r()
         g.fillStyle=pigment(v,clamp(-dy*1.3))
         g.beginPath();g.ellipse(x+w*dx,y+h*dy,1.35+3.83*r(),1.26+r()*2.38,r()*3,0,TAU);g.fill()
       }
     }
   }else{
     for(let j=0;j<125;j++){
       let t=r()*2-1,x=128+t*112,y=235+15*r()
       let dx=t*30+58*r()-20,dy=(.25+r()*.73)*(1-.4*t*t)*231
       g.beginPath();g.moveTo(x-5*r(),y);g.quadraticCurveTo(x+dx*.28,y-dy*.55,x+dx,y-dy)
       g.quadraticCurveTo(x+dx*.3,y-dy*.6,x+4*r(),y)
       g.fillStyle=pigment(.31+r()*.57);g.fill()
       if(j%6===0&&type===7)line(x+dx*.78,y-dy*.85,x+dx,y-dy,3,.96,.7)
     }
   }
   g.restore()
 }
 const tex=new T.CanvasTexture(atlas)
 tex.anisotropy=2;tex.flipY=false
 return tex
}
let mat
function material(){
 if(mat)return mat
 mat=shader(`
   attribute vec4 surface;
   varying vec4 paint;varying vec3 wp,angle;varying vec2 coord;
   uniform float clock;
   void main(){
     paint=surface;coord=uv;
     wp=(modelMatrix*vec4(position,1.)).xyz;
     float s=sin(clock*1.8+.34*wp.x+.16*wp.z)+sin(clock*2.48+.33*wp.z)*.43;
     wp.x+=s*paint.w;wp.z+=s*.26*paint.w;
     angle=normal;
     gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
   }
 `,atm+`
   uniform sampler2D botany;
   varying vec4 paint;varying vec3 wp,angle;varying vec2 coord;
   void main(){
     vec4 a=texture2D(botany,coord);
     if(a.a<.299)discard;
     vec3 n=normalize(angle+vec3(.21*(a.r-.55),.24,.0));
     vec3 base=mix(vec3(.23,.164,.12),paint.rgb,smoothstep(.33,.84,a.b));
     base=mix(base,vec3(.89,.96,1.),snow*smoothstep(.2,.76,a.g)*.97);
     float lit=sunshine(wp,n);
     vec3 c=surfaceLight(base,n,1.,lit*.76+.24)*(.48+1.04*a.r);
     c+=base*(.128*a.r+.19*night);
     vec3 view=normalize(cameraPosition-wp);
     float backlight=pow(max(0.,dot(-view,sun)),3.)*smoothstep(.33,.73,a.r);
     c+=base*light*(.24+.51*lit)*backlight;
     c+=vec3(.027,.039,.051)*a.r;
     gl_FragColor=vec4(air(c,wp),1.);
   }
 `,{botany:uniform(leaves())},{side:T.DoubleSide})
 return mat
}
export class Canopy extends MeshWriter{
 constructor(seed){super();this.uv=[];this.normal=[];this.rand=random(seed+1022)}
 fan(x,y,z,w,h,kind,col,angle,tilt,sway){
    const dx=Math.cos(angle),dz=Math.sin(angle),s=tilt*h
    const off=this.p.length/3
    for(const v of [0,1])for(const u of [-1,1]){
       this.v(x+w*u*dx-dz*s*(v-.5),y+h*v,z+w*u*dz+dx*s*(v-.5),col,v*sway,.62+v*.55)
       this.normal.push(dx*u,(v-.36)*1.45,dz*u)
       this.uv.push((kind%4+.5+u*.487)/4,(Math.floor(kind/4)+.988-.976*v)/2)
    }
    this.quad(off,off+1,off+3,off+2)
 }
 plant(x,y,z,w,h,col,pine,lod){
    const a=this.rand()*TAU,k=pine?0:3
    const count=lod===0?4:2
    for(let i=0;i<count;i++){
       const type=k+Math.floor(this.rand()*3)
       this.fan(x,y+h*(pine?.039:.117),z,w*(1.152+this.rand()*.24),h*(pine?.98:.923),type,col,a+i*Math.PI/count,(this.rand()-.5)*(pine?.13:.39),.132)
    }
    if(!lod){
       // An oblique spray breaks the cross when looking straight down.
       this.fan(x,y+h*(pine?.32:.57),z,w*(pine?.94:1.11),h*(pine?.14:.18),3+Math.floor(this.rand()*3),col,a+.82,w*(pine?10:11)/h,.067)
    }
 }
 grass(x,y,z,size,col){
   const a=this.rand()*TAU
   for(let i=0;i<2;i++)this.fan(x,y-.23,z,size,size*(.57+this.rand()*.31),6+Math.floor(this.rand()*2),col,a+1.57*i,.17,.148)
 }
 finish(){
   const m=this.mesh(material())
   m.geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
   m.geometry.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
   m.userData.cutout=true
   return m
 }
}
