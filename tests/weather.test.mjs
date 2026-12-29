import test from 'node:test'
import assert from 'node:assert/strict'
import {CYCLES,HOURS,Weather,clockText,sunlight,weatherAt} from '../src/weather.js'
import {BAY,SEA} from '../src/bay.js'
import {spawnAt,STEP} from '../src/world.js'
import {register} from 'node:module'
register('./mesh-loader.mjs',import.meta.url)
const {uni,setSky,airExtinction}=await import('../src/graphics.js')

const pilot={x:BAY.x,z:BAY.z,y:SEA+42}
const advance=(w,seconds,fps=30,region=3,thunder=null)=>{
 for(let i=0;i<Math.round(seconds*fps);i++)w.advance(1/fps,pilot,region,thunder)
}
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b)
test('Time uses elapsed seconds at every cycle length and is frame rate independent',()=>{
 for(const rate of [15,30,60,144]){
   for(const cycle of [1,2,3]){
     const w=new Weather()
     assert.equal(w.label,'09:15')
     assert.equal(CYCLES[w.cycle],480)
     w.cycle=cycle
     advance(w,CYCLES[cycle]*.25,rate)
     close(w.hour,15.25)
     assert.equal(w.label,'15:15')
     w.advance(CYCLES[cycle]*.75,pilot,0)
     close(w.hour,9.25)
   }
 }
 assert.equal(clockText(24),'00:00')
 assert.equal(clockText(-1/60),'23:59')
})
test('Presets cycle through sunset, stars, sunrise and day, crossing midnight on the short path',()=>{
 const w=new Weather()
 w.cycle=0
 for(const index of [2,3,0,1]){
    w.nextTime()
    advance(w,2.2)
    close(w.hour,HOURS[index])
    if(index===3)assert.equal(w.solar.night,1)
    if(index===1)assert.equal(w.solar.night,0)
 }
 w.setHour(23.5,true);w.setHour(.5)
 w.advance(.95,pilot,3)
 assert.equal(w.label,'00:00')
 w.advance(.95,pilot,3)
 close(w.hour,.5)
 const a=sunlight(0),b=sunlight(24)
 for(const k of Object.keys(a))close(a[k],b[k])
 w.setHour(10,true);w.nextTime();w.nextTime()
 advance(w,2)
 close(w.hour,HOURS[3])
})
test('Automatic weather reaches all six fronts, substitutes snow in cold air and respects manual overrides',()=>{
 const types=new Set()
 for(let i=0;i<900;i++)types.add(weatherAt(i,false))
 assert.deepEqual([...types].sort(),[1,2,3,4,5,6])
 assert.equal(weatherAt(101,true),6)
 assert.equal(weatherAt(101,false),3)
 const w=new Weather()
 w.cycle=0
 advance(w,111,20)
 assert.ok(w.rain>.7&&w.wetness>.6)
 const old=w.rain
 w.setWeather(6)
 close(w.rain,old)
 advance(w,1)
 assert.ok(w.rain<old&&w.snowfall>0&&w.snowfall<1)
 advance(w,2)
 assert.equal(w.rain,0)
 assert.equal(w.snowfall,1)
 const wet=w.wetness
 advance(w,90,15)
 assert.ok(w.wetness<wet*.01)
 assert.equal(w.code,6)
 assert.equal(w.hour,9.25)
 w.setWeather(0)
 assert.equal(w.code,weatherAt(w.elapsed,false))
})
test('Storms flash before the sound, stop above the cloud deck, and do not move the pilot',()=>{
 const snapshot={...pilot}
 const w=new Weather()
 w.setWeather(4,false,true)
 const times=[]
 let flashTime=-1
 for(let n=0;n<390;n++){
    w.advance(1/60,pilot,3,()=>times.push(w.elapsed))
    if(w.flash>.95&&flashTime<0)flashTime=w.elapsed
 }
 assert.ok(flashTime>0&&times.length===1)
 assert.ok(times[0]-flashTime>.75&&times[0]-flashTime<1.9)
 assert.deepEqual(pilot,snapshot)
 assert.equal(w.exposure,1)
 w.advance(.02,{...pilot,y:2200},3)
 setSky(BAY.x,BAY.z,-1,w)
 assert.equal(uni.squall.value,0)
 assert.equal(uni.precip.value,0)
 assert.equal(uni.coastal.value,1)
})
test('Manual weather selector, auto fallback and photographic overrides update the actual render uniforms',()=>{
 const w=new Weather()
 const modes=[]
 for(let n=0;n<7;n++){
   w.nextWeather();modes.push(w.mode)
   advance(w,2.4,20)
 }
 assert.deepEqual(modes,[3,4,5,6,1,2,0])
 w.setHour(22,true);w.setWeather(3,false,true)
 setSky(BAY.x,BAY.z,-1,w)
 assert.ok(uni.precip.value>.7&&uni.night.value===1)
 setSky(0,0,0,w)
 assert.equal(uni.night.value,0)
 assert.equal(uni.precip.value,0)
 assert.equal(uni.wetness.value,0)
 assert.equal(uni.coastal.value,0)
 setSky(BAY.x,BAY.z,-1,w)
 assert.equal(uni.night.value,1)
})
test('Atmosphere cruise starts automatically, holds both selections and resumes at the displayed time',()=>{
 const w=new Weather()
 assert.ok(w.cruising)
 assert.equal(w.forecast(),'32 秒后转多云')
 advance(w,33)
 assert.equal(w.code,2)
 w.setCycle(1)
 w.setHour(22+20/60,true)
 w.setCruise(false)
 assert.equal(w.label,'22:20')
 assert.ok(!w.cruising)
 advance(w,100)
 assert.equal(w.label,'22:20')
 assert.equal(w.code,2)
 assert.equal(w.forecast(),'已选定天气')
 w.setCruise(true)
 assert.equal(w.label,'22:20')
 assert.equal(w.cycle,1)
 assert.equal(w.mode,0)
 assert.equal(w.code,4)
 assert.ok(w.cruising)
 advance(w,10)
 assert.equal(w.label,'00:20')
})
test('Weather names and countdowns agree at exact switching seconds across display rates',()=>{
 for(const fps of [15,30,60,144]){
   const w=new Weather()
   advance(w,31,fps)
   assert.equal(w.forecast(),'1 秒后转多云')
   advance(w,1,fps)
   assert.equal(w.name,'多云')
   assert.equal(w.forecast(),'39 秒后转阵雨')
 }
})
test('Manual time or weather can be resumed together, with one continuous snow forecast in cold air',()=>{
 const w=new Weather()
 w.setCycle(3)
 w.setWeather(3)
 assert.ok(!w.cruising)
 w.setCycle(0)
 w.setHour(22+20/60,true)
 advance(w,101,20,1)
 w.setCruise(true,true)
 assert.ok(w.cruising)
 assert.equal(w.cycle,3)
 assert.equal(w.label,'22:20')
 assert.equal(w.code,6)
 assert.deepEqual(weatherAt(101,true,true),{code:2,seconds:42})
 assert.deepEqual(weatherAt(101,false,true),{code:4,seconds:12})
 assert.equal(w.forecast(true),'42 秒后转多云')
 assert.deepEqual(weatherAt(467.5,false,true),{code:1,seconds:1})
})
test('Frostline night starts at 21:57 under moving cloud, then changes to snow without altering a normal flight',()=>{
 const w=Weather.frostNight(),p=spawnAt(1)
 assert.equal(w.label,'21:57')
 assert.equal(w.name,'多云')
 assert.equal(w.forecast(true),'39 秒后转飘雪')
 assert.ok(w.cruising)
 setSky(p.x,p.z,-1,w)
 assert.equal(uni.snow.value,1)
 assert.equal(uni.night.value,1)
 assert.ok(uni.light.value.y>.68&&uni.light.value.z>uni.light.value.y)
 assert.ok(uni.puff.value.z-uni.shadow.value.z>.28)
 advance(w,42,30,1)
 assert.ok(w.cruising&&w.snowfall>0&&w.rain===0)
 assert.equal(w.label,'00:03')
 const normal=new Weather()
 assert.equal(normal.label,'09:15')
 assert.equal(normal.name,'晴朗')
})
test('Alpine cloud and snowfall preserve distant contrast, sea fog still obscures distant terrain',()=>{
 const p=spawnAt(1),w=Weather.frostNight()
 const transmission=(mode,distance)=>{
   w.setWeather(mode,true,true)
   setSky(p.x,p.z,-1,w)
   const depth=distance*uni.extinction.value
   return Math.exp(-depth*(.68+depth*.27))
 }
 const clear=transmission(1,3000),cloud=transmission(2,3000),snow=transmission(6,3000)
 assert.ok(clear>cloud&&cloud>.65&&snow<cloud&&snow>.48)
 assert.ok(transmission(5,3000)<.05&&transmission(5,500)>.64)
 close(airExtinction(0,0,.15,0,0),.0005)
 close(airExtinction(0,1,.15,.4,0),.000461)
})
test('Frostline transitions are smooth at sector boundaries and when fog lifts during cruise',()=>{
 const w=Weather.frostNight(),p=spawnAt(1)
 let k=0
 for(let i=0;i<=100;i++){
    setSky(0,p.z+STEP*i/100,-1,w)
    const density=uni.extinction.value
    assert.ok(density>=k&&(!i||density-k<.000015))
    k=density
 }
 w.setWeather(5,true,true);w.elapsed=262
 w.setWeather(0,true,true)
 for(let i=0;i<720;i++){
   w.advance(1/60,p,1)
   setSky(p.x,p.z,-1,w)
   assert.ok(!i||Math.abs(uni.extinction.value-k)<.000006)
   k=uni.extinction.value
 }
 assert.equal(w.name,'多云')
 close(k,airExtinction(1,0,.15,0,0))
})
test('Paused frames do not advance either clock or weather',()=>{
 const w=new Weather()
 w.setHour(23);w.nextWeather()
 const before=JSON.stringify(w)
 for(let i=0;i<40;i++)w.advance(0,pilot,1)
 assert.equal(JSON.stringify(w),before)
})
