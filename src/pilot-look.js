import {angle,clamp,ramp} from './math.js'

const MOUSE_GAIN=.00265
// A locked pointer already provides unlimited deltas, even at a screen edge.
// Only the embedded, unlocked path needs an additional continuous yaw rate.
function edgeAxis(x,width){
   if(!(width>0))return 0
   const span=Math.min(width*.18,clamp(width*.08,38,88))
   const inset=Math.min(x,width-x)
   return Math.sign(x-width/2)*ramp(span,span*.22,inset)
}

// Browser deltas describe a distance, not a steering rate. Consume them once
// per displayed frame, never once per physics sub-step.
export function aimPilot(p,view,dx,dy,settings){
 const sensitivity=MOUSE_GAIN*settings.sens/100
 p.parkYaw=undefined
 p.turn=0
 p.yaw=angle(p.yaw+dx*sensitivity)
 view.aimPitch=clamp((view.aimPitch??p.pitch)+dy*(settings.invert?1:-1)*sensitivity,-1.22,1.26)
}
export class MouseLook{
 constructor(canvas,app){
    this.target=canvas
    this.app=app
    this.mode='off'
    this.generation=0
    this.reset()
    document.addEventListener('pointerlockchange',()=>{
       if(document.pointerLockElement===this.target){
          if(!this.active||app.panel||app.demo){document.exitPointerLock();return}
          this.mode='locked'
          this.reset()
          this.hint('鼠标控制视角  ·  Esc 释放')
       }else if(this.mode==='locked'){
          this.stop(true)
          app.input.clear(false)
          if(app.combat?.active&&!app.panel)app.panels.open('pause')
       }
    })
    document.addEventListener('pointerlockerror',()=>this.fallback())
    document.addEventListener('mousemove',e=>this.move(e))
    document.addEventListener('mousedown',e=>{
       if(this.mode==='relative'&&e.button===(app.combat?1:2)){
          this.cancelEdge()
          this.centering=true
          document.body.classList.toggle('centeringMouse',true)
       }
    })
    document.addEventListener('mouseup',e=>{
       if(this.mode==='relative'&&e.button===(app.combat?1:2)){
          this.centering=false
          this.anchor={x:e.clientX,y:e.clientY}
          document.body.classList.toggle('centeringMouse',false)
       }
    })
    const leave=()=>{
       if(this.mode!=='relative')return
       this.anchor=null;this.cancelEdge()
       // A clutch released outside the embedded view may never send mouseup.
       this.centering=false
       document.body.classList.toggle('centeringMouse',false)
    }
    window.addEventListener('mouseout',e=>{if(!e.relatedTarget)leave()})
    window.addEventListener('resize',leave)
 }
 get active(){return this.mode!=='off'}
 hint(message){
    document.body.classList.toggle('mouseView',this.active)
    if(message&&!this.app.panel&&!this.app.demo)this.app.hud.toast(message)
 }
 setEdge(value){
    if(Math.sign(this.edge||0)!==Math.sign(value)){
       this.edgeTime=0
       document.body.classList.toggle('edgeLeft',value<0)
       document.body.classList.toggle('edgeRight',value>0)
    }
    this.edge=value
 }
 cancelEdge(){
    this.setEdge(0)
    this.edgeTime=0;this.returnSide=0;this.returnTime=0
 }
 cancelTurn(){
    this.dx=this.dy=0
    this.cancelEdge()
 }
 reset(){
    this.cancelTurn()
    this.anchor=null;this.centering=false
    document.body.classList.toggle('centeringMouse',false)
 }
 start(event=null){
    const app=this.app
    if(!app.ready||app.panel||app.demo||this.active)return
    app.startFlying()
    this.reset()
    if(event)this.anchor={x:event.clientX,y:event.clientY}
    app.view.yaw=app.view.pitch=0
    this.mode='pending'
    this.hint()
    const generation=++this.generation
    if(!this.target.requestPointerLock){this.fallback();return}
    try{
       const promise=this.target.requestPointerLock()
       promise?.catch(()=>{if(this.generation===generation)this.fallback()})
    }catch{this.fallback()}
 }
 fallback(){
    if(this.mode!=='pending'||document.pointerLockElement===this.target)return
    this.mode='relative'
    this.hint('360° 转向  ·  移到左右边缘连续转，往回移即停')
 }
 stop(announce=false){
    this.reset()
    this.generation++
    const wasActive=this.active
    this.mode='off'
    if(document.pointerLockElement===this.target)document.exitPointerLock()
    if(wasActive)this.hint(announce?'鼠标已释放  ·  单击画面继续':'')
 }
 move(e){
    if(!this.active||this.app.panel||this.app.demo||this.mode==='pending')return
    if(this.mode==='relative'){
       const last=this.anchor
       this.anchor={x:e.clientX,y:e.clientY}
       if(!last)return
       if(this.centering||e.buttons&(this.app.combat?4:2)){this.cancelEdge();return}
       const width=window.innerWidth,x=e.clientX
       let dx=x-last.x
       // Moving back from a held edge stops the yaw on that very event.
       // Don't undo the turn as the pilot recentres the mouse in one sweep.
       if(dx*this.edge<0&&this.edgeTime>.065)this.returnSide=Math.sign(this.edge)
       if(this.returnSide&&dx){
          const side=this.returnSide
          if(dx*side>0)this.returnSide=0
          else{
             this.returnTime=.135
             this.setEdge(0)
             dx=side*Math.min(0,(x-width*.5)*side)
             if((x-width*.5)*side<=0)this.returnSide=0
          }
       }
       if(dx){
          const rate=edgeAxis(x,width)
          this.setEdge(dx*rate>0?rate:0)
       }
       this.dx+=dx;this.dy+=e.clientY-last.y
    }else{
       if(document.pointerLockElement!==this.target)return
       if((e.buttons&2)&&!this.app.combat){
          const v=this.app.view
          v.yaw=angle(v.yaw+e.movementX*.003)
          v.pitch=clamp(v.pitch-e.movementY*.003,-1.2,1.2)
          this.app.input.idleTime=0
          return
       }
       this.dx+=e.movementX;this.dy+=e.movementY
    }
 }
 sample(dt=0){
    const {flight,view,config}=this.app
    // Tiny pointer movements during an F approach must not abort descent.
    if(flight.auto?.type==='land'){this.cancelTurn();return false}
    if(this.mode==='relative'&&!this.app.panel&&!this.app.demo){
       if(this.returnSide&&(this.returnTime-=dt)<=0)this.returnSide=0
       if(this.edge){
          this.edgeTime+=dt
          // Convert radians per second to a single equivalent mouse delta.
          // Aim sensitivity applies once, as for ordinary physical motion.
          this.dx+=this.edge*Math.PI*dt/MOUSE_GAIN
       }
    }
    const moved=this.active&&!!(this.dx||this.dy)
    // A click can also nudge the mouse a few pixels. While sword tracking
    // owns the view, keep those deltas until the pilot actually turns.
    // No filtering once in manual aim, and never delay edge turning.
    const b=this.app.combat
    if(moved&&b?.tracking&&b.systems?.weapon===3&&!b.manual&&!b.disengaged&&!this.edge&&
       this.dx*this.dx+this.dy*this.dy<16)return false
    if(moved)aimPilot(flight.p,view,this.dx,this.dy,config)
    this.dx=this.dy=0
    return moved
 }
}
