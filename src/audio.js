// Procedural sound effects only. Engines, wind and hydraulic transients track
// the simulation, and AudioContext is started only by a user gesture.
import {clamp,ramp,random} from './math.js'
import {WALK} from './locomotion.js'
import {marineWeight,SEA} from './bay.js'
export class FlightAudio{
 constructor(config){this.cfg=config;this.context=null}
 open(offline=null){
    if(!this.cfg.sound)return
    if(this.context){
      if(this.context.state==='suspended')this.context.resume().catch(()=>{})
      return
    }
    if(!window.AudioContext&&!offline)return
    try{
      const c=this.context=offline||new AudioContext()
      this.mix=c.createGain();this.mix.gain.value=0
      const comp=c.createDynamicsCompressor()
      comp.threshold.value=-14;comp.knee.value=12;comp.ratio.value=4
      this.canopy=c.createBiquadFilter();this.canopy.type='lowpass'
      this.canopy.frequency.value=15500;this.canopy.Q.value=.41
      this.mix.connect(this.canopy);this.canopy.connect(comp);comp.connect(c.destination)
      this.buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate)
      let arr=this.buffer.getChannelData(0)
      this.rng=random(21461)
      for(let j=0;j<arr.length;j++)arr[j]=this.rng()*2-1
      this.layers=[this.continuous('lowpass',220,.6),this.continuous('bandpass',650,.73),this.continuous('bandpass',1250,8),this.continuous('bandpass',2170,2.8)]
      this.motor=[this.tonal('sine',53),this.tonal('triangle',82),this.tonal('sine',219)]
      this.ambient=[this.continuous('highpass',2900,.48),this.continuous('lowpass',482,.53)]
    }catch{this.context=null}
 }
 continuous(type,hz,q){
   const c=this.context,b=c.createBufferSource(),filter=c.createBiquadFilter(),vol=c.createGain()
   b.buffer=this.buffer;b.loop=true
   filter.type=type;filter.frequency.value=hz;filter.Q.value=q
   vol.gain.value=0;b.connect(filter);filter.connect(vol);vol.connect(this.mix);b.start(0,this.rng()*2)
   return {pitch:filter.frequency,vol:vol.gain}
 }
 tonal(type,hz){
   const c=this.context,o=c.createOscillator(),g=c.createGain()
   o.type=type;o.frequency.value=hz;g.gain.value=0
   o.connect(g);g.connect(this.mix);o.start()
   return {pitch:o.frequency,vol:g.gain}
 }
 fx(start,end,length,volume,noise=false,delay=0){
   const c=this.context
   if(!c||!this.cfg.sound)return
   let at=(this.offlineTime??c.currentTime)+delay,o,pitch,g=c.createGain()
   if(noise){
     o=c.createBufferSource();o.buffer=this.buffer
     let f=c.createBiquadFilter();f.type='lowpass';f.Q.value=1
     o.connect(f);f.connect(g);pitch=f.frequency
   }else{
     o=c.createOscillator();o.type='sine';pitch=o.frequency;o.connect(g)
   }
   pitch.setValueAtTime(start,at)
   pitch.exponentialRampToValueAtTime(end,at+length)
   g.gain.setValueAtTime(.0001,at)
   g.gain.exponentialRampToValueAtTime(volume,at+Math.min(.034,length*.115))
   g.gain.exponentialRampToValueAtTime(.0001,at+length)
   g.connect(this.mix)
   if(noise)o.start(at,this.rng()*.96)
   else o.start(at)
   o.stop(at+length+.02)
   o.onended=()=>{o.disconnect();g.disconnect()}
 }
 play(name,data){
   if(!this.context||!this.cfg.sound)return
   switch(name){
    case 'bossEnter':{
       const freq={sky:425,ice:1360,lava:180,night:730,sea:278}[data]
       this.fx(76,27,1.4,.15);this.fx(freq*3,freq*.21,1.38,.21,true)
       this.fx(freq*.26,49,.82,.073,false,.18)
       break
    }
    case 'bossSkill':{
       const freq={sky:732,ice:2280,lava:317,night:1310,sea:454}[data]
       this.fx(freq,47,.72,.077);this.fx(freq*2,freq*.29,.71,.15,true)
       break
    }
    case 'engage':case 'wave':this.fx(226,682,.25,.064);this.fx(1398,274,.3,.094,true);break
    case 'armed':this.fx(970,1490,.104,.032);this.fx(1520,1540,.091,.021,false,.103);break
    case 'cannon':{
       const pitch=data===1?1:.91
       this.fx(302*pitch,65,.147,.102)
       this.fx(3700*pitch,307,.127,.17,true)
       break
    }
    case 'laser':this.fx(1040,802,.226,.038);this.fx(4806,1799,.162,.062,true);break
    case 'charge':this.fx(140,938,1.19,.042);this.fx(231,3021,.97,.106,true);break
    case 'rail':
       this.fx(211,39,.62,.212);this.fx(6181,142,.48,.27,true)
       this.fx(1987,288,.4,.074,false,.02);this.fx(966,139,.8,.155,true,.09);break
    case 'slash':
       if(data===4){this.fx(89,328,.19,.067);this.fx(196,2130,.2,.128,true)}
       else this.fx(427,2850,.088,.053,true)
       break
    case 'swing':{
       const speed=[1,1.04,1.28,.88,.61][data]
       this.fx(4380*speed,268*speed,.205/speed,.173,true)
       this.fx(608*speed,109,.19/speed,.062)
       if(data>=3)this.fx(143,40,.31,.097)
       break
    }
    case 'bladeHit':{
       const hard=data>=3
       this.fx(5480,385,hard?.29:.16,hard?.22:.143,true)
       this.fx(hard?135:192,44,.21,hard?.157:.085)
       this.fx(1833,1342,.126,.021,false,.014)
       break
    }
    case 'evade':this.fx(119,62,.286,.151);this.fx(271,3221,.148,.194,true);this.fx(3406,162,.31,.2,true,.09);break
    case 'break':this.fx(6007,217,.21,.2,true);this.fx(913,321,.1,.069,false,.023);break
    case 'contact':this.fx(433,1114,.21,.045);this.fx(411,1101,.19,.049,false,.28);break
    case 'escape':this.fx(1370,438,.31,.041);break
    case 'secured':this.fx(385,1612,.51,.064);this.fx(458,3029,.81,.111,true);break
    case 'chain':this.fx(6312,890,.18,.13,true);this.fx(795,72,.28,.16);this.fx(5344,121,.16,.11,true,.098);break
    case 'plasma':this.fx(235,51,.46,.16);this.fx(2241,550,.23,.14,true);break
    case 'magnetic':this.fx(119,29,.65,.24);this.fx(3197,91,.44,.22,true);this.fx(330,44,.38,.1,false,.062);break
    case 'missile':
       this.fx(180,52,.36,.172);this.fx(1017,5648,.357,.27,true)
       this.fx(3517,215,.8,.27,true,.096);break
    case 'warn':this.fx(719,480,.174,.042);this.fx(719,480,.174,.034,false,.19);break
    case 'enemyGun':this.fx(186,60,.251,.066);this.fx(2022,137,.28,.104,true);break
    case 'strike':this.fx(1551,185,.368,.19,true);this.fx(98,33,.31,.12);break
    case 'deflect':this.fx(644,1195,.157,.033);this.fx(2486,514,.23,.062,true);break
    case 'shieldHit':this.fx(883,128,.253,.095);this.fx(3507,532,.24,.17,true);break
    case 'armorHit':this.fx(170,49,.47,.16);this.fx(4560,150,.57,.21,true);break
    case 'overheat':this.fx(378,119,.36,.072);this.fx(1118,4810,.62,.13,true);break
    case 'destroy':case 'defeat':case 'rage':
       this.fx(139,23,.93,.246);this.fx(4288,191,.87,.36,true)
       this.fx(363,61,1.26,.33,true,.089);this.fx(61,31,1.14,.114,false,.196);break
    case 'victory':this.fx(411,1720,.48,.065);this.fx(473,3362,.89,.14,true);break
    case 'select':this.fx(1100,730,.085,.038);break
    case 'dash':
       this.fx(164,49,.31,.17);this.fx(5620,594,.43,.34,true)
       this.fx(374,86,.59,.21,true,.045)
       break
    case 'boost':this.fx(147,35,.62,.21);this.fx(3450,170,.88,.41,true);break
    case 'step':{
       const k=ramp(0,WALK,data||7),j=.96+.08*this.rng()
       this.fx(116*j,37,.273,.072+.038*k);this.fx(1683*j,138,.224,.157+.096*k,true)
       this.fx(4194*j,989,.115,.077,true,.041);this.fx(606*j,159,.29,.019,false,.055)
       break
    }
    case 'jump':this.fx(235,47,.34,.125);this.fx(612,4339,.375,.269,true);this.fx(328,170,.26,.04,false,.078);break
    case 'landing':this.fx(363,194,.67,.046);this.fx(2351,707,.77,.161,true);break
    case 'takeoff':
       this.fx(128,43,.87,.219);this.fx(144,619,1.09,.043)
       this.fx(732,4285,1.18,.287,true);this.fx(1579,304,1.33,.47,true,.187)
       break
    case 'landed':case 'touchdown':case 'wall':
       this.fx(155,27,.57,.204);this.fx(1740,80,.56,.324,true)
       this.fx(4100,924,.18,.11,true,.088);this.fx(604,67,.28,.052,false,.099)
       this.fx(423,85,.64,.18,true,.16)
       break
    case 'fold':case 'unfold':{
       const forward=name==='fold'
       this.fx(forward?128:534,forward?633:143,.961,.052)
       this.fx(forward?832:3721,forward?3122:721,1.24,.269,true)
       for(const delay of [0,.132,.36]){
         this.fx(381,78,.182,.057,false,delay)
         this.fx(3633,371,.174,.14,true,delay+.027)
       }
       break
    }
    case 'lock':this.fx(327,42,.279,.158);this.fx(6725,317,.295,.219,true);this.fx(2871,117,.21,.18,true,.09);break
    case 'thunder':
       this.fx(765,111,1.64,.38,true)
       this.fx(310,49,2.64,.61,true,.16)
       this.fx(155,66,2.31,.43,true,.72)
       this.fx(71,31,1.9,.052,false,.25)
       break
    case 'sonic':
       // Two short pressure fronts and the much longer wake behind them.
       this.fx(7250,519,.189,.39,true)
       this.fx(131,32,.747,.33)
       this.fx(3603,110,.428,.38,true,.116)
       this.fx(91,29,1.11,.29,false,.12)
       this.fx(1287,92,1.67,.62,true,.175)
       break
    case 'maneuver':this.fx(430,4090,.75,.33,true);this.fx(1040,145,.41,.21,true,.27);break
    case 'miss':this.fx(365,107,.32,.068);break
    case 'gate':case 'skim':this.fx(490,1460,.21,.081);this.fx(1950,245,.33,.21,true);break
    case 'arch':this.fx(2510,310,.83,.43,true);this.fx(81,44,.76,.12);break
    case 'result':case 'tourDone':case 'reached':this.fx(324,1351,.44,.093);this.fx(340,2840,.67,.22,true);break
    case 'warp':this.fx(1210,123,.63,.18,true);break
   }
 }
 update(p,paused,hidden,cabin=false,weather=null){
   if(!this.context)return
   const t=this.offlineTime??this.context.currentTime
   if(this.last!==undefined&&Math.abs(t-this.last)<.026 &&!hidden)return
   this.last=t
   let a=clamp(p.speed/238),b=Math.max(p.boost,p.dash||0),hover=1-p.stand
   const jet=p.jet||0,mach=ramp(284,435,p.speed)
   let amp=this.cfg.sound&&!hidden?(paused?.14:1)*this.cfg.volume*.01:0
   this.mix.gain.setTargetAtTime(amp,t,.066)
   this.canopy.frequency.setTargetAtTime(cabin?1850:15500,t,.088)
   const tune=(layer,hz,gain)=>{
      layer.pitch.setTargetAtTime(hz,t,.09);layer.vol.setTargetAtTime(gain,t,.098)
   }
   const rain=(weather?.rain||0)*(weather?.exposure??1),wind=weather?.gust||0
   const water=marineWeight(p.x,p.z)*(1-ramp(SEA+50,SEA+370,p.y))
   const surge=.58+.42*Math.sin(t*.89)
   tune(this.ambient[0],3380-rain*1740,.071*rain+.014*water*surge)
   tune(this.ambient[1],366+wind*290+surge*218,.213*wind+.118*water*surge+.135*rain)
   tune(this.layers[0],172+a*380,.185+.44*hover+a*.23)
   tune(this.layers[1],410+850*a+mach*340,.023+.22*a+.153*b-.048*mach)
   tune(this.layers[2],830+399*a+b*410,.024*hover+.026*a+.047*b)
   tune(this.layers[3],1840+571*a+541*b+313*mach,.066*jet+.067*mach)
   tune(this.motor[0],44+48*a+8*b+15*mach,.037*hover+.049*a)
   tune(this.motor[1],72+51*a+22*b,.021*hover+.018*a)
   tune(this.motor[2],148+143*a+116*b+257*jet,.007*hover+.009*b+.008*jet)
 }
}
