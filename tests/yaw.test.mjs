import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import {Flight} from '../src/flight.js'
import {Combat} from '../src/combat.js'
import {SITES} from '../src/frontier.js'
import {angle,TAU} from '../src/math.js'
register('./mesh-loader.mjs',import.meta.url)
const {Controls}=await import('../src/input.js')
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)

// Exercise the real DOM listeners, controls and simulation. The only
// stand-ins here are browser events and a canvas without a GPU.
function withPilot({width=757,locked=false,mode='ground',sens=100}={},check){
 const prev=[globalThis.window,globalThis.document]
 const classes=new Set(),handlers=new Map()
 const addEventListener=(key,fn)=>handlers.set(key,[...(handlers.get(key)||[]),fn])
 const send=(type,event={})=>{for(const fn of handlers.get(type)||[])fn(event)}
 const canvas={style:{},classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)}}}
 globalThis.window={innerWidth:width,innerHeight:886,addEventListener}
 globalThis.document={addEventListener,body:canvas,getElementById:()=>canvas,querySelectorAll:()=>[],
    exitPointerLock(){this.pointerLockElement=null;send('pointerlockchange')}}
 if(locked)canvas.requestPointerLock=function(){document.pointerLockElement=this;send('pointerlockchange')}
 try{
    const base=new Flight()
    base.deploy(0)
    const view={yaw:0,pitch:0,index:mode==='cabin'?2:0,aspect:width/886,zoom:1}
    const b=mode==='ground'?null:new Combat(base,view,()=>{},mode==='classic'?{}:{frontier:true,site:SITES[0]})
    const f=b?.flight||base,p=f.p
    if(mode==='jet')f.transform()
    const app={flight:f,view,combat:b,config:{sens,invert:false},hud:{toast(){}},sound:{open(){},update(){}},
       ready:true,started:true,startFlying(){},suspend(){},panel:'',action(){}}
    const input=app.input=new Controls(app),look=input.look
    const motion=(x,y=393,buttons=0)=>send('mousemove',{clientX:x,clientY:y,buttons})
    const sample=(fps=60)=>{
       const before=p.yaw,dt=1/fps,u=input.sample(dt)
       if(b)b.update(dt,{...u,launch:true})
       else f.update(dt,u)
       return angle(p.yaw-before)
    }
    const turn=(seconds,fps=60)=>{
       let sum=0
       for(let j=0;j<Math.round(seconds*fps);j++)sum+=sample(fps)
       return sum
    }
    look.start({clientX:width/2,clientY:393})
    check({p,f,b,look,sample,turn,motion,send,width,classes,view})
 }finally{[globalThis.window,globalThis.document]=prev}
}
test('Unlocked pointer rotates for multiple full turns on both edges at every refresh rate',()=>{
 for(const width of [390,757,1280,2560])for(const fps of [12,30,60,144])for(const side of [-1,1]){
    withPilot({width},({turn,motion,classes,sample})=>{
       const x=side>0?width-2:2
       // Split the initial sweep so that even at 2560 px no single
       // observed step exceeds half a revolution and aliases the heading.
       motion((width/2+x)/2)
       const entry=sample(fps)
       motion(x)
       assert.ok(classes.has(side>0?'edgeRight':'edgeLeft'))
       close(entry+turn(6,fps),(x-width/2)*.00265+3*TAU*side)
       motion(width/2)
       close(turn(1,fps),0)
       assert.ok(!classes.has('edgeLeft')&&!classes.has('edgeRight'))
    })
 }
})
test('Pointer lock uses raw distance once and does not add any edge drift',()=>{
 for(const side of [-1,1])withPilot({locked:true,sens:115},({sample,turn,send,look,view})=>{
    assert.equal(look.mode,'locked')
    let total=0
    for(let i=0;i<180;i++){
       send('mousemove',{movementX:side*48,movementY:0,clientX:0,clientY:0})
       total+=sample()
    }
    close(total,180*side*48*.00265*1.15)
    close(turn(2),0);close(view.aimPitch,0)
 })
})
test('Manual heading survives the old aim timeout in open combat, classic waves, cockpit and jet',()=>{
 for(const mode of ['field','classic','cabin','jet']){
   withPilot({mode,width:1000},({b,p,look,turn,motion,sample})=>{
      motion(998);const total=turn(4)
      assert.ok(total>TAU*2)
      assert.equal(b.tracking,false)
      motion(500)
      const idle=p.yaw
      close(turn(3),0);close(angle(p.yaw-idle),0)
      motion(540)
      close(sample(),40*.00265)
      motion(997);sample()
      look.cancelTurn();b.cycle()
      assert.ok(b.tracking)
      assert.equal(look.edge,0)
      motion(951);close(sample(),-46*.00265)
      assert.equal(b.tracking,false)
   })
 }
})
test('Retreating, leaving the canvas, resizing, focus loss and Esc all stop edge steering',()=>{
 for(const mode of ['ground','field'])for(const action of ['inward','mouseout','resize','blur','stop','clutch']){
   withPilot({mode,width:1000},({look,motion,turn,send,classes})=>{
      motion(998);turn(.3)
      if(action==='inward')motion(995)
      else if(action==='stop')look.stop()
      else if(action==='clutch')send('mousedown',{button:mode==='field'?1:2})
      else send(action)
      assert.equal(look.edge,0)
      close(turn(1),0)
      assert.ok(!classes.has('edgeRight'))
   })
 }
})
test('Releasing the clutch outside the game cannot leave the mouse stuck',()=>{
 for(const mode of ['field','ground'])withPilot({mode},({motion,send,sample,classes,look})=>{
    send('mousedown',{button:mode==='field'?1:2})
    send('mouseout',{relatedTarget:null})
    motion(510);assert.equal(look.sample(1/60),false)
    motion(460);close(sample(),-50*.00265)
    assert.ok(!classes.has('centeringMouse'))
 })
})
test('Centre aiming, pitch limits and sensitivity still work without horizontal drift',()=>{
 for(const sens of [40,100,180])withPilot({width:1000,sens},({motion,turn,view})=>{
    motion(640,0);close(turn(1),140*.00265*sens/100)
    close(view.aimPitch,Math.min(1.26,393*.00265*sens/100))
    motion(640,885);close(turn(1),0)
    motion(2,885);close(turn(2),(-638*.00265-TAU)*sens/100)
 })
})
