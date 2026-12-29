import * as T from 'three'
import {SPRINT,speedOf} from './locomotion.js'
import {drawBay} from './bay.js'
import {TAU,PI,DEG,angle,wrap,range,bearing,clamp} from './math.js'
import {BASE,eachIsland,carriers} from './world.js'
import {MACH} from './flight.js'
const ice='#b2fefe',cyan='#55def4',aqua='#62f0c7',amber='#ffc461',muted='#5a8497',paper='#f0ffff',ink='#07131d'
function layer(w,h){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const texture=new T.CanvasTexture(c)
 texture.generateMipmaps=false;texture.minFilter=texture.magFilter=T.LinearFilter
 const g=c.getContext('2d')
 g.textBaseline='middle';g.lineJoin='round'
 return {texture,g}
}
function line(g,x0,y0,x1,y1,c=cyan,w=2){
 g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke()
}
function ring(g,x,y,r,c=cyan,w=2,i=0,j=TAU){
 g.lineWidth=w;g.strokeStyle=c;g.beginPath();g.arc(x,y,r,i,j);g.stroke()
}
function rect(g,x,y,w,h,c){
 g.fillStyle=c;g.fillRect(x,y,w,h)
}
function label(g,value,x,y,height,c=ice,alignment='center'){
 g.font='bold '+height+'px Bahnschrift, Arial, sans-serif'
 g.fillStyle=c;g.textAlign=alignment;g.fillText(String(value),x,y)
}
function heading(p){return String(Math.round(wrap(p.yaw/DEG,360))%360).padStart(3,'0')}
function datum(p){return Math.round(BASE+p.y)}
function thrust(p){return Math.round(clamp(p.boost>.23?1:p.grounded?p.speed/SPRINT:p.jumping?.12:speedOf(p)/(p.jetTarget?272:148))*100)}
function attitude(g,p){
 g.save();g.translate(256,245)
 g.save();g.beginPath();g.arc(0,0,153,0,TAU);g.clip()
 g.rotate(-p.bank-p.roll);g.translate(0,p.pitch*209)
 rect(g,-460,-544,920,544,'#19729c');rect(g,-460,0,920,544,'#774e39')
 line(g,-234,0,234,0,paper,4)
 for(let j=-8;j<=8;j++){
   if(!j)continue
   const y=j*36,w=j%2?23:44
   line(g,-w,y,w,y,paper,3)
   if(j%2===0)label(g,10*Math.abs(j),w+17,y,18,paper)
 }
 g.restore()
 for(let i=-6;i<=6;i++){
   g.save();g.rotate(i*10*DEG)
   line(g,0,-155,0,i%3?-166:-177,i===0?amber:ice,i%3?2:4)
   g.restore()
 }
 ring(g,0,0,154,cyan,3)
 line(g,-102,0,-43,0,amber,9);line(g,43,0,102,0,amber,9)
 line(g,-43,0,0,17,amber,7);line(g,43,0,0,17,amber,7)
 ring(g,0,0,6,amber,5)
 for(const s of [-1,1]){
   for(let j=0;j<14;j++)rect(g,s*207-15,142-j*21,30,14,j<14*thrust(p)/100?(j>10?amber:cyan):'#23424d')
   label(g,s>0?'R':'L',s*207,-155,24,paper)
 }
 g.restore()
 rect(g,134,414,244,67,'#173445')
 label(g,heading(p)+'°',256,452,53,paper)
 label(g,'PFD',24,38,32,ice,'left')
 label(g,p.jetTarget?'JET':'MECH',488,38,32,amber,'right')
 label(g,'HDG',57,448,24,muted);label(g,'TRK',454,448,24,aqua)
}
function nav(g,p,goal,combat){
 g.save();g.translate(256,255)
 g.save();g.beginPath();g.arc(0,0,190,0,TAU);g.clip()
 rect(g,-190,-190,380,380,'#0a2730')
 g.save();g.rotate(-p.yaw)
 const scale=combat?.61:.134
 drawBay(g,p.x,p.z,scale)
 for(let i=-4;i<=4;i++){
   const x=i*62-(p.x*scale)%62,y=i*62-(p.z*scale)%62
   line(g,x,-287,x,287,'#19404a');line(g,-287,y,287,y,'#19404a')
 }
 eachIsland(p.x,p.z,3,a=>{
   const x=(a.x-p.x)*scale,y=(a.z-p.z)*scale
   if(Math.hypot(x,y)>248)return
   g.save();g.translate(x,y);g.rotate(a.phase*.46)
   g.beginPath();g.ellipse(0,0,a.rx*scale,a.rz*scale,0,0,TAU)
   g.fillStyle=a.y>p.y?'#bd794c':'#397977';g.fill()
   g.lineWidth=2;g.strokeStyle=a.y>p.y?amber:aqua;g.stroke()
   if(a.pad)rect(g,-3,-3,6,6,paper)
   g.restore()
 })
 for(const deck of carriers)rect(g,(deck.x-p.x-68)*scale,(deck.z-p.z-240)*scale,136*scale,480*scale,cyan)
 g.restore()
 ring(g,0,0,79,'#47979f');ring(g,0,0,144,'#47979f')
 for(let i=0;i<36;i++){
    g.save();g.rotate(i*10*DEG-p.yaw)
    line(g,0,-190,0,i%9?-182:-172,ice,i%9?2:4)
    if(i%9===0)label(g,'NESW'[i/9],0,-157,23,paper)
    g.restore()
 }
 if(combat)for(const e of combat.enemies){
    g.save();g.rotate(bearing(p,e)-p.yaw)
    g.translate(0,-clamp(range(e,p)*scale,24,161));g.rotate(PI/4)
    rect(g,-12,-12,24,24,ink);rect(g,-9,-9,18,18,e===combat.target?amber:'#ff4a39')
    g.restore()
 }
 if(goal){
    g.save();g.rotate(bearing(p,goal)-p.yaw)
    const d=Math.min(149,range(p,goal)*scale)
    g.setLineDash([9,6]);line(g,0,0,0,-d,amber,3);g.setLineDash([])
    g.translate(0,-d);g.rotate(PI/4)
    rect(g,-10,-10,20,20,amber);rect(g,-5,-5,10,10,ink)
    g.restore()
 }
 g.beginPath();g.moveTo(0,-21);g.lineTo(15,13);g.lineTo(0,7);g.lineTo(-15,13);g.fillStyle=paper;g.fill()
 g.restore()
 ring(g,0,0,191,aqua,4)
 g.restore()
 label(g,combat?'TGT':'NAV',24,41,34,ice,'left')
 label(g,heading(p)+'°',484,41,36,paper,'right')
 label(g,combat?'HOSTILES   '+combat.enemies.length:goal?'WP  '+(range(p,goal)*.001).toFixed(2)+' KM':'VFR   /   FREE',252,477,30,amber)
}
function power(g,p){
 label(g,'ENG',25,41,34,ice,'left')
 label(g,p.dash>.2?'DASH':p.speed>=MACH?'SUPERSONIC':p.boost>.2?'BURN':p.grounded?'STANDBY':'ACTIVE',484,41,30,p.boost>.2||p.dash>.2?amber:aqua,'right')
 const load=thrust(p)
 for(let k=0;k<2;k++){
   const x=136+240*k,y=205
   ring(g,x,y,91,'#203544',19,PI*.77,PI*2.23)
   ring(g,x,y,91,load>89?amber:cyan,18,PI*.77,PI*(.77+1.46*load/100))
   for(let i=0;i<15;i++){
     const t=(.77+1.46*i/14)*PI
     line(g,x+81*Math.cos(t),y+81*Math.sin(t),x+103*Math.cos(t),y+103*Math.sin(t),ink,3)
   }
   label(g,load,x,y,62,paper)
   label(g,'N'+(k+1),x,y+57,25,muted)
 }
 for(let i=0;i<24;i++)rect(g,35+i*18.62,332,13,26,i<24*p.jet?cyan:'#264754')
 label(g,'WING',32,390,26,muted,'left');label(g,Math.round(p.jet*100)+' %',481,390,30,ice,'right')
 rect(g,29,423,456,66,'#102e3e')
 label(g,'MACH',49,458,32,ice,'left')
 label(g,(p.speed/MACH).toFixed(2),457,458,49,paper,'right')
}
// The collimated display is separate from the glass cockpit's physical
// instruments. The horizon follows the airframe while the aiming mark stays fixed.
function hud(g,p,compact,combat){
 const width=1280,height=608
 g.clearRect(0,0,width,height)
 g.save();g.translate(width/2,height/2)
 if(compact)g.scale(1.375,.548)
 g.shadowColor='rgba(1,25,39,.95)';g.shadowOffsetY=2;g.shadowBlur=5
 g.save();g.beginPath();g.rect(-273,-191,546,365);g.clip()
 g.rotate(-p.bank-p.roll)
 for(let j=-8;j<=8;j++){
    const y=(p.pitch/DEG-j*10)*9.75
    if(Math.abs(y)>224)continue
    let w=compact?(j?104:145):j?135:203
    if(j<0)g.setLineDash([12,8])
    for(const s of [-1,1]){
      line(g,s*78,y,s*w,y,j?ice:aqua,j?2:3)
      line(g,s*w,y,s*w,y+Math.sign(j)*8,ice,2)
      if(j!==0&&!compact)label(g,Math.abs(j*10),s*(w+27),y,18,ice)
    }
 }
 g.restore()
 for(let s of [-1,1]){
   if(!combat){line(g,19*s,6,35*s,-6,ice,3);line(g,35*s,-6,67*s,-6,ice,3)}
   const x=(compact?207:381)*s,n=s>0?datum(p):Math.round(speedOf(p)*3.6)
   const tick=s>0?20:10,offset=(n%tick)/tick
   for(let i=-5;i<=5;i++){
     const y=29*(i+offset)
     if(Math.abs(y)<34||Math.abs(y)>141||n-i*tick<0)continue
     const large=(Math.floor(n/tick)-i)%2===0
     line(g,x,y,x+(large?19:11)*s,y,ice,large?3:2)
     if(large&&!compact)label(g,Math.floor(n/tick)*tick-i*tick,x+s*53,y,19,ice)
   }
   g.beginPath();g.moveTo(x-s*11,0);g.lineTo(x+s*8,-25);g.lineTo(x+s*136,-25);g.lineTo(x+s*136,25);g.lineTo(x+s*8,25);g.closePath()
   g.fillStyle='rgba(3,32,45,.71)';g.fill()
   g.strokeStyle=ice;g.lineWidth=2;g.stroke()
   label(g,n,x+72*s,3,compact?46:39,paper)
   label(g,s>0?'ALT    M':'KM/H',x+s*37,-173,compact?32:20,ice)
   label(g,s>0?(p.vertical+Math.sin(p.pitch)*p.speed>=0?'+':'')+Math.round(p.vertical+Math.sin(p.pitch)*p.speed)+' M/S':'M '+(p.speed/MACH).toFixed(2),x+s*37,171,compact?32:25,ice)
 }
 if(!combat){ring(g,0,0,11,ice,3);rect(g,-2,-2,4,4,aqua)}
 for(let j=-6;j<=6;j++){
   g.save();g.rotate(j*PI/24)
   line(g,0,-247,0,j%2?-238:-233,ice,2)
   g.restore()
 }
 g.save();g.rotate(clamp(-p.bank,-.8,.8))
 line(g,-9,-216,0,-228,amber,4);line(g,9,-216,0,-228,amber,4);g.restore()
 label(g,p.grounded?'DECK':p.jumping?'JUMP':p.jet>0&&p.jet<1?'TRANSFORM':p.speed>=MACH?'MACH 1+':p.jetTarget?'JET':'VTOL',0,232,25,p.speed>=MACH?amber:ice)
 g.restore()
}
export class Avionics{
 constructor(){
   this.instruments=layer(1536,512)
   this.glass=layer(1280,608)
   this.last=-Infinity
 }
 update(p,t,goal,force,compact,combat=false){
   if(!force&&t>=this.last&&t-this.last<1/45)return
   this.last=t
   const g=this.instruments.g
   rect(g,0,0,1536,512,ink)
   for(let i=0;i<3;i++){
     g.save();g.translate(i*512,0)
     if(i===0)nav(g,p,goal,combat)
     if(i===1)attitude(g,p)
     if(i===2)power(g,p)
     g.restore()
   }
   hud(this.glass.g,p,compact,combat)
   this.instruments.texture.needsUpdate=this.glass.texture.needsUpdate=true
 }
}
