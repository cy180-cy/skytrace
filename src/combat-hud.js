import {icon,kbd} from './icons.js'
import {WEAPONS,ALT_TIME} from './arsenal.js'
import {CUTS} from './blade.js'
import {REALMS,bestKey} from './realms.js'
import {SECTORS,sectorOf} from './frontier.js'
import {vec} from './graphics.js'
import {BASE} from './world.js'
import {speedOf} from './locomotion.js'
import {WAVES,SHIELD,ARMOR,ROUNDS,RELOAD} from './combat.js'
import {angle,bearing,dist,clamp,fixed,PI,TAU,timer} from './math.js'

export const combatLayout=`
 <section id="combatHud" aria-label="战斗仪表">
   <canvas id="targetMarks" aria-hidden="true"></canvas>
   <div id="hitShade"></div>
   <div id="sortie">
     <div class="sortieTitle">${icon('target',26)}<strong id="missionTitle">赤隼行动</strong><i></i><b id="sortieWave"></b><span id="waveTotal">/ 03</span></div>
     <div class="sortieSub"><span id="waveTitle"></span><i></i><span id="countLabel">击落</span><b id="downCount"></b><i class="sortiePoints"></i><b id="points"></b><span class="sortiePoints">分</span></div>
     <div id="missionGoal"></div>
     <div id="cityHP"><span>中枢</span><div class="combatTrack"><i id="cityBar"></i></div><b id="cityValue"></b></div>
   </div>
   <div id="finisher"><div><small>SKYTRACE　/　CONFIRMED</small><strong id="finishText"></strong></div></div>
   <div id="preEngage">
     <button data-hold="KeyR" class="launch">${icon('target',20)}<span id="openFire">按住左键或 R 开火</span></button>
     <span id="battleTip"></span>
   </div>
   <section id="bossVital" hidden aria-label="首领生命值">
      <div class="bossLine">${icon('titan',19)}<strong id="bossName"></strong><span id="bossMode"></span><b id="bossHP"></b></div>
      <div class="bossMeter"><i id="bossFill"></i></div>
      <div id="bossTelegraph"></div>
   </section>
   <div id="bossEntrance" hidden>
      <small id="entryRegion"></small><strong id="entryName"></strong>
      <button data-do="launch">跳过出场 ${kbd('Enter')} ${icon('right',14)}</button>
   </div>
   <div id="combatNotice" role="status" aria-live="polite"></div>
   <div id="combatShield" class="battleReadout">
     <div><span id="combatVelocity"></span><i></i><span id="combatHeight"></span></div>
     <div class="barRow">${icon('shield',16)}<span id="shieldName">护盾</span><span id="invincible">无敌</span><b id="shieldValue"></b></div><div class="combatTrack"><i id="shieldBar"></i></div>
     <div class="barRow">${icon('armor',16)}装甲<b id="armorValue"></b></div><div class="combatTrack"><i id="armorBar"></i></div>
   </div>
   <div id="combatWeapons" class="battleReadout">
      <div id="lockState"></div>
      <div class="barRow"><span id="weaponIcon"></span><span id="weaponLabel">双联机炮</span><b id="heatValue"></b></div><div class="combatTrack" id="weaponTrack"><i id="heatBar"></i></div>
      <div class="barRow altRow"><span id="altIcon"></span><span id="altLabel"></span><b id="altValue"></b></div><div id="rack"><i></i><i></i><i></i></div>
   </div>
   <div id="combatKeys">
     <div id="bladeCue" hidden>${icon('sword',16)}<b id="cutName"></b><span id="cutStage"></span></div>
     <div class="weaponRow">
       ${WEAPONS.map((w,i)=>`<button data-do="weapon${i}" aria-label="${w.name}" data-hint="${w.desc}">${kbd(i+1)}${icon(w.icon,19)}<span>${w.short}</span></button>`).join('')}
       <button data-do="land" id="combatLand" data-hint="F 着陆或起飞 · 空格上升 · Q 下降">${kbd('F')}<i id="landingIcon"></i><span id="landingLabel"></span></button>
     </div>
     <div class="quickRow">
       <button data-do="cycleTarget">${kbd('Tab')} 换目标</button>
       <button data-do="auto">${kbd('G')}<span id="trackLabel">自动跟踪</span></button>
       <button data-do="dashL" aria-label="向左闪避">${icon('left',15)}</button>
       <span id="dashLabel"></span>
       <button data-do="dashR" aria-label="向右闪避">${icon('right',15)}</button>
     </div>
   </div>
 </section>`

const point=vec(),el=id=>document.getElementById(id)
const text=(id,value)=>{const f=el(id);if(f.textContent!==String(value))f.textContent=value}
const bar=(id,k)=>{el(id).style.transform='scaleX('+clamp(k)+')'}
const alert='#ff7459',ready='#8dffef',gold='#ffcd78'
function stroke(c,x1,y1,x2,y2){
 c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
}
function arc(c,x,y,r,a=0,b=TAU){
 c.beginPath();c.arc(x,y,r,a,b);c.stroke()
}
function caption(c,label,x,y,color='#fff'){
 const w=c.measureText(label).width+14
 c.save()
 c.shadowBlur=0;c.fillStyle='rgba(7,21,34,.82)'
 c.beginPath();c.roundRect(x-w/2,y-10,w,20,3);c.fill()
 c.fillStyle=color;c.fillText(label,x,y+.5)
 c.restore()
}
function bracket(c,x,y,s,h,color,chosen,progress){
 const len=clamp(s*.27,6,16)
 c.strokeStyle=color;c.lineWidth=chosen?2.1:1.32
 c.beginPath()
 for(const dx of [-1,1])for(const dy of [-1,1]){
    c.moveTo(x+dx*(s-len),y+dy*h)
    c.lineTo(x+dx*s,y+dy*h);c.lineTo(x+dx*s,y+dy*(h-len))
 }
 c.stroke()
 if(chosen&&progress>0){
   c.lineWidth=1.6
   c.beginPath()
   for(const dx of [-1,1]){
     c.moveTo(x+dx*(s+5),y-h*progress*.53)
     c.lineTo(x+dx*(s+5),y+h*progress*.53)
   }
   c.stroke()
 }
}
function marks(b,stage){
 const canvas=el('targetMarks'),dpr=clamp(devicePixelRatio,1,1.75),w=innerWidth,h=innerHeight
 const c=canvas.getContext('2d'),cam=stage.camera,o=stage.origin
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
 }
 c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
 const p=b.flight.p,cx=w/2,cy=h/2,small=w<600||h<490
 c.textAlign='center';c.textBaseline='middle'
 c.shadowColor='rgba(0,14,34,.89)';c.shadowBlur=3;c.shadowOffsetY=1
 c.font='bold '+(small?10:12)+'px Bahnschrift, "Microsoft YaHei", sans-serif'
 const project=e=>point.set(e.x-o.x,e.y,e.z-o.z).project(cam)
 const boxes=[]
 function draw(e){
   const pt=project(e),d=dist(e,p),selected=e===b.target
   let x=cx+pt.x*cx,y=cy-pt.y*cy
   const back=pt.z>1||pt.z< -1
   const color=selected?(b.locked?ready:gold):alert
   const label=e.spec.name+(e.relay&&e.aim?' · 进攻中枢':e.rage?' · 狂暴':e.broken?' · 破甲':'')+'   '+Math.round(d)+' m'
   if(back||Math.abs(pt.x)>.94||Math.abs(pt.y)>.69){
      const a=back?Math.sign(angle(bearing(p,e)-p.yaw)||1)*PI*.5:Math.atan2(x-cx,cy-y)
      const scale=Math.max(Math.abs(Math.sin(a))/(cx*.84),Math.abs(Math.cos(a))/(cy*.53))
      x=cx+Math.sin(a)/scale;y=cy-Math.cos(a)/scale
      c.save();c.translate(x,y);c.rotate(a);c.fillStyle=color
      c.beginPath();c.moveTo(0,-10);c.lineTo(8,6);c.lineTo(0,2);c.lineTo(-8,6);c.closePath();c.fill()
      c.restore()
      if(selected)caption(c,Math.round(d)+' m',clamp(x,34,w-34),y+19,color)
      return
   }
   const projected=h*.5*e.spec.scale/(Math.tan(cam.fov*PI/360)*Math.max(22,cam.position.distanceTo(point.set(e.x-o.x,e.y,e.z-o.z))))
   let r=clamp(projected*12.9+4,small?18:24,Math.min(w*.185,h*.23)),ry=r*.72
   const adjacent=boxes.some(q=>Math.abs(q.x-x)<r+q.r+5&&Math.abs(q.y-y)<ry+q.r*.72+29)
   if(adjacent&&!selected){
     c.fillStyle=alert;c.beginPath();c.moveTo(x,y-ry+4);c.lineTo(x-5,y-ry-3);c.lineTo(x+5,y-ry-3);c.fill()
     return
   }
   boxes.push({x,y,r})
   bracket(c,x,y,r,ry,color,selected,selected?b.lock:0)
   if(e.spec.boss){
      caption(c,Math.round(d)+' m',clamp(x,34,w-34),y+ry+16,color)
      return
   }
   const width=clamp(r*1.54,small?42:58,112),by=y-ry-8
   c.fillStyle='#06162cce';c.fillRect(x-width*.5-2,by-1,width+4,6)
   c.fillStyle=e.flash>.3?'#fff':e.spec.boss?gold:'#ff604e'
   c.fillRect(x-width*.5,by,width*clamp(e.hp/e.spec.hp),4)
   if(selected||!small)caption(c,label,clamp(x,65,w-65),by-14,selected?'white':'#ffd6cf')
 }
 if(b.finisher||b.phase==='arrival')return
 if(b.target)draw(b.target)
 for(const e of b.enemies)if(e!==b.target)draw(e)
 for(const f of b.effects)if(f.type==='damage'){
    const pos=project(f)
    if(pos.z>1||Math.abs(pos.x)>1||Math.abs(pos.y)>1)continue
    c.save()
    c.globalAlpha=clamp((f.life-f.age)*3.1)
    const k=1+.23*(1-clamp(f.age*6))
    c.font='bold '+Math.round((f.heavy?23:17)*k)+'px Bahnschrift, Arial'
    const x=cx+pos.x*cx+(small?25:45)+f.age*28,y=cy-pos.y*cy-16-f.age*54
    c.fillStyle=f.heavy?gold:'#edffff';c.strokeStyle='#112032a6';c.lineWidth=3.6
    c.strokeText(f.amount,x,y);c.fillText(f.amount,x,y);c.restore()
 }else if(f.type==='blast'){
    const pos=project(f)
    if(pos.z>1||Math.abs(pos.x)>1)continue
    c.globalAlpha=clamp((f.life-f.age)*2.1)
    caption(c,'击破   +'+f.value,cx+pos.x*cx,cy-pos.y*cy-25-f.age*56,gold)
    c.globalAlpha=1
 }
 if(!b.view.back&&!b.intermission){
   c.lineWidth=1.68;c.strokeStyle=b.hit>0?'#fff':b.onTarget?ready:'#f0faff'
   const r=small?9:12
   c.fillStyle='#fff';c.beginPath();c.arc(cx,cy,1.7,0,TAU);c.fill()
   for(let i=0;i<4;i++){
      const a=i*PI/2
      arc(c,cx,cy,r,a-.42,a+.42)
      if(i%2===0)stroke(c,cx+Math.cos(a)*(r+4),cy,cx+Math.cos(a)*(r+14),cy)
      if(b.hit>0){
         const x=Math.cos(a+PI/4),y=Math.sin(a+PI/4)
         stroke(c,cx+x*5,cy+y*5,cx+x*13,cy+y*13)
      }
   }
   if(b.systems.charge){
      c.strokeStyle='#ddb5ff';c.lineWidth=3.2
      arc(c,cx,cy,r+10,-PI*.5,TAU*b.systems.charge-PI*.5)
      caption(c,'蓄力  '+Math.floor(b.systems.charge*100)+'%',cx,cy+44,'#e5ceff')
   }else if(b.heat>.52&&b.systems.weapon!==3){
      c.strokeStyle=b.cool?'#ff6749':gold;c.lineWidth=2.25
      arc(c,cx,cy,r+6,.24*PI,(.24+.52*b.heat)*PI)
   }
 }
}
function bossHud(b){
 const e=b.enemies.find(e=>e.spec.boss),r=b.duel||REALMS[3],intro=b.phase==='arrival'
 const hud=el('combatHud'),barBox=el('bossVital')
 hud.classList.toggle('presenting',intro)
 hud.classList.toggle('duelActive',!!e)
 barBox.hidden=!e||intro
 el('bossEntrance').hidden=!intro
 if(!e)return
 if(hud.dataset.realm!==r.id){
    hud.dataset.realm=r.id;hud.style.setProperty('--accent',r.tint)
 }
 const name=r.title+' · '+r.name
 if(intro){
    text('entryName',name)
    text('entryRegion','领域 '+fixed(r.index+1)+'　/　'+r.region)
    return
 }
 text('bossName',name)
 text('bossMode',e.rage?'狂暴':e.broken?'破甲':'')
 barBox.classList.toggle('rage',e.rage)
 barBox.classList.toggle('charging',!!(e.aim||e.burst))
 text('bossHP',Math.ceil(e.hp)+' / '+e.spec.hp)
 bar('bossFill',e.hp/e.spec.hp)
 const skill=b.duel?(e.rage?r.enraged:r.skill):'追踪齐射'
 text('bossTelegraph',e.aim?skill+'　·　蓄力 '+Math.ceil(100*e.charge)+'%':e.burst?skill+'　·　闪避！':skill)
}
export function battleReadout(b,stage,touch){
 bossHud(b)
 const p=b.flight.p,readyState=b.phase==='ready',notice=el('combatNotice')
 el('preEngage').hidden=!readyState
 el('combatKeys').classList.toggle('fighting',!readyState)
 const w=b.systems,weapon=WEAPONS[w.weapon],field=b.field,s=field?.current
 el('preEngage').classList.toggle('groundBrief',!!s?.plain)
 const duel=b.duel,exit=el('returnFlight'),key=field||duel?'9':'8'
 if(exit.querySelector('kbd').textContent!==key){
    exit.querySelector('kbd').textContent=key
 }
 exit.dataset.hint=field?'自由飞行 · 9':'返回原航线 · '+key
 const sector=sectorOf(s)
 const done=field?SECTORS.filter(item=>field.cleared.has(item.id)).length:0
 text('missionTitle',duel?'BOSS 挑战':field?s?.name||'天际战线':'赤隼行动')
 text('sortieWave',duel?fixed(duel.index+1):field?fixed(sector>=0?sector+1:done):fixed(b.wave+1));text('waveTotal',duel||field&&sector>=0?'/ 05':field?'/ 10':'/ 03')
 text('waveTitle',duel?duel.region:field?s?REALMS[sector]?.region||'巡逻遭遇':field.guide?'领航中':'巡航中':WAVES[b.wave].title)
 text('countLabel',duel?'用时':s?.plain?'击破':'击落')
 text('downCount',duel?timer(b.clearTime??b.time).slice(0,-1):fixed(b.kills));text('points',b.score.toLocaleString('en-US'))
 const best=duel&&b.flight.stats[bestKey(duel)]
 text('missionGoal',duel?best?'最快击破　'+timer(best):'':s?s.task+'　'+(b.rollCall-b.enemies.length)+' / '+b.rollCall:field?.guide?field.guide.name+'　'+(dist(field.guide,p)/1000).toFixed(1)+' km':field?'自由巡航　·　雷达搜索中':'')
 el('cityHP').hidden=s?.type!=='city'
 if(s?.type==='city'){text('cityValue',Math.ceil(field.integrity)+'%');bar('cityBar',field.integrity/100)}
 if(b.finisher)text('finishText',b.finisher.name+'　已击破')
 const sword=w.weapon===3,blade=w.blade,move=blade.swing?.move||blade.chain
 text('openFire',sword?touch?'点按轻击 · 连点三连斩':'左键轻击 · 右键重击':touch?'按住开火  ·  '+weapon.short:w.weapon===2?'按住左键或 R 蓄力':'按住左键或 R 开火')
 text('battleTip',touch?sword?'连点轻击三连斩　·　重击下劈':weapon.alt+'　·　拖动右侧瞄准':sword?s?.type==='ground'?'地面突进斩 J　·　空格升空　·　F 起降':'连点左键三连斩　·　J 突进斩':'右键'+weapon.alt+'　·　空格升 / Q 降')
 const landing=b.flight.auto?.type==='land',grounded=p.grounded||p.jumping
 const landLabel=grounded?'起飞':landing?'取消':'着陆'
 if(el('landingLabel').textContent!==landLabel){
    text('landingLabel',landLabel)
    el('combatLand').setAttribute('aria-label',landing?'取消着陆':landLabel)
    el('landingIcon').innerHTML=icon(grounded?'flight':landing?'cross':'land',17)
    el('combatLand').classList.toggle('approach',landing)
 }
 text('trackLabel',!b.tracking?'手动瞄准':b.disengaged?'恢复跟踪':b.manual?'手动接管':'自动跟踪')
 text('weaponLabel',weapon.name)
 const deck=grounded&&p.platform?.plain==null
 text('dashLabel',deck?'Shift 喷气':w.dashWait?'闪避 '+w.dashWait.toFixed(1):touch?'闪避':'双击 A / D')
 el('dashLabel').classList.toggle('dim',!!w.dashWait)
 const controls=el('combatKeys')
 controls.classList.toggle('onDeck',deck)
 if(controls.dataset.selected!==String(w.weapon)){
    controls.dataset.selected=w.weapon
    for(let i=0;i<4;i++)controls.querySelector('[data-do="weapon'+i+'"]').setAttribute('aria-pressed',String(i===w.weapon))
    el('weaponIcon').innerHTML=icon(weapon.icon,16)
    el('attackTouch').innerHTML=sword?'轻击':icon('target',26)
    el('altTouch').innerHTML=sword?'重击':icon(weapon.symbol,22)
    el('altIcon').innerHTML=icon(weapon.symbol,16)
    el('rack').classList.toggle('single',w.weapon!==0)
    el('attackTouch').setAttribute('aria-label',sword?'轻击':'主武器开火')
    el('altTouch').setAttribute('aria-label',sword?'重击':weapon.alt)
 }
 const cue=el('bladeCue')
 cue.hidden=!move
 if(move){
    cue.classList.toggle('heavy',move===4)
    text('cutName',CUTS[move].name)
    text('cutStage',move===4?'重击':'连击 '+move+' / 3')
 }
 const reload=Math.max(.1,RELOAD-b.reload).toFixed(1)
 const wait=w.weapon===0?b.missileDelay:w.altWait[w.weapon]
 const waitText=Math.max(.1,wait).toFixed(1)+' s'
 text('altLabel',(touch?'':'右键 · ')+weapon.alt)
 el('invincible').hidden=!b.invincible
 el('combatShield').classList.toggle('guarding',b.guard>0)
 text('shieldName',b.shield>=SHIELD?'护盾':b.recover>0?b.shield?'护盾':'护盾破损':'护盾恢复中')
 text('shieldValue',Math.ceil(b.shield));text('armorValue',Math.ceil(b.armor))
 text('combatVelocity',Math.round(Math.hypot(speedOf(p),p.vertical)*3.6)+' km/h')
 text('combatHeight',Math.round(p.y+BASE)+' m')
 bar('shieldBar',b.shield/SHIELD);bar('armorBar',b.armor/ARMOR)
 el('combatShield').classList.toggle('critical',b.armor<32)
 el('hitShade').style.opacity=String(Math.max(0,b.hurt*1.55))
 el('hitShade').classList.toggle('breached',b.shield===0)
 const bladeState=p.jet>.24?'展开机甲':move===4?'重击':move?'连击 '+move+' / 3':'连点三连斩'
 text('heatValue',sword?bladeState:w.charge?'蓄力 '+Math.floor(w.charge*100)+'%':b.cool?'冷却 '+b.cool.toFixed(1)+' s':'热量 '+Math.round(b.heat*100)+'%')
 bar('heatBar',sword?Math.min(1,move/3):w.charge||b.heat)
 el('weaponTrack').classList.toggle('sword',sword)
 el('weaponTrack').classList.toggle('heavy',sword&&move===4)
 el('combatWeapons').classList.toggle('hot',!sword&&(b.heat>.79||b.cool>0))
 text('altValue',w.weapon===0?b.ammo?b.ammo+' / '+ROUNDS:reload+' s':sword?'无冷却':wait?waitText:'就绪')
 for(const [i,cell] of [...el('rack').children].entries()){
    const amount=w.weapon===0?i<b.ammo?1:i===b.ammo?b.reload/RELOAD:0:wait?1-wait/ALT_TIME[w.weapon]:1
    cell.style.setProperty('--loaded',(amount*100)+'%')
 }
 const lock=el('lockState')
 const farLaser=w.weapon===1&&b.target&&dist(p,b.target)>460+b.target.spec.radius
 let state=weapon.alt+'就绪'
 if(w.weapon===0&&!b.ammo)state='导弹装填中'
 else if(wait)state=weapon.alt+'　'+waitText
 else if(sword)state=touch?'轻击连斩 · 重击下劈':'左键轻击 · 右键重击'
 else if(farLaser)state='激光射程外 · W 靠近'
 else if(b.target&&!b.clear)state='视线受阻 · 调整位置'
 else if(w.weapon===0)state=b.onTarget||b.locked?'追踪导弹 · 已瞄准':'双发导弹 · 直射'
 text('lockState',state)
 lock.classList.toggle('locked',!wait&&!farLaser&&(w.weapon!==0||b.ammo>0))
 let warning=''
 if(!readyState){
    if(landing)warning='自动着陆　·　F 取消'
    else if(b.enemies.some(e=>e.relay&&e.aim))warning='中枢被锁定　/　优先拦截'
    else if(!b.invincible&&b.enemies.some(e=>!e.relay&&(e.aim&&e.attack<=.45||e.burst>0)))warning=touch?'现在横移闪避':'现在闪避　/　A 或 D'
    else if(b.intermission)warning=duel?'首领已击破':field?'战区已肃清':b.wave===2?'空域已肃清':'本波清除　/　下一波 '+Math.ceil(b.intermission)+' s'
    else if(!b.invincible&&b.danger>.05)warning='敌机瞄准中　/　准备变向'
    else if(!sword&&b.cool>0)warning='武器过热　/　冷却 '+b.cool.toFixed(1)+' s'
    else if(b.enemies.some(e=>e.rage)&&b.effects.some(f=>f.type==='surge'))warning=b.enemies.find(e=>e.rage).spec.name+'进入狂暴'
    else if(field?.notice>0)warning=field.message
    else if(field&&b.disengaged&&s&&!b.flight.auto)warning='已解除跟踪　/　按 G 重新接敌'
    else if(b.waveTime<1.33&&b.wave>0)warning='第 '+(b.wave+1)+' 波　/　'+WAVES[b.wave].title
 }
 notice.hidden=!warning
 notice.classList.toggle('danger',!landing&&(b.enemies.some(e=>(!b.invincible||e.relay)&&(e.aim||e.burst>0))||(!b.intermission&&b.cool>0)))
 text('combatNotice',warning)
 marks(b,stage)
}
