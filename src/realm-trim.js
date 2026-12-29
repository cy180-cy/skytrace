import {PI,TAU} from './math.js'

// Small components are written into each existing joint before it is mirrored.
// No extra draw calls, textures or animated object allocations are needed.
const dark=0x0b1327,bronze=0x844621,steel=0x586581,edge=0xc2d2e0
const gold=0xe8aa39,ivory=0xfff5db,white=0xedfcff
const rim=(b,x,y,z,r,c,depth=.11)=>b.ring(x,y,z,r,.1*r,depth,c,18,1,PI/2)
function crenel(b,x,y,z,r,n){
   for(let i=0;i<n;i++){
      const a=i*TAU/n
      b.box(x+r*Math.sin(a),y,z+r*Math.cos(a),r*.37,.5,.29,ivory,0,a)
   }
}
function citadel({b,key},c,boss,{plate}){
   if(!boss)return
   if(key==='wing'){
      for(let j=0;j<3;j++){
         const x=2.8+3.47*j,z=.6*j-.5,h=[5.6,3.7,5.1][j]
         b.ring(x,h-.81,z,1.25,.19,.22,bronze,12)
         b.ring(x,h+.08,z,1.53,.14,.29,gold,12,1)
         crenel(b,x,h-.04,z,1.48,10)
         for(let l=-1;l<=1;l++){
            const a=.69*l
            b.box(x+1.25*Math.sin(a),h-1.59,z-1.25*Math.cos(a),.44,1.37,.18,dark,0,-a)
            b.box(x+1.36*Math.sin(a),h-1.53,z-1.36*Math.cos(a),.17,.94,.08,c,2,-a)
         }
         const d=z-5.42
         for(let i=0;i<4;i++)b.ring(x,-1.13,d+i*.78,1.33+.05*i,.13,.29,i===2?c:carbonTone(i),16,i===2?2:0,PI/2)
         for(const s of [-1,1])b.beam([x+s*.59,-.12,d+.16],[x+s*.61,.48,d+3],.16,gold,1)
         for(let l=0;l<3;l++)b.box(x-1.05+l*.37,1.24,z-4.02,.18,.74,.14,dark,0,0,0,-.35)
      }
      plate(b,[[.42,2.45],[4.37,2.99],[12.31,2.05,3.12],[11.76,1.66,2.96],[4.52,2.46]],-3.53,.36,steel)
      b.beam([2.1,2.05,-3.94],[12.74,1.66,-.17],.16,gold,1)
      b.beam([2.11,1.73,-3.87],[13.39,1.5,.16],.082,c,2)
   }else if(key==='armor'){
      plate(b,[[2.91,3.42],[5.12,5.21],[4.18,2.55],[3.16,1.5]],-6.06,.21,bronze)
      b.beam([3.31,2.04,-6.24],[5.09,5.08,-6.21],.076,c,2)
      for(let j=0;j<4;j++)b.box(3.24+j*.43,-2.37+j*.38,-5.07,.18,.65,.31,steel,0,0,0,-.48)
   }else if(key==='hull'){
      b.ring(0,7.19,0,1.74,.23,.19,gold,20)
      for(let j=0;j<8;j++){
         const x=Math.cos(j*PI*.25),z=Math.sin(j*PI*.25)
         b.beam([1.6*x,7.26,1.6*z],[.19*x,11.25,.19*z],.13,ivory,1)
      }
   }else if(key==='wheel'){
      for(let j=0;j<32;j++){
         const a=TAU*j/32
         b.box(11.12*Math.cos(a),-11.12*Math.sin(a),-.07,j%4===0?1.49:.57,.15,.27,j%2?ivory:gold,1,0,0,-a)
      }
   }
}
const carbonTone=i=>i%2?dark:bronze

function frost({b,key},c,boss,{plate,horn}){
   const lake=0x165797,snow=0xc3f1ff,sky=0x65bcf8
   if(key==='head'){
      for(const s of [-1,1]){
         horn(b,[1.39*s,1.79,-3.75],[s*3.17,3.29,-1.47],.72,lake,0,.48,7)
         horn(b,[1.46*s,1.95,-4.1],[s*3.51,3.47,-1.15],.41,white,1)
         b.beam([s*.44,1.14,-6.58],[s*1.24,1.51,-5.86],.12,dark)
         b.box(.69*s,1.52,-6.42,.58,.24,.27,c,2,0,0,.45*s)
         if(!boss)continue
         for(let j=0;j<3;j++){
            const v=1.21+j*.41
            horn(b,[s*v,1.55-j*.36,-4.8+j*1.1],[s*(v+2.17),1.92-j*.56,-2.11+j*1.47],.42,j%2?lake:snow,1)
         }
         horn(b,[s*.39,2.22,-4.96],[s*1.39,4.09,-3.48],.36,snow,1)
         b.beam([s*.15,1.36,-6.7],[s*.49,1.69,-6.19],.08,lake)
      }
      if(boss){
         plate(b,[[-.36,1.67],[0,2.74],[.36,1.67],[0,1.14]],-6.39,.22,lake)
         plate(b,[[-.22,1.67],[0,2.26],[.22,1.67],[0,1.35]],-6.59,.13,c,2)
      }
   }else if(boss&&key==='wing'){
      const elbow=[6.16,5.86,.81]
      const tips=[[18,.54,3.7],[14.22,-2.14,4.91],[8.82,-4.1,5.21],[2.88,-4.56,5.58]]
      for(const tip of tips){
         const along=t=>tip.map((x,i)=>elbow[i]*(1-t)+x*t)
         const a=along(.32),m=along(.73),p=along(.89)
         horn(b,a,m,.16,white,1,.08)
         horn(b,[m[0],m[1],m[2]-.34],[p[0]+.36,p[1],p[2]-.16],.22,c,2)
         for(let i=0;i<3;i++){
            const f=along(.39+.12*i)
            horn(b,f,[f[0]-.46,f[1]-.84,f[2]+.06],.2,i%2?snow:sky,1)
         }
      }
      for(let j=0;j<4;j++){
         const x=.3+j*1.34
         horn(b,[x,.33+x,.18*x-.91],[x+1,x+2.98,.62+x*.22],.63,j%2?lake:snow,1)
         horn(b,[x,.36+x,.18*x-1.32],[x+1,x+2.86,.51+x*.22],.31,c,2)
      }
   }else if(key==='arm'&&boss){
      for(let j=0;j<3;j++)horn(b,[1.63+j*.33,-2.27-j*.18,-.41],[1.53+j*.42,-3.98,-2.14],.34,j%2?lake:snow,1)
   }else if(key.startsWith('tail')&&boss){
      for(const s of [-1,1])horn(b,[.62*s,.16,.2],[s*(1.82-.18*Number(key.at(-1))),.61,2.3],.26,snow,1)
   }
}

function basalt({b,key},c,boss,{plate,horn}){
   const black=0x170f21,clay=0x643432,fire=0xff790e,copper=0xb14f20,ash=0x594753
   if(key==='arm'){
      // Three separate wrist bands and heat vents remain visible with the
      // gauntlet overhead. The knuckles follow the attack's actual pose.
      for(let j=0;j<3;j++){
         const y=-4.3-j*.83,z=-1.49-j*.68
         b.ring(2.54,y,z,3.06-j*.24,.33,.29,j===1?fire:black,8,j===1?2:0)
         if(boss){
            b.box(2.53,y,z+2.91-j*.24,3.28,.39,.33,black)
            for(let k=0;k<4;k++)b.box(1.45+k*.73,y,z+3.1-j*.24,.48,.15,.11,j===1?fire:copper,j===1?2:1)
         }
      }
      for(let j=0;j<4;j++){
         const x=.32+j*1.13
         b.box(x,-7.1,-5.17,.95,.7,.29,black,0,0,.12,.08)
         b.box(x,-7.11,-5.36,.59,.13,.11,c,2)
         b.beam([x,-7.81,-4.75],[x,-7.65,-3.22],.2,copper,1)
      }
      if(!boss)return
      plate(b,[[.35,-2.81],[2.54,-2.36],[1.56,-3.51],[1.23,-5.12]],-5.24,.36,clay)
      plate(b,[[3.73,-2.49],[5.46,-3.61],[4.1,-5.11],[4.82,-3.81]],-5.28,.36,copper)
      b.beam([.49,-2.96,-5.49],[1.44,-4.79,-5.43],.14,fire,2)
      for(let j=0;j<3;j++){
         const x=.16+j*1.41
         horn(b,[x,.14,-2.79],[x+.87,3.37-j*.42,-1.24],.74,clay,0,.26)
         horn(b,[x+.51,2.4-j*.44,-1.88],[x+1.11,4.27-j*.42,-.72],.36,copper,1)
         plate(b,[[x-.71,.94],[x+.21,1.66],[x+.81,1.08],[x+.35,.1],[x-.55,-.47]],-3.1,.58,j%2?ash:clay)
         b.box(x,.77,-3.44,.27,.91,.12,fire,2,0,0,.24)
      }
      plate(b,[[-.54,-3.28],[.63,-3.9],[1.32,-5.81],[.41,-6.44],[-.71,-5.03]],-3.94,1.55,clay)
      b.box(1.74,-6.78,-1.09,3.71,.36,2.33,clay)
      b.box(1.74,-7.01,-1.09,2.96,.14,1.75,black)
      b.box(1.74,-7.13,-1.09,1.48,.14,.7,c,2)
   }else if(boss&&key==='armor'){
      plate(b,[[2.72,1.26],[5.46,3.18],[5.64,.49],[3.56,-1.87],[2.37,-1.17]],-3.09,.39,ash)
      plate(b,[[2.34,.5],[5.38,2.83],[5.23,1.61],[2.81,-.63]],-3.32,.16,black)
      for(let j=0;j<4;j++)b.box(3.03+j*.54,.57+j*.4,-3.46,.21,.65,.11,j===0?fire:c,2,0,0,-.29)
      plate(b,[[1.99,4.14],[5.64,6.94],[5.16,5.77],[3.21,4.39]],-3.48,.21,copper)
      b.beam([3.5,4.8,-3.62],[5.57,6.87,-3.62],.087,fire,2)
   }else if(key==='head'){
      for(const s of [-1,1]){
         horn(b,[.21*s,1.44,-1.41],[1.89*s,2.52,-.53],.49,copper,1)
         horn(b,[.46*s,-.18,-1.57],[1.31*s,-1.14,-1.14],.37,clay)
         for(let j=0;j<3;j++)b.box((.49+.24*j)*s,-.28+j*.14,-1.69,.11,.61,.12,fire,2,0,0,-.14*s)
      }
      if(boss)horn(b,[0,1.18,-1.32],[0,3.86,-.64],.44,fire,1)
   }else if(key==='leg'&&boss){
      plate(b,[[.24,-2.97],[2.49,-3.26],[2,-5.36],[.64,-4.91]],-2.34,.43,clay)
      b.box(1.13,-3.88,-2.64,1.13,.33,.16,c,2)
   }
}

function shadow({b,key},c,boss,{plate,horn}){
   const ebony=0x120f2b,indigo=0x3e3067,silk=0xbdc0ef,violet=0xa765ef
   if(key==='arm'){
      if(boss){
         // A spine, a lit cutting edge and a broken row of interlocking
         // black inlays make the swords legible when they cross the sky.
         plate(b,[[3.45,-4.57],[6.71,-2.56,.1],[12.55,1.88,1.4],[9.85,-.82,.81],[5.31,-4.21,.11]],-4.21,.16,ebony)
         b.beam([4.47,-4.82,-4.28],[10.73,-.52,-3.09],.12,silk,1)
         b.beam([5.42,-4.03,-4.29],[12.56,1.87,-2.27],.11,white,2)
         for(let j=0;j<5;j++){
            b.box(4.41+.71*j,-4.37+j*.56,-4.31+.114*j,.21,.58,.13,j===0?white:indigo,j===0?2:1,0,.09,-.52)
         }
         rim(b,3.11,-4.88,-4,.66,violet,.32)
         b.box(3.1,-4.88,-4.18,.61,.61,.23,c,2,0,0,.77)
         plate(b,[[.47,-2.52],[2.86,-1.86],[2.38,-4.84],[1.68,-5.07]],-2.43,1.13,indigo)
         b.beam([1.41,-2.81,-3.11],[2.32,-4.08,-3.02],.18,violet,2)
         for(let j=0;j<3;j++)b.box(1.33+j*.49,-5.34,-3.61,.41,.84,.24,indigo,0,0,0,-.19)
      }
      plate(b,[[-.6,.81],[2.82,2.65],[2.08,.86],[.69,-.52]],-2.33,.22,indigo)
      b.beam([.86,.77,-2.53],[2.94,2.7,-2.46],.094,silk,1)
      for(let j=0;j<3;j++)b.box(.18+j*.38,.19+j*.21,-2.54,.21,.42,.11,c,2,0,0,-.43)
   }else if(key==='head'){
      // A bright visor and silver cheek blades keep the eye line readable at night.
      for(const s of [-1,1]){
         b.beam([.09*s,.88,-1.62],[1.39*s,1.37,-1.41],.18,white,2)
         horn(b,[.73*s,.4,-1.16],[1.87*s,1.89,-.11],.39,violet,1)
         horn(b,[.54*s,.63,-1.56],[.7*s,-.53,-1.72],.27,silk,1)
         if(boss)horn(b,[.86*s,1.32,-.51],[2.08*s,3.48,1.84],.48,indigo)
      }
      b.box(0,1.9,-1.12,.38,.62,.24,violet,2,0,0,PI/4)
   }else if(boss&&key==='armor'){
      for(let j=0;j<4;j++)b.box(1.87+j*.41,.48+j*.27,-2.59,.22,.48,.22,j===3?violet:steel,j===3?2:0,0,0,-.57)
      b.beam([1.66,2.71,-2.33],[4.19,3.96,-2.28],.091,silk,1)
      plate(b,[[1.57,-2.87],[2.67,-3.61],[4.91,-7.21],[2.71,-5.43]],-1.53,.24,indigo)
   }else if(boss&&key==='wing'){
      for(let j=0;j<4;j++){
         const y=10-j*4.12,x=15+j*.24
         b.beam([2.56,.17-j,.21+j*.34],[x*.65,y*.57-.19,1.46+j*.34],.085,violet,2)
         b.beam([x*.7,y*.64,1.83+j*.34],[x-.13,y,3.45+j*.34],.105,silk,1)
      }
   }else if(boss&&key==='leg'){
      plate(b,[[-.31,-1.98],[1.66,-1.64],[1.94,-3.66],[.86,-4.17]],-1.17,.59,indigo)
      for(let j=0;j<3;j++)b.box(1,-2.21-j*.34,-1.52,1.24-j*.2,.12,.14,j===0?c:silk,j===0?2:1)
   }
}

function tide({b,key},c,boss,{plate,horn}){
   const shell=0x38768c,emerald=0x1a9196,pearl=0xabe6df,depths=0x101c3a
   if(key==='armor'){
      for(let j=0;j<4;j++){
         const x=1.31+j*.63,y=.53+.13*j,z=-7.17+j*.44
         horn(b,[x,y,z],[x+.84,y+.31,z+.84],.37,shell,0,.23)
         horn(b,[x+.06,y+.13,z-.25],[x+.45,y+.31,z+.07],.119,c,2,.18)
      }
      if(!boss)return
      horn(b,[2.06,.8,-6.47],[6.56,1.47,-1.81],.83,emerald,0,.21)
      horn(b,[2.17,.91,-7.14],[5.88,1.48,-3.04],.37,pearl,1)
      horn(b,[1.78,-.62,-6.64],[1.92,-1.83,-7.29],.24,pearl)
      for(let j=0;j<4;j++){
         const x=.76+j*.63
         b.beam([x,-1.01,-6.61+j*.22],[x+.22,-1.67,-6.15+j*.23],.11,emerald,1)
      }
      plate(b,[[.53,1.95],[2.57,2.88,1.48],[1.94,2.08,.85]],-6.7,.26,pearl)
   }else if(boss&&key==='wing'){
      b.beam([.7,1.71,-1.89],[15.5,4.65,3.05],.15,white,1)
      for(let j=0;j<8;j++){
         const x=2.31+j*1.49,y=.97+x*.212,z=-2.23+x*.321
         horn(b,[x,y,z],[x+.67,y-.63,z+.43],.17,j%2?pearl:c,2,.03)
         b.beam([x,y-.76,z+.56],[x+1.43,y-2.23+j*.14,z+1.43],.11,shell,1)
      }
      plate(b,[[2.1,.68],[12.76,3.77,3.81],[5.36,.54,1.37]],-1.61,.24,depths)
   }else if(key.startsWith('tendril')){
      const j=Number(key.at(-1)),len=10.13+j*2.26
      for(let k=1;k<7;k++){
         const u=k/7
         b.box(4+u*(len*.72-4),-4.25+u*(-.9+.53*j),-4.02+.41*u,.19,.21,.19,pearl,2,0,0,.74)
      }
   }else if(boss&&key==='hull'){
      for(let j=0;j<5;j++){
         const d=j*.97
         horn(b,[0,3.74+d*.51,-5.21-d*.67],[0,4.01+d*.51,-5.57-d*.67],1.04-j*.119,j%2?emerald:pearl,1,.94-j*.12,8)
      }
   }
}

export function detailArmor(pieces,r,rank,tools){
   const enrich=({sky:citadel,ice:frost,lava:basalt,night:shadow,sea:tide})[r.id]
   for(const part of pieces){
      enrich(part,r.core,rank==='boss',tools)
      if(rank!=='guard'||part.key!=='armor')continue
      // Heavy guards carry an extra crest in the faction colour.
      const blade=part.b
      tools.horn(blade,[2.32,1.78,.33],[4.43,5.95,1.41],.86,steel,0,.47)
      tools.horn(blade,[2.71,2.34,-.33],[4.68,6.19,1.14],.32,r.core,2)
   }
}
