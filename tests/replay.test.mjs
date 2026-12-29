import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight,IDLE,CEILING,arrival,navigateHeight} from '../src/flight.js'
import {Showcase,duration} from '../src/demo.js'
import {dist,random,angle,TAU} from '../src/math.js'
import {nearestPad,zoneAt,groundAt,climate} from '../src/world.js'

test('Showcase lasts 47 s, traverses four skies, clears the stone arch and leaves personal stats alone',()=>{
   const events=[]
   const actualFlight=new Flight()
   const demo=new Showcase({flight:actualFlight,sound:{play:e=>events.push(e)}})
   const regions=new Set()
   let frames=0,cockpit=0
   for(let j=0;j<=60*duration;j++){
      let v=demo.step(1/60)
      if(!v)break
      const p=demo.model.p
      regions.add(demo.model.region)
      if(v.index===2)cockpit++
      assert.ok([p.x,p.y,p.z,p.yaw,p.roll,p.pitch,v.yaw,v.pitch,v.fov].every(Number.isFinite))
      if(demo.model.race)assert.equal(demo.model.race.missed,0)
      frames++
   }
   assert.equal(frames,2820)
   assert.equal(cockpit,450)
   assert.equal(regions.size,4)
   for(const key of ['arch','landed','takeoff','boost','gate','maneuver','jump','touchdown','fold','lock','sonic','unfold'])assert.ok(events.includes(key),key)
   assert.equal(actualFlight.stats.km,0)
   assert.equal(actualFlight.stats.races,0)
})
test('Turning correction remains optional and missing a gate never blocks completion',()=>{
   const f=new Flight()
   f.assist=false;f.startRace(3)
   for(let n=0;n<500&&f.race&&!f.race.missed;n++)f.update(1/40,IDLE)
   assert.equal(f.race.missed,1)
   assert.equal(f.race.penalty,3)
   f.assist=true
   for(let n=0;n<2800&&f.race;n++)f.update(1/40,IDLE)
   assert.equal(f.stats.races,1)
   assert.equal(f.stats.traces[3],null)
})
test('All four courses recover from a missed gate at full boost',()=>{
   for(let k=0;k<4;k++){
     const f=new Flight()
     f.startRace(k)
     for(let i=0;i<1800&&f.race;i++)f.update(.04,{...IDLE,boost:true})
     assert.equal(f.race,null)
     assert.ok(f.stats.best[k]>0)
   }
})
test('Flying at altitude through 1000 km of generated world never changes world-space distance or heading',()=>{
   const f=new Flight(),yaw=-.31
   f.p.y=CEILING;f.p.yaw=yaw
   for(let i=0;i<42500;i++)f.update(.1,{...IDLE,boost:true})
   assert.ok(f.odometer>1e6)
   assert.ok(Math.abs(f.odometer-Math.hypot(f.p.x,f.p.z))<.002)
   assert.ok(Math.abs(angle(yaw-f.p.yaw))<1e-8)
   assert.ok(Math.abs(f.stats.km-f.odometer/1000)<1e-5)
   assert.equal(f.region,zoneAt(f.p.x,f.p.z))
})
test('Arbitrary target markers are reachable in all four regions',()=>{
   const rnd=random(5174)
   for(let n=0;n<16;n++){
      const f=new Flight(),k=n%4
      f.warp(k)
      const x=f.p.x+rnd()*4020-2010,z=f.p.z+rnd()*4060-2200
      const goal={name:'自定航点',x,z,y:Math.max(navigateHeight(x,z)+128,484),k:zoneAt(x,z)}
      f.setTarget(goal,true)
      for(let i=0;i<2100&&f.auto;i++)f.update(.04)
      assert.equal(f.auto,null)
      assert.ok(dist(f.p,goal)<1.1)
   }
})
