import test from 'node:test'
import assert from 'node:assert/strict'
import {BAY,SEA,avenue,bayArrival,bayDistance,bayPads,cityHeight,districts,inBay,marineWeight,skyline,underSpan} from '../src/bay.js'
import {Flight,FOOT,IDLE,JET_MAX,arrival} from '../src/flight.js'
import {BASE,eachIsland,groundAt,nearestPad,onPlatform,zoneAt} from '../src/world.js'
import {dist,range} from '../src/math.js'
import {Showcase,duration} from '../src/demo.js'

function settle(f,seconds=120){
 for(let n=0;n<seconds*20&&f.auto;n++)f.update(.05)
 assert.equal(f.auto,null,'navigation timeout')
}
function fly(patch){
 const events=[],f=new Flight({emit:event=>events.push(event)})
 f.warp(BAY.k)
 Object.assign(f.p,{x:BAY.x,y:52,z:920},patch)
 return {f,p:f.p,events}
}

test('Harbour elevation is sea-relative and the water channel is free of islands',()=>{
 assert.equal(SEA+BASE,0)
 assert.equal(groundAt(BAY.x,0),SEA)
 assert.equal(marineWeight(BAY.x,0),1)
 assert.equal(marineWeight(0,0),0)
 assert.equal(zoneAt(BAY.x,BAY.z),BAY.k)
 assert.equal(districts.length,13)
 assert.equal(skyline.length,192)
 assert.equal(bayPads.length,8)
 assert.equal(new Set(bayPads.map(p=>p.key)).size,8)
 const coast=[]
 eachIsland(BAY.x,BAY.z,6,c=>{if(bayDistance(c.x,c.z)<3640)coast.push(c)})
 assert.equal(coast.length,1)
 assert.equal(coast[0].plain.index,4)
 assert.ok(coast[0].z+coast[0].rz*1.09< -1280)
 for(let z=-1790;z<1080;z+=5){
    for(const x of [-90,0,90]){
       const h=cityHeight(BAY.x+x,z,8)
       assert.ok(h<=SEA+57)
       if(Math.abs(z-avenue)>23)assert.equal(h,SEA)
    }
 }
 for(const a of skyline)assert.ok(cityHeight(BAY.x+a.x,a.z)>=a.y+a.h+a.mast)
})
test('All eight pads permit normal movement, takeoff and a return without collecting a different port',()=>{
 for(const pad of bayPads){
   const f=new Flight()
   f.deployBay(pad.key)
   const p=f.p
   assert.equal(p.platform,pad)
   assert.ok(onPlatform(pad,p.x,p.z,3))
   assert.equal(groundAt(p.x,p.z),pad.y)
   assert.equal(nearestPad(p),pad)
   assert.ok(inBay(p)&&p.grounded)
   f.update(.44,{...IDLE,strafe:1,thrust:1,boost:true})
   assert.ok(p.x>pad.x&&p.z<pad.z&&p.grounded)
   f.update(.3)
   f.land();f.update(2.5)
   assert.ok(!p.grounded&&p.y>pad.y+65)
   f.land();settle(f)
   assert.equal(p.platform,pad)
   assert.equal(p.y,pad.y+FOOT)
   assert.equal(f.stats.landings,1)
   assert.equal(f.stats.ports,0)
 }
})
test('Walking into a podium stops the legs, diagonal strafe slides along it, the camera heading is unchanged',()=>{
 const f=new Flight()
 f.deployBay(bayPads[5].key)
 const p=f.p
 for(let n=0;n<80;n++)f.update(.05,{...IDLE,thrust:1,boost:true})
 const x=p.x,z=p.z
 assert.ok(p.grounded&&p.speed<.1)
 assert.ok(z>p.platform.z-118)
 for(let n=0;n<12;n++){
    f.update(.04,{...IDLE,thrust:1,strafe:1,boost:true})
    assert.ok(Math.hypot(p.stepRight,p.stepForward)<1.001)
 }
 assert.ok(p.x>x+6)
 assert.ok(Math.abs(z-p.z)<.1)
 assert.equal(p.yaw,0)
})
test('The underside of the bridge is navigable, and a climb below the span cannot pop through the deck',()=>{
 const {f,p}=fly({z:avenue,y:SEA+18})
 for(let n=0;n<85;n++)f.update(.02,{...IDLE,climb:1})
 assert.ok(underSpan(p)&&p.y<=SEA+37)
 assert.equal(p.z,avenue)
 for(let n=0;n<38;n++)f.update(.05,{...IDLE,thrust:1})
 assert.ok(!underSpan(p)&&p.z<avenue-80)
 assert.ok(p.y<SEA+43)
})
test('Automatic handoff under the bridge exits horizontally before climbing',()=>{
 for(const offset of [-510,-333,-74,0,86,305,590])for(const approach of ['land','cruise']){
   const {f,p,events}=fly({x:BAY.x+offset,y:SEA+17,z:avenue+3,yaw:1.81})
   if(approach==='land')f.land()
   else f.setTarget(bayArrival(),true)
   assert.ok(f.auto.exit?.bridge)
   settle(f)
   assert.equal(events.includes('wall'),false)
   if(approach==='land')assert.ok(p.grounded&&p.platform.city)
   else assert.ok(dist(p,bayArrival())<1.3)
 }
})
test('The tall launch pier has a solid wall and the open channel can be flown at wave height',()=>{
 const {f,p}=fly({x:BAY.x-144,y:SEA+15,z:1350})
 for(let n=0;n<52;n++)f.update(.05,{...IDLE,strafe:1})
 assert.ok(p.x<BAY.x-70&&p.y<SEA+20)
 const run=fly({y:SEA+16,z:820})
 for(let n=0;n<119;n++)run.f.update(.05,{...IDLE,thrust:1,boost:true})
 assert.ok(run.p.z<0&&run.p.y<SEA+29&&!run.events.includes('wall'))
})
test('High speed automatic landing clears the closest facade, including an emergency turn',()=>{
 for(const [x,y,z,yaw] of [[-650.3,-43,-453.7,.7],[633.3,36.6,358.6,3.3],[1674,19.1,603.9,5.8],[-477.8,95,-1204.7,2.8]]){
   const {f,p,events}=fly({x:BAY.x+x,y,z,yaw,speed:JET_MAX,jet:1,jetTarget:true,sideSpeed:86,pitch:-.36})
   f.land();settle(f)
   assert.ok(p.grounded&&p.platform.city&&!p.jet&&!p.jetTarget)
   assert.ok(!events.includes('wall'))
 }
})
test('The city has a continuous route from the original launch area and back, without duplicating a port badge',()=>{
 const f=new Flight()
 f.deploy()
 f.setTarget(bayArrival(),true)
 settle(f)
 assert.ok(dist(f.p,bayArrival())<.01)
 assert.equal(f.stats.ports,0)
 const home=arrival(0,f.p)
 f.setTarget(home,true)
 settle(f)
 assert.ok(range(f.p,home)<.01)
 assert.equal(f.stats.ports,1)
})
test('The cockpit fly-through crosses the harbour from sunset to night using its own environment',()=>{
 const demo=new Showcase({sound:{play(){}}})
 let dusk=false,night=false,bridge=false
 for(let n=0;n<duration*30;n++){
    const v=demo.step(1/30)
    if(v.index!==2)continue
    assert.ok(inBay(demo.model.p)&&v.weather)
    dusk||=v.weather.solar.dusk>.67
    night||=v.weather.solar.night>.98
    bridge||=demo.model.p.z<avenue
    assert.ok(demo.model.p.y>cityHeight(demo.model.p.x,demo.model.p.z)+10)
 }
 assert.ok(dusk&&night&&bridge)
})
