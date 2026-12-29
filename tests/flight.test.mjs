import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,IDLE,FOOT,FLOOR,CEILING,TOP_SPEED,arrival,rank} from '../src/flight.js'
import {REGIONS,SPAWN,zoneAt,climate,groundAt,course,island,padFor,spawnAt,port,eachIsland,nearestPad} from '../src/world.js'
import {angle,range,dist,random,PI,timer} from '../src/math.js'
function run(f,seconds,u={},fps=60,until=()=>false){
  for(let n=0;n<Math.round(seconds*fps)&&!until();n++)f.update(1/fps,{...IDLE,...u})
}
function pilot(){
 const events=[]
 const f=new Flight({emit:(name,data)=>events.push({name,data})})
 return {f,events,named:(name)=>events.filter(ev=>ev.name===name)}
}
test('Repeatable geography after cache eviction and negative region boundaries',()=>{
 const sample=[-7532,-22566],c=island(...sample)
 for(let a=-52;a<53;a++)for(let b=-52;b<53;b++)island(a,b)
 assert.deepEqual(island(...sample),c)
 for(let a=-12000;a<=13000;a+=151){
   const w=climate(a,-a*.66)
   assert.ok(Math.abs(w.reduce((m,x)=>m+x,0)-1)<1e-6)
   assert.ok(w.every(x=>x>=0&&x<=1))
 }
})
for(let k=0;k<4;k++){
 test(REGIONS[k].name+' · waypoint, landing, takeoff, standstill',()=>{
   const {f,named}=pilot()
   f.warp(k)
   assert.equal(zoneAt(f.p.x,f.p.z),k)
   f.cruise();run(f,24,{},42,()=>!f.auto)
   assert.ok(!f.auto);assert.equal(named('reached').length,1)
   assert.ok(dist(f.p,arrival(k,null))<1)
   f.land();run(f,14,{},60,()=>!f.auto)
   assert.ok(f.p.grounded)
   assert.ok(Math.abs(f.p.y-(padFor(k).y+FOOT))<.02)
   assert.equal(f.p.speed,0)
   f.land();run(f,2)
   assert.ok(!f.p.grounded);assert.ok(f.p.y-padFor(k).y>50)
   assert.equal(named('wall').length,0)
 })
 test(REGIONS[k].name+' · round trip across all climates without cliff impact',()=>{
    const {f,named}=pilot()
    f.warp(k);f.startTour();run(f,230,{},30,()=>!f.auto)
    assert.equal(f.mode,'free')
    assert.equal(named('tourDone').length,1)
    assert.equal(f.stats.ports,15)
    assert.equal(named('wall').length,0)
    assert.ok(f.odometer>18000)
 })
 test(REGIONS[k].name+' · course, missed gate recovery and lap persistence',()=>{
    const {f,named}=pilot()
    f.warp(k);f.startRace()
    const path=course(k)
    assert.equal(path.length,14)
    run(f,98,{},40,()=>!f.race)
    assert.equal(named('gate').length,path.length)
    assert.equal(named('miss').length,0)
    assert.equal(named('wall').length,0)
    assert.equal(f.race,null)
    assert.ok(f.stats.best[k]>10)
    assert.ok(f.stats.traces[k].length>200)
    const last=f.stats.best[k]
    f.startRace(k);run(f,3,{turn:1})
    f.rewindGate()
    assert.ok(f.race.penalty>=3)
    run(f,98,{},40,()=>!f.race)
    assert.equal(f.stats.best[k],last)
 })
}
test('Throttle, sustained boost, braking, hover, vertical travel',()=>{
 const {f}=pilot()
 run(f,1,{thrust:1});assert.ok(f.p.speed>75)
 run(f,1.35,{boost:true});assert.equal(f.p.speed,TOP_SPEED)
 run(f,2,{brake:true});assert.equal(f.p.speed,0)
 const y=f.p.y;run(f,4,{climb:1});assert.ok(f.p.y>y+250)
 run(f,3,{climb:-1});assert.ok(f.p.y<y+180)
 run(f,60,{climb:1});assert.equal(f.p.y,CEILING)
})
test('Roll returns upright, flip reverses course, manual steering cancels guidance',()=>{
 const {f}=pilot()
 f.maneuver('roll',1);run(f,.39);assert.ok(Math.abs(f.p.roll)>2.9)
 run(f,.47);assert.equal(f.p.roll,0)
 f.maneuver('flip');run(f,1.6);assert.ok(Math.abs(Math.abs(f.p.yaw)-PI)<.001)
 f.cruise();run(f,.6);run(f,.15,{turn:1})
 assert.equal(f.auto,null);f.land();run(f,.4);run(f,.25,{brake:true});assert.equal(f.auto,null)
})
test('Arbitrary turn inputs, low frame rates and long flights remain finite',()=>{
 const {f}=pilot(),rnd=random(912)
 for(let i=0;i<2200;i++){
    run(f,.44,{turn:rnd()-.5,boost:true,pitch:(rnd()-.48)*.45,climb:(rnd()-.512)*.57},15)
    assert.ok(Number.isFinite(f.p.x+f.p.y+f.p.z+f.p.yaw))
    assert.ok(f.p.y>=FLOOR && f.p.y<=CEILING)
 }
 assert.ok(f.odometer>170000)
})
test('Timer rolls hundredths into minutes and medals agree with the visible time',()=>{
  assert.equal(timer(59.998),'01:00.00')
  assert.equal(timer(62.3451),'01:02.35')
  assert.equal(rank(0,27.004),'S')
  assert.equal(rank(0,27.006),'A')
  assert.equal(rank(0,44),'B')
  assert.equal(rank(0,62),'C')
})
test('Entering and leaving the high-speed rock arch on boost and in a race',()=>{
  const {f,named}=pilot()
  run(f,11,{boost:true},20)
  assert.equal(named('arch').length,1)
  assert.equal(named('wall').length,0)
  f.startRace(0);run(f,27)
  assert.equal(named('arch').length,2)
  assert.equal(named('miss').length,0)
})
test('Landing, cruise and a high custom waypoint from below an arch',()=>{
 for(const n of [0,1,2]){
    const {f,named}=pilot()
    run(f,10,{boost:true})
    if(n===0)f.land()
    if(n===1)f.cruise()
    if(n===2)f.setTarget({name:'X',x:0,y:999,z:-2205},true)
    assert.ok(f.auto.exit)
    run(f,96,{},30,()=>!f.auto)
    assert.equal(f.auto,null)
    if(n===0)assert.equal(f.p.grounded,true)
    if(n===1)assert.equal(named('reached').length,2)
    if(n===2)assert.equal(named('marked').length,1)
 }
})
test('Guidance offers the following sector when the current port has been reached',()=>{
  const {f}=pilot()
  f.cruise();run(f,30,{},23,()=>!f.auto)
  assert.equal(f.target,null);f.cruise()
  assert.equal(f.target.k,1)
})
