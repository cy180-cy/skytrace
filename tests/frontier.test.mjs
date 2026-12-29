import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import * as T from 'three'
import {Flight,IDLE} from '../src/flight.js'
import {Combat,SHIELD,ARMOR,ROUNDS,RELOAD} from '../src/combat.js'
import {SITES,patrols,solidSite,collideSites,turretPosition} from '../src/frontier.js'
import {dist,angle,bearing} from '../src/math.js'
register('./mesh-loader.mjs',import.meta.url)
const {BattleFX}=await import('../src/battle-fx.js')
const {Controls}=await import('../src/input.js')

function game(index=0,f=new Flight(),cleared=new Set()){
 const events=[],v={yaw:0,pitch:0,index:0,zoom:1,aspect:16/9}
 const options=index===-1?{}:{frontier:true,site:SITES[index],cleared}
 const b=new Combat(f,v,(name,data)=>events.push({name,data}),options)
 const tick=(u={},fps=60)=>b.update(1/fps,{...IDLE,...u})
 const run=(time,u={},fps=60)=>{
    for(let i=0;i<Math.round(time*fps)&&!b.finished;i++)tick(typeof u==='function'?u(b,i):u,fps)
 }
 return {b,tick,run,events,p:b.flight.p,w:b.systems,v}
}
function pristine(b){
 assert.equal(b.shield,SHIELD)
 assert.equal(b.armor,ARMOR)
 assert.equal(b.hurt,0)
 assert.equal(b.damageTaken,0)
 assert.equal(b.recover,0)
}
const strafe=b=>({fire:true,alt:b.locked,strafe:b.danger>.4?1:0})

test('Local edition is invincible by default against arbitrary damage and real incoming fire in both modes',()=>{
 for(const i of [-1,0,1,2,3,4]){
    const {b,events,run}=game(i)
    assert.equal(b.invincible,true)
    b.damage(10**9)
    pristine(b)
    run(i===4?16:100,{launch:true},30)
    assert.ok(b.active)
    assert.ok(b.deflections>1)
    pristine(b)
    assert.ok(events.some(e=>e.name==='deflect'))
    assert.ok(!events.some(e=>e.name==='armorHit'||e.name==='defeat'))
    assert.ok(b.effects.length<28)
 }
})
test('An idle city can fall without any pilot damage, and the protected objective can also be saved',()=>{
 const {b,events,run}=game(4)
 run(45,{launch:true})
 assert.equal(b.phase,'lost')
 assert.equal(b.field.integrity,0)
 assert.equal(b.field.loss,'城市中枢失守')
 assert.equal(events.filter(e=>e.name==='defeat').length,1)
 pristine(b)
 const retry=game(4)
 retry.run(17,strafe)
 assert.equal(retry.b.field.count,1)
 assert.ok(retry.b.field.integrity>0&&retry.b.field.integrity<100)
 pristine(retry.b)
})
test('A stationary pilot clears all three classic waves in the invincible edition',()=>{
 const {b,events,run}=game(-1)
 run(55,{fire:true})
 assert.equal(b.phase,'invitation');assert.equal(b.kills,5)
 assert.equal(b.enemies.length,0)
 assert.equal(events.filter(e=>e.name==='finalWave').length,1)
 b.acceptFinal();b.acceptFinal()
 assert.equal(b.enemies.length,1)
 run(55,{fire:true})
 assert.equal(b.phase,'won');assert.equal(b.kills,6)
 assert.ok(b.deflections>10)
 assert.equal(events.filter(e=>e.name==='victory').length,1)
 pristine(b)
})
test('A quick sortie waits for real input and a roaming pilot keeps the original flight object',()=>{
 const {b,run,w}=game()
 w.select(2);run(95)
 assert.equal(b.phase,'ready');assert.equal(b.time,0)
 assert.equal(b.enemies.length,3);assert.equal(b.target.hp,260)
 const base=new Flight()
 Object.assign(base.p,{x:10335,y:861,z:-2030,yaw:1.54,jet:1,jetTarget:true})
 const prev=JSON.stringify(base.p)
 const free=game(-2,base)
 assert.equal(free.b.flight,base)
 assert.equal(free.b.phase,'active')
 assert.equal(JSON.stringify(base.p),prev)
})
test('Five scenarios resolve once across low and high refresh rates without interrupting free flight',()=>{
 for(const fps of [12,60,120])for(let i=0;i<SITES.length;i++){
   const {b,tick,events}=game(i)
   const p=b.flight.p,stats=b.flight.stats,field=b.field
   let slow=0
   for(let j=0;j<fps*54&&field.current;j++){
      tick(strafe(b),fps)
      if(b.finisher)slow++
   }
   assert.equal(field.count,1,'site '+i+' fps '+fps)
   assert.ok(field.cleared.has(SITES[i].id))
   assert.equal(events.filter(e=>e.name==='secured').length,1)
   assert.equal(stats.battles,1);assert.equal(stats.sectors,1)
   assert.equal(stats.fieldKills,SITES[i].units.length);assert.equal(stats.fieldScore,b.score)
   assert.equal(stats.sorties,0);assert.equal(b.flight.p,p)
   assert.equal(b.phase,'active');assert.equal(b.target,null)
   assert.equal(b.enemies.length,0)
   // A held trigger can already fire a new bolt while freely roaming.
   assert.ok(b.shots.every(s=>s.type==='bolt'&&s.age<=1/fps+.006))
   assert.equal(slow,0)
   assert.equal(events.filter(e=>e.name==='rage').length,0)
   assert.deepEqual(events.filter(e=>e.name==='bossOffer').map(e=>e.data.index),[i])
   pristine(b)
 }
})
test('Boost releases tracking immediately, without snapping behind the pilot or teleporting pursuers',()=>{
 for(let i=0;i<SITES.length;i++){
    const {b,p,tick}=game(i)
    const yaw=p.yaw
    b.flight.transform()
    for(let j=0;j<480&&b.field.current;j++){
       const prev=b.enemies.map(e=>({...e}))
       tick({boost:true})
       assert.ok(Math.abs(angle(yaw-p.yaw))<.00001)
       for(const [k,e] of b.enemies.entries())assert.ok(dist(e,prev[k])<5)
    }
    assert.ok(b.field.cooldowns.has(SITES[i].id))
    assert.ok(!b.field.current&&!b.enemies.length&&!b.shots.length)
    assert.equal(b.flight.stats.battles,0)
    assert.ok(p.jet>.99&&p.speed>340)
 }
})
test('All 20 inter-sector routes can disengage and reach the chosen fight under autopilot',()=>{
 for(const [i,from] of SITES.entries())for(const dest of SITES){
    if(from===dest)continue
    const {b,tick}=game(i)
    b.start();b.field.route(b,dest)
    for(let j=0;j<115*15&&b.field.current!==dest&&!b.finished;j++)tick({},15)
    assert.equal(b.field.current,dest,from.id+' -> '+dest.id)
    assert.equal(b.field.guide,null)
    assert.equal(b.flight.auto,null)
 }
})
test('Procedural patrols reproduce at far coordinates, respect clearance and wait for engagement',()=>{
 const base=new Flight()
 const origin={x:-420000,z:970000}
 const pool=patrols(origin)
 assert.ok(pool.length>0&&pool.length<=9)
 assert.deepEqual(pool,patrols(origin))
 const s=pool[0]
 Object.assign(base.p,{x:s.x,z:s.z+521,y:s.y,yaw:-.4})
 const {b,tick,events}=game(-2,base)
 tick()
 assert.equal(b.field.current.id,s.id)
 assert.ok(b.disengaged)
 assert.equal(events.filter(e=>e.name==='contact').length,1)
 assert.ok(Math.abs(angle(bearing(base.p,b.enemies[1])-base.p.yaw))>1.7)
 tick({fire:true})
 assert.equal(b.disengaged,false)
 b.field.leave(b,true);tick()
 assert.equal(b.field.current,null)
 assert.ok(b.field.cleared.has(s.id))
 assert.equal(b.flight.stats.sectors,0)
})
test('A guard physically blocks rounds and prevents flight through decks and beacon cores',()=>{
 for(const site of [SITES[0],SITES[1],SITES[2],SITES[4]]){
    const {b,p}=game(SITES.indexOf(site))
    const under={...site,y:site.y-10}
    assert.ok(solidSite(under))
    assert.ok(!b.sight({...site,y:site.y+63},{...site,y:site.y-53}))
    Object.assign(p,under)
    collideSites(b.flight)
    assert.ok(!solidSite(p))
    if(site.type!=='city')assert.ok(!solidSite(turretPosition(site)))
 }
})
test('Laser pulses, charged railgun, full-charge latch, manual release and penetration follow geometry',()=>{
 const {b,w,run}=game()
 w.select(1)
 run(.52,{fire:true})
 assert.ok(b.hits>5&&b.heat>.17&&w.laser)
 run(.12)
 assert.equal(w.laser,null)
 w.select(2)
 const hp=b.target.hp
 run(.46,{fire:true})
 assert.ok(w.charge>.35&&w.charge<.5);assert.equal(b.target.hp,hp)
 run(.02)
 assert.ok(b.target.hp<hp&&b.effects.some(f=>f.type==='rail'))
 const full=game()
 full.w.select(2)
 full.run(2.8,{fire:true})
 assert.equal(full.b.fired,1);assert.equal(full.b.kills,1)
 full.run(.04);full.run(1.3,{fire:true})
 assert.ok(full.b.fired>=2)
 const line=game(3),a=line.b.muzzle(1),e=line.b.target
 const e2=line.b.enemies[2]
 for(const axis of ['x','y','z'])e2[axis]=a[axis]+(e[axis]-a[axis])*1.5
 line.b.onTarget=true;line.w.raycast(true)
 assert.equal(e.hp,0);assert.equal(e2.hp,0);assert.equal(line.b.accuracy,100)
})
test('A cannon right click fires exactly one pair, reloads and gives flankers an evasion window',()=>{
 const {b,run,tick}=game(0)
 b.update(0,{...IDLE,alt:true})
 assert.equal(b.ammo,ROUNDS)
 tick()
 assert.equal(b.ammo,ROUNDS-1)
 const rockets=b.shots.filter(s=>s.type==='rocket')
 assert.equal(rockets.length,2)
 assert.ok(rockets.every(s=>s.enemy===b.target))
 tick({alt:true})
 assert.equal(b.ammo,ROUNDS-1)
 run(RELOAD+.1)
 assert.equal(b.ammo,ROUNDS)
 const ambush=game(3)
 let jink=false,blind=false
 for(let j=0;j<350;j++){
    ambush.tick({launch:true,alt:j===108||j===205})
    if(ambush.b.enemies.some(e=>e.evasion>0))jink=true
    if(ambush.b.shots.some(s=>s.blind>0))blind=true
 }
 assert.ok(jink&&blind)
})
test('Removed missile keys cannot start the encounter or queue a later shot on any weapon',()=>{
 for(let weapon=0;weapon<4;weapon++){
    const {b,w,tick,run}=game(0)
    w.select(weapon)
    tick({salvo:true,missile:true})
    assert.equal(b.phase,'ready')
    run(1,{launch:true,salvo:true,missile:true})
    assert.equal(b.ammo,ROUNDS)
    assert.equal(b.fired,0)
    assert.equal(b.shots.length,0)
 }
})
test('An empty sky uses the launch reticle in 3D and missiles continue past it',()=>{
 for(const pitch of [-1.1,0,1.1]){
    const f=new Flight()
    Object.assign(f.p,{x:0,y:1900,z:0,pitch,yaw:1.84})
    const {b,tick,run,p}=game(-2,f)
    assert.equal(b.target,null)
    tick({alt:true,mouseLook:true})
    const origin=b.aim(0),goal=b.aim(260)
    p.yaw+=Math.PI
    run(.9)
    assert.equal(b.shots.length,2)
    for(const shot of b.shots){
       assert.ok(dist(shot.aimPoint,goal)<1e-5)
       const axes=['x','y','z'],direction=k=>(goal[k]-origin[k])/260
       const travel=axes.reduce((d,k)=>d+(shot[k]-origin[k])*direction(k),0)
       assert.ok(travel>300)
       assert.ok(Math.hypot(...axes.map(k=>shot[k]-origin[k]-travel*direction(k)))<7)
    }
    run(2.5)
    assert.equal(b.shots.length,0)
 }
})
test('A zero-frame secondary press is dropped on a switch and the replacement has its own recharge',()=>{
 const {b,tick,w,events}=game()
 b.update(0,{...IDLE,alt:true})
 w.select(1)
 tick()
 assert.equal(b.fired,0)
 tick({alt:true})
 assert.ok(w.altWait[1]>0)
 tick({alt:true})
 assert.equal(events.filter(e=>e.name==='chain').length,1)
 w.select(2)
 tick({alt:true})
 assert.ok(w.altWait[2]>0)
 assert.equal(b.shots.filter(s=>s.type==='plasma').length,1)
 w.select(1);tick({alt:true})
 assert.equal(events.filter(e=>e.name==='chain').length,1)
 assert.equal(b.ammo,ROUNDS)
})
test('A right click on an empty rack never spends the next reload',()=>{
 const {b,run,tick}=game(0)
 for(let i=0;i<ROUNDS;i++){tick({alt:true});run(.84)}
 assert.equal(b.ammo,0)
 tick({alt:true})
 run(RELOAD-.84*ROUNDS+.1)
 assert.equal(b.ammo,1)
 assert.equal(b.fired,ROUNDS*2)
})
test('J closes the gap for one melee hit and is ready to chain without a cooldown',()=>{
 const {b,events,run,tick,p,w}=game(1)
 const e=b.target
 tick({slash:true},500);tick({},500);tick({},500)
 run(.7)
 assert.equal(e.hp,e.spec.hp-82)
 assert.ok(dist(p,e)<35)
 tick({slash:true})
 assert.deepEqual(events.filter(e=>e.name==='slash').map(e=>e.data),[1,2])
 assert.equal(w.blade.swing.move,2)
 const far=game(2)
 for(const e of far.b.enemies)e.z-=400
 far.run(1,{slash:true})
 assert.equal(far.b.hits,0)
 const behind=game(0)
 Object.assign(behind.p,{x:161,y:508,z:-565,yaw:0})
 Object.assign(behind.b.target,{x:161,y:508,z:-712})
 behind.tick({slash:true})
 assert.equal(behind.w.blade.swing.target,null)
})
test('Lateral boost covers the same distance at different frame rates and cannot be spammed',()=>{
 for(const fps of [15,30,60,90,144])for(const side of [-1,1]){
   const {b,p,tick,run,events}=game()
   const start={...p}
   run(.5,()=>({dodge:side}),fps)
   assert.ok(Math.abs(dist(start,p)-42.98)<.2)
   assert.equal(events.filter(e=>e.name==='evade').length,1)
   assert.ok(b.systems.dashWait>0)
   run(.73)
   tick({dodge:-side})
   assert.equal(events.filter(e=>e.name==='evade').length,2)
 }
})
test('Double taps, single taps, weapon shortcuts and focus loss are independent',()=>{
 const {b,v}=game(),events={},actions=[]
 const on=(name,cb)=>(events[name]??=[]).push(cb)
 const old=[globalThis.window,globalThis.document]
 const canvas={style:{},classList:{toggle(){}},addEventListener:on}
 globalThis.window={addEventListener:on}
 globalThis.document={addEventListener:on,getElementById:()=>canvas,querySelectorAll:()=>[],body:canvas}
 try{
    const app={view:v,combat:b,flight:b.flight,ready:true,started:true,panel:'',config:{sens:100},sound:{open(){}},action:n=>actions.push(n)}
    const keys=new Controls(app)
    const hit=code=>{
       for(const cb of events.keydown)cb({code,target:canvas,preventDefault(){}})
       for(const cb of events.keyup)cb({code})
    }
    hit('KeyA');assert.equal(keys.sample(.016).dodge,0)
    hit('KeyA');assert.equal(keys.sample(.016).dodge,-1)
    assert.equal(keys.sample(.016).dodge,0)
    hit('KeyD');hit('KeyD');keys.clear(false)
    assert.equal(keys.sample(.016).dodge,0)
    for(const key of ['Digit1','Digit2','Digit3','Digit4','KeyN','KeyJ','KeyL','Digit9'])hit(key)
    assert.deepEqual(actions,['weapon0','weapon1','weapon2','weapon3','blade','tactics','frontier'])
    const set=code=>{for(const cb of events.keydown)cb({code,target:canvas,preventDefault(){}})}
    const up=code=>{for(const cb of events.keyup)cb({code})}
    for(const inCombat of [true,false]){
       app.combat=inCombat?b:null
       const n=actions.length
       hit('KeyN')
       assert.equal(actions.length,n)
       set('Space');assert.equal(keys.sample(.016).climb,1)
       assert.equal(keys.sample(.016).brake,false)
       up('Space');assert.equal(keys.sample(.016).climb,0)
       hit('Space');assert.equal(keys.sample(.016).climb,1)
       assert.equal(keys.sample(.016).climb,0)
       set('KeyQ');assert.equal(keys.sample(.016).climb,-1);up('KeyQ')
       set('KeyE')
       const u=keys.sample(.016);assert.ok(u.brake);assert.equal(u.climb,0)
       up('KeyE');hit('KeyF')
       assert.deepEqual(actions.slice(n),['land'])
       assert.ok(!keys.sample(.016).alt)
    }
 }finally{[globalThis.window,globalThis.document]=old}
})
test('Site meshes, projectiles, blades and debris reuse bounded buffers and stream out on exit',()=>{
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(51,16/9,.45,14500),fx=new BattleFX(scene)
 cam.position.set(0,625,50);cam.updateMatrixWorld()
 const o=new T.Vector3()
 let size
 for(let pass=0;pass<2;pass++){
    for(let i=0;i<5;i++){
       const {b,tick}=game(i)
       for(let j=0;j<2400&&b.field.current;j++){
          tick(j===0?{slash:true}:strafe(b))
          if(j%9)continue
          fx.update(b,o,cam,b.time,false)
          assert.ok(fx.sprites.n<2048&&fx.debris.count<=96&&fx.activeRockets<=6)
          assert.ok(fx.sprites.positions.subarray(0,fx.sprites.n*12).every(Number.isFinite))
       }
    }
    if(!pass)size=fx.root.children.length
    assert.equal(size,fx.root.children.length)
    assert.equal(fx.sites.models.size,4)
 }
 fx.update(null,o,cam,0,false)
 assert.equal(fx.root.visible,false)
})
