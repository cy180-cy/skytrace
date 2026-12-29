import {BAY,inBay} from './bay.js'
import {zoneAt} from './world.js'

// One roster drives the chart, patrols, challenge menu, and the combat rig.
// A roaming unit is always a scout, a guard or a turret. The boss spec is
// only installed in a separate duel after an explicit player action.
export const REALMS=[
 {id:'sky',index:0,region:'翡翠群峰',title:'天空堡垒',name:'天枢',icon:'fleet',
  tint:'#ffcf75',ink:[1.68,.77,.08],core:0xff9915,arena:[0,693,-103,196],hour:10.3,weather:1,
  ranks:['巡空隼','重装翼卫','舰载弩炮'],formation:'双翼交叉掩护，舰炮压制航道',
  skill:'天幕交叉炮',enraged:'六翼歼灭阵',hint:'双侧炮台交替开火。等金色瞄准线收束，双击 A 或 D 横移，再瞄准中央反应炉。',
  spec:{hp:2520,radius:32,scale:3.75,value:2800,period:4.4,wind:1.56,damage:14,salvo:6}},
 {id:'ice',index:1,region:'霜脊雪原',title:'冰霜巨龙',name:'凛牙',icon:'flakes',
  tint:'#8ae7ff',ink:[.14,.94,1.71],core:0x39caff,arena:[-315,640,-6640,192],hour:8.2,weather:6,
  ranks:['冰翼幼兽','霜棘翼兽','寒晶棱塔'],formation:'高空俯冲，冰棱呈扇形散射',
  skill:'寒霜吐息',enraged:'暴雪龙息',hint:'巨龙展翼后俯冲，向前喷出一排冰棱。按空格或 Q 错开高度，趁它抬头时反击。',
  spec:{hp:2280,radius:28,scale:3.82,value:2700,period:4.55,wind:1.48,damage:13,salvo:7}},
 {id:'lava',index:2,region:'赤霞风港',title:'熔岩巨神',name:'玄烬',icon:'titan',
  tint:'#ff9562',ink:[1.71,.22,.035],core:0xff4811,arena:[6480,706,-6630,196],hour:17.65,weather:1,
  ranks:['火山岩卫','熔核重卫','熔岩炮台'],formation:'岩卫正面推进，熔弹从上方落下',
  skill:'陨火重锤',enraged:'焚天陨阵',hint:'巨神举起双拳时，头顶会出现熔岩陨石。离开橙色落点，趁它收拳时贴近连斩。',
  spec:{hp:2850,radius:31,scale:4.12,value:3100,period:4.68,wind:1.78,damage:22,salvo:5}},
 {id:'night',index:3,region:'星潮夜海',title:'暗黑机甲',name:'烬王',icon:'moon',
  tint:'#c4a1ff',ink:[.81,.27,1.8],core:0xab53ff,arena:[6480,675,-168,184],hour:21.7,weather:1,
  ranks:['影刃猎手','夜幕裁决者','暗影炮台'],formation:'高速迂回，从侧后方夹击',
  skill:'瞬影双斩',enraged:'幻影十字斩',hint:'紫色残影会从侧面交叉突袭。保持自动跟踪，等它靠近后用光剑重劈。',
  spec:{hp:2140,radius:23,scale:3.3,value:2800,period:3.98,wind:1.27,damage:18,salvo:4}},
 {id:'sea',index:4,region:'镜澜海城',title:'深海巨兽',name:'沧溟',icon:'skyline',
  tint:'#56f5cb',ink:[.015,1.58,1.05],core:0x14fdba,arena:[BAY.x-485,94,2020,195],hour:16.4,weather:2,
  ranks:['潜潮鳐','深渊猎鳐','潮汐炮台'],formation:'低空下潜再跃起，分队突袭中枢',
  skill:'潮汐追猎',enraged:'深渊涡流',hint:'巨兽跃出海面，放出两排弧形追踪弹。等弹群靠近后侧闪，再用机炮右键向发光的额角发射导弹。',
  spec:{hp:2640,radius:32,scale:4.16,value:2950,period:4.9,wind:1.63,damage:16,salvo:6}}
]
export const realmAt=p=>REALMS[inBay(p)?4:zoneAt(p.x,p.z)]
export function inhabit(e,realm,boss=false){
   e.realm=realm
   e.spec=boss?{...realm.spec,name:realm.name,boss:true}:{...e.spec,name:realm.ranks[e.kind===4?2:e.kind]}
   e.hp=e.spec.hp
   e.motion=0;e.dive=0;e.entry=1;e.volleyCount=0
   return e
}
export const defeated=(stats,realm)=>!!(stats.bossMask&(1<<realm.index))
export const bestKey=r=>'duelBest'+r.index
