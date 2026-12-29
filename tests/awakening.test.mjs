import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,IDLE,FOOT,JET_MAX,CHANGE_TIME,MACH} from '../src/flight.js'
import {carriers,DECK,runwayAt,groundAt,onPlatform,padFor,nearestPad} from '../src/world.js'
import {WALK,SPRINT,JUMP,GRAVITY} from '../src/locomotion.js'

function pilot(k=0){
 const events=[]
 const f=new Flight({emit:(e,d)=>events.push(e)})
 f.deploy(k)
 const run=(s,u={},fps=60)=>{
    for(let j=0;j<Math.round(s*fps);j++)f.update(1/fps,{...IDLE,...u})
 }
 return {f,p:f.p,run,events,times:name=>events.filter(e=>e===name).length}
}
test('Four decks match centreline, launch circle, elevation and both return targets',()=>{
 for(let k=0;k<4;k++){
   const {p,f,run}=pilot(k),deck=carriers[k]
   assert.equal(p.grounded,true)
   assert.equal(p.y,groundAt(p.x,p.z)+FOOT)
   for(const pad of deck.pads){
      assert.equal(nearestPad(pad),pad)
      assert.ok(onPlatform(pad,pad.x,pad.z))
   }
   assert.ok(!runwayAt(p.x+DECK.width*.5+1,p.z))
   run(2,{thrust:1})
   assert.equal(p.speed,WALK)
   assert.ok(p.z<deck.pads[0].z-10)
   run(1,{thrust:1,boost:true})
   assert.equal(p.speed,SPRINT)
   run(1)
   assert.equal(p.speed,0)
   const z=p.z
   run(1,{thrust:-1});assert.ok(p.z>z&&p.grounded)
   run(2,{turn:1,thrust:1});assert.notEqual(p.x,deck.x)
   f.land();run(2);assert.ok(!p.grounded)
   f.land();run(18);assert.ok(p.grounded&&p.platform.runway)
   f.cruise();run(28);assert.equal(f.auto,null)
   f.land();run(22);assert.equal(p.platform,padFor(k))
   run(1,{thrust:1});assert.ok(p.grounded&&p.speed===WALK)
 }
})
test('Ballistic jumps have a frame-independent apex, one landing per press and moving takeoff',()=>{
 for(const fps of [15,30,60,144]){
    const {f,p,run,times}=pilot(),y=p.y
    run(JUMP/GRAVITY,{brake:true},fps)
    assert.ok(p.jumping)
    assert.ok(Math.abs(p.y-y-JUMP**2/(2*GRAVITY))<.015)
    run(4,{brake:true},fps)
    assert.ok(p.grounded&&p.y===y)
    assert.equal(times('jump'),1);assert.equal(times('touchdown'),1)
    run(.2,{},fps);run(1,{thrust:1,boost:true},fps)
    run(.4,{thrust:1,boost:true,brake:true},fps);assert.ok(p.jumping)
    f.land();run(2,{},fps)
    assert.ok(!p.jumping&&!p.grounded&&p.y>y+63)
    assert.equal(times('takeoff'),1)
 }
})
test('The edge lifts the pilot without clipping, trapping or losing steering',()=>{
 const {p,run,times}=pilot()
 run(23,{boost:true,thrust:1})
 assert.ok(!p.grounded&&p.z<-288&&p.y>DECK.height+35)
 assert.equal(times('takeoff'),1)
 run(1,{turn:1});assert.ok(p.yaw>.45)
})
test('Holding the jump button through X does not retract the wings until a new brake input',()=>{
 for(const fps of [15,60,144]){
   const {f,p,run,times}=pilot()
   run(.5,{thrust:1,boost:true,brake:true},fps)
   assert.ok(p.jumping)
   f.transform()
   run(4,{brake:true,boost:true},fps)
   assert.ok(p.jetTarget&&p.jet===1&&p.speed>MACH)
   assert.equal(times('jump'),1);assert.equal(times('unfold'),0)
   run(.1,{},fps);run(3,{brake:true},fps)
   assert.equal(times('unfold'),1)
   assert.equal(p.jet,0);assert.equal(p.speed,0)
 }
})
test('An automatic approach can leave a rock arch at the edge of its opening',()=>{
 const f=new Flight(),p=f.p
 Object.assign(p,{x:-72213.4131938219,y:705.8224149224715,z:-34462.61756122112})
 f.land()
 const goal=f.auto.goal
 for(let i=0;i<2200&&f.auto;i++)f.update(.04)
 assert.ok(p.grounded)
 assert.equal(p.platform,goal)
})
test('Transform reverses in mid-cycle and never emits duplicate latches',()=>{
 const {p,f,run,times}=pilot()
 f.transform()
 run(1);assert.ok(p.jet>0&&p.jet<1&&p.y>DECK.height+36)
 const state=p.jet
 f.transform();assert.equal(p.jet,state)
 run(1);assert.equal(p.jet,0);assert.equal(times('lock'),1)
 f.transform();run(CHANGE_TIME+.1);assert.equal(p.jet,1);assert.equal(times('lock'),2)
 f.transform();run(1.6);assert.equal(p.jet,0);assert.equal(times('lock'),3)
})
test('Mach crossings are latched. E returns to hovering, F returns to a solid platform',()=>{
 for(const fps of [15,60,144]){
    const {f,p,run,times}=pilot()
    f.transform();run(5,{boost:true},fps)
    assert.equal(p.speed,JET_MAX)
    assert.equal(times('sonic'),1)
    run(2,{boost:true},fps)
    assert.equal(times('sonic'),1)
    run(2,{},fps);assert.ok(p.speed<MACH-25)
    run(2,{boost:true},fps);assert.equal(times('sonic'),2)
    run(3,{brake:true},fps);assert.equal(p.speed,0);assert.equal(p.jet,0)
    f.transform();run(2,{boost:true},fps)
    f.land();run(54,{},fps)
    assert.equal(p.jet,0);assert.ok(p.grounded&&p.platform)
    assert.ok(Math.abs(p.y-p.platform.y-FOOT)<.001)
 }
})
