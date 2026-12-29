import {clamp,PI,damp,wrap} from './math.js'
import {$} from './hud.js'
import {MouseLook,aimPilot} from './pilot-look.js'
const actions={
  KeyK:'hangar',Digit0:'hangar',KeyC:'camera',KeyR:'reset',KeyF:'land',
  KeyH:'controls',KeyG:'auto',Tab:'map',KeyP:'photo',Escape:'back',
  KeyM:'sound',KeyV:'hide',KeyL:'race',KeyZ:'rollL',KeyX:'transform',KeyU:'flip',
  Comma:'rollL',Period:'rollR',KeyY:'cockpit',
  Digit5:'bay',Digit6:'weatherNext',Digit7:'timeNext',Digit8:'combat',Digit9:'frontier',KeyO:'world',
  Digit1:'go0',Digit2:'go1',Digit3:'go2',Digit4:'go3',KeyJ:'demo',KeyI:'stats',KeyT:'settings',KeyB:'look'
}
const flightKeys=['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space']
export class Controls{
 constructor(app){
   this.app=app
   this.keys=new Set();this.holds=new Map()
   this.melee=[]
   this.stick=null;this.orbit=null
   this.x=0;this.y=0;this.dashBuffer=0
   this.look=new MouseLook($('flight'),app);this.idleTime=0
   const action=k=>app.action(k)
   window.addEventListener('keydown',ev=>{
     if(ev.ctrlKey||ev.metaKey||ev.altKey||ev.isComposing)return
     const code=ev.code
     if(!actions[code]&&!flightKeys.includes(code)&&code!=='Enter')return
     const tag=ev.target.tagName
     if(tag==='INPUT'||tag==='SELECT'){
       // Keep native range keyboard controls, but let the weather hotkeys
       // work immediately after dragging the time slider.
       const environment=app.panel==='world'&&['KeyO','Digit5','Digit6','Digit7'].includes(code)
       if(code!=='Escape'&&!environment)return
     }
     if(tag==='BUTTON'&&(code==='Enter'||code==='Space')&&app.panel)return
     if(code==='Tab'&&app.panel&&app.panel!=='map')return
     ev.preventDefault()
     app.sound.open()
     if(!app.ready||ev.repeat)return
     if(app.panel==='bossOffer'||app.panel==='bosses'){
        if(app.panel==='bosses'){
           const step=['ArrowLeft','ArrowUp'].includes(code)?-1:['ArrowRight','ArrowDown'].includes(code)?1:0
           const i=/^Digit[1-5]$/.test(code)?Number(code.at(-1))-1:step?wrap(app.bossPick.index+step,5):-1
           if(i>=0)document.querySelector('[data-realm="'+i+'"]')?.click()
        }
        if(code==='Enter')action('acceptBoss')
        if(code==='Escape'||(code==='KeyB'&&app.panel==='bosses'))action('back')
        return
     }
     if(code==='Enter'){
        if(!app.panel)action('launch')
        else if(app.panel==='debrief')action('restartCombat')
        else if(app.panel==='result')action('retry')
        else if(app.panel==='pause')action('back')
        else if(app.panel==='photo')action('savePhoto')
        return
     }
     if(app.combat?.field&&code==='KeyL'){action('tactics');return}
     if(app.combat&&!app.panel){
       if(/^Digit[1-4]$/.test(code)){action('weapon'+(Number(code.at(-1))-1));return}
       if(code==='KeyJ'){action('blade');return}
       if(code==='Tab'){action('cycleTarget');return}
       if(code==='KeyR'){
         this.beginHold(code);this.keys.add(code);return
       }
     }
     if(flightKeys.includes(code)){
       if(app.panel)return
       if(app.demo)app.leaveDemo()
       if(!app.started)app.startFlying()
       this.beginHold(code)
       if(code==='KeyW'&&!this.keys.has(code)&&!app.flight.p.grounded&&!app.flight.p.jumping)app.flight.p.throttle=Math.max(54,app.flight.p.throttle)
       this.keys.add(code)
       return
     }
     if(code==='KeyB'){
        if(!app.panel){this.lookAt=performance.now();this.keys.add(code)}
        else if(['pause','debrief','tactics','stats'].includes(app.panel))action('bosses')
        return
     }
     action(actions[code])
   })
   window.addEventListener('keyup',e=>{
      const wasDown=this.keys.delete(e.code)
      if(e.code==='KeyB'&&wasDown&&performance.now()-this.lookAt<255&&!app.panel)action('bosses')
   })
   window.addEventListener('blur',()=>{this.clear();app.suspend()})
   document.addEventListener('visibilitychange',()=>{
      if(document.hidden){this.clear();app.suspend()}
      app.sound.update(app.flight.p,!!app.panel,document.hidden)
   })
   document.addEventListener('contextmenu',e=>{if(e.target.closest('#game'))e.preventDefault()})
   // Pointer-down can suppress compatibility mouse events. Conversely, with
   // pointer lock or a second held button, only the mouse event may arrive.
   document.addEventListener('mousedown',e=>this.weaponDown(e))
   document.addEventListener('mouseup',e=>this.keys.delete('Mouse'+e.button))
   document.addEventListener('pointerdown',e=>this.pointerDown(e))
   document.addEventListener('pointermove',e=>this.pointerMove(e))
   for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,e=>this.pointerUp(e))
   document.addEventListener('click',e=>{
     const b=e.target.closest('[data-do]')
     if(!b||b.disabled||!app.ready)return
     app.sound.open()
     if(e.pointerType||e.detail)b.blur()
     action(b.dataset.do,b)
   })
   document.addEventListener('wheel',e=>{
      if(!app.ready)return
      if(app.panel==='map'&&e.target.id==='mapCanvas')app.panels.zoomMap(e.deltaY<0?1:-1)
      if(app.panel==='photo'||app.panel==='hangar'){
        if(e.target.closest('.sheet,.editorSide,.photoDock'))return
        let v=app.panel==='photo'?app.photo:app.hangar
        v.dist=clamp(v.dist*Math.exp(e.deltaY*.001),app.panel==='photo'?10:v.shot?8:16,app.panel==='photo'?112:66)
        if(app.panel==='photo'){$('focusLength').value=v.dist;$('focusLengthVal').textContent=Math.round(v.dist)}
      }
      if(!app.panel){
        if(app.combat&&!e.shiftKey&&e.deltaY){
           const now=performance.now()
           if(now-(this.wheelAt??-200)>135){
             action('weapon'+wrap(app.combat.systems.weapon+Math.sign(e.deltaY),4));this.wheelAt=now
           }
           return
        }
        app.view.zoom=clamp(app.view.zoom+Math.sign(e.deltaY)*.09,.68,1.9)
      }
   },{passive:true})
 }
 weaponDown(e){
   const a=this.app
   if(!a.ready||!a.combat||a.panel||e.target!==$('flight')||e.sourceCapabilities?.firesTouchEvents)return
   const key=e.button===0?'Mouse0':e.button===2?'Mouse2':null
   if(!key||this.keys.has(key))return
   a.sound.open();this.beginHold(key);this.keys.add(key)
 }
 beginHold(code){
   if(this.app.combat){
     if(code==='KeyA'||code==='KeyD'){
       const now=performance.now()
       if(code===this.lastSide&&now-this.lastStrafe<285){
         this.dodgeTap=code==='KeyA'?-1:1;this.lastSide=null
       }else{this.lastSide=code;this.lastStrafe=now}
     }
     const sword=this.app.combat.systems.weapon===3
     if(sword&&(code==='Mouse0'||code==='KeyR'||code==='Mouse2')){
        if(this.melee.length<3)this.melee.push(code==='Mouse2'?'heavy':'light')
     }else{
        if(code==='Mouse0'||code==='KeyR')this.fireTap=true
        if(code==='Mouse2')this.altTap=true
     }
   }
   if(code==='Space')this.riseTap=true
   if(!this.app.flight.p.grounded)return
   if(code==='KeyE')this.jumpRequested=true
   // A tap between rendered frames must still deliver one short impulse.
   if(code==='ShiftLeft'||code==='ShiftRight')this.dashBuffer=.12
 }
 releaseWeapons(){
   this.melee.length=0
   this.fireTap=this.altTap=this.slashTap=false
   for(const k of ['Mouse0','Mouse2','KeyR'])this.keys.delete(k)
   for(const [id,button] of this.holds)if(['KeyR','Mouse2'].includes(button.dataset.hold)){
      this.holds.delete(id);button.classList.remove('held')
   }
 }
 clear(releaseMouse=true){
   const b=this.app.combat
   if(b?.systems){
      b.systems.charge=0
      b.systems.blade.cancelInput()
      b.systems.latch=false
      b.systems.laser=null;b.buffer={}
   }
   this.releaseWeapons();this.touchAim=false
   this.lastSide=null;this.riseTap=false;this.dodgeTap=0
   this.dashBuffer=0
   this.jumpRequested=false
   this.keys.clear();this.holds.clear()
   this.x=this.y=0;this.app.view.back=false
   this.stick=this.orbit=null
   if(releaseMouse)this.look.stop()
   else this.look.reset()
   $('joy').style.display='none'
   $('knob').style.transform=''
   document.querySelectorAll('[data-hold].held').forEach(b=>b.classList.remove('held'))
 }
 pointerDown(e){
   const a=this.app
   if(!a.ready)return
   a.sound.open()
   const b=e.target.closest('[data-hold]'),id=e.pointerId
   if(e.pointerType==='touch'&&!a.touch){
      a.touch=true;document.body.classList.add('touch')
      this.look.stop()
   }
   if(b){
      if(a.demo)a.leaveDemo()
      if(!a.started)a.startFlying()
      const button=a.combat&&b.dataset.hold==='KeyR'&&e.button===2?'Mouse2':b.dataset.hold
      this.beginHold(button)
      if(button!==b.dataset.hold){this.keys.add(button);return}
      b.setPointerCapture(id);b.classList.add('held')
      this.holds.set(id,b);return
   }
   if(e.target.closest('button, input,select,label,.editorSide,.sheet,.photoDock,.options,.mapBox'))return
   const editing=['hangar','photo'].includes(a.panel)
   if(a.panel&&!editing)return
   const path=e.target.id==='flight'||e.target.id==='stick'||e.target.id==='knob'||editing
   if(!path)return
   if(!editing&&a.combat&&e.pointerType==='mouse'){
     this.weaponDown(e)
     if(e.button===0&&!this.look.active)this.look.start(e)
     return
   }
   e.preventDefault()
   if(!editing&&e.pointerType==='mouse'){
     if(this.look.active)return
     if(e.button===0){
        if(a.demo)a.leaveDemo()
        this.look.start(e)
        return
     }
   }
   const orbit=editing||e.button===2||e.button===1||(e.pointerType==='touch'&&e.clientX>innerWidth*.5)
   const pos={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,id,t:performance.now(),touch:e.pointerType==='touch'}
   if(orbit){
     this.orbit=pos;this.idleTime=0
   }else{
     if(a.demo)a.leaveDemo()
     this.stick=pos
     let style=$('joy').style
     if(!a.touch){
       style.left=e.clientX+'px';style.top=e.clientY+'px'
     }else if(e.target.closest('#stick')){
       let rect=$('stick').getBoundingClientRect()
       pos.startX=rect.x+rect.width/2;pos.startY=rect.y+rect.height/2
     }
   }
   e.target.setPointerCapture(id)
 }
 pointerMove(e){
   const id=e.pointerId,a=this.app
   if(a.combat&&e.pointerType==='mouse'){
      if(e.button>=0&&e.buttons&(e.button===0?1:2))this.weaponDown(e)
      if(!(e.buttons&1))this.keys.delete('Mouse0')
      if(!(e.buttons&2))this.keys.delete('Mouse2')
   }
   const orb=this.orbit,pos=this.stick
   if(orb?.id===id){
      const v=a.panel==='hangar'?a.hangar:a.panel==='photo'?a.photo:a.view
      const scale=4.2/Math.max(600,Math.min(innerWidth,1250))
      if(a.combat&&!a.panel&&orb.touch){
        aimPilot(a.flight.p,v,e.clientX-orb.x,e.clientY-orb.y,a.config)
        this.touchAim=true
      }else{
        v.yaw-=(e.clientX-orb.x)*scale*1.5
        v.pitch=clamp(v.pitch+(e.clientY-orb.y)*scale,-1.26,1.23)
      }
      orb.x=e.clientX;orb.y=e.clientY;this.idleTime=0
      if(a.panel==='hangar'&&a.hangar.spin){a.hangar.spin=false;a.panels.syncSpin()}
      return
   }
   if(!pos||pos.id!==id)return
   let dx=e.clientX-pos.startX,dy=e.clientY-pos.startY,r=pos.touch?45:67
   const mag=Math.max(1,Math.hypot(dx,dy)/r)
   this.x=dx/r/mag;this.y=dy/r/mag
   if(Math.hypot(dx,dy)>4&&!a.started)a.startFlying()
   if(pos.touch)$('knob').style.transform='translate('+(this.x*33)+'px,'+(this.y*33)+'px)'
   else{
     $('joy').style.display='block'
     $('joy').firstElementChild.style.transform='translate('+(this.x*52)+'px,'+(this.y*52)+'px)'
   }
   pos.x=e.clientX;pos.y=e.clientY
 }
 pointerUp(e){
   let id=e.pointerId
   if(e.pointerType==='mouse'&&e.type!=='lostpointercapture'){
      if(!(e.buttons&1))this.keys.delete('Mouse0')
      if(!(e.buttons&2))this.keys.delete('Mouse2')
   }
   const key=this.holds.get(id)
   if(key){this.holds.delete(id);key.classList.remove('held')}
   if(this.orbit?.id===id)this.orbit=null
   if(this.stick?.id===id){
      this.x=this.y=0
      this.stick=null;$('joy').style.display='none';$('knob').style.transform=''
   }
 }
 sample(dt){
   const a=this.app,v=a.view,c=a.config
   this.idleTime+=dt
   let keys=this.keys
   const held=k=>{
      if(keys.has(k))return 1
      for(let el of this.holds.values())if(el.dataset.hold===k)return 1
      return 0
   }
   const brake=!!(held('KeyE')||this.jumpRequested)
   const climb=Number(!!(held('Space')||this.riseTap))-held('KeyQ')
   this.riseTap=false
   const walking=a.flight.p.grounded||a.flight.p.jumping
   // A jump and X can both arrive before the next simulation frame.
   if(this.jumpRequested&&!walking)a.flight.p.jumpHeld=true
   this.jumpRequested=false
   const mouseLook=this.look.sample(dt),looked=mouseLook||!!this.touchAim
   const sword=a.combat?.systems?.weapon===3
   const melee=sword&&this.melee.length?this.melee.splice(0):null
   const fire=!sword&&!!(this.fireTap||held('Mouse0')||held('KeyR'))
   const alt=!sword&&!!(this.altTap||held('Mouse2'))
   this.fireTap=this.altTap=this.touchAim=false
   const slash=!!this.slashTap,dodge=this.dodgeTap||0
   this.slashTap=false;this.dodgeTap=0
   if(!this.orbit&&this.idleTime>.64){
     v.yaw=damp(wrap(v.yaw+PI,2*PI)-PI,0,4.68,dt);v.pitch=damp(v.pitch,0,5.1,dt)
   }
   const sens=c.sens/100
   const strafe=clamp(held('KeyD')-held('KeyA')+(a.combat?this.x:0),-1,1)
   const turn=held('ArrowRight')-held('ArrowLeft')+(a.combat?0:this.x*sens)
   const pitch=held('ArrowUp')-held('ArrowDown')+(a.combat?0:this.y*(c.invert?1:-1)*sens)
   if(!walking&&Number.isFinite(v.aimPitch)&&pitch)v.aimPitch=clamp(v.aimPitch+pitch*dt*1.51,-1.22,1.26)
   v.back=!!held('KeyB')&&performance.now()-this.lookAt>=255
   const boost=!!(held('ShiftLeft')||held('ShiftRight')||(walking&&this.dashBuffer>0))
   let thrust=held('KeyW')-held('KeyS')+(walking?held('ArrowUp')-held('ArrowDown')-this.y:a.combat?-this.y:0)
   if(walking&&boost){
     if(held('KeyS')||held('ArrowDown'))thrust=-1
     else if(Math.abs(thrust)<.14)thrust=0
   }
   this.dashBuffer=walking&&thrust>=0?Math.max(0,this.dashBuffer-dt):0
   return {thrust:clamp(thrust,-1,1),strafe,climb,brake,boost,looked,mouseLook,fire,alt,slash,dodge,melee,
     aimPitch:v.aimPitch,pitch:walking?0:clamp(pitch,-1,1),turn:clamp(turn,-1,1)}
 }
}
