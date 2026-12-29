import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import * as T from 'three'
import {Combat,ROUNDS} from '../src/combat.js'
import {Flight,IDLE} from '../src/flight.js'
import {SITES,startMission} from '../src/frontier.js'
import {bladeDirection,CUTS,LENGTH} from '../src/blade.js'
import {dist,angle} from '../src/math.js'
register('./mesh-loader.mjs',import.meta.url)
const {Controls}=await import('../src/input.js')
const {BattleFX}=await import('../src/battle-fx.js')
const {Mecha}=await import('../src/mech.js')

function fight(site=0){
   const events=[],v={yaw:0,pitch:0,index:0,zoom:1,aspect:16/9}
   const b=new Combat(new Flight(),v,(name,data)=>events.push({name,data,time:b.time}),site===-1?{}:{frontier:true,site:SITES[site]})
   const p=b.flight.p,w=b.systems
   w.select(3)
   const tick=(input={},dt=1/60)=>b.update(dt,{...IDLE,...input})
   const run=(time,fps=60,u={})=>{
      for(let i=0;i<Math.round(time*fps);i++)tick(u,1/fps)
   }
   const moves=()=>events.filter(e=>e.name==='slash').map(e=>e.data)
   return {b,p,w,v,tick,run,events,moves}
}
test('An extracted HTML starts in sword standby, with all explicit routes still available',()=>{
   const file='file:///D:/同事试玩/云巡%20SKYTRACE.html',web='http://127.0.0.1:51769/'
   for(const [url,mode,weapon] of [[file,'ground-0',3],[web+'#ground','ground-0',3],[web+'#blade','ship',3],[web+'#boss','ship',3],[file+'#boss','ship',3],[file+'#frontier','ship',0],
      [web+'#frontier','ship',0],[file+'#combat','combat',0],[file+'#frost'],[web]]){
      const game={
         action(name){this.menu=name},
         enterCombat(){this.mode='combat';this.combat=new Combat(new Flight(),{index:0},()=>{})},
         enterFrontier(site){
           this.mode=site.id
           this.combat=new Combat(new Flight(),{index:0},()=>{},{frontier:true,site})
         }
      }
      startMission(game,new URL(url))
      assert.equal(game.mode,mode,url)
      assert.equal(game.menu,url.endsWith('#boss')?'bosses':undefined,url)
      assert.equal(game.combat?.systems.weapon,weapon,url)
      if(weapon!==3)continue
      const b=game.combat
      for(let i=0;i<45;i++)b.update(1/60,IDLE)
      assert.equal(b.phase,'ready');assert.ok(b.flight.p.blade)
      b.update(1/60,{...IDLE,melee:['light','light','light']})
      for(let i=0;i<75;i++)b.update(1/60,IDLE)
      assert.equal(b.kills,1);assert.equal(b.hits,3)
   }
})
test('Three clicks before a physics tick execute three different cuts, exactly once at every refresh rate',()=>{
   for(const fps of [12,30,60,144,240,500])for(const site of [-1,0,1]){
      const {b,p,tick,run,events,moves,w}=fight(site)
      const enemy=b.target
      assert.equal(b.phase,'ready')
      assert.equal(p.blade.move,0)
      tick({melee:['light','light','light']},0)
      run(1.4,fps)
      assert.deepEqual(moves(),[1,2,3])
      assert.deepEqual(events.filter(e=>e.name==='bladeHit').map(e=>e.data),[1,2,3])
      assert.equal(enemy.hp,Math.max(0,enemy.spec.hp-336))
      assert.equal(b.fired,3);assert.equal(b.hits,3)
      assert.equal(b.ammo,ROUNDS);assert.equal(w.blade.queue.length,0)
      assert.ok(!w.blade.swing)
      assert.equal(p.blade.move,0)
   }
})
test('Light into heavy cancels recovery, heavy breaks the chain, and a held button cannot repeat',()=>{
   const {b,tick,run,moves,events}=fight(1)
   b.tracking=false
   tick({melee:['light','heavy','light']})
   run(1.5)
   assert.deepEqual(moves(),[1,4,1])
   const t=events.filter(e=>e.name==='slash').map(e=>e.time)
   assert.ok(t[1]-t[0]<CUTS[1].duration&&t[2]-t[1]<CUTS[4].duration)
   assert.equal(b.ammo,ROUNDS)
   run(1)
   run(2,60,{fire:true})
   assert.deepEqual(moves(),[1,4,1,1])
   assert.equal(b.heat,0)
   run(.6)
   tick({melee:['light']})
   assert.equal(moves().at(-1),1)
})
test('A heavy swing deals one strong hit, even when another weapon is overheated',()=>{
   const {b,tick,run,moves}=fight(1)
   const enemy=b.target
   b.cool=1.7;b.heat=1
   tick({melee:['heavy']});run(.61)
   assert.deepEqual(moves(),[4])
   assert.equal(enemy.hp,enemy.spec.hp-CUTS[4].damage)
   assert.equal(b.fired,1);assert.equal(b.hits,1)
   assert.ok(CUTS[4].damage>CUTS[1].damage+CUTS[2].damage)
   tick({melee:['heavy']});run(.57)
   assert.equal(b.hits,2)
   assert.equal(b.ammo,ROUNDS)
})
test('Manual cuts have no auto-dash. Only nearby enemies in the visible swept volume are struck',()=>{
   const {b,p,v,tick,run}=fight(-1)
   Object.assign(p,{x:0,y:1800,z:0,yaw:0,pitch:0});v.aimPitch=0
   const place=(x,y,z)=>Object.assign(b.createEnemy(1,{x,y:1800+y,z},0),{stun:3})
   const front=place(0,0,-20),side=place(14,4,-12),far=place(0,0,-60)
   const back=place(0,0,13),above=place(0,34,-8),blocked=place(-4,0,-16)
   b.enemies=[front,side,far,back,above,blocked]
   b.select(far);b.sight=(_,to)=>to!==blocked
   const initial={...p}
   tick({melee:['light'],mouseLook:true,looked:true});run(.6)
   for(const enemy of [front,side])assert.equal(enemy.hp,enemy.spec.hp-CUTS[1].damage)
   for(const enemy of [far,back,above,blocked])assert.equal(enemy.hp,enemy.spec.hp)
   assert.equal(b.hits,2);assert.equal(b.fired,2)
   assert.ok(dist(initial,p)<.1&&Math.abs(angle(p.yaw-initial.yaw))<.001)
   assert.equal(b.tracking,false)
})
test('Closing on a target stops on terrain or manual takeover. A manual J remains an explicit approach',()=>{
   for(const wall of [false,true]){
      const {b,p,tick,run}=fight()
      const initial={...p}
      tick({melee:['light']})
      if(wall)b.blocked=()=>true
      else tick({mouseLook:true,looked:true})
      run(.7)
      assert.ok(dist(p,initial)<14)
      assert.equal(b.hits,0)
      if(!wall){
         tick({slash:true});run(.75)
         assert.ok(dist(initial,p)>70)
         assert.equal(b.tracking,false)
      }
   }
})
test('A queued cut survives unfolding a jet, switch and focus loss clear pending inputs',()=>{
   const {p,b,w,tick,run,moves}=fight()
   b.tracking=false
   Object.assign(p,{jet:1,jetTarget:true})
   tick({melee:['heavy','light']})
   assert.equal(p.jetTarget,false)
   assert.equal(w.blade.queue.length,2)
   run(2.3)
   assert.deepEqual(moves(),[4,1])
   tick({melee:['light','light']})
   w.select(1);run(.9)
   assert.equal(p.blade,null);assert.equal(w.blade.queue.length,0)
   assert.deepEqual(moves(),[4,1,1])
})

test('Mouse edges use the sword once per click, leave F available and restore right-click missiles on switch',()=>{
   const {b,w,v,tick,run,moves}=fight(1),saved=[globalThis.window,globalThis.document]
   const listeners={},on=(event,fn)=>(listeners[event]??=[]).push(fn)
   const send=(type,msg={})=>{for(const fn of listeners[type]||[])fn({type,preventDefault(){},...msg})}
   const canvas={id:'flight',tagName:'CANVAS',style:{},closest(){}}
   globalThis.window={addEventListener:on,innerWidth:1120}
   globalThis.document={addEventListener:on,getElementById:()=>canvas,querySelectorAll:()=>[],body:{classList:{toggle(){}}}}
   try{
      const app={ready:true,started:true,combat:b,view:v,flight:b.flight,config:{sens:100},sound:{open(){}},hud:{toast(){}},startFlying(){},suspend(){},action(n){this.actionName=n}}
      const input=app.input=new Controls(app)
      const press=button=>{
         const ev={target:canvas,pointerType:'mouse',pointerId:1,clientX:560,clientY:280,button,buttons:button===2?2:1}
         send('pointerdown',ev);send('mousedown',ev)
         return ()=>{ev.buttons=0;send('pointerup',ev);send('mouseup',ev)}
      }
      const sample=()=>input.sample(1/60)
      for(let i=0;i<3;i++)press(0)()
      send('mousemove',{clientX:561,clientY:282,buttons:0})
      const taps=sample()
      assert.deepEqual(taps.melee,['light','light','light'])
      assert.ok(!taps.fire&&!taps.alt&&!taps.mouseLook)
      tick(taps);run(1.5)
      assert.deepEqual(moves(),[1,2,3])
      assert.equal(b.hits,3)
      send('mousemove',{clientX:563,clientY:282,buttons:0})
      assert.ok(!sample().mouseLook)
      send('mousemove',{clientX:565,clientY:282,buttons:0})
      const turn=sample()
      assert.ok(turn.mouseLook)
      tick(turn)
      assert.ok(!b.tracking)
      send('mousemove',{clientX:566,clientY:282,buttons:0})
      assert.ok(sample().mouseLook)
      const release=press(2)
      const hit=sample()
      assert.deepEqual(hit.melee,['heavy'])
      assert.ok(!hit.fire&&!hit.alt)
      tick(hit)
      for(let i=0;i<60;i++)tick(sample())
      release()
      assert.deepEqual(moves(),[1,2,3,4])
      assert.equal(b.ammo,ROUNDS)
      send('keydown',{target:canvas,code:'KeyF'})
      assert.equal(app.actionName,'land');assert.ok(!sample().alt)
      send('keyup',{target:canvas,code:'KeyF'})
      for(let i=0;i<3;i++)press(0)()
      tick(sample());assert.equal(w.blade.queue.length,2)
      press(2)()
      send('blur')
      assert.equal(w.blade.queue.length,0);assert.equal(sample().melee,null)
      run(1.2)
      assert.deepEqual(moves(),[1,2,3,4,1])
      press(0)();input.releaseWeapons();w.select(0)
      assert.ok(!sample().fire)
      press(2)()
      const missile=sample()
      assert.ok(missile.alt&&!missile.melee&&!missile.fire)
   }finally{[globalThis.window,globalThis.document]=saved}
})
test('The edge stays in the right fist, follows the simulated sweep and reuses its geometry',()=>{
   const {b,p,v,w,tick,run}=fight(1)
   const scene=new T.Scene(),mech=new Mecha(scene,{frame:0,paint:6,finish:0,pennants:true})
   const cam=new T.PerspectiveCamera(51,16/9,.45,14500),origin=new T.Vector3()
   cam.position.set(0,p.y+5,45);cam.updateMatrixWorld()
   const fx=new BattleFX(scene),{mesh,trace}=fx.sword,buffer=trace.geometry.attributes.position
   const draw=()=>{
      mech.root.position.set(p.x,p.y,p.z)
      mech.root.rotation.set(p.pitch,-p.yaw,p.bank+p.roll,'YXZ')
      mech.pose(p,b.time)
      fx.update(b,origin,cam,b.time,false,mech)
   }
   const check=()=>{
      draw()
      assert.ok(mesh.visible)
      const hand=mech.sides.find(a=>a.s===1).elbow.localToWorld(new T.Vector3(-.13,-2.54,-.455))
      assert.ok(mesh.position.distanceTo(hand)<1e-6)
      const edge=new T.Vector3(0,LENGTH,0).applyQuaternion(mesh.quaternion)
      const pitch=p.blade.move?p.blade.pitch:v.aimPitch??p.pitch
      const expected=new T.Vector3().copy(bladeDirection(p.yaw,pitch,p.blade.angles))
      assert.ok(edge.distanceTo(expected.multiplyScalar(LENGTH))<1e-6)
      if(trace.visible){
         assert.equal(buffer,trace.geometry.attributes.position)
         assert.ok(buffer.array.every(Number.isFinite))
         const end=new T.Vector3().fromBufferAttribute(buffer,1)
         assert.ok(end.distanceTo(hand.add(edge))<.001)
      }
   }
   b.tracking=false
   check();assert.ok(!trace.visible)
   tick({melee:['light','light','light']})
   const shown=new Set()
   for(let i=0;i<115;i++){
      if(i===64)tick({melee:['heavy']})
      else tick()
      check()
      if(trace.visible)shown.add(p.blade.move)
   }
   assert.deepEqual([...shown],[1,2,3,4])
   run(.8);w.select(0);draw()
   assert.ok(!mesh.visible&&!trace.visible)
   fx.update(null,origin,cam,b.time,false,mech)
   assert.ok(!fx.root.visible)
})

test('Cockpit guard keeps the tip visible to the right of the sight while waiting or fighting',async()=>{
   const {Stage}=await import('../src/scene.js')
   const {b,p,v,tick,run}=fight()
   const scene=new T.Scene(),mech=new Mecha(scene,{frame:0,paint:6,finish:0,pennants:true})
   const camera=new T.PerspectiveCamera(51,16/9,.45,14500),fx=new BattleFX(scene)
   const stage={camera,config:{motion:true},origin:new T.Vector3(),target:new T.Vector3(),follow:0,tilt:0}
   const chase=p.blade.angles
   v.index=2
   for(const ratio of [16/9,4/3,1,9/16,21/9]){
      camera.aspect=v.aspect=ratio
      tick()
      Stage.prototype.positionCamera.call(stage,p,v,0,1/60,true)
      camera.updateMatrixWorld()
      mech.root.position.set(p.x,p.y,p.z)
      mech.root.rotation.set(p.pitch,-p.yaw,p.bank+p.roll,'YXZ')
      mech.pose(p,0)
      fx.update(b,stage.origin,camera,0,true,mech)
      const tip=fx.sword.mesh.localToWorld(new T.Vector3(0,LENGTH,0)).project(camera)
      assert.ok(fx.sword.mesh.visible&&tip.x>.21&&tip.x<.86&&Math.abs(tip.y)<.85&&tip.z<1)
   }
   assert.equal(b.phase,'ready')
   tick({melee:['heavy']});run(.91)
   assert.equal(b.hits,1)
   assert.notDeepEqual(p.blade.angles,chase)
   v.index=0;tick()
   assert.deepEqual(p.blade.angles,chase)
})
