import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import * as T from 'three'
import {Flight,FOOT,IDLE} from '../src/flight.js'
import {Combat,SHIELD,ARMOR,ROUNDS} from '../src/combat.js'
import {SECTORS,SITES,sectorOf,combatRoof} from '../src/frontier.js'
import {GROUND_SITES,chassisHeight} from '../src/ground.js'
import {plainHeight,groundAt,PLAINS,onPlain,nearestPad} from '../src/world.js'
import {REALMS} from '../src/realms.js'
import {WALK,SPRINT} from '../src/locomotion.js'
register('./mesh-loader.mjs',import.meta.url)
const {BattleFX}=await import('../src/battle-fx.js')

function game(site=GROUND_SITES[0],slot=3,options={frontier:true,site}){
   const events=[],view={yaw:0,pitch:0,index:0,zoom:1,aspect:16/9}
   const b=new Combat(new Flight(),view,(name,data)=>events.push([name,data]),options)
   const tick=(input={},fps=60)=>b.update(1/fps,{...IDLE,...input})
   const run=(seconds,fn=()=>({}),fps=60)=>{
      for(let i=0;i<Math.round(seconds*fps)&&!b.finished;i++)tick(fn(i,b),fps)
   }
   b.systems.select(slot)
   return {b,p:b.flight.p,tick,run,events}
}
const onGround=(p,c)=>{
   assert.ok(p.grounded,c.name)
   assert.equal(p.platform.plain,c.index)
   assert.ok(onPlain(c,p.x,p.z))
   assert.ok(Math.abs(p.y-groundAt(p.x,p.z)-FOOT)<1e-6)
}
test('Five walkable plains share their height field with feet, bursts, jumps, and takeoff at the rim',()=>{
   assert.equal(PLAINS.length,5)
   for(const c of PLAINS){
      const f=new Flight()
      f.deployPlain(c.index)
      const p=f.p,move=u=>f.update(1/60,{...IDLE,...u})
      onGround(p,c)
      for(let i=0;i<60;i++)move({thrust:1})
      assert.equal(p.speed,WALK)
      move({brake:true})
      assert.ok(p.jumping&&!p.grounded&&p.vertical>0)
      for(let i=0;i<117;i++)move({thrust:1})
      onGround(p,c)
      const z=p.z
      for(let i=0;i<282;i++){move({boost:true});onGround(p,c)}
      assert.equal(p.speed,SPRINT)
      assert.ok(z-p.z>400)
      for(let i=0;i<250&&p.grounded;i++)move({boost:true})
      assert.ok(!p.grounded&&f.edgeDash&&f.hop>0)
   }
})
test('Climb lifts off, immediate descent overrides the launch and F can cancel or land in place',()=>{
   for(const site of GROUND_SITES){
      const {p,b,run}=game(site)
      const {x,y,z}=p
      run(.44,()=>({climb:1}))
      assert.ok(!p.grounded&&p.y>y+21)
      const up=p.y
      run(.36,()=>({climb:-1}))
      assert.ok(p.y<up-5)
      b.toggleLanding();assert.equal(b.flight.auto?.type,'land')
      b.toggleLanding();assert.equal(b.flight.auto,null)
      b.toggleLanding();run(4)
      onGround(p,site.plain)
      assert.equal(p.x,x);assert.equal(p.z,z)
      assert.equal(b.fired,0);assert.equal(b.ammo,ROUNDS)
      assert.equal(b.flight.stats.landings,1)
      b.toggleLanding();assert.ok(!p.grounded&&b.flight.hop>0)
   }
})
test('Climb and a grounded E jump both survive a zero-duration input frame exactly once',()=>{
   for(const key of ['climb','brake']){
      const {p,b,run}=game()
      const y=p.y
      b.update(0,{...IDLE,[key]:1})
      run(.18)
      assert.ok(p.y>y+1)
      assert.equal(p.jumping,key==='brake')
      run(2)
      assert.equal(p.grounded,key==='brake')
   }
})
test('F works from standby, during a boss entrance and from combat without changing ordnance',()=>{
   for(const options of [{},...SITES.map(site=>({site,frontier:true})),...REALMS.map(duel=>({duel}))]){
      const {b,p,run}=game(null,0,options)
      b.toggleLanding()
      assert.ok(b.active&&b.flight.auto?.type==='land')
      run(24)
      assert.ok(p.grounded,options.site?.name||options.duel?.title)
      assert.equal(b.flight.stats.landings,1)
      assert.equal(b.ammo,ROUNDS)
      assert.equal(b.fired,0)
      b.toggleLanding()
      assert.ok(!p.grounded)
   }
})
test('A fighter passing Frost Fortress lands on an exposed pad even when the closest one is under its deck',()=>{
   const ice=SITES[1],under=nearestPad(ice,3)
   assert.equal(under.x,ice.x);assert.equal(under.z,ice.z)
   assert.ok(combatRoof(under.x,under.z)>under.y)
   assert.notEqual(nearestPad(ice,3,combatRoof),under)
   const {b,p,run}=game(ice,0)
   b.start();b.flight.transform()
   run(2.4,()=>({boost:true}),30)
   assert.equal(nearestPad(p,3),under)
   b.toggleLanding()
   const pad=b.flight.auto.goal
   assert.notEqual(pad,under)
   run(20)
   assert.ok(p.grounded)
   assert.equal(p.platform,pad)
   assert.equal(b.fired,0)
})
test('Combat climb and descend override opposing pitch even at fighter speed',()=>{
   for(const direction of [-1,1]){
      const f=new Flight(),p=f.p
      Object.assign(p,{y:1050,speed:215,throttle:215,pitch:-direction,jetTarget:true,jet:1})
      const y=p.y
      for(let i=0;i<30;i++)f.update(1/60,{...IDLE,climb:direction,aimPitch:-direction})
      assert.ok(direction*(p.y-y)>24)
   }
})
test('A lateral double tap skims the plain, then stops without persistent side speed',()=>{
   for(const fps of [15,60,144]){
      const {p,b,run}=game()
      const x=p.x
      run(.55,i=>({dodge:i?0:-1,mouseLook:true}),fps)
      assert.ok(x-p.x>42&&x-p.x<44)
      const after=p.x
      run(.5,i=>({dodge:i?0:1}),fps)
      assert.equal(p.x,after);assert.equal(p.sideSpeed,0)
      onGround(p,PLAINS[0])
      assert.equal(b.fired,0)
   }
})
test('Sprinting through an enemy pack and meeting a charging rhino keep the shield clear of enemy bodies',()=>{
   for(const site of GROUND_SITES){
      const {b,p,tick}=game(site)
      b.tracking=false
      for(let i=0;i<480;i++){
         if(i===24)b.enemies[0].stun=1.3
         tick({boost:i<130},60)
         if(i===80)assert.equal(p.speed,SPRINT)
         for(const e of b.enemies){
            assert.ok(Math.hypot(p.x-e.x,p.z-e.z)>e.spec.radius+5.99)
            assert.ok(onPlain(site.plain,e.x,e.z))
         }
      }
      assert.ok(b.deflections>0)
      assert.equal(b.shield,SHIELD);assert.equal(b.armor,ARMOR)
   }
})
test('The 70 additional air/ground and ground/ground routes all hand off at the selected site',()=>{
   let total=0
   for(const from of SECTORS)for(const dest of SECTORS){
      if(from===dest||!from.plain&&!dest.plain)continue
      const {b,tick,p}=game(from)
      b.start();b.field.route(b,dest)
      for(let i=0;i<2100&&b.field.current!==dest&&!b.finished;i++)tick({},15)
      assert.equal(b.field.current,dest,from.name+' -> '+dest.name)
      if(dest.plain)onGround(p,dest.plain)
      assert.equal(b.field.guide,null)
      assert.equal(b.flight.auto,null)
      total++
   }
   assert.equal(total,70)
})
test('Cancelling a plotted approach and revisiting a completed landing zone clear its route marker',()=>{
   const {p,b,tick}=game(SITES[0])
   b.start()
   const site=GROUND_SITES[0]
   b.field.route(b,site)
   b.toggleLanding();tick()
   assert.equal(b.flight.auto,null);assert.equal(b.field.guide,null)
   b.field.cleared.add(site.id)
   b.field.route(b,site)
   for(let i=0;i<1600&&!p.grounded;i++)tick({},15)
   tick()
   onGround(p,site.plain)
   assert.equal(b.field.current,null)
   assert.equal(b.field.guide,null)
})

test('Three ranged secondaries have independent hit volumes, ammunition costs and visible impact types',()=>{
   for(const fps of [15,60,144])for(let slot=0;slot<3;slot++){
      const {b,tick,run,events}=game(GROUND_SITES[0],slot)
      tick({alt:true},fps)
      if(slot===1){
         assert.ok(b.enemies.slice(0,4).every(e=>e.stun>0))
         assert.equal(b.enemies[4].stun,0)
      }
      run(.37,undefined,fps)
      const damage=b.enemies.map(e=>e.spec.hp-e.hp)
      if(slot===0)assert.deepEqual(damage,[98,0,0,0,0])
      if(slot===1)assert.deepEqual(damage,[90,71,57,43,0])
      if(slot===2)assert.ok(damage[0]>damage[1]&&damage[1]>damage[2]&&damage[2]>0&&!damage[3]&&!damage[4])
      assert.equal(b.ammo,ROUNDS-Number(slot===0))
      assert.equal(b.hits,[2,4,3][slot])
      assert.equal(events.filter(([n])=>n===['missile','chain','magnetic'][slot]).length,1)
   }
})
test('A broken line of sight stops lightning jumps and protects walkers from a magnetic blast',()=>{
   for(const slot of [1,2]){
      const {b,run}=game(GROUND_SITES[0],slot)
      b.sight=(_,e)=>e===b.target
      run(.6,i=>({alt:i===0}))
      assert.equal(b.hits,1)
      assert.ok(b.enemies.slice(1).every(e=>e.hp===e.spec.hp))
   }
})
test('Every weapon clears every land encounter on an empty save and offers the right boss once',()=>{
   for(const [index,site] of GROUND_SITES.entries())for(let slot=0;slot<4;slot++){
      const {b,run,events}=game(site,slot)
      assert.equal(b.enemies.length,5);assert.equal(sectorOf(site),index)
      assert.ok(b.enemies.every(e=>!e.spec.boss&&e.plain===site.plain&&e.realm===REALMS[index]))
      assert.equal(new Set(b.enemies.map(e=>e.spec.name)).size,2)
      run(40,i=>slot===3?{melee:i%17===0?['light']:null}:{fire:slot!==2||i%81<72,alt:true})
      assert.equal(b.field.count,1,site.name+' '+slot)
      assert.equal(b.kills,5);assert.equal(b.field.current,null)
      assert.equal(b.flight.stats.sectors,1)
      assert.deepEqual([...b.field.cleared],[site.id])
      assert.deepEqual(events.filter(([name])=>name==='bossOffer'),[['bossOffer',REALMS[index]]])
      assert.equal(b.armor,ARMOR);assert.equal(b.shield,SHIELD)
   }
})
test('Terrain followers keep four or six moving feet on their own surface while firing up at the pilot',()=>{
   const scene=new T.Scene(),cam=new T.PerspectiveCamera(51,16/9,.45,14500),fx=new BattleFX(scene)
   cam.position.set(0,441,60);cam.updateMatrixWorld()
   const opening=new Set()
   for(const site of GROUND_SITES){
      const {b,p,tick}=game(site)
      const c=site.plain,o=new T.Vector3(c.x,0,c.z)
      let saw=false
      for(let i=0;i<315;i++){
         tick({climb:i<37?1:0},30)
         if(i%9===0){
            fx.update(b,o,cam,b.time,false)
            for(const e of b.enemies){
               assert.ok(onPlain(c,e.x,e.z))
               assert.ok(Math.abs(e.y-plainHeight(c,e.x,e.z)-chassisHeight*e.spec.scale)<1e-6)
            }
            assert.ok(fx.sprites.n<2048&&fx.sprites.positions.subarray(0,fx.sprites.n*12).every(Number.isFinite))
            for(const m of fx.models.values())if(m.root.visible&&m.legs){
               for(const part of m.legs){
                  assert.ok([4,6].includes(part.count))
                  assert.ok(part.instanceMatrix.array.every(Number.isFinite))
               }
            }
         }
         if(i===30)opening.add(Math.round(b.enemies[0].z-c.z))
         if(b.shots.some(s=>s.family===REALMS[c.index].id))saw=true
      }
      assert.ok(saw&&p.y>c.y+90)
      assert.ok(b.enemies.every(e=>e.tread>0&&e.volleyCount>0))
      assert.equal(b.damageTaken,0)
   }
   assert.ok(opening.size>=4)
   assert.equal(fx.models.size,25)
   fx.update(null,new T.Vector3(),cam,0,false)
   assert.equal(fx.root.visible,false)
})
