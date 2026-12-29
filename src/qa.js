import {Flight,IDLE} from './flight.js'
import {Showcase,duration,demoCue} from './demo.js'
import {spawnAt,REGIONS} from './world.js'
import {BAY,bayPads,inBay} from './bay.js'
import {Weather} from './weather.js'
import {deployAt,SPRINT} from './locomotion.js'
import {uni} from './graphics.js'
import {$} from './hud.js'
async function send(name,data){
 const res=await fetch('/capture/'+name,{method:'POST',body:data})
 if(!res.ok)throw new Error('capture '+res.status)
}
const raf=()=>new Promise(requestAnimationFrame)
export async function qa(a,q){
 const stage=a.stage,canvas=$('flight')
 $('loading').hidden=true
 a.ready=true;a.force=true
 if(q.has('touch')){a.touch=true;document.body.classList.add('touch')}
 let count=0
 const save=async name=>{
   const p=await new Promise(r=>canvas.toBlob(r,'image/png'))
   await send(name+'.png',p);count++
 }
 Object.assign(a.config,{quality:Number(q.get('level')||3),frame:0,paint:6,finish:0,camera:0,motion:true,bloom:true,sound:false,pennants:true})
 if(q.has('frame'))a.config.frame=Number(q.get('frame'))
 if(q.has('paint'))a.config.paint=Number(q.get('paint'))
 stage.mech.configure(a.config);stage.resize()
 if(['frontier','combat'].includes(q.get('qa'))){
   const world=q.get('qa')==='frontier'
   const which=q.get('shot')||'ready'
   if(q.has('bay'))a.flight.deployBay()
   else if(q.has('snow')){a.flight.deploy(1);a.weather=Weather.frostNight()}
   if(q.has('cabin'))a.config.camera=2
   if(world){
      const {SECTORS}=await import('./frontier.js')
      a.enterFrontier(SECTORS[Number(q.get('site')||0)])
   }else a.enterCombat()
   if(q.has('duel')){
      const {REALMS}=await import('./realms.js')
      const {startDuel}=await import('./duel.js')
      startDuel(a,REALMS[Number(q.get('duel'))])
   }
   const b=a.combat,v=a.view
   if(q.has('jet'))b.flight.transform()
   b.systems.select(Number(q.get('weapon')||0))
   const bladeShot=['slash','heavy','combo','return'].includes(which)
   if(bladeShot){
      b.systems.select(3)
      if(q.has('manual'))b.tracking=false
   }
   const mix=q.has('audio')?new OfflineAudioContext(1,48000*52,48000):null
   if(mix){
      a.config.sound=true;a.config.volume=100
      a.sound.open(mix)
      if(!a.sound.context)throw Error('Offline sound initialization failed')
   }
   const scripted=which!=='ready'
   const watch=['lost','warning','arrival','show','skill','volley'].includes(which)
   const reached=()=>which==='arrival'?b.arrival>=Number(q.get('phase')||.58):
      which==='show'?b.time>.37:which==='skill'?b.target?.charge>.79:
      which==='volley'?b.time>3.13:
      which==='fire'?b.time>.776:which==='warning'?b.danger>.69:
      which==='charge'?b.systems.charge>.65:
      bladeShot?b.flight.p.blade?.move===({slash:1,return:2,combo:3,heavy:4})[which]&&b.flight.p.blade.phase>Number(q.get('phase')||.52):
      which==='finisher'?b.finisher?.age>.16:
      which==='rail'?b.effects.some(fx=>fx.type==='rail'&&fx.age>.066):
      which==='blast'?b.effects.some(fx=>fx.type==='blast'&&fx.age>.19):
      which==='wave'?b.wave===1&&b.waveTime>.91:
      which==='boss'?b.wave===2&&b.waveTime>.53:
      which==='rage'?b.target?.rage&&b.effects.some(fx=>fx.type==='surge'&&fx.age>.19):
      which==='flight'?b.time>1.47:b.finished||b.field&&!b.field.current
   for(let i=0;scripted&&i<60*150&&!reached()&&!b.finished;i++){
      if(mix){
        a.sound.offlineTime=i/60
        a.sound.update(b.flight.p,false,false,v.index===2,a.weather)
      }
      if(b.phase==='invitation'){
         if(which==='offer')break
         a.action('acceptBoss')
      }
      const melee=bladeShot&&i===0?(which==='heavy'?['heavy']:['light','light','light']):null
      b.update(1/60,{...IDLE,launch:which!=='arrival',melee,fire:!watch&&!bladeShot,alt:which==='fire'?i===20:!watch&&!bladeShot&&!['charge','rail'].includes(which),strafe:b.danger>.37&&!watch?1:0})
      a.weather.advance(1/60,b.flight.p,b.flight.region,()=>{})
   }
   const t=1.76+b.time+(b.arrival||0)*2.65
   v.weather=a.weather
   stage.update(b.flight.p,t,.016,v,true,b)
   stage.gates.update(b.flight,t,stage.origin,true)
   stage.render(b.flight.p,v)
   if(a.shaderError)throw new Error(a.shaderError)
   if(q.has('save')){
     const prefix=q.get('set')||'intercept'
     await save(prefix+'-'+which)
     await send(prefix+'-'+which+'.json',JSON.stringify({phase:b.phase,time:b.time,kills:b.kills,hits:b.hits,score:b.score,triangles:stage.pipe.renderer.info.render.triangles,draws:stage.pipe.renderer.info.render.calls}))
   }
   a.hud.update(stage,b.flight,performance.now())
   document.title='拦截检查 · '+which+' · '+b.phase+' · '+b.kills+' · '+b.time.toFixed(2)
   if(mix){
      const pcm=(await mix.startRendering()).getChannelData(0)
      const n=Math.min(pcm.length,Math.ceil((b.time+1)*48000))
      let peak=0,sum=0,clips=0
      for(let i=0;i<n;i++){
         const x=pcm[i]
         peak=Math.max(peak,Math.abs(x));sum+=x*x
         if(Math.abs(x)>=1)clips++
      }
      if(!(peak>.01&&peak<1))throw Error('combat audio level '+peak)
      document.title+=' · 峰值 '+peak.toFixed(3)+' · 削波 '+clips
      await send('combat-audio.json',JSON.stringify({peak,clips,rms:Math.sqrt(sum/n),n,seconds:b.time}))
   }
   return
 }
 if(q.has('wide')){
   stage.camera.aspect=16/9;stage.camera.updateProjectionMatrix()
   stage.pipe.resize(a.config.quality,2560,1440)
 }
 const frost=q.get('qa')==='frost'
 if(frost||['compare','awakening','bay'].includes(q.get('qa'))){
   const w=Number(q.get('width')||1920),h=frost&&q.has('square')?w:Math.round(w*9/16)
   stage.camera.aspect=w/h
   stage.camera.updateProjectionMatrix()
   stage.pipe.resize(a.config.quality,w,h)
   const pre=q.get('set')||'compare'
   async function shot(n,v,setup){
      if(q.has('only')&&!q.get('only').split(',').includes(n))return
      const f=new Flight();f.warp(0)
      if(setup)setup(f)
      const t=f.time+2
      v.goal=f.goal
      stage.update(f.p,t,.016,v,frost||q.get('qa')==='bay'||!f.p.speed)
      stage.gates.update(f,t,stage.origin,true)
      stage.render(f.p,v)
      if(a.shaderError)throw new Error(a.shaderError)
      await save(pre+'-'+n)
      await raf()
   }
   const fly=(sec,boost)=>f=>{
     for(let i=0;i<sec*60;i++){
       f.update(1/60,{...IDLE,thrust:1,boost})
       if(sec*60-i<=50)stage.update(f.p,2+i/60,1/60,{},sec*60-i===50)
     }
   }
   const parked=f=>{
     f.warp(1);f.land()
     for(let i=0;i<600&&f.auto;i++)f.update(.05)
     for(let i=0;i<60;i++)f.update(.05)
   }
   if(frost){
     // Reproducible flight headings across the same ridgeline. Include a
     // square cockpit window and fixed night weather for visibility checks.
     const night=21+57/60
     const look=(n,hour,mode,x,y,z,yaw=36,pitch=.22,view={},sector=1,elapsed=0)=>{
       const weather=new Weather()
       weather.setCycle(elapsed?2:0)
       weather.setHour(hour-elapsed/20,true);weather.setWeather(mode,sector===1,true)
       return shot(n,{weather,...view},f=>{
         if(y===null)f.deploy(sector)
         else{
           f.warp(sector)
           const site=spawnAt(sector)
           Object.assign(f.p,{x:site.x+x,z:site.z+z,y,speed:244,jetTarget:true,jet:1,yaw:yaw*Math.PI/180,pitch})
         }
         if(elapsed)for(let i=0;i<elapsed*4;i++)weather.advance(.25,f.p,sector)
         else weather.advance(2,f.p,sector)
         f.time=252
       })
     }
     await look('01',night,2,0,510,-430)
     await look('02',night,2,0,null,0)
     await look('03',night,2,-576,673,-888,-14,.09)
     await look('04',11,2,0,510,-430)
     await look('05',night,6,0,510,-430)
     await look('06',night,5,0,510,-430)
     await look('07',11,1,-576,673,-888,-14,.09)
     await look('08',night,1,-760,495,-770,13,.33,{clean:true})
     await look('09',night,2,0,466,-240,36,.22,{},0)
     await look('10',night,2,0,466,-240,36,.22,{},2)
     await look('11',night,2,0,466,-240,36,.22,{},3)
     await look('12',17.6,2,-230,751,-540,19,.05)
     await look('13',night,2,0,510,-430,36,.22,{clean:true})
     await look('14',night,2,0,540,-1720,36,.28)
     await look('15',night,2,751,320,-412,36,.34)
     await look('16',night,2,145,678,1130,36,.19)
     await look('17',night,2,-926,510,442,36,.245)
     await look('18',night,2,970,492,867,36,.29)
     await look('19',night,2,-1440,462,-1345,36,.255)
     await look('20',night,2,-1724,426,-1160,36,.27)
     await look('21',night,2,971,671,-1334,36,.3)
     await look('22',night,2,1040,413,1504,36,.27)
     await look('23',night,2,-317,565,1296,36,.295)
     await look('24',night,2,501,414,761,36,.3)
     await look('25',night,2,-576,673,-888,-14,.09,{index:2})
     await look('26',night,2,0,540,-1720,36,.28,{clean:true})
     await look('27',night,2,-463,487,-1495,-87,.34,{clean:true})
     await look('28',night,2,0,1350,-288,37,-.53)
     await look('29',10.5,1,0,null,0)
     await look('30',6.44,6,-510,453,-260,14,.245)
     // The automatic fog-to-cloud transition starts at 263 seconds. An
     // already cloudy HUD can still have a thick bank crossing the horizon.
     for(const [i,t] of [262,264,268,273,275].entries()){
       await look(String(31+i),night,0,971,671,-1334,36,.3,{},1,t)
     }
     await look('36',night,2,320,213,-976,42,.41)
     await look('37',night,2,-110,444,-950,-65,.31,{clean:true})
     await look('38',night,2,-1780,612,1520,36,.26)
   }else if(q.get('qa')==='bay'){
     const test=(n,hour,mode,x,y,z,opts={},setup=null)=>{
       const weather=new Weather()
       weather.setWeather(mode,false,true)
       weather.setHour(hour,true);weather.cycle=0
       const v={weather,...opts}
       return shot(n,v,f=>{
         f.deployBay()
         if(y!==null){
           f.takeoff()
           Object.assign(f.p,{x:BAY.x+x,z:BAY.z+z,y,stand:0,ignition:0,vertical:0,ground:-80})
         }
         if(setup)setup(f)
         for(let i=0;i<(mode===4?235:127);i++)weather.advance(.016,f.p,3)
         f.time=8.5
       })
     }
     await test('01',9.25,1,0,null,0)
     await test('02',10.4,1,0,105,982)
     await test('03',17.62,1,0,54,919)
     await test('04',22.5,1,0,43,1061)
     await test('05',11,3,0,83,852)
     await test('06',20,4,0,-46,696,{yaw:-.16,pitch:.17})
     await test('07',6.3,5,-90,-27,469)
     await test('08',16,6,0,35,1122)
     await test('09',17.32,2,-91,395,1070,{yaw:.36,pitch:-.24})
     await test('10',18.46,1,14,73,505,{index:2})
     await test('11',14,1,0,null,0,{yaw:-1.91},f=>deployAt(f.p,3,bayPads[5]))
     await test('12',8,1,0,-61,193,{pitch:.04})
     await test('13',2,3,0,null,0,{yaw:1.5,dist:22,photo:true,pitch:-.13},f=>deployAt(f.p,3,bayPads[3]))
     await test('14',17.58,1,0,59,592,{yaw:-.14,pitch:.26},f=>{f.p.speed=320;f.p.jetTarget=true;f.p.jet=1})
     await test('15',11,1,0,null,0,{},f=>{f.deploy();f.update(.5,{...IDLE,strafe:1,boost:true})})
     await test('16',2.7,1,0,null,0,{},f=>f.deploy())
   }else if(q.get('qa')==='awakening'){
     const step=(f,d,input={})=>{
       for(let i=0;i<Math.round(d*60);i++){
         f.update(1/60,{...IDLE,...input})
         if(Math.round(d*60)-i<=36)stage.update(f.p,f.time+2,1/60,{},Math.round(d*60)-i===36)
       }
     }
     const ground=(d=0,input={},k=0)=>f=>{f.deploy(k);step(f,d,input)}
     const morph=(d=2,boost=false,k=0)=>f=>{f.warp(k);f.transform();step(f,d,{boost})}
     const orbit=(yaw,pitch,dist=27,style=-1)=>({yaw,pitch,dist,photo:true,style})
     await shot('01',{},ground())
     await shot('02',orbit(.851,-.12,23),ground(1.3,{thrust:1,boost:true}))
     await shot('03',orbit(-2.83,-.188,23),ground(.78,{brake:true},2))
     await shot('04',{yaw:.865,pitch:-.153},f=>{f.deploy();f.takeoff();step(f,.34)})
     await shot('05',orbit(-.96,-.362),morph(.46))
     await shot('06',orbit(-.84,-.315),morph(.912))
     await shot('07',orbit(2.614,-.465,29),morph())
     await shot('08',orbit(-1.264,-.283,27),morph())
     await shot('09',orbit(0,-1.338,31),morph())
     await shot('10',{},morph())
     await shot('11',{yaw:.051,pitch:-.04},morph(2.56,true))
     await shot('12',{yaw:.223,pitch:-.075},morph(2.839,true,3))
     await shot('13',{index:2},ground())
     await shot('14',{index:2},morph(2.5,true))
     await shot('15',{index:2},morph(2.16,true,3))
     await shot('16',{yaw:-.924,pitch:-.172},ground(1,{},3))
     await shot('17',orbit(.85,-.24,515),ground(1))
     await shot('18',orbit(-.12,-.338,37,2),morph(1.9))
     await shot('19',{index:2},f=>{f.deploy(2);f.takeoff();step(f,2.41,{thrust:1,turn:.49})})
     await shot('20',{},f=>{f.deploy(1);f.takeoff();step(f,2.19,{thrust:1})})
     const pass=(z,y=555,s=0,k=0)=>f=>{
       f.warp(k);f.p.z+=z;f.p.y=y;f.p.speed=379;f.p.jetTarget=true;f.p.jet=1;f.p.boost=.97;f.p.shock=s
     }
     await shot('21',{yaw:-.23,pitch:-.1},pass(-684,555,.67))
     await shot('22',{},pass(-1300))
     await shot('23',{},pass(-1622))
     await shot('24',{},pass(-2095))
     await shot('25',{index:2},pass(-2371))
     await shot('26',{},pass(-2685))
     await shot('27',{yaw:.61,pitch:-.21},pass(-3090,261,0,2))
     await shot('28',{yaw:.11,pitch:-.38},pass(-3246,239))
     await shot('29',{index:2},pass(-2400,160,0,3))
     await shot('30',{yaw:-.35,pitch:-.008},pass(-2504,555,.82))
     await shot('31',orbit(-2.68,-.08,22,0),ground(1.05,{thrust:1,boost:true}))
     await shot('32',orbit(.3,-.33,33),f=>{f.deploy();f.takeoff();step(f,.255)})
     await shot('33',{},ground(.23,{boost:true}))
     await shot('34',{},ground(1.28,{boost:true}))
     await shot('35',orbit(1.33,-.15,31),ground(1.23,{boost:true}))
     await shot('36',{},f=>{f.deploy();step(f,.8,{boost:true});step(f,.38,{thrust:1})})
     await shot('37',orbit(-.64,-.21,29,3),f=>{f.deployBay();step(f,1.16,{boost:true})})
     await shot('38',{},ground(1.4,{thrust:1}))
   }else{
   await shot('01',{})
   await shot('02',{yaw:.47,pitch:-.12,photo:true,dist:24})
   await shot('03',{yaw:Math.PI-.51,pitch:.08,photo:true,dist:20})
   await shot('04',{},fly(4.2,false))
   await shot('05',{yaw:.052,pitch:.012},fly(7.86,true))
   await shot('06',{yaw:Math.PI-.54,pitch:.064,dist:23,photo:true},parked)
   await shot('07',{yaw:.65,pitch:-.17,dist:21,photo:true},parked)
   await shot('08',{yaw:1.05,pitch:-.09,dist:20,photo:true,style:2},fly(6.2,true))
   await shot('09',{yaw:-.33,pitch:.081},f=>f.warp(3))
   await shot('10',{yaw:-.06,pitch:-.083,clean:true},fly(4.5,false))
   await shot('11',{yaw:-.277,pitch:-.083,dist:31},f=>{
     fly(3.14,false)(f)
     for(let i=0;i<23;i++){
       f.update(1/60,{...IDLE,boost:true})
       stage.update(f.p,2+f.time,1/60,{},false)
     }
   })
   }
 }
 if(q.get('qa')==='film'){
    count=await captureFilm(a,canvas,q)
 }
 if(q.get('qa')==='frames'){
   const width=Number(q.get('width')||2342),height=Math.round(width*9/16)
   stage.camera.aspect=width/height;stage.camera.updateProjectionMatrix()
   stage.pipe.resize(a.config.quality,width,height)
   const f=new Flight(),frames=Number(q.get('frames')||210)
   const times=[],cpu=[],draws=[],triangles=[],gl=stage.pipe.renderer.getContext()
   const mode=q.get('mode')
   const weather=new Weather()
   weather.cycle=0
   weather.setHour(Number(q.get('hour')||10.25),true)
   weather.setWeather(Number(q.get('weather')||1),false,true)
   if(mode==='bay'){f.deployBay();f.takeoff()}
   if(mode==='frost')f.warp(1)
   if(mode==='jet'||mode==='cabin'||mode==='frost')f.transform()
   if(mode==='ground')f.deploy()
   let last=performance.now()
   for(let i=0;i<frames+30;i++){
     const start=performance.now(),v={index:mode==='cabin'?2:0,goal:f.goal,weather}
     weather.advance(1/48,f.p,f.region)
     f.update(1/48,{...IDLE,thrust:1,boost:i>96||!!mode})
     stage.update(f.p,f.time,1/48,v,i===0)
     stage.gates.update(f,f.time,stage.origin,true)
     stage.render(f.p,v)
     if(a.shaderError)throw Error(a.shaderError)
     const perf=stage.pipe.renderer.info.render
     if(i>=30){
       draws.push(perf.calls);triangles.push(perf.triangles)
       cpu.push(performance.now()-start)
     }
     await raf()
     const end=performance.now()
     if(i>=30)times.push(end-last)
     last=end
   }
   function summarize(arr){
     arr.sort((a,b)=>a-b)
     return [arr.reduce((s,x)=>x+s,0)/arr.length,arr[arr.length>>1],arr[Math.floor(arr.length*.95)],arr[arr.length-1]].map(n=>Math.round(n*10)/10)
   }
   const report={width,height,samples:stage.pipe.rt.samples,quality:a.config.quality,mode,frames,ms:summarize(times),cpu:summarize(cpu),draws:summarize(draws),triangles:summarize(triangles),glError:gl.getError()}
   await send((q.get('set')||'bench')+'.json',JSON.stringify(report))
   count=frames
 }
 if(q.get('qa')==='album'){
   let f=new Flight()
   for(let k=0;k<4;k++){
     const views=[
       {yaw:-.03,pitch:-.035},{yaw:.13,pitch:-.09},{yaw:-.27,pitch:-.04},{yaw:.04,pitch:.1}
     ]
     const v=views[k]
     f.warp(k)
     let t=[2,32,15,74][k]
     stage.update(f.p,t,.02,v,true);stage.render(f.p,v)
     await save('sector'+k)
     await raf()
   }
 }
 if(q.get('qa')==='pads'){
   let f=new Flight()
   for(let k=0;k<4;k++){
     f.warp(k);f.cruise()
     for(let i=0;i<600&&f.auto;i++)f.update(.05)
     f.land()
     for(let i=0;i<700&&f.auto;i++)f.update(.05)
     for(let i=0;i<60;i++)f.update(.05)
     if(!f.p.grounded)throw new Error('not on deck '+k)
     for(let j=0;j<4;j++){
       const v={yaw:Math.PI*.5*j}
       stage.update(f.p,3,.02,v,j===0)
       stage.render(f.p,v)
       await save('pad'+k+'-'+j)
       await raf()
     }
   }
 }
 if(q.get('qa')==='demo'){
   const m=new Showcase(a)
   const w=Number(q.get('width')||1280)
   stage.camera.aspect=16/9;stage.camera.updateProjectionMatrix()
   stage.pipe.resize(a.config.quality,w,Math.round(w*9/16))
   for(let i=0;i<Math.ceil(duration*10);i++){
     let v=m.step(.1)
     if(!v)break
     let p=m.model.p
     if(i%10>=6||i%10===0||a.force){
       v.goal=m.model.goal
       stage.update(p,i/10,.1,v,a.force);a.force=false
       stage.gates.update(m.model,i/10,stage.origin,!v.gates,false)
       if(i%10===0){
         stage.render(p,v)
         await save((q.get('set')||'shot')+(100+i))
         await raf()
       }
     }
   }
 }
 if(q.get('qa')==='render'){
   const k=Number(q.get('k')||0)
   if(q.has('deck'))a.flight.deploy(k)
   else a.flight.warp(k)
   if(q.has('bay')){a.flight.deployBay();if(!q.has('deck'))a.flight.takeoff()}
   if(q.has('hour'))a.weather.setHour(+q.get('hour'),true)
   if(q.has('weather'))a.weather.setWeather(+q.get('weather'),false,true)
   a.weather.cycle=0
   a.weather.advance(.016,a.flight.p,a.flight.region)
   a.view.weather=a.weather
   if(q.has('cockpit'))a.view.index=2
   if(q.has('jet'))a.flight.transform()
   if(q.has('race'))a.flight.startRace(k)
   if(q.has('land')){a.flight.cruise();for(let i=0;i<90;i++)a.flight.update(.1);a.flight.land()}
   if(q.has('t')){
     const n=Number(q.get('t'))*60
     for(let i=0;i<n;i++){
       a.flight.update(1/60,{...IDLE,thrust:q.has('land')?0:1,boost:q.has('boost')})
       if(n-i<48)stage.update(a.flight.p,a.flight.time,1/60,a.view,a.force)
       if(n-i<48)a.force=false
     }
   }
   const p=a.flight.p
   a.view.goal=a.flight.goal
   if(q.has('yaw'))a.view.yaw=Number(q.get('yaw'))
   a.started=!!q.get('t');a.time=a.flight.time
   stage.update(p,a.time,.016,a.view,a.force)
   stage.gates.update(a.flight,a.time,stage.origin,false)
   stage.render(p,a.view)
   a.hud.update(stage,a.flight,performance.now())
   if(q.has('panel')){
      a.action(q.get('panel'))
      if(a.panel==='hangar')a.panels.workshop.render(a.hangar,4,.1)
      if(a.panel==='photo'){
         stage.update(p,a.time,.016,a.photo,true)
         stage.gates.update(a.flight,a.time,stage.origin,true)
         stage.render(p,a.photo)
      }
   }
   if(q.has('save'))await save(q.get('save'))
 }
 if(a.shaderError)throw new Error(a.shaderError)
 document.title='OK '+count+' · 云巡'
}
async function captureFilm(app,canvas,q){
  const fps=60,total=q.has('short')?60:Math.round(duration*fps),stage=app.stage
  const width=2560,height=1440,prefix=q.has('short')?'proof':'reel'
  const sampleRate=48000,clock=new OfflineAudioContext(2,Math.ceil(total/fps*sampleRate),sampleRate)
  const start=performance.now()
  app.config.sound=true;app.config.volume=91
  const sound=app.sound
  sound.open(clock)
  if(!sound.context)throw Error('Offline sound initialization failed')
  const movie=new Showcase(app)
  const surface=document.createElement('canvas')
  surface.width=width;surface.height=height
  const ctx=surface.getContext('2d',{alpha:false})
  stage.camera.aspect=width/height;stage.camera.updateProjectionMatrix()
  stage.pipe.resize(app.config.quality,width,height)
  const mark=new Path2D('M0 7l24 9 5 10L8 15zM62 7 38 16l-5 10 21-11zM12 21l17 9 2 5 2-5 17-9-19 26z')
  const gem=new Path2D('M31 0l5 12-5 11-5-11z')
  function caption(p,region,cockpit){
    ctx.save()
    ctx.scale(width/1920,height/1080)
    ctx.shadowColor='rgba(0,20,40,.83)';ctx.shadowOffsetY=2;ctx.shadowBlur=8
    ctx.translate(63,57);ctx.fillStyle='#ffffff';ctx.fill(mark)
    ctx.fillStyle='#ffbc64';ctx.fill(gem)
    ctx.fillStyle='#fff';ctx.font='italic 900 30px Microsoft YaHei UI, sans-serif'
    ctx.fillText('云 巡',76,27)
    ctx.font='bold 12px Bahnschrift, Arial';ctx.fillText('S K Y T R A C E',76,44)
    ctx.fillStyle='#ffffff75';ctx.fillRect(183,4,1,40)
    ctx.fillStyle='#fff';ctx.font='600 22px Microsoft YaHei UI, sans-serif';ctx.fillText(region.name,212,26)
    ctx.font='bold 12px Bahnschrift, Arial';ctx.fillText(region.en,212,44)
    ctx.restore()
    ctx.save();ctx.scale(width/1920,height/1080)
    ctx.translate(66,cockpit?146:1006)
    const [key,action]=demoCue(movie.index,movie.dt)
    ctx.font='bold 17px Bahnschrift, Arial'
    const span=key?Math.ceil(ctx.measureText(key).width)+29:0
    ctx.fillStyle='rgba(4,20,39,.67)'
    ctx.beginPath();ctx.roundRect(0,-29,span+action.length*20+31,42,6);ctx.fill()
    ctx.textBaseline='middle';ctx.textAlign='center'
    if(key){
       ctx.fillStyle='#ffca75';ctx.fillText(key,span/2,-6)
       ctx.fillStyle='#ffffff60';ctx.fillRect(span,-18,1,19)
    }
    ctx.font='600 18px Microsoft YaHei UI,sans-serif'
    ctx.fillStyle='#f1fbff';ctx.fillText(action,span+action.length*10+15,-8)
    ctx.restore()
    if(cockpit)return
    ctx.save();ctx.scale(width/1920,height/1080);ctx.translate(1920-77,1080-77)
    ctx.shadowColor='#06243f';ctx.shadowOffsetY=2;ctx.shadowBlur=7
    ctx.font='italic bold 43px Bahnschrift, Arial';ctx.fillStyle='#fff';ctx.textAlign='right'
    ctx.fillText(Math.round(3.6*p.speed),-63,0)
    ctx.font='bold 16px Bahnschrift,Arial';ctx.fillText('KM/H',0,-2)
    for(let j=0;j<20;j++){
      ctx.fillStyle=j<20*p.speed/(p.grounded||p.jumping?SPRINT:p.jetTarget?480:238)?(p.boost>.3?'#7af3ff':'#ffc36d'):'#ffffff65'
      ctx.fillRect(-155+j*7.8,12,5.6,5.2)
    }
    ctx.restore()
  }
  let packageId=0,pending=[],slices=[],queue=[],stats=[]
  for(let i=0;i<total;i++){
     const t=i/fps
     sound.offlineTime=t
     const view=movie.step(1/fps)
     if(!view)throw Error('early end at frame '+i)
     const f=movie.model,p=f.p
    sound.update(p,false,false,view.index===2)
     view.goal=f.goal
     stage.update(p,t,1/fps,view,app.force)
     stage.gates.update(f,t,stage.origin,!view.gates,false)
     stage.render(p,view)
     if(app.shaderError)throw Error(app.shaderError)
     app.force=false
     ctx.drawImage(canvas,0,0)
    caption(p,inBay(p)?BAY:REGIONS[f.region],view.index===2)
     if(i%fps===0)stats.push([t,f.region,p.speed,p.x,p.y,p.z,f.stats.arches,f.stats.landings])
     pending.push(new Promise((resolve,reject)=>surface.toBlob(b=>b?resolve(b):reject(new Error('JPEG '+i)),'image/jpeg',.954)))
     if(pending.length>=5)slices.push(await pending.shift())
     if((i+1)%30===0||i===total-1){
       slices.push(...await Promise.all(pending));pending=[]
       const blob=new Blob(slices,{type:'image/jpeg'})
       slices=[]
       queue.push(send(prefix+String(packageId++).padStart(4,'0')+'.jpg',blob))
       if(queue.length>=2)await queue.shift()
       document.title='实机导出 '+(i+1)+' / '+total+' · '+Math.round((performance.now()-start)/1000)+' s'
       await raf()
     }
  }
  await Promise.all(queue)
  const buffer=await clock.startRendering()
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1)
  const pcm=new Int16Array(buffer.length*2)
  for(let i=0;i<buffer.length;i++){
     pcm[i*2]=Math.max(-32767,Math.min(32767,Math.round(left[i]*32767)))
     pcm[i*2+1]=Math.max(-32767,Math.min(32767,Math.round(right[i]*32767)))
  }
  const data=await new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result.split(',')[1])
    r.onerror=reject;r.readAsDataURL(new Blob([pcm]))
  })
  await send(prefix+'.json',JSON.stringify({total,fps,sampleRate,packageId,width,height,data,stats,elapsed:(performance.now()-start)/1000}))
  return total
}
