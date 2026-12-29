import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import * as T from 'three'
import {Combat,blocked,mount,sweep,SHIELD,ARMOR,ROUNDS} from '../src/combat.js'
import {Flight,IDLE} from '../src/flight.js'
import {BAY,avenue,SEA,skyline} from '../src/bay.js'
import {CELL,DECK,archSection,island} from '../src/world.js'
import {dist,bearing,angle} from '../src/math.js'
register('./mesh-loader.mjs',import.meta.url)
const {Stage}=await import('../src/scene.js')
const {BattleFX}=await import('../src/battle-fx.js')
const {Controls}=await import('../src/input.js')

function mission({index=0,aspect=16/9,k=0,base=new Flight()}={}){
 if(k===4)base.deployBay()
 else if(k)base.deploy(k)
 const events=[],v={yaw:0,pitch:0,zoom:1,index,aspect}
 // Keep V3.0 balance and failure conditions covered independently of the
 // invincible local edition. The default is exercised in frontier.test.mjs.
 const b=new Combat(base,v,(name,data)=>events.push({name,data}),{invincible:false})
 const run=(time,command={},fps=60)=>{
   for(let i=0;i<Math.round(time*fps)&&!b.finished;i++){
     if(b.phase==='invitation')b.acceptFinal()
     const u=typeof command==='function'?command(b,i):command
     b.update(1/fps,{...IDLE,...u})
   }
 }
 return {b,base,v,events,run,p:b.flight.p}
}
const moving=b=>({fire:true,alt:b.locked,strafe:b.danger>.37?1:0})
test('Combat does not mutate the original flight, race or goal and waits for the pilot',()=>{
 const base=new Flight()
 base.startRace(2)
 base.update(.437)
 const before=JSON.stringify([base.p,base.race,base.target,base.time])
 const {b,run}=mission({base})
 assert.notEqual(b.flight.p,base.p)
 assert.equal(b.flight.stats,base.stats)
 assert.equal(b.flight.region,2)
 assert.equal(b.flight.target,null)
 run(40)
 assert.equal(b.time,0)
 assert.equal(b.shield,SHIELD)
 assert.equal(b.enemies.length,2)
 assert.equal(b.phase,'ready')
 run(4,{fire:true})
 assert.equal(b.phase,'active')
 assert.equal(JSON.stringify([base.p,base.race,base.target,base.time]),before)
})
test('The ready sight projects to dead centre in all four views and each sector',()=>{
 for(const k of [0,1,2,3,4])for(const index of [0,1,2,3])for(const aspect of [.46,1,16/9,2.22]){
   const {b,v,p,run}=mission({index,aspect,k})
   const camera=new T.PerspectiveCamera(51,aspect,.45,14500)
   const origin=new T.Vector3(Math.round(p.x/CELL)*CELL,0,Math.round(p.z/CELL)*CELL)
   const rig={camera,origin,config:{motion:true},target:new T.Vector3()}
   for(const zoom of [.69,1,1.89]){
     v.zoom=zoom;run(1/60)
     Stage.prototype.positionCamera.call(rig,p,v,0,1/60,true)
     camera.updateMatrixWorld()
     const e=b.target,mark=new T.Vector3(e.x,e.y,e.z).sub(origin).project(camera)
     assert.ok(Math.hypot(mark.x,mark.y)<1e-6&&mark.z<1)
     assert.ok(b.onTarget&&!b.locked&&!blocked(e))
     assert.ok(Math.abs(angle(p.yaw-bearing(p,e)))<1e-8)
     assert.ok(dist(mount(p,-1),mount(p,1))>7)
   }
 }
})
test('Heat, automatic cooldown and release before overheating govern the twin guns',()=>{
 const {b,run,events}=mission()
 run(.5,{fire:true})
 assert.ok(b.hits>=4&&b.fired>5&&b.heat>.07)
 const heat=b.heat
 run(.2)
 assert.ok(b.heat<heat)
 run(4.4,{fire:true})
 assert.ok(b.cool>0)
 assert.equal(events.filter(e=>e.name==='overheat').length,1)
 const shots=b.fired
 run(.5,{fire:true})
 assert.equal(b.fired,shots)
 run(1.7,{fire:true})
 assert.ok(!b.cool&&b.fired>shots)
})
test('A quick tap between physics frames is retained, missiles lock, home, expend and reload in pairs',()=>{
 const {b,run,events}=mission()
 b.update(.001,{...IDLE,fire:true,alt:true})
 assert.equal(b.fired,0)
 run(.06)
 assert.equal(b.fired,3)
 assert.equal(b.ammo,ROUNDS-1)
 assert.equal(b.shots.filter(s=>s.type==='rocket').length,2)
 assert.equal(events.filter(e=>e.name==='missile').length,1)
 run(.55)
 assert.ok(b.locked)
 run(.88)
 assert.equal(b.hits,3)
 assert.equal(b.target.hp,b.target.spec.hp-105)
 run(4)
 assert.equal(b.ammo,ROUNDS)
})
test('Manual pairs ignore a lost lock after target switching, and rear view suppresses all fire',()=>{
 const {b,p,v,run}=mission()
 run(.65,{launch:true})
 assert.ok(b.locked)
 const first=b.target
 b.cycle()
 assert.notEqual(b.target,first);assert.equal(b.lock,0)
 run(1.2)
 assert.ok(b.locked&&b.onTarget)
 b.tracking=false;p.yaw+=Math.PI
 run(.3,{alt:true,fire:true})
 assert.ok(!b.locked&&!b.onTarget)
 assert.equal(b.ammo,ROUNDS-1);assert.equal(b.hits,0)
 const rockets=b.shots.filter(s=>s.type==='rocket')
 assert.equal(rockets.length,2);assert.ok(rockets.every(s=>!s.enemy&&s.aimPoint))
 v.back=true;b.cycle()
 const shots=b.fired
 run(1,{fire:true,alt:true})
 assert.equal(b.ammo,ROUNDS-1);assert.equal(b.fired,shots)
})
test('Swept moving contacts and terrain exposure account for underpasses, carrier hulls and rock arches',()=>{
 const a={x:0,y:200,z:0},b={x:62,y:200,z:0},c={x:31,y:211,z:0},d={x:31,y:189,z:0}
 assert.ok(Math.abs(sweep(a,b,c,d,2)-(.5-2/Math.hypot(62,22)))<1e-9)
 assert.equal(sweep(a,b,c,c,2),Infinity)
 assert.equal(sweep(a,a,a,a,2),0)
 assert.ok(blocked({...a,y:DECK.height-2}))
 assert.ok(!blocked({...a,y:DECK.height-55}))
 assert.ok(!blocked({x:BAY.x,z:avenue,y:SEA+24}))
 assert.ok(blocked({x:BAY.x,z:avenue,y:SEA+46}))
 const tower=skyline[0]
 assert.ok(blocked({x:BAY.x+tower.x,z:tower.z,y:tower.y+tower.h*.57}))
 const arch=island(0,-3),cut=archSection(arch,0)
 const pos={x:arch.x,z:arch.z+cut.center}
 assert.ok(blocked({...pos,y:arch.y+cut.bottom+11}))
 assert.ok(!blocked({...pos,y:arch.y+cut.bottom-50}))
})
test('Shield absorbs hits, repairs after a pause, then armor damage is persistent',()=>{
 const {b,run}=mission()
 b.damage(20)
 assert.equal(b.shield,SHIELD-20);assert.equal(b.armor,ARMOR)
 for(const e of b.enemies)e.attack=100
 run(3.2,{launch:true})
 assert.equal(b.shield,SHIELD-20)
 run(2.3)
 assert.equal(b.shield,SHIELD)
 b.damage(64)
 assert.equal(b.shield,0);assert.equal(b.armor,96)
 run(10)
 assert.equal(b.shield,SHIELD);assert.equal(b.armor,96)
})
test('Stationary fire cannot tank the boss. Predictive salvos penalize a single held strafe',()=>{
 const idle=mission()
 idle.run(40,{launch:true})
 assert.equal(idle.b.phase,'lost');assert.equal(idle.b.kills,0)
 const still=mission()
 still.run(60,b=>({fire:true,alt:b.locked}))
 assert.equal(still.b.phase,'lost');assert.equal(still.b.wave,2);assert.equal(still.b.kills,5)
 const stats=still.b.flight.stats
 assert.deepEqual([stats.sorties,stats.victories,stats.downs,stats.combatBest],[1,0,5,0])
 still.b.finish(true);still.b.update(.1,IDLE)
 assert.equal(stats.sorties,1);assert.equal(stats.victories,0)
 const drift=mission()
 drift.run(60,b=>({fire:true,alt:b.locked,strafe:1}))
 assert.ok(drift.b.damageTaken>SHIELD)
})
test('Across frame rates and regions a timed dodge clears six enemies, triggers phase two and records one result',()=>{
 for(const [fps,k] of [[12,0],[24,1],[30,2],[60,3],[144,4]]){
   const {b,run,events,base}=mission({k})
   run(82,moving,fps)
   assert.equal(b.phase,'won','fps '+fps+', region '+k)
   assert.ok(b.time>40&&b.time<56&&b.score>4300&&b.accuracy>=68)
   assert.ok(b.kills===6&&b.enemies.length===0)
   assert.equal(events.filter(e=>e.name==='wave').length,2)
   assert.equal(events.filter(e=>e.name==='rage').length,1)
   assert.equal(events.filter(e=>e.name==='destroy').length,6)
   assert.equal(events.filter(e=>e.name==='victory').length,1)
   const s=base.stats
   assert.deepEqual([s.sorties,s.victories,s.downs,s.combatBest],[1,1,6,b.score])
   b.update(.25,{...IDLE,fire:true})
   assert.equal(b.score,s.combatBest)
 }
})
test('Fighter fly-bys break out of tight turns, allow repeated hits, then brake back to a stable hover',()=>{
 const {b,p,run}=mission()
 b.flight.transform()
 run(17,{fire:true,alt:true})
 assert.ok(p.jet>.99&&b.kills>=2&&b.hits>=24)
 run(3.1,{brake:true})
 assert.ok(!p.jetTarget&&p.jet===0&&p.speed===0)
 run(2)
 assert.ok(b.locked)
})
test('Simultaneous mouse buttons, quick taps, keyboard holds, touch strafing and focus loss leave no stuck firing',()=>{
 const {b,v}=mission(),listeners={}
 const on=(name,fn)=>(listeners[name]??=[]).push(fn)
 const dispatch=(name,args={})=>{for(const fn of listeners[name]||[])fn({type:name,...args})}
 const prev=[globalThis.window,globalThis.document]
 const canvas={id:'flight',closest(){},style:{}}
 globalThis.window={addEventListener:on}
 globalThis.document={addEventListener:on,getElementById:()=>canvas,querySelectorAll:()=>[],body:{classList:{toggle(){}}}}
 try{
   const a={ready:true,started:true,combat:b,flight:b.flight,config:{sens:100},view:v,hub:{},sound:{open(){}},startFlying(){},suspend(){},action(n){this.last=n},hud:{toast(){}}}
   const input=a.input=new Controls(a)
   const mouse={target:canvas,pointerType:'mouse',pointerId:7,button:0,buttons:1}
   const pull=()=>input.sample(1/60)
   dispatch('pointerdown',mouse);dispatch('mousedown',mouse)
   dispatch('mousedown',{...mouse,button:2,buttons:3})
   let u=pull()
   assert.ok(u.fire&&u.alt)
   dispatch('mouseup',{...mouse,button:2,buttons:1})
   u=pull();assert.ok(u.fire&&!u.alt)
   dispatch('pointerup',{...mouse,buttons:0})
   assert.ok(!pull().fire)
   dispatch('pointerdown',mouse);dispatch('pointerup',{...mouse,buttons:0})
   assert.ok(pull().fire&&!pull().fire)
   for(const code of ['KeyR','KeyF'])dispatch('keydown',{code,target:canvas,preventDefault(){}})
   input.x=-.76;input.y=-.23
   assert.equal(a.last,'land')
   u=pull();assert.ok(u.fire&&!u.alt&&u.strafe===-.76&&u.thrust===.23&&!u.turn)
   dispatch('blur');u=pull()
   assert.ok(!u.fire&&!u.alt&&!u.strafe)
 }finally{[globalThis.window,globalThis.document]=prev}
})
test('Three.js reuses enemy frames and bounded effects across full missions and resets the scene on exit',()=>{
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(51,16/9,.45,14500)
 const effects=new BattleFX(scene),origin=new T.Vector3()
 cam.position.set(0,622,0);cam.updateMatrixWorld()
 let meshes=0
 for(let run=0;run<2;run++){
   const {b}=mission()
   for(let i=0;i<3200&&!b.finished;i++){
     if(b.phase==='invitation')b.acceptFinal()
     b.update(1/60,{...IDLE,...moving(b)})
     if(i%10)continue
     effects.update(b,origin,cam,b.time,false)
     assert.ok(effects.sprites.n<2048&&effects.activeRockets<=6)
     const g=effects.sprites.geometry
     assert.ok(Number.isFinite(g.attributes.position.array[g.drawRange.count*2-1]??0))
   }
   assert.equal(b.phase,'won')
   if(!run)meshes=effects.root.children.length
   assert.equal(effects.root.children.length,meshes)
   assert.equal(effects.models.size,5)
   effects.update(null,origin,cam,0,false)
   assert.ok(!effects.root.visible)
 }
})
