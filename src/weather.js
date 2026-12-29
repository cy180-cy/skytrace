import {angle,clamp,lerp,ramp,wrap,TAU,fixed} from './math.js'

export const WEATHER=['自动','晴朗','多云','阵雨','雷雨','海雾','飘雪']
export const WEATHER_ICONS=['spin','sun','cloud','rain','storm','mist','flakes']
export const HOURS=[6.35,10.5,17.58,22.25]
export const PERIODS=['拂晓','白昼','日落','星夜']
export const CYCLES=[0,120,480,1200]
export const CYCLE_NAMES=['固定时间','2 分钟','8 分钟','20 分钟']
const traits=['cover','rain','storm','fog','snowfall','wind']
const values=[
 null,
 [.06,0,0,.01,0,.18],
 [.67,0,0,.15,0,.45],
 [.76,.76,0,.21,0,.56],
 [.98,1,1,.44,0,.89],
 [.45,0,0,1,0,.11],
 [.57,0,0,.27,1,.32]
]
// Weather time is independent of the solar clock. Freezing the sun still
// lets a squall move through the bay. The same timeline drives all cameras.
const fronts=[1,2,3,4,2,1,5,2,6,1,2,3]
const lengths=[32,39,42,30,34,52,34,32,38,53,38,44]
const total=lengths.reduce((a,b)=>a+b,0)
const climateCode=(code,cold)=>cold&&(code===3||code===4)?6:code
export function weatherAt(elapsed,cold,forecast=false){
 // Fractional frame deltas can sum to 100.999999999996 instead of 101.
 // Resolve to microseconds before testing a front or rounding its countdown.
 let v=wrap(Math.round(elapsed*1e6)/1e6,total),n=0
 while(v>=lengths[n])v-=lengths[n++]
 const code=climateCode(fronts[n],cold)
 if(!forecast)return code
 let seconds=lengths[n]-v
 // Consecutive rain and thunderstorms form a single snow front in the north.
 while(true){
   n=(n+1)%fronts.length
   const next=climateCode(fronts[n],cold)
   if(next!==code)return {code:next,seconds:Math.ceil(seconds)}
   seconds+=lengths[n]
 }
}
export function sunlight(hour){
 const phase=(hour-6)*TAU/24,alt=Math.sin(phase)
 const night=1-ramp(-.27,.035,alt)
 const dusk=ramp(-.32,-.046,alt)*(1-ramp(.06,.47,alt))
 return {night,dusk,x:-.636*Math.cos(phase),y:.026+Math.abs(alt)*(.845-.28*night),z:-.94}
}
export function clockText(hour){
 const minutes=Math.floor(wrap(hour,24)*60+1e-6)%1440
 return fixed(Math.floor(minutes/60))+':'+fixed(minutes%60)
}
export class Weather{
 static frostNight(){
   const w=new Weather()
   w.setHour(21+57/60,true)
   // Start at the first cloudy front, leaving the automatic clock and
   // climate running so the next front brings snow over Frostline.
   w.elapsed=lengths[0]
   w.setWeather(0,true,true)
   return w
 }
 constructor(){
   this.hour=9.25;this.cycle=2;this.lastCycle=2;this.mode=0;this.code=1
   this.elapsed=0;this.solar=sunlight(this.hour)
   this.timeTransition=null;this.transition=null
   this.flash=0;this.wetness=0;this.gust=0;this.bolt=0;this.strikeIn=3.8;this.advection=0
   this.thunderIn=-1
   this.setWeather(0,false,true)
 }
 get name(){return WEATHER[this.code]}
 get label(){return clockText(this.hour)}
 get cruising(){return this.cycle>0&&this.mode===0}
 setCycle(index){
   this.cycle=index
   if(index)this.lastCycle=index
   else this.timeTransition=null
 }
 setCruise(on,cold=false){
   // This controls the environment alone, without handing the pilot to G.
   if(on){
     this.setCycle(this.cycle||this.lastCycle)
     if(this.mode)this.setWeather(0,cold)
   }else{
     this.setCycle(0)
     if(!this.mode)this.setWeather(this.code,cold)
   }
 }
 forecast(cold=false){
    if(this.mode)return '已选定天气'
    const next=weatherAt(this.elapsed,cold,true)
    return next.seconds+' 秒后转'+WEATHER[next.code]
 }
 setHour(hour,snap=false){
   this.timeTransition=snap?null:{start:this.hour,delta:angle((hour-this.hour)*TAU/24)*24/TAU,t:0}
   if(snap){this.hour=wrap(hour,24);this.solar=sunlight(this.hour)}
 }
 nextTime(){
   const t=this.timeTransition
   const hour=t?wrap(t.start+t.delta,24):this.hour
   const index=hour<5||hour>=19.6?0:hour<8?1:hour<16.1?2:3
   this.setHour(HOURS[index])
   return PERIODS[index]
 }
 nextWeather(cold=false){
    const order=[0,3,4,5,6,1,2]
    let next=order[(order.indexOf(this.mode)+1)%order.length]
    if(next===this.code&&this.mode===0)next=order[2]
    this.setWeather(next,cold)
 }
 target(code,snap,seconds){
   this.code=code
   this.transition=snap?null:{from:traits.map(key=>this[key]),t:0,seconds}
   if(snap)traits.forEach((key,i)=>this[key]=values[code][i])
   if(this.storm<.2)this.strikeIn=3.2
 }
 setWeather(mode,cold=false,snap=false){
    this.mode=mode
    this.target(mode||weatherAt(this.elapsed,cold),snap,2.15)
    if(snap)this.wetness=this.rain
 }
 advance(dt,p,region,thunder=null){
    if(dt<=0)return
    this.elapsed+=dt
    const clock=this.timeTransition
    if(clock){
       clock.t+=dt
       this.hour=wrap(clock.start+clock.delta*ramp(0,1.9,clock.t),24)
       if(clock.t>=1.9)this.timeTransition=null
    }else if(this.cycle)this.hour=wrap(this.hour+dt*24/CYCLES[this.cycle],24)
    this.solar=sunlight(this.hour)
    const next=this.mode||weatherAt(this.elapsed,region===1)
    if(next!==this.code)this.target(next,false,10.5)
    const front=this.transition
    if(front){
       const blend=ramp(0,front.seconds,front.t+=dt)
       traits.forEach((key,i)=>this[key]=lerp(front.from[i],values[this.code][i],blend))
       if(blend===1)this.transition=null
    }
    const t=this.elapsed
    this.gust=this.wind*(.85+.11*Math.sin(.89*t)+.14*Math.cos(.341*t))
    this.advection+=dt*(.38+1.15*this.gust)
    this.wetness=lerp(this.wetness,this.rain,1-Math.exp(-dt*(this.rain>this.wetness?.75:.063)))
    this.flash=Math.max(0,this.flash-dt*2.84)
    if(this.thunderIn>=0){
       this.thunderIn-=dt
       if(this.thunderIn<0&&this.storm>.2)thunder?.()
    }
    if(this.storm>.58&&(this.strikeIn-=dt)<=0){
       this.bolt++
       this.strikeIn=6.8+4*Math.sin(this.bolt*23.4)**2
       this.flash=1
       this.thunderIn=1.27+.47*Math.sin(this.bolt*8.3)
    }
    this.exposure=1-ramp(1030,1760,p.y)
 }
}
