import {icon,kbd} from './icons.js'
import {REALMS} from './realms.js'
import {SITES,sectorOf} from './frontier.js'
import {GROUND_SITES} from './ground.js'
import {clamp,dist,formatKm,fixed} from './math.js'
import {eachIsland,edge} from './world.js'

const info=REALMS.map(r=>[r.icon,r.region,[...new Set(SITES[r.index].units)].map(k=>r.ranks[k===4?2:k]).join('、')+'。'+r.formation+'。'+[
 '先清护航机，再击毁甲板弩炮。',
 '绕开山脊，变换高度避开冰棱，摧毁寒晶棱塔。',
 '别停在橙色落点里，用电磁炮击穿重卫。',
 '留意雷达，按 Tab 转向侧后的目标。',
 '保护蓝色中枢，优先拦截标有「进攻中枢」的敌人。'
][r.index]])
const px=x=>clamp(50+x/175,.8,99.2),pz=z=>clamp(51+(z+3390)/126,2,98)
function islands(){
 let d=''
 for(const s of SITES){
   eachIsland(s.x,s.z,4,i=>{
      for(let j=0;j<18;j++){
         const a=j*Math.PI/9,r=edge(i,a)
         d+=(j?'L':'M')+px(i.x+Math.cos(a)*i.rx*r).toFixed(2)+' '+pz(i.z+Math.sin(a)*i.rz*r).toFixed(2)
      }
      d+='Z'
   })
 }
 return d
}
let coast
export function tacticalMap(b,host){
 const f=b.field,p=b.flight.p
 const active=f.current||f.guide||f.last
 let selected=Math.max(0,sectorOf(active))
 let land=!!active?.plain
 coast??=islands()
 host.innerHTML=`<section class="sheet tactics">
    <header><div><small>SKYTRACE　/　V3.4.0</small><h2>天际战线</h2></div>
      <div class="tacSwitch" role="group" aria-label="选择作战类型">
        <button data-air>${icon('flight',16)}空中战区</button>
        <button data-ground>${icon('terrain',18)}地面战区</button>
      </div>
      <span>已完成　<b id="tacCount"></b></span><button data-do="back" aria-label="关闭战区地图">${icon('cross',21)}</button></header>
    <div class="tacGrid">
      <div class="tacAtlas">
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="${coast}" fill="#6095a63d" stroke="#88bac357" stroke-width=".13"/>
          <path d="M10 80h6v8h-6zM9 82H6v4h3M15 87l3 5M13 82l3-3" stroke="#76afc5" stroke-width=".28" fill="#4593a67a"/>
          <line id="pathLine" x1="${px(p.x)}" y1="${pz(p.z)}" stroke="#91fff1" stroke-dasharray="1.3 1" stroke-width=".48"/>
        </svg>
        <span class="tacNorth">N ↑</span>
        <div class="tacPlaces"></div>
        <div class="pilotPoint" style="left:${px(p.x)}%;top:${pz(p.z)}%;transform:rotate(${p.yaw}rad)" title="当前位置"></div>
      </div>
      <aside class="tacDetails"></aside>
    </div>
    <footer>${icon('target',16)} <strong id="tacNote"></strong><span>${kbd('L')} 返回</span></footer>
 </section>`
 const line=host.querySelector('#pathLine')
 const air=host.querySelector('[data-air]'),ground=host.querySelector('[data-ground]')
 const draw=()=>{
    const sites=land?GROUND_SITES:SITES
    const cleared=sites.filter(s=>f.cleared.has(s.id)).length
    air.setAttribute('aria-pressed',String(!land))
    ground.setAttribute('aria-pressed',String(land))
    host.querySelector('#tacCount').textContent=fixed(cleared)+' / 05'
    host.querySelector('#tacNote').textContent=land?'地面出击直接落地。空格升空，Q 下降，F 就地着陆。':'快速出击会重置战斗，自动领航会从当前空域起飞。'
    host.querySelector('.tacPlaces').innerHTML=sites.map((s,i)=>`<button data-site="${i}" style="left:${px(s.x)}%;top:${pz(s.z)}%" class="${f.cleared.has(s.id)?'complete':''}" aria-label="${s.name}"><i>${icon(f.cleared.has(s.id)?'check':info[i][0],20)}</i><span>${s.name}</span></button>`).join('')
    const marks=host.querySelectorAll('[data-site]')
    const detail=i=>{
       selected=i
       const site=sites[i],slot=land?5+i:i,finished=f.cleared.has(site.id)
       const current=f.current===site||f.guide===site
       const description=land?site.ranks.join('、')+'。'+site.tactic:info[i][2]
       for(const [k,el] of marks.entries())el.setAttribute('aria-pressed',String(k===i))
       line.setAttribute('x2',px(site.x));line.setAttribute('y2',pz(site.z))
       host.querySelector('.tacDetails').innerHTML=`<small>${land?'LAND':'SKY'}　${fixed(i+1)}　/　${info[i][1]}</small>
         <h3>${site.name}</h3><div class="tacMeta">${icon('pin',15)}${formatKm(dist(p,site))}　·　${finished?'已完成':current?'当前战区':site.units.length+' 个目标'}</div>
         <p>${description}</p>
         <div><button class="primary" data-do="dispatch${slot}">${icon(land?'terrain':'flight',17)}${finished?'再次出击':land?'地面出击':'快速出击'}</button>
         <button class="slim" data-do="guide${slot}" ${b.finished||current?'disabled':''}>${icon('glide',17)}${current?'当前战区':land?'飞往并着陆':'自动飞往'}</button>
         <button class="sectorBoss" data-do="challenge${i}">${icon('titan',17)}挑战${REALMS[i].title}${icon('right',16)}</button></div>`
    }
    for(const [i,el] of marks.entries())el.onclick=()=>detail(i)
    detail(selected)
 }
 air.onclick=()=>{land=false;draw()}
 ground.onclick=()=>{land=true;draw()}
 draw()
}
