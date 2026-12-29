import {icon,kbd} from './icons.js'
import {fixed,timer} from './math.js'
import {bestKey,defeated,REALMS} from './realms.js'
import {displayBoss} from './boss-portrait.js'

const tint=r=>'--accent:'+r.tint+';--mist:'+r.tint+'25;--line:'+r.tint+'57'
const close=`<button class="arenaClose" data-do="back" aria-label="关闭">${icon('cross',20)}</button>`
const launch=(label='挑战 BOSS',action='acceptBoss')=>`<button data-do="${action}" class="primary startBoss">${icon('sword',19)}${label}${action==='acceptBoss'?kbd('Enter'):''}</button>`
const showcase=r=>`<div class="bossArt">
   <span class="bossOrbit" aria-hidden="true"></span>
   <canvas role="img" aria-label="${r.title} · ${r.name}"></canvas>
</div>`
function personal(stats,r){
   return stats[bestKey(r)]?'最快击破　'+timer(stats[bestKey(r)]):'尚无击破纪录'
}
export function bossBook(a,host){
   const stats=a.flight.stats
   host.innerHTML=`<section class="sheet bossBook" aria-label="BOSS 挑战">
      <header class="arenaHead"><div><small>SKYTRACE　/　BOSS</small><h2>BOSS 挑战</h2></div>
        <div class="arenaHelp">${kbd('↑')}${kbd('↓')} 或 ${kbd('1 – 5')} 选择首领</div>
        <div class="bossCount">已击破　<b>${fixed(REALMS.filter(r=>defeated(stats,r)).length)}</b> / 05</div>${close}
      </header>
      <div class="bossGrid">
        <nav class="bossRoster" aria-label="五大领域">
        ${REALMS.map(r=>`<button data-realm="${r.index}" style="${tint(r)}" aria-label="${r.region} · ${r.title}">
           <i>${icon(r.icon,23)}</i>
           <span><b>${r.title}</b><small>${r.region}</small></span>
           <em>${defeated(stats,r)?icon('check',16):fixed(r.index+1)}</em>
        </button>`).join('')}
        </nav>
        <section class="bossSheet"></section>
      </div>
   </section>`
   const target=host.querySelector('.bossSheet'),buttons=host.querySelectorAll('[data-realm]')
   const pick=r=>{
      a.bossPick=r
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(r.index===i)))
      target.style.cssText=tint(r)
      target.innerHTML=`<div class="bossStage">
         <div class="bossNumbers"><strong>${icon('pin',15)} ${r.region}</strong><span>HP　${r.spec.hp.toLocaleString('en-US')}</span></div>
         ${showcase(r)}
         <div class="bossIdentity"><h3>${r.name}</h3><span>${r.title}</span><b>${r.skill}</b></div>
      </div>
      <p class="bossHint">${r.hint}</p>
      <footer> <span>${icon('time',16)} ${personal(stats,r)}</span> ${launch()} </footer>`
      displayBoss(a,target,r)
   }
   buttons.forEach((btn,i)=>btn.onclick=()=>{
      pick(REALMS[i])
      btn.blur()
   })
   pick(a.bossPick)
}
export function bossOffer(a,host){
   const r=a.bossPick,b=a.combat,classic=b.phase==='invitation'
   const zone=classic?'赤隼行动':b.field?.last?.name||r.region,hp=classic?1760:r.spec.hp
   host.innerHTML=`<section class="sheet bossPrompt" style="${tint(r)}" role="dialog" aria-labelledby="offerName">
     <header class="arenaHead"><strong>${icon('check',18)} ${zone}　/　${classic?'第二波已清除':'战区已肃清'}</strong>${close}</header>
     ${showcase(r)}
     <h2 id="offerName">${r.title} · ${r.name}</h2>
     <p>${classic?'进入第三波决战':'已击破 '+b.kills+' 个目标，是否挑战本区 BOSS？'}</p>
     <div class="offerMeta">${icon('shield',16)} HP ${hp.toLocaleString('en-US')}　<span>${classic?'追踪齐射':r.skill}</span></div>
     <footer><button class="slim" data-do="declineBoss">${classic?'返回原航线':'继续探索'}${kbd('Esc')}</button>${launch()}</footer>
   </section>`
   displayBoss(a,host,r)
}
export function bossResult(a,host){
   const b=a.combat,r=b.duel,k=bestKey(r)
   host.innerHTML=`<section class="sheet bossPrompt" style="${tint(r)}">
     <header class="arenaHead"><strong>${icon('trophy',19)} ${r.region}　/　挑战成功</strong>${close}</header>
     ${showcase(r)}
     <h2>击破「${r.name}」</h2>
     <p>${r.title}　·　${b.personalBest?'个人新纪录':'最快 '+timer(a.stats[k])}</p>
     <div class="breakdown"><div>作战用时<b>${timer(b.time)}</b></div><div>命中率<b>${b.accuracy}%</b></div><div>本场得分<b>${b.score}</b></div></div>
     <footer><button class="slim" data-do="restartCombat">再战一次</button><button class="slim" data-do="bosses">换个 BOSS</button>
       ${launch('返回原航线','leaveBattle')}</footer>
   </section>`
   displayBoss(a,host,r)
}
