import {icon,emblem,kbd,tool} from './icons.js'
import {vec} from './graphics.js'
import {BASE,CELL,REGIONS,eachIsland,edge,zoneAt,DECK,carriers} from './world.js'
import {MACH,JET_MAX,CRUISE,TOP_SPEED} from './flight.js'
import {SPRINT,speedOf} from './locomotion.js'
import {BAY,inBay,drawBay} from './bay.js'
import {WEATHER_ICONS} from './weather.js'
import {demoCue} from './demo.js'
import {SECTORS} from './frontier.js'
import {combatLayout,battleReadout} from './combat-hud.js'
import {PI,TAU,DEG,fixed,wrap,angle,clamp,range,dist,timer,bearing,formatKm} from './math.js'
export const $=id=>document.getElementById(id)
export function show(id,on){const a=$(id);if(a.hidden===!!on)a.hidden=!on}
export function print(id,content){const el=$(id),s=String(content);if(el.textContent!==s)el.textContent=s}
export function keyAction(code,caption,action){
 return `<button data-do="${action}">${code.split(' ').map(kbd).join('')}<span>${caption}</span></button>`
}
function prepareCanvas(canvas,w,h,dpr=2){
  let c=canvas.getContext('2d')
  if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr)){
    canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr)
  }
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
  return c
}
function compass(p,target,yaw){
 const tape=$('tape'),c=prepareCanvas(tape,370,62)
 const heading=wrap(yaw/DEG,360),az=Math.round(heading)%360
 const label=String(az).padStart(3,'0')+'°'
 const description='航向 '+label
 if(tape.getAttribute('aria-label')!==description)tape.setAttribute('aria-label',description)
 const labels=['N','NE','E','SE','S','SW','W','NW']
 c.textAlign='center';c.textBaseline='middle'
 c.shadowColor='rgba(3,17,34,.83)';c.shadowBlur=4;c.shadowOffsetY=1
 for(let i=-19;i<=19;i++){
   const d=(Math.floor(heading/5)+i)*5,x=185+(d-heading)*2.96
   let s=clamp((183-Math.abs(x-185))/49)
   if(s<.02)continue
   c.globalAlpha=.94*s
   c.fillStyle=wrap(d,360)===0?'#ffb367':'white'
   let major=d%45===0,mid=d%15===0
   if(Math.abs(x-185)>25){
     if(major||mid){
       c.font=major?'bold 13px Bahnschrift,Arial':'10px Bahnschrift,Arial'
       c.globalAlpha*=major?1:.77
       c.fillText(major?labels[wrap(d/45,8)]:wrap(d,360),x,12)
     }
   }
   c.globalAlpha=s*(major?.98:mid?.89:.6)
   c.fillRect(x-.57,24,major?1.9:1.2,major?9:mid?6:3)
 }
 c.globalAlpha=1
 c.fillStyle='#fff';c.font='bold 17px Bahnschrift,Arial';c.fillText(label,185,10)
 c.fillStyle='#ffae63';c.beginPath();c.moveTo(180,22);c.lineTo(190,22);c.lineTo(185,29);c.fill()
 if(target){
    let d=angle(bearing(p,target)-yaw)/DEG
    c.save();c.translate(185+clamp(d*2.96,-163,163),39)
    c.rotate(PI/4);c.fillStyle='#ffd684';c.fillRect(-3.1,-3.1,6.2,6.2);c.restore()
 }
}
export function outline(c,i,x,z,scale,steps=24){
 c.beginPath()
 for(let j=0;j<steps;j++){
   let t=j/steps*TAU,r=edge(i,t)*scale
   let a=x+Math.cos(t)*i.rx*r,b=z+Math.sin(t)*i.rz*r
   if(!j)c.moveTo(a,b);else c.lineTo(a,b)
 }
 c.closePath()
}
function radar(f,battle){
 const p=f.p,t=f.goal,c=prepareCanvas($('radar'),146,146)
 c.save();c.translate(73,73)
 c.beginPath();c.arc(0,0,58,0,TAU)
 const grad=c.createRadialGradient(0,0,4,0,0,63)
 grad.addColorStop(0,'rgba(7,26,42,.36)');grad.addColorStop(1,'rgba(14,38,55,.69)')
 c.fillStyle=grad;c.fill()
 c.strokeStyle='#e6faffac';c.lineWidth=1.2;c.stroke()
 c.save();c.clip()
 c.rotate(-p.yaw)
 const scale=battle?.19:.046
 drawBay(c,p.x,p.z,scale)
 eachIsland(p.x,p.z,3,i=>{
    const x=(i.x-p.x)*scale,z=(i.z-p.z)*scale
    if(x*x+z*z>84*84)return
    outline(c,i,x,z,scale)
    c.fillStyle=i.y>p.y?'#f1a8726c':'#ade7e65c';c.fill()
    c.strokeStyle=i.y>p.y?'#ffbf9bbb':'#b3f4fc98';c.lineWidth=.7;c.stroke()
    if(i.pad){c.fillStyle='#dfffffc8';c.fillRect((i.pad.x-p.x)*scale-1,(i.pad.z-p.z)*scale-1,2.4,2.4)}
 })
 for(const deck of carriers){
   const x=(deck.x-p.x)*scale,z=(deck.z-p.z)*scale
   c.fillStyle='#62defac2';c.fillRect(x-DECK.width*.5*scale,z-DECK.length*.5*scale,DECK.width*scale,DECK.length*scale)
   for(let pad of deck.pads){c.fillStyle='#edffff';c.fillRect(x-1.5,(pad.z-p.z)*scale-1.5,3,3)}
 }
 c.restore()
 c.strokeStyle='#fff5';c.lineWidth=.67;c.setLineDash([2,4]);c.beginPath();c.arc(0,0,31,0,TAU);c.stroke();c.setLineDash([])
 for(let j=0;j<36;j++){
   c.save();c.rotate(j*PI/18-p.yaw)
   c.fillStyle=j%9===0?'#fff':'#ffffffa0';c.fillRect(-.63,-62,1.26,j%9===0?7:2.6)
   if(!j){
     const x=-Math.sin(p.yaw)*68,z=-Math.cos(p.yaw)*68
     c.rotate(p.yaw);c.fillStyle='#fff';c.font='bold 10.5px Bahnschrift,Arial';c.textAlign='center';c.fillText('N',x,z+3.5)
   }
   c.restore()
 }
 c.beginPath();c.moveTo(0,0);c.lineTo(-33,-45);c.arc(0,0,56,-PI*.7,-PI*.3);c.closePath();c.fillStyle='#cdffff24';c.fill()
 if(battle?.field&&!battle.field.current){
    for(const s of [...SECTORS,...battle.field.distant]){
       const d=range(p,s)
       if(d>2250||battle.field.cleared.has(s.id))continue
       c.save();c.rotate(bearing(p,s)-p.yaw);c.translate(0,-clamp(d*.027,9,52))
       c.strokeStyle=s.seed?'#ff7364':'#ffce7c';c.lineWidth=1.7
       c.beginPath();if(s.plain){c.strokeStyle='#76ffcc';c.rect(-3,-3,6,6)}else c.arc(0,0,3,0,TAU);c.stroke();c.restore()
    }
 }
 if(battle)for(const e of battle.enemies){
    const s=clamp(range(e,p)*scale,10,53)
    c.save();c.rotate(bearing(p,e)-p.yaw);c.translate(0,-s);c.rotate(PI/4)
    c.fillStyle=e===battle.target?'#ffce7c':'#ff5346'
    c.strokeStyle='#321829';c.lineWidth=1.2;c.fillRect(-3,-3,6,6);c.strokeRect(-3,-3,6,6)
    c.restore()
 }
 if(t){
   c.save();c.rotate(bearing(p,t)-p.yaw)
   const s=Math.min(range(t,p)*scale,51)
   c.strokeStyle='#ffdb92';c.lineWidth=1;c.setLineDash([3,3]);c.beginPath();c.moveTo(0,0);c.lineTo(0,-s);c.stroke()
   c.translate(0,-s);c.rotate(PI/4);c.fillStyle='#ffba5c';c.fillRect(-3,-3,6,6);c.restore()
 }
 c.fillStyle='#fff';c.beginPath();c.moveTo(0,-9);c.lineTo(6.3,7.5);c.lineTo(0,4);c.lineTo(-6.3,7.5);c.closePath();c.fill()
 c.restore()
}
export class Hud{
 constructor(app){
   this.app=app;this.point=vec();this.last=-1;this.toastTimer=0
   $('hud').innerHTML=`
    <div class="edgeShade"></div>
    <header id="identity"><div class="signature">${emblem}<div><b>云巡</b><small>SKYTRACE</small></div></div><i></i><button data-do="map" id="location"><b id="region">翡翠群峰</b><small id="regionId">VERDANT REACH</small></button></header>
    <button id="skyReport" data-do="world" aria-label="天气与时间" title="天气与时间 · O"><span id="weatherGlyph"></span><b id="skyHour"></b><i></i><span id="skyState"></span><span id="cruiseBadge">自动巡航</span>${kbd('O')}</button>
    <div id="course"><canvas id="tape" role="img" aria-label="航向"></canvas></div>
    <nav id="toolbar">
       <button id="returnFlight" class="tool" data-do="leaveBattle" aria-label="退出战斗" data-hint="返回原航线 · 8">${icon('left',16)}退出${kbd('8')}</button>
       <button id="openTactics" class="tool" data-do="tactics" aria-label="战区地图" data-hint="战区地图 · L">${icon('map',17)}战区${kbd('L')}</button>
       <button id="openBoss" class="tool" data-do="bosses" aria-label="BOSS 挑战" data-hint="BOSS 挑战 · 轻按 B">${icon('titan',18)}BOSS<span>挑战</span>${kbd('B')}</button>
       ${tool('map','map','航图','Tab',true)}
       ${tool('hangar','hangar','机库','K',true)}
       ${tool('transform','jet','机甲变形','X')}
       ${tool('cockpit','cockpit','驾驶舱','Y')}
       <i></i>${tool('photo','cam','摄影','P')}
       ${tool('sound','audio','声音','M')}
       ${tool('settings','settings','设置','T')}
       ${tool('pause','pause','暂停','Esc')}
    </nav>
    ${combatLayout}
    <button id="goal" data-do="map"><div id="mark"><b></b></div><span id="goalName"></span><small id="goalDist"></small></button>
    <div id="reticle"><svg width="72" height="30" viewBox="0 0 72 30" fill="none"><path d="M7 14h14l5 5m20 0 5-5h14" stroke="white" stroke-width="1.4"/><circle cx="36" cy="15" r="2.3" fill="white"/></svg></div>
    <div id="joy"><i></i></div>
    <div id="instruments">
     <div id="stateLine"><span class="chev"></span><b id="state">悬停</b><i></i><span id="throttle">0%</span></div>
     <div class="digits"><b id="velocity">0</b><span>KM/H</span></div>
     <div class="revBar"><i id="revFill"></i></div>
     <div id="altLine">${icon('height',17)}<small>海拔</small><b id="altitude">3,255</b><em>M</em><span id="climbRate"></span></div>
    </div>
    <button id="locator" data-do="map" aria-label="打开航图"><canvas id="radar"></canvas><span>${icon('glide',13)}<b id="odometer">0.00</b> KM</span></button>
    <div id="onboard">
        <div id="launch"><button data-do="land" class="launch">${icon('flight',17)}垂直起飞 ${kbd('F')}</button><button data-do="ground" class="demo landButton">${icon('terrain',18)}地面出击</button><button data-do="frontier" class="demo sortieButton">${icon('fleet',18)}天际战线 ${kbd('9')}</button><button data-do="combat" class="demo">${icon('target',18)}赤隼空战 ${kbd('8')}</button><button data-do="bay" class="demo">${icon('skyline',17)}镜澜海城 ${kbd('5')}</button><button data-do="demo" class="demo">${icon('play',16)}实机演示 ${kbd('J')}</button></div>
        <div id="hints"></div>
    </div>
    <div id="activeHint"></div>
    <div id="demoCaption" hidden></div>
    <div id="task" hidden><div><span id="taskCaption"></span><b id="taskNum"></b></div><strong id="taskTime"></strong><button data-do="cancelMode" aria-label="结束任务">${icon('cross',16)}</button><progress max="14" value="0" id="progress"></progress></div>
    <div id="notify" hidden></div>
    <div id="telemetry" hidden></div>
    <div id="touch">
      <div class="thumb battleTouch"><button id="attackTouch" data-hold="KeyR" aria-label="主武器开火">${icon('target',26)}</button><button id="altTouch" data-hold="Mouse2" aria-label="副武器">${icon('rocket',22)}</button><button data-do="cycleTarget" aria-label="切换目标">${icon('spin',18)}</button></div>
      <div id="stick"><div id="knob"></div></div>
      <div class="thumb leftTools"><button data-hold="KeyW" aria-label="加速">${icon('plus')}</button><button data-hold="KeyS" aria-label="减速">${icon('minus')}</button></div>
      <div class="thumb flightTools"><button data-hold="Space" aria-label="上升">${icon('up')}</button><button data-hold="KeyQ" aria-label="下降">${icon('down')}</button></div>
      <div class="thumb rightTools"><button data-do="transform" aria-label="变形">${icon('jet')}</button><button data-hold="ShiftLeft" aria-label="加力">${icon('boost',28)}</button><button id="brakeTouch" data-hold="KeyE" aria-label="刹车">${icon('stop')}</button></div>
      <button class="touchLand" data-do="land" aria-label="着陆或起飞">${icon('land',17)}</button>
    </div>`
   this.updateSound()
 }
 updateSound(){
   const key=this.app.config.sound?'audio':'quiet'
   const b=document.querySelector('#toolbar [data-do="sound"]')
   b.innerHTML=icon(key)
   b.ariaLabel=this.app.config.sound?'静音':'开启声音'
   b.dataset.hint=b.ariaLabel+'  ·  M'
 }
 updateHints(p,cabin){
   const onFoot=p.grounded||p.jumping,jet=p.jetTarget
   const mouse=this.app.input.look.active
   const mode=(onFoot?'feet':jet?'jet':'air')+(cabin?'-cab':'')+(mouse?'-mouse':'')
   if(this.hintMode===mode)return
   this.hintMode=mode
   $('hud').classList.toggle('inCabin',cabin)
   const keys=onFoot?[
      ['W S','前后'],['A D','平移'],['Shift','喷气前冲'],['E','跳跃'],['F','起飞','land']
   ]:[
      ['W S','油门'],['A D','平移'],['Space Q','升降'],['Shift',jet?'超音速':'加力'],['F','着陆','land']
   ]
   keys.unshift(mouse?['Esc','释放鼠标','back']:['单击','鼠标视角','capture'])
   keys.push(['X',jet?'机甲':'战机','transform'],['Y',cabin?'出舱':'驾驶舱','cockpit'],['H','操作'])
   $('hints').innerHTML=keys.map(([k,label,action])=>keyAction(k,label,action||'controls')).join('')
   $('brakeTouch').ariaLabel=onFoot?'跳跃':'刹停'
   document.querySelector('[data-hold="ShiftLeft"]').ariaLabel=onFoot?'喷气前冲':'加力'
   $('brakeTouch').innerHTML=icon(onFoot?'jump':'stop')
   for(const type of ['transform','cockpit']){
     const b=document.querySelector('#toolbar [data-do="'+type+'"]')
     const active=type==='transform'?jet:cabin
     b.setAttribute('aria-pressed',String(active))
     b.dataset.hint=type==='transform'?(jet?'展开机甲':'变形成战机')+'  ·  X':(cabin?'回到外部视角':'驾驶舱')+'  ·  Y'
   }
 }
 toast(msg,good=false){
   const el=$('message')
   el.textContent=msg
   el.className=good?'toast good':'toast'
   clearTimeout(this.toastTimer)
   this.toastTimer=setTimeout(()=>{el.className=''},2200)
 }
 marker(f,stage){
   const g=f.goal,p=f.p,el=$('goal')
   show('goal',!!g)
   if(!g)return
   const camera=stage.camera,v=this.point.set(g.x-stage.origin.x,g.y,g.z-stage.origin.z).project(camera)
   let x=v.x,y=v.y,back=v.z>1
   if(back){x=angle(bearing(p,g)-p.yaw)>0?2:-2;y=0}
   const outside=back||Math.abs(x)>.88||Math.abs(y)>.62
   const w=innerWidth,h=innerHeight
   if(outside){
     const k=Math.max(Math.abs(x)/.862,Math.abs(y)/.605)
     x/=k;y/=k
   }
   const distText=formatKm(dist(p,g))
   el.style.left=clamp((.5+.5*x)*w,51,w-51)+'px'
   el.style.top=clamp((.5-.5*y)*h,95,h-91)+'px'
   el.classList.toggle('out',outside)
   el.classList.toggle('ring',!!f.race&&!outside)
   el.classList.toggle('dock',f.auto?.type==='land')
   if(outside)el.style.setProperty('--direction',Math.atan2(x,y)+'rad')
   print('goalName',f.race?fixed(f.race.index+1):g.name)
   print('goalDist',distText)
 }
 update(stage,f,now){
   const a=this.app,p=f.p
   const hidden=a.hidden||!!a.panel
   show('hud',!hidden)
   if(hidden)return
   const r=f.race,k=f.region
   const cabin=!!stage.inCabin,walking=p.grounded||p.jumping
   this.updateHints(p,cabin)
   show('demoCaption',!!a.demo)
   if(a.demo){
     const [key,action]=demoCue(a.demo.index,a.demo.dt)
     print('demoCaption',key&&!a.touch?key+'  ·  '+action:action)
   }
   $('hud').classList.toggle('preflight',!a.started&&walking)
   const region=inBay(p)?BAY:REGIONS[k]
   const env=a.weather
   const glyph=env.code===1&&env.solar.night>.64?'moon':WEATHER_ICONS[env.code]
   if(glyph!==this.glyph){this.glyph=glyph;$('weatherGlyph').innerHTML=icon(glyph,16)}
   print('skyHour',env.label);print('skyState',env.name)
   show('cruiseBadge',env.cruising)
   show('skyReport',!a.demo&&!r&&f.mode==='free')
   print('region',region.name);print('regionId',region.en)
   print('state',f.status)
   print('velocity',Math.round(Math.hypot(speedOf(p),p.vertical)*3.6))
   print('altitude',Math.round(p.y+BASE).toLocaleString('en-US'))
   const roc=p.vertical+Math.sin(p.pitch)*p.speed
   print('climbRate',Math.abs(roc)>3?(roc>0?'↑ ':'↓ ')+Math.round(Math.abs(roc)):'')
   print('odometer',(f.odometer*.001).toFixed(2))
   print('throttle',walking?p.platform?.plain!=null?'LAND':p.platform?.city?'BAY 05':p.platform?.runway?'DECK 0'+(k+1):'PAD':p.jetTarget||p.speed>MACH?'M '+(p.speed/MACH).toFixed(2):p.boost>.28?'BOOST':Math.round(clamp(p.throttle/CRUISE)*100)+'%')
   $('revFill').style.transform='scaleX('+clamp(speedOf(p)/(walking?SPRINT:p.jetTarget?JET_MAX:TOP_SPEED),.014,1)+')'
   $('instruments').classList.toggle('boosting',p.boost>.24||p.dash>.24)
   show('reticle',!a.combat&&a.started&&(!walking||a.input.look.active)&&!a.demo&&!cabin)
   show('onboard',!a.combat&&!a.demo&&!r&&!f.auto&&!cabin)
   show('launch',!a.started)
   show('hints',!a.started||a.hint>0)
   show('task',f.mode!=='free'&&!a.demo)
   if(f.mode!=='free'){
     print('taskCaption',r?'穿环计时':'四域远航')
     print('taskNum',r?fixed(r.index)+' / '+r.gates.length:fixed(f.visits)+' / 04')
     print('taskTime',r?timer(r.elapsed+r.penalty):formatKm(range(p,f.target)))
     $('progress').value=r?r.index:f.visits*3.5
   }
   if(a.demo||(cabin&&!f.auto&&!r&&f.goal?.site))show('goal',false)
   else this.marker(f,stage)
   const caption=a.combat?'':a.demo?'demo':f.auto?.type==='land'?'landing':f.auto?'guide':r?'race':cabin?'':!a.started||a.hint>0?'':walking?'takeoff':'help'
   if(caption!==this.caption){
      this.caption=caption
      $('activeHint').innerHTML=({
        demo:`<button data-do="endDemo" class="slim">${icon('play',13)} 结束演示 ${kbd('Esc')}</button>`,
        takeoff:keyAction('F','起飞','land')+keyAction('X','战机','transform')+keyAction('H','操作','controls'),
        landing:keyAction('F','取消着陆','land'),
        guide:keyAction('G','手动接管','auto')+keyAction('F','就近着陆','land'),
        race:keyAction('R','回到上一环','reset')+keyAction('L','结束计时','race'),
        help:keyAction('H','飞行操作','controls')
      })[caption]||''
   }
   $('hud').classList.toggle('killcam',!!a.combat?.finisher)
   if(a.combat)battleReadout(a.combat,stage,a.touch)
   const location=$('locator')
   if(location.dataset.do!==(a.combat?'cycleTarget':'map')){
      location.dataset.do=a.combat?'cycleTarget':'map'
      location.ariaLabel=a.combat?'切换目标':'打开航图'
      this.last=-1
   }
   if(now-this.last>35||this.last<0){
      compass(p,f.goal,p.yaw);if(!cabin)radar(f,a.combat)
      this.last=now
   }
   show('telemetry',a.config.fps)
   if(a.config.fps&&now-(this.framer||0)>420){
     const r=stage.pipe.renderer.domElement
     print('telemetry',Math.round(a.rate)+' FPS   /   '+r.width+' × '+r.height)
     this.framer=now
   }
 }
}
