import {outline,$,print} from './hud.js'
import {PI,TAU,range,clamp,formatKm} from './math.js'
import {CELL,REGIONS,zoneAt,edge,eachIsland,padFor,port,DECK,carriers,PLAINS} from './world.js'
import {arrival,navigateHeight} from './flight.js'
import {icon} from './icons.js'
import {BAY,bayArrival,drawBay,inBay,bayPads} from './bay.js'
const shades=['#8fdbbe','#bcdffc','#ffab72','#9f9eff']
export class Atlas{
 constructor(app){
   this.app=app;this.zoom=1;this.center=null;this.pick=null
 }
 setup(){
    let f=this.app.flight
    const offset=range(f.p,{x:3320,z:-3850})
    this.center=offset<6600?{x:0,z:-3480}:{x:f.p.x,z:f.p.z}
    this.zoom=offset<6600?.91:1;this.pick=f.target&&!f.race?f.target:inBay(f.p)?bayArrival():arrival(f.region,f.p)
    if(!this.pick.site)this.center={x:this.pick.x,z:this.pick.z}
    this.body()
    const map=$('mapCanvas')
    if(offset<6600&&this.pick.site){
      const {width:w,height:h}=map.getBoundingClientRect()
      if(w>20&&h>20)this.zoom=10400*Math.min(w/16400,h/11700)/Math.min(w,h)
    }
    this.draw()
    let start=null
    map.onpointerdown=e=>{
      start={x:e.clientX,y:e.clientY,x0:this.center.x,z0:this.center.z};map.setPointerCapture(e.pointerId)
    }
    map.onpointermove=e=>{
      if(!start)return
      this.center.x=start.x0-(e.clientX-start.x)/this.scale
      this.center.z=start.z0-(e.clientY-start.y)/this.scale
      this.draw()
    }
    map.onpointerup=e=>{
      if(!start)return
      if(Math.hypot(e.clientX-start.x,e.clientY-start.y)<6){
        const rect=map.getBoundingClientRect()
        const x=e.clientX-rect.x,y=e.clientY-rect.y
        let hit=null,best=26
        for(let point of this.points){
           const distance=Math.hypot(point.x-x,point.y-y)
           if(distance<best){hit=point;best=distance}
        }
        if(hit){this.select(hit.place);start=null;return}
        const X=this.center.x+(x-rect.width/2)/this.scale,Z=this.center.z+(y-rect.height/2)/this.scale
        this.select({x:X,z:Z,y:Math.max(navigateHeight(X,Z)+128,484),k:zoneAt(X,Z),name:'自定航点'})
      }
      start=null
    }
    map.onpointercancel=()=>{start=null}
 }
 body(){
   let f=this.app.flight
   $('destinations').innerHTML=[...REGIONS,BAY].map((r,k)=>`<button class="dest" data-do="dest${k}" style="--tone:${shades[k]||'#65efed'}"><i>0${k+1}</i><div><b>${r.name}</b><small>${r.site} · ${formatKm(range(f.p,k===4?bayArrival():arrival(k,f.p)))}</small></div><span>${f.stats.ports&(1<<k)?icon('check',17):icon('right',15)}</span></button>`).join('')
   this.describe()
 }
 select(place){
   this.pick=place;this.describe();this.draw()
 }
 selectDestination(k){
   const place=k===4?bayArrival():arrival(k,this.app.flight.p)
   this.center={x:place.x,z:place.z}
   this.select(place)
 }
 describe(){
   const spot=this.pick
   $('destinations').querySelectorAll('button').forEach((el,k)=>el.classList.toggle('chosen',spot.city?k===4:spot.site&&k===spot.k))
   print('selection',spot.name+'   ·   '+formatKm(range(spot,this.app.flight.p)))
   const land=spot.plain!=null
   $('warpLink').disabled=!spot.site&&!spot.city&&!land
   $('warpLink').title=land?'直接降落到这片平原':spot.site||spot.city?'快速前往所选空域':'请先选择空域'
   $('raceLink').disabled=!spot.site
   $('raceLink').hidden=land
   $('groundLink').hidden=!land
 }
 centerOn(p){
   this.center={x:p.x,z:p.z};this.draw()
 }
 zoomBy(direction){
   this.zoom=clamp(this.zoom*Math.pow(1.5,direction),.46,5.3)
   this.draw()
 }
 draw(){
   if(!$('mapCanvas'))return
   const canvas=$('mapCanvas'),r=canvas.getBoundingClientRect()
   if(r.width<20||r.height<20)return
   const w=r.width,h=r.height,n=Math.max(1,Math.min(2,window.devicePixelRatio||1))
   canvas.width=Math.round(w*n);canvas.height=Math.round(h*n)
   const c=canvas.getContext('2d');c.setTransform(n,0,0,n,0,0)
   let scale=this.scale=Math.min(w,h)/10400*this.zoom
   const pilot=this.app.flight.p,center=this.center
   const px=x=>(x-center.x)*scale+w/2,pz=z=>(z-center.z)*scale+h/2
   let off=0
   // Sector grid and accurate, seeded coastline contours.
   c.strokeStyle='#92e8fc13';c.lineWidth=1
   const spacing=this.zoom>2?250:1000
   for(let i=px(Math.floor((center.x-w/(2*scale))/spacing)*spacing);i<w;i+=spacing*scale){
     c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.stroke()
   }
   for(let j=pz(Math.floor((center.z-h/(2*scale))/spacing)*spacing);j<h;j+=spacing*scale){
     c.beginPath();c.moveTo(0,j);c.lineTo(w,j);c.stroke()
   }
   let visible=[]
   c.save();c.translate(w/2,h/2)
   drawBay(c,center.x,center.z,scale,true)
   c.restore()
   let count=Math.min(42,Math.ceil(Math.max(w,h)/scale/2/CELL)+1)
   eachIsland(center.x,center.z,count,i=>{
     let x=px(i.x),z=pz(i.z),rad=i.r*scale*1.6
     if(x< -rad||z< -rad||x>w+rad||z>h+rad)return
     let tone=shades[i.k]
     outline(c,i,x,z,scale,this.zoom>1.9?24:12)
     c.fillStyle=tone+'32';c.strokeStyle=tone+'53';c.lineWidth=.75;c.fill();c.stroke()
     if(rad>9){
       outline(c,i,x,z,.76*scale,14)
       c.fillStyle=tone+'24';c.fill();c.stroke()
       if(rad>17){
          outline(c,i,x,z,.46*scale,18);c.fill();c.stroke()
       }
     }
     if(i.pad&&!i.plain&&this.zoom>=2){
       c.fillStyle='#f0f8ffac';c.font='bold 9px Arial';c.textAlign='center'
       c.fillText('H',px(i.pad.x),pz(i.pad.z)+3)
     }
     if(i.type==='hub')visible.push(i)
     if(i.type==='arch'&&rad>9){
       c.strokeStyle='#ffd99d';c.lineWidth=1.8;c.beginPath();c.arc(x,z+2,5,Math.PI,2*Math.PI);c.stroke()
       if(this.zoom>1.8){c.fillStyle='#ffd99d';c.font='bold 10px "Microsoft YaHei UI",sans-serif';c.textAlign='center';c.fillText('天门',x,z-9)}
     }
   })
   for(const d of carriers){
      const x=px(d.x),y=pz(d.z)
      const wide=Math.max(5,DECK.width*scale),long=DECK.length*scale
      c.fillStyle='#214b67';c.strokeStyle='#7cefff';c.lineWidth=1
      c.fillRect(x-wide*.5,y-long*.5,wide,long);c.strokeRect(x-wide*.5,y-long*.5,wide,long)
      c.fillStyle='#b4faff'
      for(const pad of d.pads)c.fillRect(x-1.2,pz(pad.z)-1.2,2.4,2.4)
      if(this.zoom>1.63){
         c.font='600 11px "Microsoft YaHei UI",sans-serif';c.textAlign='left'
         c.fillText('云岬 0'+(d.k+1),x+wide*.5+7,y+3)
      }
   }
   const x=px(pilot.x),y=pz(pilot.z)
   c.setLineDash([4,5]);c.strokeStyle='#adc6e33a'
   for(let r of [1000,3000,6000]){
     c.beginPath();c.arc(x,y,r*scale,0,TAU);c.stroke()
   }
   let sx=px(this.pick.x),sy=pz(this.pick.z)
   c.strokeStyle='#ffd18ad9';c.lineWidth=1.5;c.beginPath();c.moveTo(x,y);c.lineTo(sx,sy);c.stroke();c.setLineDash([])
   this.points=[]
   const city=bayArrival(),cx=px(city.x),cz=pz(city.z)
   this.points.push({x:cx,y:cz,place:city})
   c.fillStyle='#83f5ee';c.beginPath();c.arc(cx,cz,4,0,TAU);c.fill()
   c.textAlign='center';c.font='bold 12px "Microsoft YaHei UI",sans-serif';c.fillStyle='#ddffff';c.fillText(BAY.name,cx,cz-14)
   if(this.zoom>1.63)for(const pad of bayPads){
      const u=px(pad.x),v=pz(pad.z)
      c.fillStyle='white';c.font='bold 9px Arial';c.fillText('H',u,v+3)
      this.points.push({x:u,y:v,place:{...pad,y:pad.y+97}})
   }
   for(const d of carriers){
     const pad=d.pads[0],u=px(pad.x),v=pz(pad.z)
     this.points.push({x:u,y:v,place:{...pad,y:pad.y+84,runway:true}})
   }
   for(let m of visible){
      const spot=arrival(m.k,m.pad),u=px(spot.x),v=pz(spot.z)
      this.points.push({x:u,y:v,place:spot})
      const col=shades[m.k]
      c.save();c.translate(u,v);c.rotate(PI/4)
      c.fillStyle='#132a41';c.strokeStyle=col;c.lineWidth=1.4
      c.fillRect(-6,-6,12,12);c.strokeRect(-6,-6,12,12);c.fillStyle=col;c.fillRect(-3,-3,6,6)
      c.restore()
      c.textAlign='center';c.font='bold 12px "Microsoft YaHei UI",sans-serif';c.shadowBlur=6;c.shadowColor='#061724'
      c.fillStyle='white';c.fillText(REGIONS[m.k].site,u,v-15);c.shadowBlur=0
   }
   for(const {pad,name} of PLAINS){
      const u=px(pad.x),v=pz(pad.z)
      if(u< -30||v< -20||u>w+30||v>h+20)continue
      this.points.push({x:u,y:v,place:{...pad,y:pad.y+86}})
      c.fillStyle='#113a41';c.strokeStyle='#80ffe0';c.lineWidth=1.5
      c.beginPath();c.arc(u,v,7,0,TAU);c.fill();c.stroke()
      c.fillStyle='#b1ffed';c.beginPath()
      c.moveTo(u-5,v+2.7);c.lineTo(u-1,v-3);c.lineTo(u+1,v);c.lineTo(u+2.6,v-1.9);c.lineTo(u+5,v+2.7);c.fill()
      c.font='600 11px "Microsoft YaHei UI",sans-serif';c.textAlign='center'
      c.shadowBlur=6;c.shadowColor='#061724';c.fillText(name,u,v+21);c.shadowBlur=0
   }
   c.lineWidth=1.5;c.strokeStyle='#ffce7d'
   c.beginPath();c.arc(sx,sy,14,0,TAU);c.stroke()
   if(!this.pick.site){c.fillStyle='#ffd18c';c.beginPath();c.arc(sx,sy,3,0,TAU);c.fill()}
   c.save();c.translate(x,y);c.rotate(pilot.yaw);c.fillStyle='#ffffff23'
   c.beginPath();c.moveTo(0,0);c.arc(0,0,80,-PI*.67,-PI*.33);c.closePath();c.fill()
   c.fillStyle='#fff';c.shadowBlur=9;c.shadowColor='#1bdae4'
   c.beginPath();c.moveTo(0,-12);c.lineTo(8,9);c.lineTo(0,5);c.lineTo(-8,9);c.closePath();c.fill()
   c.restore()
   c.lineWidth=1.4;c.strokeStyle='#e7f6ffd0';c.beginPath();c.moveTo(17,h-28);c.lineTo(17,h-24);c.lineTo(17+spacing*scale,h-24);c.lineTo(17+spacing*scale,h-28);c.stroke()
   c.font='12px Bahnschrift, Arial';c.textAlign='left';c.fillStyle='#e3faff';c.fillText(spacing+' m',17,h-34)
 }
}
