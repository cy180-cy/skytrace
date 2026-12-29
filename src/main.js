import {Stage} from './scene.js'
import {Flight,freshStats,IDLE} from './flight.js'
import {Combat} from './combat.js'
import {SITES,SECTORS,startMission} from './frontier.js'
import {GROUND_SITES} from './ground.js'
import {bossAction,offerDuel} from './duel.js'
import {REALMS} from './realms.js'
import {Controls} from './input.js'
import {FlightAudio} from './audio.js'
import {Hud,$,show,print} from './hud.js'
import {Panels} from './panels.js'
import {views} from './hangar.js'
import {clamp,fixed,damp} from './math.js'
import {REGIONS} from './world.js'
import {Weather,WEATHER} from './weather.js'
import {BAY,inBay} from './bay.js'
import {Showcase} from './demo.js'
import {icon} from './icons.js'
import {defaultQuality} from './quality.js'
import {PAINT,FRAMES} from './mech.js'

const defaults=()=>({quality:defaultQuality(),frame:0,paint:6,finish:0,sound:true,volume:52,bloom:true,motion:true,fps:false,camera:0,sens:100,invert:false,ghost:true,assist:true,pennants:true})
const STORAGE='skytrace-save-1'
function read(){
  const config=defaults(),stats=freshStats()
  let available=false
  try{
    const raw=JSON.parse(localStorage.getItem(STORAGE)||'{}')
    available=true
    const limits={quality:[0,4],frame:[0,FRAMES.length-1],paint:[0,PAINT.length-1],finish:[0,2],volume:[0,100],camera:[0,3],sens:[40,180]}
    for(const key of Object.keys(config)){
      let v=raw.config?.[key]
      if(typeof v!==typeof config[key])continue
      config[key]=typeof v==='boolean'?v:clamp(Math.round(v),...limits[key])
    }
    if(!raw.visualEdition){
      if(config.quality===0)config.quality=defaultQuality()
      if(config.paint===0)config.paint=6
    }
    for(const key of Object.keys(stats)){
      let v=raw.stats?.[key]
      if(key==='best'&&Array.isArray(v))stats.best=stats.best.map((x,i)=>typeof v[i]==='number'&&v[i]>=0?v[i]:0)
      else if(key==='traces'&&Array.isArray(v))stats.traces=stats.traces.map((x,i)=>Array.isArray(v[i])&&v[i].length<=3600&&v[i].every(a=>Array.isArray(a)&&a.length===6&&a.every(Number.isFinite))?v[i]:null)
      else if(key!=='traces'&&key!=='best'&&Number.isFinite(v)&&v>=0)stats[key]=v
    }
  }catch{}
  return {config,stats,available}
}
class Game{
 constructor(){
   const save=read()
   this.config=save.config;this.storage=save.available;this.stats=save.stats
   this.sound=new FlightAudio(this.config)
   const frost=location.hash==='#frost'
   this.weather=frost?Weather.frostNight():new Weather()
   this.ready=false;this.started=false;this.hidden=false;this.panel=''
   this.dirty=true;this.demo=null;this.time=0;this.last=0;this.rate=60;this.hint=10
   this.view={yaw:0,pitch:0,zoom:1,index:this.config.camera}
   this.hangar={...views[0],shot:0,time:0}
   this.touch=matchMedia('(pointer: coarse)').matches
   document.body.classList.toggle('touch',this.touch)
   this.hud=new Hud(this)
   this.flight=new Flight({stats:this.stats,emit:(n,d)=>this.event(n,d)})
   this.flight.deploy(frost?1:0)
   this.panels=new Panels(this)
   this.stage=new Stage($('flight'),this.config)
   this.input=new Controls(this)
   this.force=true;this.saveAt=0
   this.dataDirty=false;this.pendingPhoto=false
   this.visibilityTime=0
   this.stage.pipe.renderer.debug.onShaderError=(gl,program,vs,fs)=>{
      const info=(gl.getShaderInfoLog(vs)||'')+' '+(gl.getShaderInfoLog(fs)||'')
      console.error(info);this.shaderError=info
   }
   window.addEventListener('resize',()=>{
      this.dirty=true;this.stage.resize();this.panels.resize()
   })
   window.addEventListener('pagehide',()=>this.save())
   $('flight').addEventListener('webglcontextlost',e=>{
     e.preventDefault();this.save();this.suspend()
     this.hud.toast('图形设备暂停，等待恢复')
   })
   $('flight').addEventListener('webglcontextrestored',()=>{this.force=this.dirty=true;this.stage.resize()})
 }
 async start(){
   await this.stage.init()
   print('status','正在校准引擎')
   if(__TEST__){
     const q=new URLSearchParams(location.search)
     if(q.has('qa')){await this.qualityTest(q);return}
   }
   startMission(this,location)
   this.tick(performance.now(),true)
   this.ready=true
   $('loading').classList.add('done')
   setTimeout(()=>$('loading').hidden=true,490)
   this.last=performance.now()
   requestAnimationFrame(this.loop)
 }
 loop=(now)=>{
   try{
      if(!document.hidden && (now-this.last>=1000/124-1.1||!this.last)){
         this.tick(now,false)
      }
      requestAnimationFrame(this.loop)
   }catch(e){fault(e)}
 }
 save(){
   if(__TEST__&&this.testing)return
   try{
     localStorage.setItem(STORAGE,JSON.stringify({visualEdition:2,config:this.config,stats:this.stats}))
     this.storage=true
   }catch{this.storage=false}
 }
 event(name,data){
    this.sound.play(name,data)
    const f=this.flight,h=this.hud
    if(this.combat){
      // Reserve the centre of the screen for threats and the weapons sight.
      if(name==='victory'||name==='defeat'){this.save();this.panels.open('debrief')}
      if(name==='warp')this.force=true
      if(name==='secured')this.save()
      if(name==='bossOffer')offerDuel(this,data)
      if(name==='finalWave')offerDuel(this,REALMS[3])
      if(name==='note'){
         if(this.combat.field)this.combat.field.banner(data,1.8)
         else h.toast(data)
      }
      if(name==='landing')this.view.aimPitch=0
      if(name==='landed'){this.save();h.toast('已着陆　/　'+data.name,true)}
      if(name==='takeoff')h.toast(data?'离开地面 · 辅助升空':'垂直起飞')
      return
    }
    switch(name){
     case 'warp':this.force=true;this.view.yaw=this.view.pitch=0;this.view.aimPitch=undefined;break
     case 'note':h.toast(data);break
     case 'region':h.toast('进入  ·  '+REGIONS[data].name);break
     case 'startRace':h.toast('穿过金色光环  ·  '+(this.touch?'长按闪电加力':'按 Shift 加力'));break
     case 'startTour':h.toast('四域远航  ·  领航已开启');break
     case 'tourDone':h.toast('四域远航完成　/　4 座空港已抵达',true);this.save();break
     case 'reached':h.toast('已抵达  ·  '+data.name,true);this.save();break
     case 'marked':h.toast(data?.city?'已抵达  ·  '+data.name:'已抵达自定航点');break
     case 'arch':h.toast('穿越天门　/　'+Math.round(this.flight.p.speed*3.6)+' km/h',true);break
     case 'gate':if(data.perfect)h.toast('中心穿环　/　'+fixed(data.r.index),true);break
     case 'miss':h.toast('回到上一环  ·  加时 3 秒');break
     case 'result':this.result=data;this.save();this.panels.open('result');break
     case 'landing':this.view.aimPitch=undefined;h.toast('自动着陆  ·  '+data.name);break
     case 'landed':h.toast('已着陆　/　'+data.name,true);this.save();break
     case 'takeoff':h.toast(data?'离开甲板 · 辅助升空':'垂直起飞');break
     case 'fold':h.toast('收拢装甲  ·  切换战机');break
     case 'unfold':h.toast('展开装甲  ·  切换机甲');break
     case 'sonic':h.toast('突破音障  /  MACH 1',true);break
     case 'wall':h.toast('安全制动　/　'+(this.touch?'按上升键拉升':'按空格拉升'));break
     case 'skim':h.toast('掠地飞行　'+Math.floor(data)+' m',true);break
    }
 }
 startFlying(){if(!this.started){this.started=true;this.hint=10}}
 enterFrontier(site=null){
    if(this.combat&&!this.combat.field)this.leaveCombat()
    if(this.panel)this.panels.close()
    this.input.clear()
    const {flight,view,started,hidden,hint,saveAt}=this
    this.exploration??={flight,view,started,hidden,hint,saveAt}
    this.cleared??=new Set()
    if(!site&&flight.mode!=='free')site=SITES[flight.region]??SITES[0]
    if((site===SITES[3]||site?.plain?.index===3)&&this.weather.cruising)this.weather.setHour(21.5,true)
    this.view={yaw:0,pitch:0,zoom:1,index:this.config.camera,aspect:this.stage.camera.aspect}
    this.combat=new Combat(flight,this.view,(name,data)=>this.event(name,data),{frontier:true,site,cleared:this.cleared})
    this.flight=this.combat.flight
    this.started=true;this.hidden=false;this.hint=0;this.saveAt=0
    this.force=this.dirty=true
    $('message').className=''
    document.body.classList.add('intercept','frontier')
    if(!site)this.combat.field.banner('天际战线已开启　·　L 查看战区')
 }
 enterCombat(){
    if(this.combat?.field)this.leaveCombat()
    if(this.panel)this.panels.close()
    this.input.clear()
    const {flight,view,started,hidden,hint,saveAt}=this
    this.exploration??={flight,view,started,hidden,hint,saveAt}
    this.view={yaw:0,pitch:0,zoom:1,index:this.config.camera,aspect:this.stage.camera.aspect}
    this.combat=new Combat(this.exploration.flight,this.view,(name,data)=>this.event(name,data))
    this.flight=this.combat.flight
    this.started=true;this.hidden=false;this.hint=0;this.saveAt=0
    this.force=this.dirty=true
    $('message').className=''
    document.body.classList.add('intercept')
 }
 leaveCombat(){
    if(!this.combat)return
    if(this.panel)this.panels.close()
    this.input.clear()
    const here=this.combat.field&&this.exploration.flight.mode==='free'
    if(here){
       const f=this.flight
       f.p.blade=null;f.p.dodge=0
       f.auto=null;f.target=null
       this.view={yaw:0,pitch:0,zoom:1,index:this.config.camera,aimPitch:f.p.pitch}
       this.started=true;this.hint=5
    }else Object.assign(this,this.exploration)
    this.combat=null;this.exploration=null
    this.view.index=this.config.camera
    this.force=this.dirty=true
    document.body.classList.remove('intercept','frontier')
    this.save()
    this.hud.toast(here?'自由飞行　·　已关闭敌情':'已返回原航线')
 }
 suspend(){
   if(!this.ready||this.testing)return
   this.save()
   if(this.started&&!this.panel&&!this.demo&&this.combat?.phase!=='ready')this.panels.open('pause')
   this.sound.update(this.flight.p,true,true)
 }
 setCamera(n){
    this.view.index=this.config.camera=n
    this.view.yaw=this.view.pitch=0;this.view.zoom=1
    this.force=true;this.save()
 }
 leaveDemo(){
    this.demo=null;this.force=true;this.input.clear()
    document.body.classList.remove('demoing')
    this.flight.flash=.33
 }
 action(name){
   const f=this.flight,c=this.config,ui=this.panels
   if(this.demo){
     this.leaveDemo()
     if(['back','demo','endDemo','pause'].includes(name))return
   }
   if(bossAction(this,name))return
   if(name==='ground'){
      const pick=this.panel==='map'?ui.map.pick.plain:null
      this.enterFrontier(GROUND_SITES[pick??f.p.platform?.plain??(inBay(f.p)?4:f.region)])
      this.combat.systems.select(3)
      return
   }
   if(name==='frontier'){
      if(this.combat?.field)this.leaveCombat()
      else this.enterFrontier(!this.started||this.combat?SITES[0]:null)
      return
   }
   if(name==='leaveBattle'){this.leaveCombat();return}
   if(name==='combat'){
      if(this.combat&&!this.combat.field)this.leaveCombat()
      else this.enterCombat()
      return
   }
   if(this.combat){
      const b=this.combat
      if(name==='restartCombat'){
         if(b.field)this.enterFrontier(b.field.current?.approach?b.field.current:b.field.last?.approach?b.field.last:SITES[0])
         else this.enterCombat()
         return
      }
      if(b.field&&/^dispatch[0-9]$/.test(name)){
         const site=SECTORS[Number(name.at(-1))]
         this.enterFrontier(site)
         this.combat.systems.select(b.systems.weapon)
         return
      }
      if(b.field&&/^guide[0-9]$/.test(name)&&!b.finished){
         ui.close();b.start();b.field.route(b,SECTORS[Number(name.at(-1))]);return
      }
      if(b.field&&(name==='tactics'||name==='map')){
         if(this.panel==='tactics'){if(b.finished)ui.open('debrief');else ui.close()}
         else ui.open('tactics')
         return
      }
      if(this.panel==='tactics'&&name==='back'&&b.finished){ui.open('debrief');return}
      if(this.panel==='debrief'){
        if(name==='back')this.leaveCombat()
        return
      }
      if(['reset','race','tour','demo','map','bay','warp','navigate','mark','raceHere','retry'].includes(name)||/^(go|race)\d/.test(name)){
        this.hud.toast(b.duel?'按 9 结束挑战，返回原航线':b.field?'按 9 返回自由飞行':'按 8 退出拦截，返回原航线')
        return
      }
      if(!this.panel){
        if(name==='launch'){b.start();if(f.p.grounded||f.p.jumping)f.takeoff();return}
        if(/^weapon[0-3]$/.test(name)){
           const slot=Number(name.at(-1))
           if(slot!==b.systems.weapon)this.input.releaseWeapons()
           b.systems.select(slot);this.sound.play('select');return
        }
        if(name==='blade'){this.input.slashTap=true;return}
        if(name==='dashL'||name==='dashR'){this.input.dodgeTap=name==='dashL'?-1:1;return}
        if(name==='land'){
           this.input.clear(false)
           b.toggleLanding()
           return
        }
        if(name==='cycleTarget'){this.input.look.cancelTurn();b.cycle();return}
        if(name==='auto'){
          this.input.look.cancelTurn()
          b.tracking=b.disengaged?true:!b.tracking;b.manual=0;b.disengaged=false
          this.hud.toast(b.tracking?'自动跟踪已开启':'手动瞄准  ·  G 恢复跟踪');return
        }
        if(['rollL','rollR','flip','transform'].includes(name))b.start()
      }
   }
   if(name==='sound'){
      c.sound=!c.sound;this.sound.open();this.hud.updateSound();this.save()
      if(this.panel==='settings')ui.settings()
      return
   }
   this.sound.play('select')
   if(name==='weatherNext'||name==='timeNext'){
      const w=this.weather
      if(name==='weatherNext'){
         w.nextWeather(f.region===1)
         this.hud.toast('天气  ·  '+WEATHER[w.mode])
      }else this.hud.toast('时段  ·  '+w.nextTime())
      return
   }
   if(this.panel==='world'){
      const index=Number(name.at(-1))
      if(name==='skyCruise'){this.weather.setCruise(!this.weather.cruising,f.region===1);ui.syncWorld();return}
      if(/^preset[0-6]$/.test(name)){this.weather.setWeather(index,f.region===1);return}
      if(/^period[0-3]$/.test(name)){ui.setPeriod(index);return}
      if(/^cycle[0-3]$/.test(name)){this.weather.setCycle(index);return}
   }
   if(name==='capture'){this.input.look.start();return}
   if(name==='back'){
     if(this.panel)ui.close()
     else if(this.combat&&this.input.look.active)ui.open('pause')
     else if(this.input.look.active){this.input.look.stop(true);this.input.clear(false)}
     else if(this.hidden)this.hidden=false
     else ui.open('pause')
     return
   }
   if(name==='hide'&&!this.panel){
     this.hidden=!this.hidden;return
   }
   if(name==='toggletouch'){this.touch=!this.touch;document.body.classList.toggle('touch',this.touch);return}
   if(['world','map','hangar','settings','controls','photo','pause','stats'].includes(name)){
     if(name===this.panel){ui.close();return}
     if(name==='photo'){
        this.photo={photo:true,yaw:this.view.yaw,pitch:this.view.pitch+(this.view.aimPitch??f.p.pitch)-f.p.pitch-.15,dist:Math.round(31*this.view.zoom),style:-1,roll:0,filter:0,exposure:1,clean:false}
     }
     this.hidden=false;ui.open(name);return
   }
   if(name.startsWith('toggle-')){
     const k=name.slice(7);c[k]=!c[k]
     document.querySelector('[data-do="'+name+'"]').setAttribute('aria-checked',String(c[k]))
     if(k==='sound'){this.hud.updateSound();this.sound.open()}
     if(k==='pennants')this.stage.mech.configure(c)
     this.dirty=true;this.save();return
   }
   if(name==='defaults'){
      let {frame,paint,finish}=c
      Object.assign(c,defaults(),{frame,paint,finish});this.stage.resize();this.setCamera(0)
      this.stage.mech.configure(c);this.hud.updateSound();ui.settings();this.dirty=true;return
   }
   if(name==='spin'){this.hangar.spin=!this.hangar.spin;ui.syncSpin();return}
   if(/^inspect[012]$/.test(name)){ui.inspect(Number(name.slice(-1)));return}
   if(/^(paint|frame|finish)\d$/.test(name)){
      c[name.slice(0,-1)]=Number(name.slice(-1))
      this.stage.mech.configure(c);ui.hangar();this.save();return
   }
   if(name==='fullscreen'){
      const op=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
      if(op)op.catch(()=>this.hud.toast('请使用浏览器的全屏功能'))
      else this.hud.toast('请使用浏览器的全屏功能')
      return
   }
   if(name==='clean'){
      this.photo.clean=!this.photo.clean
      document.querySelector('[data-do="clean"]').innerHTML=icon('binocular',18)+(this.photo.clean?'显示机甲':'隐藏机甲')
      return
   }
   if(name==='savePhoto'){this.pendingPhoto=true;return}
   if(name==='zoomIn'||name==='zoomOut'){ui.zoomMap(name==='zoomIn'?1:-1);return}
   if(name==='recenter'){ui.map.centerOn(f.p);return}
   if(name.slice(0,4)==='dest'){
      const k=Number(name.slice(-1))
      ui.map.selectDestination(k)
      return
   }
   if(this.panel&&!['launch','demo','race','tour','reset','mark','navigate','warp','raceHere','retry','bay'].includes(name)&&!/^(go|race)\d/.test(name))return
   if(this.panel)ui.close()
   if(name==='demo'){
     this.hidden=false
     this.demo=new Showcase(this)
     this.input.clear();document.body.classList.add('demoing')
     return
   }
   if(name==='camera'||name==='cockpit'){
     if(c.camera!==2)this.lastExternal=c.camera
     this.setCamera(name==='camera'?(c.camera+1)%4:c.camera===2?(this.lastExternal||0):2)
     this.hud.toast(['追尾视角','全景视角','驾驶舱','近景视角'][c.camera])
     return
   }
   this.startFlying()
   if(!['rollL','rollR','flip','transform'].includes(name))this.input.clear(false)
   if(['auto','tour','navigate','flip'].includes(name))this.view.aimPitch=undefined
   if(/^go\d$/.test(name)){const k=Number(name.at(-1));f.deploy(k);this.hud.toast(REGIONS[k].name+'  /  云岬起降台');this.hint=8;return}
   if(/^race\d$/.test(name)){f.startRace(Number(name.at(-1)));return}
   switch(name){
     case 'bay':f.deployBay();this.hud.toast(BAY.name+'  /  望海起降台');this.hint=9;break
     case 'launch':if(f.p.grounded||f.p.jumping)f.takeoff();f.p.throttle=103;break
     case 'transform':f.transform();break
     case 'land':f.land();break
     case 'auto':f.cruise();break
     case 'rollL':f.maneuver('roll',-1);break
     case 'rollR':f.maneuver('roll',1);break
     case 'flip':f.maneuver('flip',f.p.turn<0?-1:1);break
     case 'retry':f.startRace(this.result.k);break
     case 'race':if(f.race)f.cancelMode();else f.startRace();break
     case 'tour':if(f.mode==='tour')f.cancelMode();else f.startTour();break
     case 'reset':if(f.race)f.rewindGate();else{if(inBay(f.p))f.deployBay();else f.deploy();this.started=false;this.hint=10;this.view.zoom=1;this.hidden=false};break
     case 'mark':case 'navigate':f.setTarget(ui.map.pick,name==='navigate');break
     case 'warp':{
        const spot=ui.map.pick
        if(spot.plain!=null){
           f.deployPlain(spot.plain)
           this.hud.toast(spot.name+'　·　按 9 开启地面战斗')
        }else if(spot.city)f.deployBay(spot.key)
        else f.deploy(spot.k)
        break
     }
     case 'raceHere':f.startRace(ui.map.pick.k);break
     case 'cancelMode':f.cancelMode();break
   }
 }
 tick(now,initial){
   const ms=now-this.last,dt=initial?0:clamp(ms*.001,0,.08333)
   this.last=now
   if(!document.hidden&&!initial&&ms>1){
     this.rate=damp(this.rate,1000/ms,2.2,dt)
     if(!this.panel)this.stage.pipe.sample(ms)
   }
   let f=this.flight
   f.assist=this.config.assist
   const climatePanel=this.panel==='world'
   this.sound.update(this.demo?.model.p||f.p,!!this.panel&&!climatePanel,document.hidden,this.stage.inCabin,this.demo?null:this.weather)
   if(this.panel==='hangar'){
      this.hangar.time+=dt
      this.panels.workshop.render(this.hangar,this.hangar.time,dt)
     return
   }
   const photo=this.panel==='photo'
   if(this.panel&&!photo&&!climatePanel&&!this.dirty)return
   this.dirty=false
   let v=this.view
   if(this.demo){
     let scripted=this.demo.step(dt)
     if(scripted){f=this.demo.model;v=scripted}
     else this.leaveDemo()
   }else if(!this.panel){
     if(this.started)this.hint-=dt
     this.weather.advance(dt,f.p,f.region,()=>this.sound.play('thunder'))
     const input=this.input.sample(dt)
     if(this.combat){
       v.aspect=this.stage.camera.aspect
       this.combat.update(dt,input)
     }else f.update(dt,input)
     v.flash=f.flash
     if(this.started&&f.time-this.saveAt>20){this.saveAt=f.time;this.save()}
   }else if(photo)v=this.photo
   else if(climatePanel){
      this.weather.advance(dt,f.p,f.region,()=>this.sound.play('thunder'))
      this.panels.syncWorld()
   }
   if(!this.panel||climatePanel)this.time+=dt*(this.combat?.finisher?.26:1)
   if(!this.demo)v.weather=this.weather
   if(initial)v.flash=f.flash=0
   v.goal=f.goal
   this.stage.update(f.p,this.time,dt,v,this.force,this.combat)
   this.stage.gates.update(f,this.time,this.stage.origin,!!((this.demo&&!v.gates)||photo),!this.demo&&this.config.ghost)
   this.force=false
   this.stage.render(f.p,v)
   if(this.shaderError)throw new Error('着色器编译失败，'+this.shaderError.slice(0,360))
   if(this.pendingPhoto){
      this.pendingPhoto=false
      const url=$('flight').toDataURL('image/png')
      let a=document.createElement('a');a.href=url
      a.download='云巡_'+(inBay(f.p)?BAY:REGIONS[f.region]).name+'_'+new Date().toISOString().replace(/\D/g,'').slice(0,14)+'.png'
      a.click();this.hud.toast('已生成无仪表照片')
   }
   this.hud.update(this.stage,f,now)
 }
 async qualityTest(q){
   this.testing=true
   if(__TEST__)await import('./qa.js').then(mod=>mod.qa(this,q))
 }
}
function fault(e){
   console.error(e)
   $('loading').hidden=false;$('loading').classList.remove('done')
   print('status',/WebGL/i.test(e.message)?'请使用支持 WebGL 2 的新版 Edge 或 Chrome，并开启硬件加速后刷新。':'加载异常。'+e.message)
}
try{new Game().start().catch(fault)}catch(e){fault(e)}
