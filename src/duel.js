import {Combat} from './combat.js'
import {REALMS,realmAt} from './realms.js'
import {sectorOf} from './frontier.js'
import {Weather} from './weather.js'

// Suspend the exact live flight, including a race, a selected target or a
// partially cleared airspace. Only the player's stats are shared with a duel.
export function startDuel(a,realm){
   if(!REALMS.includes(realm))return
   const weapon=a.combat?.systems.weapon??3
   if(!a.beforeDuel){
      const {flight,view,weather,combat,started,hidden,hint,saveAt,time}=a
      a.beforeDuel={flight,view,weather,combat,started,hidden,hint,saveAt,time}
   }
   if(a.panel)a.panels.close()
   a.input.clear()
   a.weather=new Weather()
   a.weather.setCycle(0)
   a.weather.setHour(realm.hour,true)
   a.weather.setWeather(realm.weather,realm.index===1,true)
   a.view={yaw:0,pitch:0,zoom:1,index:a.config.camera,aspect:a.stage.camera.aspect}
   a.combat=new Combat(a.beforeDuel.flight,a.view,(n,d)=>a.event(n,d),{duel:realm})
   a.flight=a.combat.flight
   a.combat.systems.select(weapon)
   a.started=true;a.hidden=false;a.hint=0;a.saveAt=0
   a.force=a.dirty=true;a.bossPick=realm
   document.body.classList.remove('frontier')
   document.body.classList.add('intercept','dueling')
   a.sound.play('bossEnter',realm.id)
}
export function endDuel(a){
   if(!a.beforeDuel)return
   if(a.panel)a.panels.close()
   a.input.clear()
   Object.assign(a,a.beforeDuel)
   a.beforeDuel=null
   a.view.index=a.config.camera
   a.force=a.dirty=true
   document.body.classList.remove('dueling')
   document.body.classList.toggle('intercept',!!a.combat)
   document.body.classList.toggle('frontier',!!a.combat?.field)
   a.save()
   if(a.combat?.finished)a.panels.open('debrief')
   else a.hud.toast('已返回原航线')
}
export function offerDuel(a,realm){
   a.bossPick=realm
   a.panels.open('bossOffer')
}
export function bossAction(a,name){
   const ui=a.panels,b=a.combat
   if(a.panel==='bossOffer'){
      const classic=b?.phase==='invitation'
      if(name==='acceptBoss'){
         if(classic){ui.close();b.acceptFinal()}
         else startDuel(a,a.bossPick)
      }else if(name==='back'||name==='declineBoss'){
         if(classic)a.leaveCombat()
         else ui.close()
      }
      return true
   }
   if(name==='bosses'){
      if(a.panel==='bosses'){
         if(b?.finished)ui.open('debrief')
         else ui.close()
      }else{
         const f=b?.field
         a.bossPick=b?.duel||REALMS[sectorOf(f?.current||f?.guide)]||realmAt(a.flight.p)
         ui.open('bosses')
      }
      return true
   }
   if(a.panel==='bosses'){
      if(name==='acceptBoss')startDuel(a,a.bossPick)
      else if(name==='back'){
         if(b?.finished)ui.open('debrief')
         else ui.close()
      }
      return true
   }
   if(/^challenge[0-4]$/.test(name)){
      startDuel(a,REALMS[Number(name.at(-1))])
      return true
   }
   if(!b?.duel)return false
   if(['combat','frontier','leaveBattle'].includes(name)||name==='back'&&b.finished){
      endDuel(a);return true
   }
   if(name==='restartCombat'){startDuel(a,b.duel);return true}
   return false
}
