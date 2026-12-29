import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import * as T from 'three'
import {Combat,SHIELD,ARMOR,ROUNDS,TYPES} from '../src/combat.js'
import {Flight,IDLE} from '../src/flight.js'
import {randomPatrol,SITES} from '../src/frontier.js'
import {Weather} from '../src/weather.js'
import {REALMS,realmAt,bestKey,defeated} from '../src/realms.js'
import {ENTRANCE} from '../src/realm-ai.js'
import {endDuel,bossAction,offerDuel} from '../src/duel.js'
import {dist} from '../src/math.js'
import {SEA} from '../src/bay.js'
register('./mesh-loader.mjs',import.meta.url)
const {realmModel}=await import('../src/realm-models.js')
const {Controls}=await import('../src/input.js')
const {BattleFX}=await import('../src/battle-fx.js')

function fight(options,base=new Flight()){
   const events=[],view={yaw:0,pitch:0,index:0,zoom:1,aspect:16/9}
   const b=new Combat(base,view,(name,data)=>events.push({name,data}),options)
   return {b,events}
}
function run(b,seconds,fn=()=>IDLE,fps=60){
   for(let i=0;i<Math.round(seconds*fps)&&!b.finished;i++)b.update(1/fps,{...IDLE,...fn(b,i)})
}
const hunt=b=>({fire:true,alt:b.locked,strafe:b.danger>.4?1:0})
const fire=b=>b.shots.filter(s=>s.type==='hostile')
const finite=p=>[p.x,p.y,p.z].every(Number.isFinite)

test('The five fixed sites use local ranks. Field and procedural encounters cannot spawn a boss',()=>{
   assert.equal(REALMS.length,5)
   for(const key of ['id','region','title','name','skill','enraged','tint','core','formation']){
      assert.equal(new Set(REALMS.map(r=>r[key])).size,5,key)
   }
   const ranks=new Set()
   for(const [i,site] of SITES.entries()){
      const {b,events}=fight({frontier:true,site}),r=REALMS[i]
      assert.equal(realmAt(site),r)
      assert.equal(b.duel,null)
      assert.equal(b.enemies.length,site.units.length)
      for(const e of b.enemies){
         ranks.add(e.spec.name)
         assert.equal(e.realm,r)
         assert.equal(e.spec.name,r.ranks[e.fixed?2:e.kind])
         assert.ok(!e.spec.boss&&!TYPES[e.kind].boss)
         assert.notEqual(e.spec,TYPES[e.kind])
      }
      b.field.leave(b,false)
      assert.equal(events.some(e=>e.name==='bossOffer'),false)
   }
   assert.ok(ranks.size>=10)
   const {b,events}=fight({frontier:true})
   let number=0
   for(let i=-5;i<=5;i++)for(let j=-6;j<=3;j++){
      const s=randomPatrol(i,j)
      if(!s)continue
      Object.assign(b.flight.p,{x:s.x,y:s.y,z:s.z+160})
      b.field.begin(b,s)
      assert.ok(b.enemies.every(e=>e.realm===realmAt(s)&&!e.spec.boss))
      b.field.leave(b,true)
      number++
   }
   assert.ok(number>=40)
   assert.equal(events.filter(e=>e.name==='bossOffer').length,0)
   assert.equal(b.flight.stats.sectors,0)
   assert.equal(b.flight.stats.bossMask,0)
})
test('One and only one local invitation follows a real clear, never a lost objective',()=>{
   for(const [i,site] of SITES.entries()){
      const {b,events}=fight({frontier:true,site})
      for(let j=0;j<60*60&&b.field.current;j++)b.update(1/60,{...IDLE,...hunt(b)})
      assert.equal(b.kills,site.units.length)
      assert.deepEqual(events.filter(e=>e.name==='bossOffer').map(e=>e.data),[REALMS[i]])
      assert.equal(b.enemies.length,0)
      assert.ok(b.field.cleared.has(site.id))
      b.field.leave(b,true)
      run(b,2)
      assert.equal(events.filter(e=>e.name==='bossOffer').length,1)
      assert.equal(b.duel,null)
      assert.ok(!b.enemies.some(e=>e.spec.boss))
      assert.equal(b.flight.stats.duelWins,0)
   }
   const {b,events}=fight({frontier:true,site:SITES[4]})
   b.start()
   run(b,48)
   assert.equal(b.phase,'lost')
   assert.equal(events.some(e=>e.name==='bossOffer'),false)
})

test('All five entrances are playable on an empty save. They finish smoothly or skip directly into combat',()=>{
   const trajectories=new Set()
   for(const r of REALMS){
      const {b,events}=fight({duel:r}),e=b.target
      assert.ok(!b.field&&!defeated(b.flight.stats,r))
      assert.equal(b.phase,'arrival')
      assert.equal(e.spec.name,r.name)
      assert.deepEqual(b.enemies,[e])
      assert.equal(e.hp,r.spec.hp)
      const begin={x:e.x,y:e.y,z:e.z}
      if(r.id==='sea')assert.ok(begin.y<SEA)
      run(b,1.3)
      trajectories.add([e.x-begin.x,e.y-begin.y,e.z-begin.z].map(Math.round).join(','))
      assert.ok(dist(begin,e)>10&&dist(e,e.end)>3)
      assert.ok(e.entry>.4&&e.entry<.6)
      assert.equal(b.time,0)
      assert.equal(b.shots.length,0)
      assert.equal(b.ammo,ROUNDS)
      b.start()
      assert.equal(b.active,true)
      assert.equal(dist(e,e.end),0)
      b.start()
      assert.equal(events.filter(e=>e.name==='engage').length,1)
      assert.equal(e.entry,1)
      const auto=fight({duel:r}).b
      run(auto,ENTRANCE+.2)
      assert.equal(auto.active,true)
      assert.ok(auto.time>0&&auto.time<.25)
      const tap=fight({duel:r}).b
      run(tap,.08,()=>({alt:true}))
      assert.equal(tap.active,true)
      assert.equal(tap.ammo,ROUNDS-1)
      assert.equal(tap.shots.filter(s=>s.type==='rocket'&&s.enemy===tap.target).length,2)
   }
   assert.equal(trajectories.size,5)
})

test('Each realm has an identifiable attack, live projectile physics and a telegraphed second phase',()=>{
   const patterns=new Set()
   for(const r of REALMS){
      const {b,events}=fight({duel:r}),e=b.target
      b.start()
      let charged=false,landing=false,seeking=false
      const bolts=new Set(),all=[]
      run(b,4.6,()=>{
         if(e.aim&&e.charge>.6)charged=true
         if(b.effects.some(f=>f.type==='landingZone'))landing=true
         for(const shot of fire(b)){
            assert.equal(shot.family,r.id)
            assert.ok(finite(shot)&&finite(shot.v))
            if(shot.seek>0)seeking=true
            if(!bolts.has(shot)){
               bolts.add(shot);all.push({...shot})
            }
         }
      })
      assert.equal(charged,true)
      assert.equal(landing,r.id==='lava')
      assert.equal(seeking,r.id==='sea')
      assert.equal(bolts.size,r.spec.salvo,r.id)
      assert.deepEqual(events.filter(x=>x.name==='bossSkill').map(x=>x.data),[r.id])
      patterns.add(all.slice(0,2).map(s=>[s.x-e.x,s.y-e.y,s.z-e.z].map(Math.round)).join(','))
      b.impact(e,{...e,damage:e.spec.hp*.52,type:'bolt'})
      run(b,14)
      assert.equal(e.rage,true)
      assert.equal(events.filter(x=>x.name==='rage').length,1)
      assert.equal(e.volleySize,r.spec.salvo+2)
      assert.ok(b.deflections>0,r.id)
      assert.deepEqual([b.shield,b.armor,b.damageTaken],[SHIELD,ARMOR,0])
   }
   assert.equal(patterns.size,5)
})

test('Clearing each duel records its own best at the fatal hit, separately from interception and field scores',()=>{
   const base=new Flight(),s=base.stats
   for(const r of REALMS){
      const {b,events}=fight({duel:r},base)
      for(let i=0;i<60*65&&!b.finisher;i++)b.update(1/60,{...IDLE,...hunt(b)})
      assert.ok(b.finisher,r.id)
      const at=b.clearTime,n=b.fired
      run(b,6,hunt)
      assert.equal(b.phase,'won',r.id)
      assert.equal(b.time,at)
      assert.equal(b.fired,n)
      assert.equal(s[bestKey(r)],at)
      assert.equal(b.kills,1)
      assert.equal(b.personalBest,true)
      assert.equal(s.duelWins,r.index+1)
      assert.ok(defeated(s,r))
      assert.equal(events.filter(e=>e.name==='victory').length,1)
      assert.equal(events.filter(e=>e.name==='bossOffer').length,0)
      b.finish(true)
      assert.equal(s.duelWins,r.index+1)
   }
   assert.equal(s.bossMask,31)
   assert.deepEqual([s.victories,s.sorties,s.battles,s.sectors,s.combatBest,s.downs,s.fieldScore],[0,0,0,0,0,0,0])
   for(const r of REALMS){
      const prev=s[bestKey(r)],b=fight({duel:r},base).b
      b.start();run(b,prev+2);run(b,65,hunt)
      assert.equal(b.phase,'won')
      assert.equal(b.personalBest,false)
      assert.equal(s[bestKey(r)],prev)
   }
   assert.equal(s.duelWins,10)
   assert.equal(s.bossMask,31)
})
test('The three-hit sword chain and heavy strikes can both reach every boss at low and high frame rates',()=>{
   for(const fps of [20,144])for(const r of REALMS)for(const action of ['light','heavy']){
      const {b}=fight({duel:r})
      b.systems.select(3)
      run(b,25,(_,i)=>({melee:i%Math.round(fps*(action==='light'?.26:.52))===0?[action]:null}),fps)
      assert.equal(b.phase,'won',[fps,r.id,action].join('/'))
      assert.ok(b.hits>=8)
      assert.deepEqual([b.shield,b.armor],[SHIELD,ARMOR])
   }
})

function withGame(play){
   const prev=[globalThis.window,globalThis.document]
   const ev={},on=(event,fn)=>(ev[event]??=[]).push(fn)
   const canvas={id:'flight',tagName:'CANVAS',style:{},closest(){}}
   const fire=(type,code,opts={})=>{for(const fn of ev[type]||[])fn({code,type,target:canvas,preventDefault(){},...opts})}
   const styles=new Set(['intercept','frontier'])
   const classes={add:(...keys)=>keys.forEach(k=>styles.add(k)),remove:(...keys)=>keys.forEach(k=>styles.delete(k)),toggle(k,on){if(on)this.add(k);else this.remove(k)}}
   globalThis.window={addEventListener:on,innerWidth:1250}
   globalThis.document={addEventListener:on,getElementById:()=>canvas,querySelectorAll:()=>[],body:{classList:classes}}
   try{
      const {b}=fight({frontier:true,site:SITES[1]})
      const a={
         ready:true,started:true,view:b.view,combat:b,flight:b.flight,weather:new Weather(),
         time:34,hidden:false,hint:0,saveAt:0,config:{camera:0,sens:100},stage:{camera:{aspect:16/9}},
         save(){},event(){},sound:{open(){},play(){}},hud:{toast(){}},
         panel:'',panels:{
            open(name){a.panel=name;a.input.clear()},
            close(){a.panel='';a.input.clear()}
         },
         action(name){bossAction(a,name)}
      }
      a.input=new Controls(a)
      play(a,fire,styles)
   }finally{[globalThis.window,globalThis.document]=prev}
}
test('A tap on B opens the roster, holding B still looks back and losing focus cancels the tap',()=>{
   withGame((a,send)=>{
      const down=code=>send('keydown',code),up=code=>send('keyup',code)
      down('KeyB')
      assert.equal(a.panel,'')
      a.input.lookAt-=460
      a.input.sample(1/60)
      assert.equal(a.view.back,true)
      up('KeyB');a.input.sample(1/60)
      assert.equal(a.view.back,false)
      assert.equal(a.panel,'')
      down('KeyB');a.input.clear();up('KeyB')
      assert.equal(a.panel,'')
      down('KeyB');up('KeyB')
      assert.equal(a.panel,'bosses')
      assert.equal(a.bossPick,REALMS[1])
      send('keydown','KeyB',{repeat:true})
      assert.equal(a.panel,'bosses')
      down('KeyB');up('KeyB')
      assert.equal(a.panel,'')
      down('KeyB');up('KeyB');down('Enter')
      assert.equal(a.combat.duel,REALMS[1])
      assert.equal(a.panel,'')
      down('Digit9')
      assert.equal(a.combat.field.current,SITES[1])
      assert.equal(a.beforeDuel,null)
   })
})
test('Number and arrow keys select all five bosses without firing a weapon or launching early',()=>{
   withGame((a,send)=>{
      const b=a.combat
      a.action('bosses')
      document.querySelector=selector=>{
         const slot=Number(selector.match(/"([0-4])"/)[1])
         return {click(){a.bossPick=REALMS[slot]}}
      }
      for(let n=1;n<=5;n++){
         send('keydown','Digit'+n)
         assert.equal(a.bossPick,REALMS[n-1])
         assert.equal(a.panel,'bosses')
         assert.equal(a.combat,b)
         assert.equal(b.systems.weapon,0)
      }
      send('keydown','ArrowDown');assert.equal(a.bossPick,REALMS[0])
      send('keydown','ArrowLeft');assert.equal(a.bossPick,REALMS[4])
      send('keydown','Enter')
      assert.equal(a.combat.duel,REALMS[4])
      assert.equal(a.panel,'')
   })
})
test('Auto-tracked cannon, laser and railgun fire all work against each solo target',()=>{
   for(const r of REALMS)for(let weapon=0;weapon<3;weapon++){
      const {b}=fight({duel:r})
      b.systems.select(weapon)
      run(b,58,(_,i)=>({fire:weapon!==2||i%110<77,alt:i%300===73}))
      assert.equal(b.phase,'won',r.id+'/'+weapon)
      assert.equal(b.kills,1)
      assert.ok(b.accuracy>50&&b.accuracy<=100)
      assert.deepEqual([b.shield,b.armor],[SHIELD,ARMOR])
   }
})
test('Every map shortcut and roster slot can launch before the first kill. Chained switches leave the suspended encounter intact',()=>{
   withGame((a,send,classes)=>{
      const {flight,view,combat,weather,time}=a
      combat.systems.select(3)
      run(combat,.31,()=>({launch:true}))
      const enemies=combat.enemies,p={...flight.p},clock=combat.time
      for(const r of REALMS){
         a.action('challenge'+r.index)
         assert.equal(a.combat.duel,r)
         assert.ok(classes.has('dueling')&&!classes.has('frontier'))
         assert.equal(a.beforeDuel.combat,combat)
         assert.equal(a.combat.systems.weapon,3)
         assert.equal(a.flight.stats,flight.stats)
         assert.notEqual(a.flight,flight)
         assert.notEqual(a.weather,weather)
         assert.ok(Math.abs(a.weather.hour-r.hour)<1e-5)
         assert.equal(a.weather.code,r.weather)
         a.weather.setHour(7,true)
         run(a.combat,3.5)
         const prev=a.combat
         a.action('restartCombat')
         assert.notEqual(a.combat,prev)
         assert.equal(a.combat.phase,'arrival')
         a.action('bosses')
         assert.equal(a.bossPick,r)
         a.action('back')
         assert.equal(a.panel,'')
      }
      a.action('leaveBattle')
      assert.equal(a.combat,combat)
      assert.equal(a.combat.time,clock)
      assert.equal(a.combat.enemies,enemies)
      assert.equal(a.flight,flight)
      assert.equal(a.view,view)
      assert.deepEqual(a.flight.p,p)
      assert.equal(a.time,time)
      assert.equal(a.weather,weather)
      assert.equal(a.weather.cruising,true)
      assert.equal(a.flight.stats.duelWins,0)
      assert.ok(classes.has('frontier')&&!classes.has('dueling'))
   })
})
test('An offer can be dismissed or accepted. A finished duel can reopen its results or return to the cleared sector',()=>{
   withGame(a=>{
      const b=a.combat
      b.emit=(name,data)=>{if(name==='bossOffer')offerDuel(a,data)}
      while(b.field.current&&b.time<52&&!b.finished)b.update(1/30,{...IDLE,...hunt(b)})
      assert.equal(a.panel,'bossOffer')
      assert.equal(a.bossPick,REALMS[1])
      a.action('declineBoss')
      assert.equal(a.panel,'')
      assert.equal(a.combat,b)
      assert.equal(b.field.current,null)
      offerDuel(a,REALMS[1]);a.action('acceptBoss')
      assert.equal(a.combat.duel,REALMS[1])
      run(a.combat,60,hunt)
      assert.equal(a.combat.phase,'won')
      a.panels.open('debrief');a.action('bosses');a.action('back')
      assert.equal(a.panel,'debrief')
      a.action('back')
      assert.equal(a.flight.stats.duelWins,1)
      assert.equal(a.combat,b)
      assert.ok(b.field.cleared.has(SITES[1].id))
      assert.equal(b.field.current,null)
   })
})
test('Interrupting a private challenge during its entrance also restores ordinary flight and HUD state',()=>{
   withGame((a,send,classes)=>{
      classes.clear()
      a.combat=null;a.flight=new Flight()
      const original=a.flight
      const flightTarget={name:'test destination',x:118,y:420,z:-900}
      original.target=flightTarget
      a.started=false
      a.action('bosses')
      a.bossPick=REALMS[4];a.action('acceptBoss')
      assert.equal(a.combat.phase,'arrival')
      endDuel(a)
      assert.equal(a.panel,'')
      assert.equal(a.combat,null)
      assert.equal(a.started,false)
      assert.equal(a.flight,original)
      assert.equal(a.flight.target,flightTarget)
      assert.ok(!classes.has('dueling')&&!classes.has('intercept')&&!classes.has('frontier'))
   })
})
test('The optional classic final round cannot start on a held trigger, an Escape or another menu key',()=>{
   for(const accept of [false,true])withGame(a=>{
      const {b}=fight({})
      a.combat=b;a.view=b.view;a.flight=b.flight
      a.leaveCombat=()=>{a.panel='';a.combat=null}
      b.emit=name=>{if(name==='finalWave')offerDuel(a,REALMS[3])}
      run(b,66,hunt)
      assert.equal(a.panel,'bossOffer')
      assert.equal(b.phase,'invitation')
      a.action('frontier')
      assert.equal(b.enemies.length,0)
      a.action(accept?'acceptBoss':'back')
      if(!accept){
         assert.equal(a.combat,null)
         assert.equal(b.enemies.length,0)
         return
      }
      assert.equal(b.wave,2)
      assert.equal(b.enemies.length,1)
      assert.equal(b.target.skin,REALMS[3])
      run(b,65,hunt)
      assert.equal(b.phase,'won')
      assert.equal(b.flight.stats.victories,1)
      assert.equal(b.flight.stats.duelWins,0)
   })
})

test('The five articulated boss models and their smaller units are distinct. Repeated effects reuse geometry and stay finite',()=>{
   const scene=new T.Scene(),cam=new T.PerspectiveCamera(51,16/9,.45,14500),fx=new BattleFX(scene)
   const spans=new Set(),o=new T.Vector3()
   for(const r of REALMS){
      const b=fight({duel:r}).b
      for(const rank of ['scout','guard','boss']){
         const rig=realmModel(r,rank),other=realmModel(r,rank,true)
         assert.equal(rig.parts[0].geo,other.parts[0].geo)
         assert.notEqual(rig.mat,other.mat)
         for(const part of rig.parts){
            assert.ok(part.geo.attributes.position.array.every(Number.isFinite))
            assert.ok(part.geo.index.array.every(i=>i<part.geo.attributes.position.count))
         }
         rig.pose(b.target,o,.2)
         const size=new T.Box3().setFromObject(rig.root,true).getSize(new T.Vector3())
         assert.ok(size.x>0&&size.y>0&&size.z>0&&finite(size))
         if(rank==='boss')spans.add(Math.round(size.x*10))
         rig.mat.dispose();other.mat.dispose()
      }
      const p=b.flight.p
      o.set(p.x,0,p.z)
      cam.position.set(0,p.y+16,50)
      cam.updateMatrixWorld()
      for(let i=0;i<570;i++){
         b.update(1/60,IDLE)
         if(i%9)continue
         fx.update(b,o,cam,i/60,false)
         assert.ok(fx.sprites.n<2048&&fx.debris.count<=96)
         assert.ok(fx.sprites.positions.subarray(0,fx.sprites.n*12).every(Number.isFinite))
      }
      b.impact(b.target,{...b.target,type:'bolt',damage:5000})
      fx.update(b,o,cam,10,false)
   }
   assert.equal(spans.size,5)
   assert.equal(fx.models.size,5)
   fx.update(null,o,cam,0,false)
   assert.equal(fx.root.visible,false)
})
