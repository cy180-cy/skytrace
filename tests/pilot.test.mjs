import test from 'node:test'
import {register} from 'node:module'
import assert from 'node:assert/strict'
import {IDLE,Flight} from '../src/flight.js'
import {WALK,SPRINT} from '../src/locomotion.js'
import {aimPilot,MouseLook} from '../src/pilot-look.js'
import {angle} from '../src/math.js'
const settings={sens:100,invert:false}
register('./mesh-loader.mjs',import.meta.url)
const {Controls}=await import('../src/input.js')
function pilot(k=0){
 const f=new Flight()
 f.deploy(k)
 const p=f.p
 const drive=(seconds,u={},fps=60)=>{
   for(let i=0;i<Math.round(seconds*fps);i++)f.update(1/fps,{...IDLE,...u})
 }
 return {f,p,drive}
}
test('Ordinary W reaches the previous sprint speed and stops promptly, Shift triples it',()=>{
 for(const fps of [15,30,60,144]){
   const {p,drive}=pilot()
   drive(.2,{thrust:1},fps)
   assert.equal(p.speed,WALK)
   assert.equal(WALK*3.6,108)
   const walkEnd=p.z
   drive(.2,{},fps)
   assert.equal(p.speed,0)
   assert.ok(walkEnd-p.z<2.6)
   drive(.25,{thrust:1,boost:true},fps)
   assert.equal(p.speed,SPRINT)
   assert.equal(SPRINT*3.6,324)
   const z=p.z
   drive(.21,{},fps)
   assert.equal(p.speed,0)
   assert.ok(z-p.z<6.2)
 }
})
test('WASD follows the new heading without steering or a diagonal speed advantage',()=>{
 for(const yaw of [0,.865,Math.PI/2,-Math.PI+.0003])for(const [thrust,strafe] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]]){
   const {p,drive}=pilot()
   const x=p.x,z=p.z
   p.yaw=yaw
   drive(1,{thrust,strafe})
   const dx=p.x-x,dz=p.z-z,distance=Math.hypot(dx,dz),len=Math.hypot(thrust,strafe)
   assert.ok(Math.abs(p.speed-WALK)<1e-9)
   assert.ok(distance>27.5&&distance<28.1)
   assert.ok(Math.abs(angle(p.yaw-yaw))<1e-9)
   assert.ok(Math.abs((dx*Math.sin(yaw)-dz*Math.cos(yaw))/distance-thrust/len)<1e-8)
   assert.ok(Math.abs((dx*Math.cos(yaw)+dz*Math.sin(yaw))/distance-strafe/len)<1e-8)
   assert.equal(p.bank,0)
 }
})
test('Shift alone propels the mech along the mouse heading, pressing W adds no extra thrust',()=>{
 for(const fps of [15,30,60,144])for(const thrust of [0,1]){
   const {p,f,drive}=pilot(),events=[]
   f.emit=e=>events.push(e)
   const x=p.x,z=p.z
   aimPilot(p,{},168,-40,settings)
   const yaw=p.yaw
   drive(1,{thrust,boost:true},fps)
   const distance=Math.hypot(p.x-x,p.z-z)
   assert.ok(distance>80&&distance<81.2&&p.grounded)
   assert.ok(Math.abs(angle(Math.atan2(p.x-x,z-p.z)-yaw))<1e-9)
   assert.ok(p.dash>.99&&p.gait<.01)
   assert.equal(f.status,'喷气前冲')
   assert.equal(events.filter(e=>e==='dash').length,1)
   assert.ok(!events.includes('step')&&!events.includes('sonic')&&!events.includes('takeoff'))
   drive(.25,{thrust:1},fps)
   assert.equal(p.speed,WALK)
   assert.ok(!p.dashHeld&&p.dash<.03)
   drive(.4,{boost:true},fps)
   assert.equal(events.filter(e=>e==='dash').length,2)
   drive(.45,{boost:true,thrust:-1},fps)
   assert.ok(!p.dashHeld&&p.walk===-WALK)
 }
})
test('Quick taps between frames give a short jet impulse and S overrides a held W + Shift',()=>{
 for(const fps of [15,30,60,144])for(const code of ['ShiftLeft','ShiftRight']){
    const {f,p}=pilot()
    const pad=Object.assign(Object.create(Controls.prototype),{
      app:{flight:f,view:{yaw:0,pitch:0},config:settings},keys:new Set(),holds:new Map(),
      look:{sample(){return false}},idleTime:0,x:0,y:0
    })
    const drive=frames=>{
       for(let i=0;i<frames;i++)f.update(1/fps,pad.sample(1/fps))
    }
    const z=p.z
    pad.beginHold(code)
    drive(fps)
    assert.ok(z-p.z>4&&z-p.z<7,'brief tap moved '+(z-p.z))
    assert.equal(p.speed,0)
    pad.keys.add(code);pad.keys.add('KeyW')
    drive(fps)
    assert.equal(p.speed,SPRINT)
    pad.keys.add('KeyS')
    drive(fps)
    assert.equal(p.walk,-WALK)
    assert.ok(!p.dashHeld)
    pad.keys.clear()
    pad.beginHold(code);f.takeoff()
    assert.equal(pad.sample(1/fps).boost,false)
 }
})
test('Side correction steers the dash without yaw, lifting at the edge transfers thrust smoothly',()=>{
 for(const strafe of [-1,1]){
    const {p,drive}=pilot()
    drive(.65,{boost:true,strafe})
    assert.ok(Math.abs(p.speed-SPRINT)<1e-7&&p.walk>70&&p.sideSpeed*strafe>30)
    assert.equal(p.yaw,0)
    assert.ok(p.grounded&&p.x*strafe>17)
 }
 const {p,drive}=pilot()
 drive(4.2,{boost:true})
 assert.ok(p.grounded)
 drive(.5,{boost:true})
 assert.ok(!p.grounded&&p.speed>SPRINT&&p.boost>.9&&p.vertical>20)
})
test('Mouse distance determines the view independent of frame rate and key releases',()=>{
 for(const fps of [15,60,144]){
    const {p,drive}=pilot(),v={}
    for(let i=0;i<fps;i++){
       aimPilot(p,v,830/fps,-180/fps,settings)
       drive(1/fps,{},fps)
    }
    const h=p.yaw
    drive(2,{},fps)
    assert.ok(Math.abs(h-p.yaw)<1e-8)
    assert.ok(Math.abs(h-.00265*830)<1e-8)
    assert.ok(Math.abs(v.aimPitch-.00265*180)<1e-8)
    aimPilot(p,v,-5000,55000,settings)
    assert.ok(p.yaw>=-Math.PI&&p.yaw<Math.PI&&v.aimPitch===-1.22)
    aimPilot(p,v,0,55000,{...settings,invert:true})
    assert.equal(v.aimPitch,1.26)
 }
})
test('Pointer lock, browser unlock and embedded fallback consume each mouse delta only once',()=>{
 const {p,f}=pilot()
 const listeners={},on=(name,fn)=>listeners[name]=fn
 const prior=[globalThis.window,globalThis.document]
 globalThis.window={addEventListener:on}
 globalThis.document={addEventListener:on,body:{classList:{toggle(){}}},exitPointerLock(){this.pointerLockElement=null;listeners.pointerlockchange()}}
 try{
    const canvas={requestPointerLock(){document.pointerLockElement=this;listeners.pointerlockchange()}}
    const app={flight:f,view:{},config:settings,ready:true,startFlying(){},input:{clear(){}},hud:{toast(){}}}
    const control=new MouseLook(canvas,app)
    control.start()
    assert.equal(control.mode,'locked')
    listeners.mousemove({movementX:100,movementY:-40})
    assert.equal(control.sample(),true)
    const yaw=p.yaw
    assert.ok(Math.abs(yaw-.265)<1e-8)
    assert.equal(control.sample(),false)
    document.exitPointerLock()
    assert.ok(!control.active)
    listeners.mousemove({movementX:900,movementY:40})
    control.sample();assert.equal(p.yaw,yaw)
    delete canvas.requestPointerLock
    control.start()
    assert.equal(control.mode,'relative')
    listeners.mousemove({clientX:11,clientY:100})
    listeners.mousemove({clientX:111,clientY:100})
    listeners.mousemove({clientX:0,clientY:0,buttons:2})
    control.sample()
    assert.ok(Math.abs(p.yaw-.53)<1e-8)
    control.stop()
    assert.equal(control.active,false)
 }finally{
   ;[globalThis.window,globalThis.document]=prior
 }
})
test('Strafing continues through a jump and on to lateral thrusters, while a hover can reverse',()=>{
 const {p,f,drive}=pilot()
 drive(.5,{strafe:1})
 const x=p.x,z=p.z
 drive(.5,{brake:true,strafe:1})
 assert.ok(p.jumping&&p.x>x+5&&p.z===z)
 f.takeoff()
 drive(1.75,{strafe:-1})
 assert.ok(p.x<x-50&&p.yaw===0)
 drive(.45)
 const start=p.z
 drive(1,{thrust:-1})
 assert.ok(p.z>start+20&&p.yaw===0)
 drive(1,{brake:true})
 assert.ok(p.speed===0&&p.reverse===0&&p.sideSpeed===0)
 f.transform()
 drive(3,{strafe:1})
 assert.ok(p.jet===1&&p.yaw===0&&p.sideSpeed>50)
})
