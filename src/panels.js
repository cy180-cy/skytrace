import {icon,kbd,emblem,tool} from './icons.js'
import {bossBook,bossOffer,bossResult} from './boss-ui.js'
import {tacticalMap} from './tactics.js'
import {FRAMES,PAINT,FINISH} from './mech.js'
import {REGIONS} from './world.js'
import {BAY,inBay} from './bay.js'
import {clamp,formatKm,timer,fixed} from './math.js'
import {Atlas} from './map.js'
import {QUALITY} from './post.js'
import {LIMITS,rank} from './flight.js'
import {Hangar,views} from './hangar.js'
import {WEATHER,WEATHER_ICONS,HOURS,PERIODS,CYCLE_NAMES} from './weather.js'
import {$,print} from './hud.js'
const TABS=[['map','map','航图'],['hangar','hangar','机库'],['stats','stats','飞行日志'],['settings','settings','设置'],['controls','help','操作']]
const sub=(en,title)=>`<div class="heading"><small>${en}</small><h2>${title}</h2></div>`
export const button=(action,glyph,label,primary=false,attrs='')=>`<button type="button" data-do="${action}" class="${primary?'primary':'slim'}" ${attrs}>${glyph?icon(glyph,18):''}${label}</button>`
const keys=(pairs)=>pairs.map(([k,v])=>`<div class="pair"><span>${v}</span><div>${k.split(' ').map(kbd).join(' ')}</div></div>`).join('')
const groups=[
 ['地面与飞行',[['W S','前后 / 油门'],['A D','左右平移'],['← →','左右转向'],['↑ ↓','抬头 / 俯冲'],['Space Q','上升 / 下降'],['Shift','喷气 / 加力'],['E','起跳 / 刹停'],['X','机甲 ⇄ 战机'],['Z .','左 / 右横滚'],['U','翻身折返']]],
 ['导航与挑战',[['F','着陆 / 起飞'],['G','领航 / 接管'],['Tab','打开航图'],['1 2 3 4','切换空域'],['L','计时 / 退出'],['R','复位 / 回上一环'],['J','飞行演示']]],
 ['机体与镜头',[['K','机库换装'],['Y','驾驶舱 / 返回'],['C','切换镜头'],['B','轻按挑战 BOSS / 按住回望'],['P','摄影模式'],['V','仪表显隐'],['M','静音开关'],['T H','设置 / 操作'],['Esc','暂停 / 返回']]]
]
const fmtColor=n=>'#'+n.toString(16).padStart(6,'0')
const combatKeys=[
 ['武器与瞄准',[['1 2 3 4','机炮 / 激光 / 电磁炮 / 光剑'],['左键 R','开火 / 光剑轻击连斩'],['右键','导弹 / 闪电 / 磁暴弹 / 重劈'],['J','光剑突进斩'],['Tab','切换目标'],['G','自动跟踪开关'],['L','空中 / 地面战区'],['9','天际战线开关'],['8','三波拦截开关']]],
 ['机动与起降',[['F','着陆 / 起飞'],['W S','前进 / 后退'],['A D','横移 / 双击侧闪'],['Space Q','上升 / 下降'],['Shift','喷气加力'],['E','起跳 / 刹停'],['X','变形'],['Z .','左右横滚'],['U','翻身折返']]],
 ['视角与仪表',[['C','切换镜头'],['Y','驾驶舱'],['B','轻按挑战 BOSS / 按住回望'],['P','摄影'],['O','天气与时间'],['I','飞行日志'],['M','静音'],['Esc','暂停 / 返回']]]
]
function toggle(c,k,label){
 return `<button class="switchRow" role="switch" aria-checked="${c[k]}" data-do="toggle-${k}"><span>${label}</span><i></i></button>`
}
function slider(key,label,val,min,max,step=1,unit=''){
 return `<label class="adjust"><span>${label}</span><input type="range" id="${key}" value="${val}" min="${min}" max="${max}" step="${step}"/><output id="${key}Val">${val}${unit}</output></label>`
}
export class Panels{
 constructor(app){this.app=app;this.map=new Atlas(app);this.workshop=null}
 zoomMap(s){this.map.zoomBy(s)}
 resize(){
    if(this.app.panel==='map')this.map.draw()
    if(this.app.panel==='settings')this.resolution()
    if(this.app.panel==='hangar')this.hangarBounds()
 }
 resolution(){
    const {width,height,samples}=this.app.stage.pipe.rt
    const label=this.app.config.quality===0?'动态':'固定'
    print('resolution',label+'　'+width+' × '+height+'　·　'+(samples?samples+'× MSAA':'边缘平滑'))
 }
 open(panel){
    const app=this.app,old=app.panel
    if(!panel){this.close();return}
    if(panel==='hangar'&&!this.workshop)this.workshop=new Hangar(app.stage,app.config)
    app.input.clear();app.panel=panel;app.dirty=true
    $('hud').hidden=true;$('message').className=''
    const o=$('overlay')
    o.hidden=false;o.className='show-'+panel
    const single=['photo','result','pause','world','debrief','tactics','bosses','bossOffer'].includes(panel)
    const tabs=TABS.map(([id,i,t])=>`<button data-do="${id}" class="${id===panel?'selected':''}">${icon(i,18)}${t}</button>`).join('')
    const header=`<div class="menuTop"><button class="brandLink" data-do="pause">${emblem}<span>云巡</span></button><div class="tabs">${tabs}</div><button data-do="back" class="close">${icon('cross',18)}<span>返回飞行</span>${kbd('Esc')}</button></div>`
    o.innerHTML=(single?'':header)+`<div id="workspace"></div>`
    if(panel==='map')this.drawAtlas()
    else this[panel]()
 }
 close(){
   const app=this.app
   app.panel='';$('overlay').hidden=true
   $('overlay').innerHTML=''
   app.dirty=true;app.force=true;app.input.clear()
   app.save();app.last=performance.now()
 }
 bosses(){bossBook(this.app,$('workspace'))}
 bossOffer(){bossOffer(this.app,$('workspace'))}
 tactics(){tacticalMap(this.app.combat,$('workspace'))}
 pause(){
    const a=this.app,f=a.flight
    if(a.combat){
       const b=a.combat
       $('workspace').innerHTML=`<section class="sheet pausePanel">
         <div class="sectionLabel">${icon('target',16)}　${b.duel?b.duel.title+' · '+b.duel.name:b.field?(b.field.current?.name||'天际战线'):'赤隼行动　/　 第 '+(b.wave+1)+' 波'}</div>
         <h2>战斗暂停</h2><p>已击破 ${b.kills} 个目标　 /　 ${timer(b.time)}</p>
         ${button('back','play','继续作战',true)}
         <div class="manager">${[['controls','help','操作'],['settings','settings','设置'],['photo','cam','摄影']].map(([v,i,s])=>`<button data-do="${v}">${icon(i,19)}${s}</button>`).join('')}</div>
         <div class="menuLinks">
            ${b.field?'<button data-do="tactics">'+icon('map',17)+'选择战区'+kbd('L')+'</button>':''}
            <button data-do="bosses">${icon('titan',17)}BOSS 挑战${kbd('B')}</button>
            <button data-do="restartCombat">${icon('restart',17)}重新出击</button>
            <button data-do="leaveBattle">${icon('glide',17)}${b.field?'退出战线':'返回原航线'}${kbd(b.field||b.duel?'9':'8')}</button>
         </div></section>`
       return
    }
    $('workspace').innerHTML=`<section class="sheet pausePanel">
       <div class="sectionLabel">${icon('pause',15)}  FLIGHT PAUSED</div>
       <h2>飞行暂停</h2>
      <p>${(inBay(f.p)?BAY:REGIONS[f.region]).name}　/　${(f.odometer/1000).toFixed(2)} km</p>
       ${button('back','play','继续飞行',true)}
       <div class="manager">
         ${[['map','map','航图'],['hangar','hangar','机库'],['photo','cam','摄影'],['stats','stats','日志'],['controls','help','操作'],['settings','settings','设置']].map(([v,i,s])=>`<button data-do="${v}">${icon(i,19)}${s}</button>`).join('')}
       </div>
       <div class="menuLinks">
        <button data-do="bosses">${icon('titan',17)}BOSS 挑战${kbd('B')}</button>
        <button data-do="ground">${icon('terrain',17)}地面出击</button>
        <button data-do="frontier">${icon('fleet',17)}天际战线${kbd('9')}</button>
        <button data-do="combat">${icon('target',17)}赤隼空战${kbd('8')}</button>
        ${[['race','time',f.race?'结束计时':'穿环计时','L'],['tour','tour',f.mode==='tour'?'结束远航':'四域远航',''],['demo','play','飞行演示','J'],['reset','restart',f.race?'返回上一环':'重返起点','R']].map(([v,i,s,k])=>`<button data-do="${v}">${icon(i,17)}${s}${k?kbd(k):''}</button>`).join('')}
       </div>
    </section>`
 }
 controls(){
    if(this.app.combat){
       $('workspace').innerHTML=`<section class="sheet controlsPanel">${sub('SKYTRACE  /  ARSENAL','战斗操作')}
         <div class="helpGrid">${combatKeys.map(([title,list])=>`<section><h3>${title}</h3>${keys(list)}</section>`).join('')}</div>
         <div class="tips">
         <p><strong>瞄准</strong> 移动鼠标后可连续转身，停手时保持朝向。按 G 恢复跟踪，Tab 切换并跟踪目标。无法锁定指针时，移到左右边缘可持续转动，往回移就停。按住中键可移回指针。</p>
         <p><strong>光剑</strong> 按 4 装备。左键轻击，连续点击打出横斩、回撩、破空斩。右键重劈。可提前输入下一击，无额外冷却。自动跟踪时可贴近前方 190 m 内的目标，地面突进会贴着地形前进，手动瞄准时按 J 突进。</p>
         <p><strong>武器</strong> 数字键或滚轮换武器。机炮、激光松开散热。电磁炮按住蓄力，松开发射，满蓄力自动贯穿。Shift 加滚轮调镜头距离。</p>
         <p><strong>右键</strong> 机炮发射双发导弹，瞄准后追踪，最多 3 组，每 4.8 秒补一组。激光放出连锁闪电，最多击中 4 个目标。电磁炮发射磁暴弹，在命中点周围 105 m 造成爆炸伤害。</p>
         <p><strong>陆战</strong> 按 L 切换至地面战区。空格升空，Q 下降，F 起飞或着陆，进场时再按 F 取消。按 E 在地面跳跃，在空中刹停。</p>
         <p><strong>BOSS</strong> 轻按 B 任选首领。每个固定战区清空后也能直接挑战。按 9 退出挑战，回到先前的位置。</p>
         <p><strong>战线</strong> L 选战区。按 X 变形后持续加力能甩开追兵，G 恢复跟踪，9 回自由飞行。</p>
         <p><strong>无敌版</strong> 己方机甲永久免伤，护盾与装甲始终满值。海城中枢仍需保护，蓄力光线会指向敌方瞄准的位置。</p>
         <p><strong>触屏</strong> 左摇杆横移或调油门，右侧空白处拖动瞄准。持剑时点轻击或重击，持枪时按靶心连射，旁边的副武器按钮随武器切换。环形箭头切换目标。</p>
         </div></section>`
       return
    }
    $('workspace').innerHTML=`<section class="sheet controlsPanel">${sub('FLIGHT MANUAL','飞行操作')}
      <div class="helpGrid">${groups.map(([title,list])=>`<section><h3>${title}</h3>${keys(list)}</section>`).join('')}</div>
      <div class="tips"><p><strong>天际战线</strong> 9 开关天际战线，L 选空中或地面战区，1–4 换武器，J 突进斩。光剑左键轻击，连点三连斩，右键重击。按 X 变形后按住 Shift 可脱战。</p><p><strong>赤隼空战</strong> 8 进入或退出。持枪时按住左键或 R 连射，右键使用当前武器的副攻击，Tab 切换目标，G 开关自动跟踪。出现红线时按 A / D 横移闪避。</p>
      <p><strong>鼠标</strong> 单击画面后可左右连续转身，上下控制俯仰。Esc 释放，滚轮调节距离。无法锁定时，移到左右边缘可持续转动，往回移就停。按住右键可移回指针。</p>
      <p><strong>起步</strong> W / S 前后，A / D 平移。点按 Shift 短冲，按住持续喷气，按 S 收力后退。空格上升，Q 下降，E 起跳，F 起飞或着陆。</p>
      <p><strong>海城</strong> 5 前往镜澜海城，6 换天气，7 换时段。按 O 打开面板，点「自动巡航」让天气和昼夜一起变化。</p>
      <p><strong>战机</strong> 按 X 变形，长按 Shift 突破音障。空中长按 E 展开机甲并悬停，按 F 自动着陆。</p>
      <p><strong>触屏</strong> 左摇杆行走或转向，右侧拖动环视。加减键控制油门，战机图标切换形态。</p>
      <p><strong>穿环</strong> 依次穿过 14 道光环。漏环或按 R 会回到上一环并加时 3 秒，可在设置中关闭辅助转向。</p></div>
    </section>`
 }
 world(){
    const w=this.app.weather
    const group=(label,items,iconList,action)=>`<div class="envOptions" data-pick="${action}" role="group" aria-label="${label}">${items.map((s,i)=>`<button data-do="${action+i}" aria-pressed="false">${iconList?icon(iconList[i],18):''}${s}</button>`).join('')}</div>`
    $('workspace').innerHTML=`<section class="envSide" aria-label="天气与时间">
      <header><div><small>SKYTRACE &nbsp;/&nbsp; ATMOSPHERE</small><h2>天气与时间</h2></div>
        <button data-do="back" class="tool" aria-label="关闭天气面板">${icon('cross',18)}</button></header>
        <div class="envTime"><output id="localClock"></output><span id="liveWeather"></span>
          <button id="skyCruise" data-do="skyCruise" aria-pressed="true">${icon('spin',15)}自动巡航</button>
        </div>
      <input id="sunHour" aria-label="设置时间" type="range" min="0" max="1439" step="1" value="${Math.floor(w.hour*60)}">
      <div class="envTicks"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
      ${group('时段',PERIODS,['sunrise','sun','sunrise','moon'],'period')}
      <h3>昼夜循环 <small>游戏内一天所需时间</small></h3>
      ${group('昼夜循环',CYCLE_NAMES,null,'cycle')}
        <h3>天气 <small id="nextFront"></small> ${kbd('6')}</h3>
      ${group('天气',WEATHER,WEATHER_ICONS,'preset')}
      <div class="envFooter"><button class="demo" data-do="bay">${icon('skyline',17)}镜澜海城 ${kbd('5')}</button><button class="launch" data-do="back">继续飞行 ${icon('right',16)}</button></div>
    </section>`
      $('sunHour').oninput=e=>{w.setCycle(0);w.setHour(+e.target.value/60,true);this.syncWorld()}
    this.currentEnv='';this.syncWorld()
 }
 setPeriod(index){this.app.weather.setHour(HOURS[index])}
 syncWorld(){
    const w=this.app.weather
    print('localClock',w.label)
    print('liveWeather',w.name)
    print('nextFront',w.forecast(this.app.flight.region===1))
    const slider=$('sunHour')
    if(slider!==document.activeElement||w.cycle||w.timeTransition)slider.value=Math.floor(w.hour*60)
    slider.setAttribute('aria-valuetext',w.label)
    const h=w.hour
    const phase=h<5||h>19.6?3:h<8?0:h<16.1?1:2
    const state=[phase,w.cycle,w.mode].join('-')
    if(this.currentEnv===state)return
    this.currentEnv=state
    $('skyCruise').setAttribute('aria-pressed',String(w.cruising))
    $('skyCruise').title=w.cruising?'已开启，点击固定当前时间和天气':'点击恢复天气和昼夜自动变化'
    for(const [k,i] of [['period',phase],['cycle',w.cycle],['preset',w.mode]]){
       document.querySelectorAll(`[data-pick="${k}"] button`).forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)))
    }
 }
 settings(){
    const a=this.app,c=a.config
    $('workspace').innerHTML=`<section class="sheet settingsPanel">${sub('SYSTEM','飞行设置')}
      <div class="settingsGrid">
         <section><h3>画面与声音</h3>
         <div class="flexSelect"><label for="quality">画质</label><select id="quality">${QUALITY.map((s,k)=>`<option value="${k}" ${c.quality===k?'selected':''}>${s}</option>`).join('')}</select></div>
         <output id="resolution" aria-live="polite"></output>
         ${toggle(c,'bloom','辉光效果')}${toggle(c,'motion','边缘速度感与转弯倾角')}${toggle(c,'fps','显示帧率')}
         ${toggle(c,'sound','飞行音效')}${slider('volume','音量',c.volume,0,100,1,'%')}
         </section>
         <section><h3>镜头与飞行</h3>
         <div class="flexSelect"><span>跟随视角</span><select id="cameraMode">${['追尾','全景','驾驶舱','近景'].map((s,k)=>`<option value="${k}" ${c.camera===k?'selected':''}>${s}</option>`).join('')}</select></div>
         ${slider('sens','鼠标与摇杆灵敏度',c.sens,40,180,5,'%')}
         ${toggle(c,'invert','反转鼠标俯仰')}${toggle(c,'assist','穿环辅助转向')}${toggle(c,'ghost','显示个人最快航迹')}
         <button class="switchRow" data-do="fullscreen">全屏切换 ${icon('fullscreen',17)}</button>
         </section>
      </div>
      <div class="settingsBottom"><small>${a.storage?'设置与飞行记录保存在当前浏览器。':'浏览器未开放本地存储，本次设置仅在当前页面生效。'}</small>${button('defaults','restart','恢复默认')}</div>
    </section>`
    for(const id of ['volume','sens'])$(id).oninput=e=>{c[id]=Number(e.target.value);print(id+'Val',c[id]+'%');a.save()}
    this.resolution()
    $('quality').onchange=e=>{c.quality=Number(e.target.value);a.stage.resize();this.resolution();a.dirty=true;a.save()}
    $('cameraMode').onchange=e=>{a.setCamera(Number(e.target.value));a.dirty=true}
 }
 stats(){
   const a=this.app,s=a.flight.stats
   const stats=[['累计航程',s.km.toFixed(2),'km'],['最高航速',Math.round(s.fast),'km/h'],['着陆次数',s.landings,'次'],['最长掠地',Math.floor(s.skims),'m'],['完成竞速',s.races,'次'],['四域远航',s.tours,'次']]
   $('workspace').innerHTML=`<section class="sheet logPanel">${sub('PILOT RECORD','飞行日志')}
    <div class="summary">${stats.map(([name,val,unit])=>`<div><span>${name}</span><strong>${val} <small>${unit}</small></strong></div>`).join('')}</div>
     <h3>赤隼行动</h3>
     <div class="tips"><p>已结算 ${s.sorties} 场　·　胜利 ${s.victories} 场　·　击落 ${s.downs} 架　·　最高通关分 <strong>${s.combatBest||'—'}</strong></p></div>
     <h3>天际战线</h3>
     <div class="tips"><p>交战 ${s.battles} 场　·　完成固定战区 ${s.sectors} 次　·　击破 ${s.fieldKills} 个目标　·　累计 <strong>${s.fieldScore.toLocaleString('en-US')} 分</strong></p></div>
     <h3>BOSS 挑战</h3>
     <div class="tips"><p>首领挑战胜利 <strong>${s.duelWins} 次</strong>　·　轻按 B 查看各领域最快用时</p></div>
     <h3>空域探索与穿环纪录</h3>
     <div class="scores">${REGIONS.map((q,k)=>`<button class="score" data-do="race${k}" ${a.combat?'disabled':''}><i style="color:${q.color}">0${k+1}</i><strong>${q.name}</strong><small>${q.site}</small><span>${s.ports&(1<<k)?'已抵达':'未抵达'}</span><b>${s.best[k]?rank(k,s.best[k])+' '+timer(s.best[k]):'--:--.--'}</b><em>计时挑战 ${icon('right',14)}</em></button>`).join('')}</div>
    <div class="tips"><p>已穿越天门 <strong>${s.arches}</strong> 次。沿翡翠群峰起点正前方飞行约 2.2 km 可找到第一座天门。</p><p>掠地飞行时，保持时速 296 km 以上，离地不超过 61 m。完成四域远航可点亮所有地标。</p></div>
   </section>`
 }
 drawAtlas(){
    $('workspace').innerHTML=`<section class="sheet atlas">
      <div class="mapBox"><canvas id="mapCanvas" aria-label="可拖动和缩放的群岛航图"></canvas>
        <div class="chartLabel"><b>空域航图</b><small>点击青色山峰前往地面</small></div>
        <div class="mapTools">${tool('recenter','target','回到机体')}${tool('zoomIn','plus','放大')}${tool('zoomOut','minus','缩小')}</div>
      </div>
      <div class="options">
         <h3>选择目的地</h3>
         <div id="destinations"></div>
         <div id="selection"></div>
         <div class="mapButtons">
           ${button('navigate','glide','自动飞往',true)}${button('mark','pin','标记')}
           ${button('warp','arrow','空域跃迁',false,'id="warpLink"')}${button('raceHere','time','穿环计时',false,'id="raceLink"')}
           ${button('ground','terrain','地面出击',false,'id="groundLink" hidden')}
           ${button('tour','tour',this.app.flight.mode==='tour'?'结束远航':'四域远航')}
         </div>
      </div>
    </section>`
    this.map.setup()
 }
 hangar(){
    const a=this.app,c=a.config
    $('workspace').innerHTML=`<div class="garage">
      <div class="modelNo"><div>${FRAMES[c.frame].id}</div>${FRAMES[c.frame].en}</div>
      <div class="editorSide">
        ${sub('AIRFRAME','机库')}
        <h3>机体构型</h3>
        <div class="frameList">${FRAMES.map((f,i)=>`<button data-do="frame${i}" class="${c.frame===i?'chosen':''}"><i>${f.id}</i>${f.name}</button>`).join('')}</div>
        <p class="desc">${FRAMES[c.frame].desc}</p>
        <h3>机体涂装 <span>${PAINT[c.paint].name}</span></h3>
        <div class="swatches">${PAINT.map((p,k)=>`<button data-do="paint${k}" class="${c.paint===k?'chosen':''}" title="${p.name}" aria-label="${p.name}"><i style="background:linear-gradient(132deg,${fmtColor(p.shell)} 0 53%,${fmtColor(p.trim)} 54% 78%,${fmtColor(p.frame)} 79%)"></i></button>`).join('')}</div>
        <h3>装甲材质</h3>
        <div class="finishes">${FINISH.map((s,i)=>`<button data-do="finish${i}" class="${c.finish===i?'chosen':''}">${s}</button>`).join('')}</div>
        ${toggle(c,'pennants','风绫飘带')}
        ${button('back','check','完成整备',true)}
      </div>
        <div class="spinHelp">${tool('spin','spin','旋转机体')}
          <div class="looks" role="group" aria-label="观察机体">${views.map(({label},i)=>`<button data-do="inspect${i}" aria-pressed="${a.hangar.shot===i}">${label}</button>`).join('')}</div>
          <span>拖动旋转　滚轮缩放</span>
        </div>
    </div>`
    this.syncSpin()
    this.hangarBounds()
 }
 syncSpin(){
    document.querySelector('[data-do="spin"]')?.setAttribute('aria-pressed',String(this.app.hangar.spin))
 }
 inspect(i){
    const {yaw,pitch,dist,spin}=views[i]
    Object.assign(this.app.hangar,{yaw,pitch,dist,spin,shot:i})
    for(const b of document.querySelectorAll('.looks button'))b.setAttribute('aria-pressed',String(b.dataset.do==='inspect'+i))
    this.syncSpin()
 }
 hangarBounds(){
    const bounds=selector=>document.querySelector(selector).getBoundingClientRect()
    const dock=bounds('.editorSide'),header=bounds('.menuTop'),tools=bounds('.spinHelp')
    const top=header.bottom+6,left=Math.min(24,innerWidth*.035)
    const right=dock.width>innerWidth*.7?innerWidth-left:dock.left-14
    this.app.hangar.area={left,top,width:Math.max(88,right-left),height:Math.max(80,tools.top-8-top)}
 }
 photo(){
   const v=this.app.photo
   $('workspace').innerHTML=`<div class="photoBar">${icon('photo',22)} 摄影模式</div>
      <div class="photoExit">${button('back','cross','退出摄影')}</div>
      <section class="photoDock">
        <div><select id="look">${['原色','暖调','银盐','冷调'].map((s,i)=>`<option value="${i}">${s}</option>`).join('')}</select><select id="skyMode"><option value="-1">自然光</option><option value="0">晴天</option><option value="1">薄暮</option><option value="2">落日</option><option value="3">夜空</option></select></div>
        <div>${slider('focusLength','距离',Math.round(v.dist),10,112)}${slider('exposure','曝光',100,65,135,1,'%')}</div>
        <div>${button('clean','binocular','隐藏机甲')}${button('savePhoto','download','保存照片',true)}</div>
        <small>${this.app.touch?'拖动画面环视　·　滑块缩放　·　照片不含仪表':'拖动画面环视　·　滚轮缩放　·　照片不含仪表　·　按 P 返回飞行'}</small>
      </section>`
   $('look').onchange=e=>v.filter=+e.target.value
   $('skyMode').onchange=e=>v.style=+e.target.value
   $('focusLength').oninput=e=>{v.dist=+e.target.value;print('focusLengthVal',Math.round(v.dist))}
   $('exposure').oninput=e=>{v.exposure=e.target.value/100;print('exposureVal',e.target.value+'%')}
 }
 debrief(){
    if(this.app.combat.duel)return bossResult(this.app,$('workspace'))
    const b=this.app.combat,won=b.phase==='won'
    const lead=won?'空域已肃清':b.field?.loss||'装甲耗尽'
    const tip=b.field?.loss?'先拦截标有「进攻中枢」的敌机，再清除剩余目标。':won?'最高通关分　'+b.flight.stats.combatBest.toLocaleString('en-US'):this.app.touch?'看到红线后左右拨动摇杆，变向躲开齐射。':'看到红线后按 A / D 变向，避开齐射。'
    $('workspace').innerHTML=`<section class="sheet results battleResult">
       <div class="sectionLabel">${icon(won?'trophy':'target',17)}　${b.field?.current?.name||'赤隼行动'}　/　${lead}</div>
       <h2>${won?'拦截成功':'拦截失败'}</h2>
       <div class="totalTime">${won?'<span class="award">'+b.grade+'</span>':''}${b.score.toLocaleString('en-US')} <small>分</small></div>
       <div class="breakdown"><div>击落<b>${b.kills} / ${b.rollCall}</b></div><div>命中率<b>${b.accuracy}%</b></div><div>作战时间<b>${timer(b.time)}</b></div></div>
       <p class="desc">${tip}</p>
       <div class="resultActions">${button('restartCombat','restart','再次出击',true)}${b.field?button('tactics','map','选择战区'):''}${button('leaveBattle','glide',b.field?'退出战线':'返回原航线')}</div>
    </section>`
 }
 result(){
   const r=this.app.result
   $('workspace').innerHTML=`<section class="sheet results"><div class="sectionLabel">${icon('trophy',17)}　${REGIONS[r.k].name}　 /　穿环计时</div>
    <h2>${r.newBest?'个人新纪录':'航线完成'}</h2><div class="totalTime"><span class="award">${rank(r.k,r.time)}</span>${timer(r.time)}</div>
    <div class="limits">${LIMITS[r.k].map((secs,i)=>`<div class="${r.time<=secs+.00499?'won':''}">${'SAB'[i]} 级 · ${secs} 秒</div>`).join('')}</div>
    <div class="breakdown"><div>中心穿环<b>${r.perfect} / 14</b></div><div>失误加时<b>+${r.penalty} s</b></div><div>此前最佳<b>${r.best?timer(r.best):'--:--.--'}</b></div></div>
    <div class="resultActions">${button('retry','restart','再飞一次',true)}${button('back','glide','自由飞行')}</div></section>`
 }
}
