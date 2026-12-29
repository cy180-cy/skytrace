import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import * as T from 'three'
import {Flight,IDLE,CEILING,MACH} from '../src/flight.js'
import {CELL} from '../src/world.js'
import {BAY,SEA,avenue,skyline,cameraReach} from '../src/bay.js'
register('./mesh-loader.mjs',import.meta.url)
const {Stage}=await import('../src/scene.js')
test('The chase camera can travel below a bridge but stops before crossing a wall or a bridge deck',()=>{
 const center={x:BAY.x,y:SEA+17,z:avenue}
 assert.equal(cameraReach(center,0,3,68),1)
 const rising=cameraReach(center,0,57,0)
 assert.ok(rising>.38&&rising<.5)
 const block=skyline[0],p={x:BAY.x+block.x,y:block.y+20,z:block.z-block.d*.5-12}
 const reach=cameraReach(p,0,0,48)
 assert.ok(reach>.15&&reach<.25)
 assert.equal(cameraReach(p,0,0,-23),1)
 const sample=tracking(0),f=new Flight()
 Object.assign(f.p,center)
 const frame=sample(f.p,1,1/60)
 assert.ok(frame[1]<10&&frame[2]>29)
})
test('Direct mouse view uses the requested heading immediately across the wrap and stays stable on the pier',()=>{
 const f=new Flight()
 f.deployBay()
 const camera=new T.PerspectiveCamera(51,16/9,.45,14500)
 const rig={camera,config:{motion:true},origin:new T.Vector3(BAY.x,0,0),target:new T.Vector3(),follow:2,tilt:0}
 const v={index:0,aimPitch:.12}
 for(const yaw of [3.14,-3.14,-.21,0]){
    f.p.yaw=yaw
    Stage.prototype.positionCamera.call(rig,f.p,v,0,1/16,false)
    assert.equal(rig.follow,yaw)
    assert.ok(Math.abs(camera.rotation.x-(v.aimPitch-.141))<1e-10)
 }
 const orientation=camera.quaternion.clone()
 for(let i=0;i<215;i++){
    f.update(1/60,{...IDLE,thrust:1,boost:i%72<57})
    Stage.prototype.positionCamera.call(rig,f.p,v,i/60,1/60,false)
    assert.ok(camera.quaternion.equals(orientation))
    assert.ok(!rig.nearWall)
 }
})
function tracking(index,motion=true){
 const camera=new T.PerspectiveCamera(51,16/9,.45,14500)
 const rig={camera,config:{motion},origin:new T.Vector3(),target:new T.Vector3(),follow:0,tilt:0}
 return (p,t,dt)=>{
   rig.origin.set(Math.round(p.x/CELL)*CELL,0,Math.round(p.z/CELL)*CELL)
   Stage.prototype.positionCamera.call(rig,p,{index},t,dt,false)
   return [...camera.position.clone().sub(rig.target).toArray(),...camera.quaternion.toArray(),camera.fov]
 }
}
for(const index of [0,1,2,3]){
 test('Camera '+index+': stable on sprint, boost, Mach crossing and release, regardless of motion setting',()=>{
    for(const motion of [true,false]){
       const sample=tracking(index,motion),f=new Flight()
       f.deploy(0)
       const reference=sample(f.p,0,1/60)
       for(let j=0;j<220;j++){
          f.update(1/60,{...IDLE,thrust:j>=90?1:0,boost:j<75||j>=115&&j<200})
          const frame=sample(f.p,f.time,1/60)
          frame.forEach((value,k)=>assert.ok(Math.abs(value-reference[k])<1e-8,'sprint drift'))
       }
       f.reset();f.p.y=CEILING-50;f.transform()
       for(let j=0;j<160;j++)f.update(.02)
       const base=sample(f.p,f.time,.02)
       let crossed=false
       for(let j=0;j<520;j++){
         const dt=[1/30,1/60,1/144][j%3]
         f.update(dt,{...IDLE,boost:j<305})
         if(f.p.speed>MACH)crossed=true
         const sampleAtTime=sample(f.p,f.time,dt)
         sampleAtTime.forEach((value,k)=>assert.ok(Math.abs(value-base[k])<1e-8,'boost drift '+j+' '+k))
       }
       assert.ok(crossed&&f.p.speed<MACH)
    }
 })
 test('Camera '+index+': a straight humanoid acceleration is monotone without any angular jitter',()=>{
    const sample=tracking(index),f=new Flight()
    f.p.y=CEILING-125
    let last=sample(f.p,0,1/60)
    for(let j=1;j<360;j++){
       f.update(1/60,{...IDLE,boost:true})
       const v=sample(f.p,f.time,1/60)
       assert.ok(v[7]>=last[7])
       assert.ok(v[4]<=last[4]+1e-8)
       assert.ok(Math.abs(v[5])<.0059)
       if(f.p.speed>151)v.forEach((value,k)=>assert.ok(Math.abs(value-last[k])<1e-8))
       last=v
    }
 })
}
