import * as T from 'three'
import {PI,TAU,clamp,damp,lerp,ramp} from './math.js'
import {rgb} from './graphics.js'
import {disposeGroup} from './geometry.js'
import {AlloyWriter,armour} from './armour.js'
import {WindSilk} from './silk.js'
import {RIG} from './rig.js'
import {legPose} from './locomotion.js'
import {Airframe} from './airframe.js'

export const PAINT=[
 {name:'云雀橙',shell:0xfff9e9,trim:0xf15515,frame:0x273449,metal:0xffb653,fire:0x43edff},
 {name:'玄潮蓝',shell:0x253346,trim:0x16c8bc,frame:0x101a2b,metal:0xd0e6ff,fire:0x48fff2},
 {name:'绛雪红',shell:0xd12635,trim:0xfff3dc,frame:0x262034,metal:0xffb545,fire:0xffcb6a},
 {name:'靛青白',shell:0xe4f4ff,trim:0x224fcb,frame:0x192044,metal:0xe09a32,fire:0x859dff},
 {name:'银藤紫',shell:0xb8afeb,trim:0x5b30ac,frame:0x202045,metal:0xe3d1a6,fire:0xff83ec},
 {name:'苍松绿',shell:0x497061,trim:0xffba3a,frame:0x1c3541,metal:0xc0d4cb,fire:0x9fff8a},
 {name:'霜翎白',shell:0xf3f5f7,trim:0xb52032,frame:0x172136,metal:0xf6af50,fire:0x27dcff},
 {name:'曜岩黑',shell:0x23273a,trim:0xd4521b,frame:0x080e1b,metal:0xe99751,fire:0xff612b}
]
export const FRAMES=[
 {name:'凌霄',id:'LX-21',en:'SKYLANCE',desc:'多段刃翼 · 矢量双涡轮'},
 {name:'白鹭',id:'AT-07',en:'EGRET',desc:'延展式羽翼 · 长距稳定鳍'},
 {name:'玄蜂',id:'VR-43',en:'HORNET',desc:'折角三角翼 · 重型肩甲'}
]
export const FINISH=['陶瓷','钛钢','碳纤']
const shell=1,trim=2,frame=3,light=4,metal=5,steel=6,glass=7,amber=8
const ivory=0xffffff,dark=0x0e1624,mid=0x718096
function joint(parent,x=0,y=0,z=0){
 const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
function part(parent,mat,make){
 const b=new AlloyWriter();make(b)
 const m=b.mesh(mat);parent.add(m);return m
}
// Scope a local matrix for a compound mechanical part.
function place(b,x,y,z,yaw,pitch,roll,fn){
 let i=b.p.length;fn();b.move(i,x,y,z,yaw,pitch,roll)
}
function bearing(b,x,y,z,r,sideTag=steel,core=light){
 b.ring(x,y,z,r,r*.26,.19,ivory,16,sideTag,PI/2)
 b.ring(x,y,z+.085,r*.79,r*.16,.12,dark,16,0,PI/2)
 b.ring(x,y,z+.142,r*.64,r*.114,.06,ivory,16,metal,PI/2)
 if(core)place(b,x,y,z+.13,0,PI/2,0,()=>b.column(0,0,0,r*.56,r*.54,.05,ivory,12,core))
}
// A short pass of raised index marks with angular separation. The centre
// stays dark behind the iris and makes the annular glow visible in daylight.
function gauge(b,x,y,z,r,count=8,outer=metal){
 place(b,x,y,z,0,0,0,()=>{
   b.ring(0,0,.003,r,r*.14,.07,ivory,32,outer,PI/2)
   b.ring(0,0,.016,r*.79,r*.28,.087,dark,32,0,PI/2)
   b.ring(0,0,.067,r*.61,r*.123,.043,ivory,32,light,PI/2)
   b.ring(0,0,.081,r*.435,r*.167,.062,ivory,24,glass,PI/2)
   b.ring(0,0,.087,r*.29,r*.089,.056,ivory,18,metal,PI/2)
   for(let j=0;j<count;j++){
     const a=j*TAU/count
     b.box(r*.81*Math.cos(a),r*.81*Math.sin(a),.09,r*.108,r*.205,.043,ivory,j%3===0?amber:steel,0,0,a)
   }
 })
}
// A milled shaft with two recessed collars. Built on local +Z.
function piston(b,a,z,r){
 const dx=z[0]-a[0],dy=z[1]-a[1],dz=z[2]-a[2]
 const len=Math.hypot(dx,dy,dz)
 place(b,...a,Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)),0,()=>{
   place(b,0,0,0,0,PI/2,0,()=>{
     b.column(0,0,0,r*.58,r*.58,len,ivory,10,steel)
     b.column(0,.008*len,0,r,r,.54*len,ivory,10,frame)
     for(let u of [.04,.47,.56,.84,.93])b.column(0,u*len,0,r*1.1,r*1.1,.046*len,ivory,10,u===.56?metal:steel)
   })
 })
}
function slats(b,x,y,z,num,w,step,tag=steel){
 for(let i=0;i<num;i++)b.box(x,y-i*step,z,w,.06,.075,ivory,tag,0,-.36)
}
function badge(b,x,y,z,size,tag){
 for(let s of [-1,1])b.plate(x,y,z,[[0,0],[s*.52*size,.57*size],[s*.25*size,.53*size],[0,.29*size]],.023,ivory,tag,0)
}
// The hull faces local -Z. A swept collar and a set of layered shoulder
// plates expose the mechanical core from both the cockpit and chase cameras.
function body(b,f){
 b.loft([[-.76,1.73,1.28,0,0,.41],[-.49,2.24,1.68],[-.12,2.27,1.53],[.15,1.69,1.24]],ivory,frame)
 b.loft([[-.29,1.31,1.31],[.49,1.89,1.43],[1.42,2.73,1.82]],ivory,steel)
 for(let j=0;j<4;j++){
   const w=2.07+.123*j
   b.loft([[-.06+.29*j,w-.29,1.33+j*.096],[.05+.29*j,w,1.57+j*.082],[.17+.29*j,w-.04,1.56+j*.082]],ivory,j===0?trim:frame)
 }
 b.loft([[.81,2.37,1.64],[1.56,3.28,2.13],[2.18,3.07,1.97],[2.55,1.9,1.5]],ivory,frame)
 b.column(0,2.36,0,.74,.49,.51,dark,10)
 b.plate(0,0,-1.135,[[0,.31],[.65,1.45],[0,1.91],[-.65,1.45]],.33,ivory,trim)
 b.plate(0,0,-1.346,[[0,.61],[.32,1.48],[0,1.72],[-.32,1.48]],.09,ivory,glass)
 b.plate(0,0,-1.4,[[0,.86],[.13,1.48],[0,1.64],[-.13,1.48]],.06,ivory,light)
 for(let s of [-1,1]){
   b.plate(0,0,-.99,[[0,1.73],[s*1.44,2.32,.21],[s*1.86,1.69,.32],[s*.61,.92]],.37,ivory,shell)
   b.plate(0,0,-1.2,[[s*.38,1.63],[s*1.39,2.01,.2],[s*1.27,1.76,.18],[s*.53,1.43]],.042,ivory,trim)
   b.beam([s*.49,1.28,-1.22],[s*1.54,1.72,-1.01],.083,ivory,metal)
   b.box(s*1.37,2.29,-.33,.57,.55,1.38,ivory,shell,0,-.18,s*-.19)
   // Separated pelvic shields and counterweights
   b.plate(0,0,-.87,[[s*.18,-.23],[s*1.12,-.3],[s*1.46,-1.61,-.36],[s*.43,-1.14,-.25]],.26,ivory,shell)
   b.plate(0,0,-1.024,[[s*.29,-.44,-.06],[s*.98,-.47,-.06],[s*1.02,-.64,-.11],[s*.37,-.58,-.1]],.051,ivory,frame)
   b.beam([s*.91,-1.11,-1.29],[s*1.23,-1.31,-1.34],.071,ivory,trim)
   b.beam([s*.54,-.70,-1.18],[s*.84,-.74,-1.19],.057,ivory,metal)
   b.plate(0,0,.73,[[s*.09,-.31],[s*.93,-.16],[s*1.4,-2.08,.82],[s*.32,-1.61,.57]],.28,ivory,frame)
   b.plate(0,0,.91,[[s*.28,-.6],[s*.81,-.49],[s*1.12,-1.6,.55],[s*.54,-1.41,.43]],.12,ivory,trim)
   b.beam([s*.5,-.67,1.06],[s*.89,-1.33,1.57],.068,ivory,metal)
 }
 // Reactor spine
 b.loft([[-.07,1.91,1.34,0,1.03],[.7,2.45,1.7,0,1.05],[2.03,2.28,1.6,0,1.04],[2.44,1.58,1.28,0,.89]],ivory,frame)
 b.plate(0,0,1.86,[[0,-.41],[.59,.57],[.66,1.87],[0,2.34],[-.66,1.87],[-.59,.57]],.37,ivory,shell)
 b.plate(0,0,2.074,[[0,-.23],[.34,.66],[0,1.37],[-.34,.66]],.08,ivory,trim)
 bearing(b,0,1.53,2.12,.52,frame)
 slats(b,0,.88,2.18,4,.38,.113,frame)
 for(let s of [-1,1]){
    b.beam([s*.9,.33,1.4],[s*.77,2.23,1.52],.15,ivory,metal)
    b.box(s*1.67,1.73,.67,1.14,1.04,.98,ivory,frame)
 }
 // The thoracic section moves up on an exposed twin hydraulic waist.
 for(let j=1;j<b.p.length;j+=3)b.p[j]+=RIG.collar*ramp(-.16,.83,b.p[j])
 for(let s of [-1,1]){
   piston(b,[s*.672,-.23,-.72],[s*1.2,1.58,-.74],.125)
   piston(b,[s*1.072,-.44,.27],[s*1.54,1.51,.56],.104)
   b.plate(0,0,-.935,[[s*.11,1.07],[s*.314,.78],[s*.923,.52],[s*1.06,.94]],.154,ivory,frame)
   b.beam([s*.17,.533,-1.027],[s*.742,.42,-1.025],.046,ivory,metal)
   b.plate(0,0,-1.077,[[s*.29,2.69],[s*.76,3.09,.4],[s*1.53,3.08,.31],[s*1.51,2.76],[s*.42,2.19,-.17]],.225,ivory,shell)
   b.plate(0,0,-1.291,[[s*.49,2.41],[s*.962,2.694],[s*1.26,2.675],[s*.565,2.238]],.061,ivory,frame)
   for(let j=0;j<4;j++)b.box(s*(.63+j*.123),2.393+j*.066,-1.347,.052,.136,.042,ivory,j===0?metal:steel,0,0,-.245*s)
   b.beam([s*.51,1.95,-1.36],[s*1.35,2.338,-1.175],.046,ivory,light)
   b.beam([s*.34,1.692,-1.343],[s*1.113,2.017,-1.217],.04,ivory,steel)
   b.plate(0,0,.913,[[s*.67,.084],[s*1.06,.307],[s*1.214,-.83,.376],[s*.843,-1.619,.63]],.164,ivory,shell)
   b.beam([s*.352,-.683,1.197],[s*.61,-1.34,1.53],.061,ivory,light)
 }
 gauge(b,0,1.53+RIG.collar,2.314,.46,12,frame)
 b.plate(0,0,-1.481,[[0,1.394],[.088,2.003],[0,2.206],[-.088,2.003]],.027,ivory,light)
}
function head(b,f){
 b.loft([[-.16,.86,.97,0,-.19],[.14,1.25,1.19,0,-.15],[.74,1.29,1.26,0,-.05],[1.01,.81,.86,0,-.03,.4]],ivory,shell)
 b.plate(0,0,-.715,[[-.61,.76],[0,.56],[.61,.76],[.47,.12],[0,-.31],[-.47,.12]],.29,dark)
 for(let s of [-1,1]){
    b.plate(0,0,-.887,[[.054*s,.45],[s*.55,.66],[s*.41,.405],[s*.12,.29]],.063,ivory,light)
    b.plate(0,0,-.776,[[.08*s,.18],[s*.59,.42],[s*.57,-.164],[s*.2,-.44]],.21,ivory,shell)
    b.plate(0,0,.19,[[s*.43,.16],[s*.76,.27],[s*(f===2?1.21:.91),1.84,.31],[s*.54,1.26]],.34,ivory,frame)
    b.plate(0,0,.39,[[s*.49,.29],[s*.655,.33],[s*.79,1.52,.26],[s*.57,1.23]],.065,ivory,metal)
    b.plate(0,0,-.81,[[s*.02,.43],[s*.69,.72],[s*1.4,1.41,.5],[s*.59,.99],[s*.05,.86]],.12,ivory,trim)
    b.box(s*.676,.37,0,.31,.56,.65,ivory,steel)
    b.box(s*.738,.47,-.06,.22,.23,.75,ivory,frame)
    b.box(s*.786,.52,-.088,.146,.083,.54,ivory,light)
    b.beam([s*.24,-.247,-.898],[s*.461,-.02,-.898],.044,ivory,frame)
    b.beam([s*.241,-.145,-.901],[s*.369,-.01,-.901],.037,ivory,steel)
    b.plate(0,0,.618,[[s*.12,.67],[s*.54,.56],[s*.44,-.038],[s*.22,.15]],.057,ivory,frame)
    b.box(s*.36,.324,.66,.147,.214,.046,ivory,trim)
    b.beam([s*.62,.85,-.237],[s*.81,1.63,.19],.082,ivory,metal)
 }
 slats(b,0,.48,.659,3,.36,.108,steel)
 b.plate(0,0,-.93,[[0,-.38],[.18,.19],[0,.41],[-.18,.19]],.13,ivory,trim)
 b.plate(0,0,-.84,[[0,.37],[.17,.84],[0,1.43],[-.17,.84]],.14,ivory,metal)
 b.box(0,.79,.54,.73,.21,.13,ivory,frame)
 b.box(0,.8,.63,.48,.09,.084,ivory,light)
 for(const s of [-1,1]){
   // Slender split crests sweep back from the temple rather than the brow.
   b.plate(0,0,.13,[[s*.51,.454],[s*.67,.973,.246],[s*1.345,1.985,1.04],[s*1.004,.877,.49],[s*.693,.422]],.155,ivory,shell)
   b.beam([s*.656,.56,.251],[s*1.303,1.928,1.124],.048,ivory,metal)
   b.plate(0,0,.368,[[s*.38,.77],[s*.57,.69],[s*.879,1.653,.431],[s*.46,1.104,.25]],.134,ivory,frame)
   b.plate(0,0,.53,[[s*.407,.737],[s*.544,.666],[s*.713,1.294,.252]],.074,ivory,light)
   place(b,s*.744,.327,-.076,s*PI/2,0,0,()=>gauge(b,0,0,.079,.218,8,steel))
   b.beam([s*.243,.878,.656],[s*.108,1.082,-.117],.112,ivory,steel)
   b.plate(0,0,-.92,[[s*.073,.534],[s*.59,.735],[s*.528,.646],[s*.093,.433]],.038,ivory,frame)
   b.beam([s*.27,-.21,-.924],[s*.573,.119,-.861],.039,ivory,metal)
 }
 b.box(0,.302,.718,.13,.463,.056,ivory,light)
}
function arm(root,s,mat,f){
 const shoulder=joint(root,s*2.019,1.94+RIG.collar,-.02)
 const elbow=joint(shoulder,0,-RIG.arm,0)
 part(shoulder,mat,b=>{
   b.loft([[-1.77,.61,.67],[-.55,.85,.87],[.24,.75,.73]],ivory,frame)
   for(let j=0;j<3;j++)b.box(0,-.89-.21*j,0,.84,.11,.85,ivory,j===0?metal:steel)
   b.loft([[-.79,1.21,1.28,s*.24],[-.3,1.61,1.65,s*.25],[.32,1.57,1.57,s*.1],[.68,1.17,1.29,s*.06]],ivory,shell)
   const x=f===2?1.7:1.16
   b.plate(0,0,0,[[s*.07,.49],[s*x,.92,.37],[s*1.12,-.33],[s*.42,-.91]],1.17,ivory,shell)
   b.plate(0,0,.82,[[-s*.56,.11],[s*.68,.43],[s*.93,.21],[s*.41,-.37],[-s*.26,-.68]],.176,ivory,trim)
   b.plate(0,0,.91,[[-s*.37,.01],[s*.56,.24],[s*.12,-.36]],.062,ivory,frame)
   slats(b,.09*s,.088,.97,3,.41,.122)
   b.box(.24*s,-.1,-.846,.94,.39,.11,ivory,frame)
   b.box(.24*s,-.09,-.91,.82,.098,.04,ivory,light)
   b.plate(0,0,-.607,[[s*.48,.37],[s*(x-.031),.766,.3],[s*1.093,-.237],[s*.69,-.568]],.1,ivory,trim)
   b.plate(0,0,-.68,[[s*.64,.242],[s*(x-.09),.65,.31],[s*.99,-.052],[s*.77,-.31]],.073,ivory,frame)
   b.beam([-.16*s,.315,-.83],[s*.595,.315,-.83],.059,ivory,steel)
   b.beam([-.102*s,.421,-.783],[s*.35,.421,-.783],.044,ivory,metal)
   for(let j=0;j<3;j++)b.box((.13+j*.17)*s,-.44,-.795,.11,.16,.045,ivory,j===0?metal:frame,0,-.19,-s*.22)
   place(b,s*1.128,-.024,.086,s*PI/2,0,0,()=>bearing(b,0,0,0,.362,frame,metal))
   b.loft([[-2.211,.6,.78],[-1.725,.81,.86],[-1.56,.67,.79]],ivory,frame)
   piston(b,[s*.287,-.752,.31],[s*.318,-2.089,.28],.134)
   b.plate(0,0,-.036,[[s*.11,.63],[s*1.96,1.387,.43],[s*1.54,.161,.45],[s*.648,-.166]],1.346,ivory,frame)
   for(let f of [-1,1]){
     b.plate(0,0,.718*f,[[s*.09,.663],[s*1.925,1.408,.434],[s*1.426,.545,.286],[s*.485,.194]],.164,ivory,shell)
     b.beam([s*.49,.625,.804*f+.072],[s*1.721,1.266,.804*f+.385],.079,ivory,metal)
     b.plate(0,0,.864*f,[[s*.803,.542,.147],[s*1.686,1.163,.39],[s*1.36,.627,.325]],.048,ivory,trim)
   }
   b.beam([s*1.228,.71,.062],[s*2.288,1.46,.873],.127,ivory,steel)
   b.beam([s*1.417,.802,.126],[s*2.224,1.398,.841],.066,ivory,light)
   place(b,s*.437,-2.05,.011,s*PI/2,0,0,()=>gauge(b,0,0,0,.283,8,frame))
 })
 part(elbow,mat,b=>{
    b.column(0,-.48,0,.41,.46,.78,ivory,8,steel)
   b.loft([[-1.69,.71,.81,0,-.12],[-1.36,.92,1.15,0,-.04],[-.42,1.02,1.19,0,.04],[-.18,.87,.94]],ivory,shell)
   b.plate(0,0,.55,[[s*.55,.16,.39],[-s*.39,-.39],[-s*.28,-1.51,-.2],[s*.34,-1.08]],.23,ivory,frame)
   b.beam([s*.37,-.27,.84],[s*.21,-1.16,.6],.13,ivory,trim)
   b.plate(0,0,-.599,[[-s*.227,-.42],[s*.446,-.66],[s*.31,-1.326],[s*.041,-1.187]],.155,ivory,steel)
   b.plate(0,0,-.714,[[-s*.013,-.58],[s*.363,-.768],[s*.227,-1.21]],.073,ivory,trim)
   b.box(-s*.23,-1.217,-.641,.247,.167,.092,ivory,frame)
   b.box(-s*.23,-1.217,-.69,.163,.053,.033,ivory,light)
   b.beam([s*.532,-.36,.36],[s*.461,-1.422,-.081],.129,ivory,metal)
   b.box(0,-1.65,-.1,.84,.22,.9,ivory,trim)
   b.loft([[-2.48,.52,.45,0,-.24],[-2.13,.76,.81,0,-.25],[-1.68,.56,.51,0,-.11]],ivory,frame)
   for(let j=0;j<4;j++){
     b.box(-s*.22,-1.88-j*.146,-.33,.47,.11,.67,0x465264,0,0,.18)
   }
   b.box(s*.18,-2.18,-.57,.32,.39,.32,ivory,steel)
   for(let i=1;i<b.p.length;i+=3)b.p[i]-=(RIG.forearm-1.65)*ramp(-.26,-1.58,b.p[i])
   b.plate(0,0,.14,[[s*.337,-1.95],[s*.517,-1.81],[s*.965,.71,1.023],[s*.44,-.24,.376]],.46,ivory,frame)
   b.beam([s*.548,-1.614,.435],[s*.927,.58,1.301],.08,ivory,metal)
   b.beam([s*.57,-1.22,.506],[s*.933,.599,1.257],.053,ivory,light)
   b.plate(0,0,.503,[[s*.277,-1.978],[s*.599,-1.475,.116],[s*.383,-.161,.408],[-s*.34,-.744,.121],[-s*.193,-1.716]],.216,ivory,shell)
   b.plate(0,0,.635,[[s*.132,-1.766],[s*.277,-1.503,.107],[s*.028,-.724,.233],[-s*.198,-1.354,.061]],.083,ivory,frame)
   b.beam([s*.098,-1.644,.72],[s*.027,-.936,.911],.061,ivory,light)
   for(let j=0;j<4;j++){
     b.box(-s*.237,-2.371-j*.136,-.44,.368,.106,.64,ivory,frame,0,.121)
     b.box(-s*.231,-2.347-j*.136,-.748,.256,.081,.139,ivory,j?steel:metal,0,.114)
   }
 })
 return {shoulder,elbow}
}
function leg(root,s,mat){
 const hip=joint(root,.782*s,RIG.hipY,0)
 const knee=joint(hip,0,-RIG.thigh,0)
 const ankle=joint(knee,0,-RIG.shin,0)
 part(hip,mat,b=>{
    b.column(0,-RIG.thigh+.017,0,.32,.399,RIG.thigh+.08,ivory,12,frame)
    b.loft([[-1.65,.79,.88],[-1.33,.96,1.06],[-.26,1.16,1.13],[.04,.88,.95]],ivory,shell)
    b.box(.13*s,-1.23,.49,.46,.61,.25,ivory,frame)
    b.box(.13*s,-1.2,.64,.26,.47,.11,ivory,steel)
    b.plate(0,0,0,[[s*.43,.13],[s*.9,.36],[s*1.243,-1.71,.31],[s*.7,-1.51]],.89,ivory,trim)
    b.plate(0,0,0,[[.84*s,-.33],[s*.93,-.33],[s*1.12,-1.43,.26]],.96,ivory,metal)
    b.loft([[-2.288,.691,.836],[-2.087,.865,.926],[-1.286,.934,1.04]],ivory,shell)
    b.loft([[-2.459,.664,.718],[-2.244,.78,.92],[-2.119,.802,.915]],ivory,frame)
    b.plate(0,0,-.529,[[s*.414,-.528],[s*.636,-.91],[s*.316,-2.19],[-s*.019,-1.814]],.144,ivory,shell)
    b.beam([s*.541,-1.12,-.612],[s*.311,-2.045,-.612],.062,ivory,frame)
    b.beam([s*.41,-1.829,-.656],[s*.36,-2.063,-.66],.04,ivory,metal)
    b.plate(0,0,.507,[[s*.37,-.696],[s*.629,-1.139],[s*.431,-2.04],[-s*.07,-2.145],[-s*.33,-1.225]],.156,ivory,shell)
    b.plate(0,0,.61,[[-s*.161,-1.164],[s*.33,-1.081],[s*.279,-1.891],[s*.033,-2.033]],.16,ivory,frame)
    for(let j=0;j<4;j++)b.box(s*.136,-1.329-.131*j,.722,.298,.062,.041,ivory,j===2?light:steel,0,-.31,-s*.23)
    piston(b,[-s*.251,-1.388,.379],[-s*.274,-2.676,.394],.11)
    b.beam([s*.488,-1.15,.333],[s*.37,-2.4,.294],.094,ivory,metal)
    b.plate(0,0,.301,[[s*.646,-.23],[s*1.142,-.584,.223],[s*1.365,-2.325,.657],[s*.761,-1.567,.25]],.264,ivory,frame)
    b.plate(0,0,.448,[[s*.774,-.444],[s*1.09,-.632,.228],[s*1.281,-2.128,.59],[s*.997,-1.751,.393]],.13,ivory,shell)
    b.beam([s*.912,-.75,.739],[s*1.198,-1.782,1.062],.071,ivory,trim)
 })
 part(knee,mat,b=>{
    b.box(0,.0,0,1.02,.77,.92,ivory,frame)
    b.loft([[-2.19,.68,.76],[-1.87,.97,1.02],[-1.09,1.12,1.39,0,.11],[-.39,1.23,1.28,0,.11],[-.17,.94,1.14]],ivory,shell)
    b.plate(0,0,-.63,[[0,.68,-.12],[.57,-.24],[.33,-.86],[0,-1.74],[-.33,-.86],[-.57,-.24]],.37,ivory,shell)
    b.plate(0,0,-.84,[[0,.44,-.14],[.29,-.22],[0,-.61],[-.29,-.22]],.077,ivory,trim)
    b.plate(0,0,-.913,[[0,.161,-.092],[.144,-.166],[0,-.386],[-.144,-.166]],.05,ivory,frame)
    b.box(0,-.185,-.963,.133,.059,.052,ivory,light)
    b.beam([s*.432,-.386,-.826],[s*.188,-1.18,-.826],.079,ivory,steel)
    b.beam([-s*.44,-.324,-.826],[-s*.257,-.93,-.826],.041,ivory,metal)
    b.beam([0,-.691,-.848],[0,-1.314,-.848],.095,ivory,trim)
    place(b,.541*s,-.224,.067,s*PI/2,0,0,()=>bearing(b,0,0,0,.284,steel,metal))
    b.plate(0,0,.7,[[0,.03],[.51,-.59],[.37,-1.72,-.23],[0,-2.44,-.31],[-.37,-1.72,-.23],[-.51,-.59]],.45,ivory,frame)
    b.box(0,-1.04,.94,.63,.87,.24,ivory,steel,0,.17)
    slats(b,0,-.69,1.077,5,.51,.131,frame)
    b.beam([s*.51,-.39,.42],[s*.41,-1.73,.19],.14,ivory,metal)
    b.beam([s*.76,.14,.71],[s*.5,-1.69,.39],.26,ivory,trim)
    b.box(0,-1.65,.79,.37,.17,.13,ivory,light)
    b.column(0,-2.35,0,.42,.36,.33,ivory,8,frame)
    // The ankle is a separate hinge. Length is distributed through the
    // middle of the shin; knee caps and boot geometry keep their aspect.
    for(let i=1;i<b.p.length;i+=3)b.p[i]-=(RIG.shin-2.09)*ramp(-.365,-2.15,b.p[i])
    b.loft([[-3.24,.509,.58],[-2.991,.664,.746],[-2.53,.723,.811]],ivory,frame)
    b.plate(0,0,.456,[[.345*s,-.208,.32],[.813*s,-.67,.39],[.674*s,-1.805,.175],[.39*s,-3.028,.032],[.286*s,-2.771,.158]],.275,ivory,shell)
    b.beam([s*.621,-.735,1.002],[s*.385,-2.788,.706],.066,ivory,frame)
    b.beam([s*.599,-.886,1.024],[s*.462,-2.057,.844],.038,ivory,light)
    b.plate(0,0,-.54,[[s*.431,-.75,-.187],[s*.674,-.861],[s*.384,-2.821,.046],[s*.083,-2.46,-.043]],.242,ivory,shell)
    b.beam([s*.457,-1.149,-.803],[s*.252,-2.478,-.63],.042,ivory,metal)
    b.beam([-s*.339,-1.478,-.791],[-s*.154,-2.52,-.605],.066,ivory,frame)
    // Rear calf vernier, narrow ceramic petals around a ring of cyan light.
    place(b,0,-1.77,1.168,0,.406,0,()=>{
      b.column(0,-.42,-.104,.253,.331,.569,ivory,12,frame)
      gauge(b,0,0,0,.314,10,steel)
      b.ring(0,0,.093,.143,.091,.061,ivory,20,light,PI/2)
    })
    for(let sign of [-1,1]){
      piston(b,[sign*.299,-2.27,.327],[sign*.288,-3.237,.323],.092)
      place(b,sign*.529,-.01,.096,sign*PI/2,0,0,()=>gauge(b,0,0,.061,.36,10,frame))
    }
    b.plate(0,0,.21,[[s*.505,-.046],[s*.846,-.577,.084],[s*1.105,-2.571,.846],[s*.519,-1.664,.227]],.308,ivory,frame)
    b.plate(0,0,.396,[[s*.774,-.492,.152],[s*.97,-1.427,.542],[s*1.059,-2.458,.773],[s*.784,-1.679,.456]],.112,ivory,metal)
    b.beam([s*.792,-.806,.753],[s*.971,-2.098,1.099],.057,ivory,light)
 })
 part(ankle,mat,b=>{
   b.loft([[-.77,1.03,1.94,0,-.41],[-.61,1.07,2.06,0,-.43],[-.36,.96,1.94,0,-.41],[.15,.63,.79,0,.04]],ivory,frame)
   b.loft([[-.62,1.08,1.11,0,-1.04],[-.43,1.02,1.11,0,-1.05],[-.17,.67,.61,0,-.83]],ivory,trim)
   b.box(0,-.14,-.42,.87,.39,.87,ivory,shell,0,-.42)
   for(let j=0;j<3;j++)b.box(0,-.284+j*.067,-1.139+j*.148,.59,.06,.111,ivory,j===2?shell:frame,0,-.41)
   b.box(0,-.489,-1.593,.598,.069,.059,ivory,frame)
   for(let s of [-1,1])b.box(s*.524,-.514,-.734,.052,.088,.375,ivory,metal)
   b.box(0,-.33,.54,.74,.55,.41,ivory,steel)
   b.box(0,-.29,.757,.49,.11,.044,ivory,light)
   b.ring(0,-.79,-.22,.283,.1,.069,ivory,12,steel)
   b.column(0,-.823,-.22,.22,.22,.052,ivory,20,light)
   b.loft([[-RIG.sole,.94,2.391,0,-.61],[-.745,1.05,2.412,0,-.604],[-.648,.986,2.339,0,-.612]],ivory,frame)
   b.loft([[-.741,.871,.689,0,-1.521],[-.62,.917,.824,0,-1.495],[-.43,.72,.75,0,-1.41],[-.264,.607,.531,0,-1.216]],ivory,shell)
   b.box(0,-.579,-1.889,.481,.07,.047,ivory,frame)
   for(let sign of [-1,1]){
     b.beam([sign*.418,-.752,-1.785],[sign*.504,-.729,-.23],.044,ivory,metal)
     place(b,sign*.431,-.14,-.023,sign*PI/2,0,0,()=>gauge(b,0,0,0,.319,6,steel))
   }
   b.ring(0,-.837,-.22,.318,.093,.039,ivory,24,light)
   b.plate(0,0,.639,[[-.313,.627],[.313,.627],[.408,-.727],[-.404,-.727]],.114,ivory,frame)
   slats(b,0,.305,.744,3,.432,.113)
   b.box(0,-.32,.797,.366,.076,.081,ivory,light)
 })
 return {hip,knee,ankle}
}

// Twin-spar cantilever with an independently slewing auxiliary airfoil.
// Both faces have a ceramic leading edge and a titanium cooling slot.
function lance(b,s,L,H,D){
 const wing=(pts,z,d,k,c=ivory,bev=.055)=>{
   const positions=pts.map(([u,h,dz=0])=>[s*u*L,u*H+h,u*D+dz])
   b.plate(0,0,z,positions,d,c,k,bev)
 }
 const at=(u,h,z)=>[s*L*u,H*u+h,u*D+z]
 wing([[-.04,-.38],[.063,.74],[.368,.979],[1,.021],[.695,-.519],[.287,-.93],[.079,-.83]],0,.578,frame)
 wing([[.062,.127],[.108,.93],[.365,1.204],[.894,.239],[.545,.204],[.185,-.031]],.0,.667,shell)
 wing([[.035,-.042],[.245,.226],[.511,.126],[.851,.062],[.526,-.72],[.11,-1.001]],0,.561,steel)
 wing([[.26,-.524],[.682,-.461],[.456,-1.141],[.11,-1.084]],.001,.35,frame)
 wing([[.414,.729],[1.038,.06],[.549,-.221]],0,.242,metal)
 for(let z of [-1,1]){
   wing([[.012,.46],[.146,1.059],[.317,.992],[.247,.133],[.068,-.058]],.389*z,.177,shell)
   wing([[.074,.311],[.203,.424],[.199,.819],[.139,.717]],.499*z,.051,frame)
   for(let i=0;i<4;i++){
     let u=.101+.023*i
     wing([[u,.367],[u+.009,.373],[u+.023,.56+i*.047],[u+.017,.561+i*.048]],.54*z,.036,i===0?metal:steel)
   }
   wing([[.273,.227],[.317,1.143],[.381,1.17],[.833,.352],[.68,.42]],.374*z,.157,shell)
   wing([[.325,.316],[.367,.613],[.778,.234],[.714,.199]],.486*z,.053,frame)
   wing([[.359,.367],[.402,.512],[.724,.238],[.608,.281]],.536*z,.035,metal)
   wing([[.074,.131],[.373,.183],[1.022,.059],[.642,-.166],[.149,-.288]],.339*z,.123,glass)
   wing([[.142,.06],[.34,.097],[.992,.044],[.589,-.069],[.144,-.147]],.429*z,.061,light)
   wing([[.11,-.332],[.23,-.3],[.884,-.068],[.533,-.57],[.239,-.925]],.33*z,.202,shell)
   wing([[.212,-.642],[.512,-.468],[.43,-.672],[.243,-.831]],.458*z,.075,trim)
   wing([[.206,-.93],[.38,-.891],[.259,-1.201],[.142,-1.163]],.203*z,.129,metal)
   for(let u of [.493,.522,.655]){
     const h=1.191-(u-.36)*1.693
     wing([[u,.184],[u+.012,.178],[u+.059,h-.103],[u+.047,h-.087]],.466*z,.049,u===.493?trim:frame)
   }
   for(let j=0;j<5;j++)b.box(...at(.228+j*.023,-.417,.461*z),.123,.072,.049,ivory,j===0?amber:frame,0,0,.24*s)
   b.beam(at(.087,-.316,.481*z),at(.276,-.919,.48*z),.042,ivory,metal)
   b.beam(at(.379,1.168,.431*z),at(.91,.214,.283*z),.047,ivory,metal)
   wing([[.753,.318],[.879,.232],[1.017,.051],[.879,.127]],.338*z,.043,trim)
 }
 // Suspended sensor lance with red identification stripe. Air can pass
 // between this spar and the larger primary foil.
 wing([[.064,.503],[.043,1.362],[.134,2.029],[.473,2.834],[.291,1.788],[.177,1.283]],-.142,.384,frame)
 for(let z of [-1,1]){
   wing([[.063,1.237],[.136,1.946],[.466,2.834],[.231,1.789],[.145,1.418]],-.142+.211*z,.124,shell)
   wing([[.149,1.746],[.211,1.967],[.444,2.788],[.229,1.866]],-.142+.292*z,.065,trim)
   b.beam(at(.12,1.252,-.142+.248*z),at(.378,2.426,-.142+.248*z),.053,ivory,light)
 }
 wing([[.008,.386],[-.033,1.921],[.067,2.68],[.077,1.438]],-.32,.21,metal)
 b.beam(at(.002,.779,-.214),at(.052,2.389,-.214),.061,ivory,frame)
}
// Leading spars, split flaps and recessed strip lights are deliberately
// separated so their silhouette survives even at wide chase-camera FOV.
function wing(root,s,mat,f){
 const mount=joint(root,s*1.92,1.63+RIG.collar,1.18)
 const main=joint(mount,s*.91,.42,.17)
 const flap=joint(mount,s*.61,-.39,.17)
 const tail=joint(root,s*1.37,-.087,1.012)
 const length=[8.23,8.81,6.47][f]
 const up=[3.92,4.17,2.95][f], sweep=[2.63,2.15,3.02][f]
 const tip=joint(main,s*length,up,sweep)
 part(mount,mat,b=>{
   b.plate(0,0,0,[[-.54*s,.56],[s*.64,1.02],[s*1.59,.66],[s*1.46,-.62],[-s*.29,-.63]],.89,ivory,frame)
   b.plate(0,0,.46,[[-s*.31,.37],[s*1.26,.78],[s*1.54,.41],[s*1.1,-.43],[s*.05,-.44]],.13,ivory,shell)
   bearing(b,s*.91,.17,.66,.47,metal)
   gauge(b,s*.91,.17,.823,.462,12,frame)
   piston(b,[s*1.011,.927,.48],[s*2.669,.73,1.002],.144)
   place(b,s*.948,.237,-.533,PI,0,0,()=>bearing(b,0,0,0,.486,steel,light))
   b.beam([s*.26,.77,-.478],[s*1.22,.625,-.477],.142,ivory,metal)
   b.box(s*.19,.25,.614,.37,.17,.13,ivory,trim)
 })
 part(main,mat,b=>{
   if(f===0){lance(b,s,length,up,sweep);return}
   const wingPanel=(pts,z,depth,tag,color=ivory)=>{
     let p=pts.map(([t,h,a=0])=>[s*t*length,t*up+h,t*sweep+a])
     b.plate(0,0,z,p,depth,color,tag,.048)
   }
   wingPanel([[-.04,-.28],[.07,.59],[.46,.86],[1,.04],[.71,-.45],[.39,-.64],[.18,-.86]],0,.51,frame)
   wingPanel([[.09,.04],[.1,.64],[.49,.99],[.91,.26],[.63,.29],[.31,.07]],.11,.45,shell)
   wingPanel([[.38,.29],[.51,.92],[1.018,.045],[.82,.14]],.21,.29,trim)
   wingPanel([[.08,.41],[.37,.69],[.31,.29],[.13,.25]],.383,.06,steel)
   wingPanel([[.043,-.12],[.74,-.12],[.984,.01],[.51,-.42],[.18,-.51]],.285,.19,shell)
   wingPanel([[.035,-.04],[.86,.09],[1.016,.048],[.31,-.196],[.12,-.21]],.464,.065,light)
   wingPanel([[.09,-.54],[.3,-.48],[.5,-.54],[.19,-.87]],.22,.23,trim)
   wingPanel([[.24,-.53],[.47,-.43],[.66,-.47],[.34,-.71]],.075,.16,steel)
   wingPanel([[.05,.68],[.19,1.24],[.63,1.27],[.46,.85]],-.14,.25,frame)
   wingPanel([[.13,.84],[.2,1.22],[.56,1.27],[.28,1.07]],-.06,.19,metal)
   // A leading torsion box and a continuous spar cross the hinge line.
   wingPanel([[-.031,-.38],[.027,.788],[.28,.975],[.234,-.511]],-.273,.228,steel)
   wingPanel([[.06,.57],[.24,.832],[.47,.915],[.933,.125],[.473,.261],[.16,.087]],-.41,.143,shell)
   wingPanel([[.163,.724],[.214,1.118],[.518,1.227],[.43,.993]],-.286,.088,metal)
   wingPanel([[.049,-.112],[.21,.012],[.961,.043],[.533,-.41],[.184,-.677]],-.375,.204,shell)
   wingPanel([[.06,-.057],[.265,.071],[.974,.038],[.307,-.154]],-.526,.057,light)
   wingPanel([[.395,.824],[.498,.85],[.971,.072],[.72,.251]],-.53,.06,trim)
   wingPanel([[.135,-.362],[.391,-.255],[.505,-.357],[.219,-.687]],-.504,.074,trim)
   wingPanel([[.152,.302],[.341,.632],[.362,.265],[.215,.157]],-.531,.065,frame)
   for(let i=0;i<4;i++){
     const a=.194+i*.036
     wingPanel([[a,.268],[a+.016,.272],[a+.039,.479],[a+.024,.469]],-.578,.048,steel)
   }
   for(let j=0;j<2;j++){
     const a=.58+j*.039
     wingPanel([[a,.297],[a+.022,.293],[a-.053,.727],[a-.086,.73]],-.571,.053,j===1?frame:metal)
   }
   wingPanel([[.486,-.471],[.506,-.461],[.439,-.201],[.41,-.219]],.412,.068,steel)
   wingPanel([[.533,-.429],[.553,-.42],[.486,-.197],[.462,-.206]],.412,.064,trim)
   wingPanel([[.664,.31],[.783,.246],[.847,.179],[.693,.224]],.409,.051,frame)
   for(let i=0;i<4;i++){
     let x=.18+i*.037
     wingPanel([[x,.35],[x+.016,.379],[x+.044,.62],[x+.026,.59]],.428,.047,frame)
   }
   for(let i of [.56,.62]){
     wingPanel([[i,.35],[i+.027,.33],[i+.082,.71-.2*(i-.5)],[i+.046,.73-.2*(i-.5)]],.4,.061,shell)
   }
   if(f===1){
     for(let j=0;j<3;j++){
       let k=.24+.135*j
       wingPanel([[k,.62],[k+.21,.6],[k+.29,2.5-j*.22],[k+.17,1.9]],-.31,.26,shell)
       wingPanel([[k+.11,1.18],[k+.198,1.04],[k+.23,1.94]],-.16,.07,trim)
     }
   }else if(f===2){
      wingPanel([[.03,0],[.03,1.49],[.56,2.47],[.8,.31]],-.44,.79,trim)
      wingPanel([[.063,.99],[.082,1.39],[.48,2.12],[.53,1.46]],.04,.21,shell)
      wingPanel([[.08,-.61],[.74,-.24],[.69,-2.7],[.18,-1.58]],-.3,.59,shell)
      wingPanel([[.08,.48],[.098,1.434],[.54,2.228],[.475,1.253]],-.876,.17,shell)
      wingPanel([[.22,.67],[.37,1.031],[.505,1.991]],-1.039,.08,frame)
      wingPanel([[.219,-1.28],[.657,-.86],[.674,-2.41],[.517,-1.876]],-.66,.116,frame)
      wingPanel([[.443,-1.431],[.681,-1.311],[.651,-2.075]],-.772,.091,light)
   }
 })
 part(flap,mat,b=>{
   const p=(pts,z,d,tag)=>b.plate(0,0,z,pts.map(([u,v])=>[u*s,v,u*.48]),d,ivory,tag)
   p([[0,.42],[1.96,.41],[5.6,-.54],[3.72,-.86],[1.01,-.77]],0,.42,frame)
   p([[.51,.36],[1.89,.37],[5.32,-.51],[2.78,-.31],[1.29,-.37]],.24,.21,shell)
   p([[1.35,-.29],[4.91,-.52],[3.42,-.69],[1.41,-.52]],.373,.09,light)
   p([[1.22,-.65],[2.85,-.69],[3.79,-1.26],[1.24,-1.03]],.03,.37,trim)
   p([[.447,.331],[1.92,.38],[5.338,-.525],[2.562,-.264],[1.01,-.323]],-.27,.165,shell)
   p([[.753,.14],[1.94,.157],[3.514,-.152],[1.357,-.093]],-.393,.074,trim)
   p([[1.32,-.27],[5.04,-.531],[3.115,-.701],[1.52,-.538]],-.29,.127,light)
   p([[.444,-.323],[1.5,-.583],[2.16,-1.387],[1.106,-1.02]],-.372,.131,frame)
   for(let i=0;i<(f===1?3:1);i++){
     let y=-i*.59
     p([[.34,y-.18],[1.41,y-.63],[2.64+i*.87,y-2.09],[.97,y-1.4]],-.17-i*.08,.32,shell)
     p([[.57,y-.66],[1.37,y-.94],[2.34+i*.75,y-1.9]],.049-i*.07,.11,steel)
   }
   bearing(b,.51*s,-.12,.46,.29,steel,light)
   if(f===0){
     // Laminar, negatively staggered lower vanes.
     p([[.56,-.461],[2.083,-.824],[5.995,-3.214],[3.097,-2.246],[1.42,-1.647]],.026,.403,frame)
     for(let w of [-1,1]){
       p([[1.322,-.797],[2.67,-1.265],[5.869,-3.151],[3.593,-2.297]],w*.22,.124,shell)
       p([[1.111,-1.039],[2.863,-1.937],[5.939,-3.181],[3.121,-2.121]],w*.291,.086,light)
       p([[1.82,-.353],[3.821,-.227],[6.81,-.396],[4.066,-.651]],w*.303,.109,frame)
       p([[2.001,-.38],[5.437,-.337],[6.599,-.401],[3.831,-.507]],w*.39,.057,metal)
       p([[1.206,-1.14],[1.949,-1.599],[3.77,-2.823],[2.244,-2.274]],w*.047,.181,trim)
     }
   }
 })
 part(tail,mat,b=>{
   const p=(pts,z,d,tag)=>b.plate(0,0,z,pts.map(([u,v,w])=>[u*s,v,w]),d,ivory,tag)
   p([[-.39,.42,0],[.67,.46,0],[1.54,-1.82,1.49],[1.86,-3.21,2.63],[.44,-2.51,1.67]],0,.78,frame)
   p([[-.26,.11,0],[.51,.04,0],[1.31,-1.82,1.49],[1.83,-3.14,2.6],[.6,-2.24,1.52]],.414,.21,shell)
   p([[.05,-.23,.2],[.51,-.63,.51],[1.23,-1.96,1.64],[.79,-1.74,1.32]],.54,.16,trim)
   p([[1.19,-2.01,1.55],[1.75,-3.07,2.62],[.83,-2.18,1.6]],.56,.1,metal)
   b.beam([.35*s,-.58,.81],[1.09*s,-1.92,2.09],.1,ivory,light)
   p([[.49,-.45,.29],[.77,-.29,.19],[1.34,-1.26,.99],[1.27,-1.51,1.09]],.27,.4,steel)
   for(let i=0;i<b.p.length;i+=3){
     b.p[i]*=1.115;b.p[i+1]*=1.307;b.p[i+2]*=1.17
   }
   b.beam([.356*s,-.711,1.203],[1.743*s,-3.545,3.271],.079,ivory,light)
   b.beam([.528*s,-.266,.738],[2.002*s,-3.864,3.57],.097,ivory,steel)
   p([[.762,-.318,.758],[1.232,-.6,1.11],[2.725,-4.336,3.726],[1.406,-2.215,2.311]],.08,.219,frame)
   b.beam([1.033*s,-.737,1.252],[2.585*s,-4.069,3.808],.07,ivory,metal)
 })
 return {mount,main,flap,tip,tail}
}
function thruster(root,s,mat){
 const pod=joint(root,s*1.327,1.32+RIG.collar,2.079)
 const nozzle=joint(pod,0,0,1.445)
 const rotor=joint(pod,0,0,1.117)
 part(pod,mat,b=>{
   place(b,0,0,0,0,PI/2,0,()=>{
     b.column(0,-.91,0,.53,.81,.63,ivory,12,frame)
     b.column(0,-.31,0,.81,.78,.81,ivory,12,steel)
     b.column(0,.53,0,.63,.57,.48,ivory,12,frame)
     for(let j=0;j<12;j++){
       const a=j*TAU/12
       b.box(Math.cos(a)*.684,.46,Math.sin(a)*.684,.13,.76,.25,ivory,frame,-a)
     }
   })
   b.plate(0,0,-.31,[[-s*.64,.21],[-s*.58,.89],[s*.02,1.24],[s*.61,1.04],[s*.876,.12],[s*.73,-.47]],1.29,ivory,shell)
   b.plate(0,0,.389,[[-s*.5,.55],[s*.02,1.08],[s*.53,.9],[s*.59,.45]],.18,ivory,trim)
   // Ventral intake ducts and removable top service hatch.
   b.plate(0,0,.431,[[-s*.42,.736],[.04*s,1.135],[s*.454,.941],[s*.366,.646]],.16,ivory,frame)
   for(let i=0;i<3;i++)b.box(.053*s,.933-i*.098,.534,.376+i*.088,.041,.073,ivory,i===0?metal:steel)
   b.loft([[.718,.794,1.476,0,-.099],[1.117,.733,1.455,0,-.122],[1.334,.423,.943,0,-.223]],ivory,shell)
   b.box(.02*s,1.362,-.27,.24,.07,.681,ivory,frame)
   b.box(.02*s,1.403,-.268,.076,.03,.475,ivory,light)
   b.beam([s*.662,.713,-.609],[s*.752,.428,.509],.119,ivory,trim)
   for(let j=0;j<6;j++){
      const a=j*PI/3+.26
      b.box(.721*Math.cos(a),.721*Math.sin(a),.741,.103,.078,.207,ivory,steel,0,0,a)
   }
   b.ring(0,0,.49,.78,.164,.28,ivory,12,shell,PI/2)
   b.ring(0,0,.62,.72,.115,.13,ivory,16,metal,PI/2)
   b.ring(0,0,1.01,.58,.15,.16,ivory,16,steel,PI/2)
   b.ring(0,0,1.09,.52,.094,.11,ivory,24,light,PI/2)
   b.ring(0,0,1.06,.418,.137,.13,ivory,20,frame,PI/2)
   place(b,0,0,1.09,0,PI/2,0,()=>b.column(0,-.15,0,.39,.35,.18,ivory,24,light))
   for(let j=0;j<12;j++){
     let a=j*TAU/12
     place(b,0,0,0,0,0,a,()=>{
       b.plate(0,0,.929,[[.604,-.141,-.19],[.774,-.142,-.19],[.778,.145,-.19],[.614,.136,-.19]],.358,ivory,j%3?frame:metal)
       b.box(.664,0,1.054,.097,.208,.579,ivory,j%2?shell:steel,0,-.088)
       b.box(.715,0,1.147,.057,.072,.317,ivory,j%3?frame:trim)
       b.box(.56,0,1.151,.073,.09,.289,ivory,frame)
     })
   }
   b.ring(0,0,1.229,.581,.093,.079,ivory,36,steel,PI/2)
   b.ring(0,0,1.234,.533,.045,.12,ivory,32,light,PI/2)
   b.ring(0,0,1.261,.629,.053,.036,ivory,32,metal,PI/2)
   for(let j=0;j<3;j++){
      let x=s*(.485+j*.155)
      b.beam([x,1.03-j*.112,.021],[x+s*.166,.714-j*.132,.704],.066,ivory,j?steel:metal)
   }
   b.beam([-.124*s,1.354,.081],[-.17*s,1.38,-.714],.055,ivory,frame)
   for(let i=0;i<3;i++){
     b.box(s*(.467-.094*i),.755+i*.139,.487,.318,.061,.055,ivory,i===0?trim:frame,0,-.298,.412*s)
   }
   b.box(.018*s,.931,.522,.503,.312,.104,ivory,frame)
   slats(b,.018*s,.998,.595,3,.367,.079,steel)
   b.box(.232*s,.834,.607,.061,.149,.037,ivory,light)
 })
 part(rotor,mat,b=>{
   for(let i=0;i<14;i++){
     place(b,0,0,0,0,0,i*TAU/14,()=>{
       b.box(.338,0,.053,.298,.064,.08,ivory,i%2?frame:steel,0,.421,.418)
     })
   }
   b.ring(0,0,.087,.236,.071,.09,ivory,24,frame,PI/2)
   b.ring(0,0,.118,.195,.064,.061,ivory,24,light,PI/2)
 })
 return {pod,nozzle,rotor}
}
export class Mecha{
 constructor(scene,setup){
    this.scene=scene
    this.root=joint(scene);this.root.rotation.order='YXZ'
    this.mat=armour(PAINT[0]);this.sides=[]
    this.configure(setup)
 }
 configure(cfg){
   const pal=PAINT[cfg.paint]||PAINT[0]
   for(let k of ['shell','trim','frame','metal','fire'])this.mat.uniforms['u'+k].value.copy(rgb(pal[k]))
   this.mat.uniforms.finish.value=cfg.finish
   let f=cfg.frame
   if(f===this.frame){this.silk.configure(cfg);return}
   this.frame=f
   if(this.silk)this.silk.material.dispose()
   while(this.root.children.length)disposeGroup(this.root.children[0])
   this.upper=joint(this.root,0,RIG.upperY)
   part(this.upper,this.mat,b=>body(b,f))
   this.head=joint(this.upper,0,2.72+RIG.collar,-.047)
   this.head.scale.set(.98,1.085,1.026)
   part(this.head,this.mat,b=>head(b,f))
   this.silk=new WindSilk(this.root)
   this.silk.configure(cfg)
   part(this.root,this.mat,b=>{
     b.box(-1.071,.061,.61,1.136,.457,.644,ivory,frame,0,0,-.172)
     bearing(b,-1.511,.006,.996,.28,metal,glass)
     gauge(b,-1.511,.006,1.121,.23,7,steel)
   })
   this.sides=[-1,1].map(s=>({s,...arm(this.upper,s,this.mat,f),...leg(this.root,s,this.mat),...wing(this.upper,s,this.mat,f),...thruster(this.upper,s,this.mat)}))
   this.airframe=new Airframe(this.root,this.mat,f)
   this.root.traverse(o=>{if(o.isMesh)o.layers.enable(3)})
 }
 pose(p,t,show=false){
    const tJet=show?0:p.jet||0,closing=ramp(.035,.52,tJet),latch=ramp(.195,.87,tJet)
    const stand=show?1:p.stand,running=show?0:(p.gait||0)*stand
    const dash=show?0:(p.dash||0)*stand
    const fast=show?0:Math.max(ramp(7,157,p.speed)*(1-stand),.92*dash),boost=show?0:Math.max(p.boost,dash),bank=show?0:p.bank
    const rush=fast*.86+boost*.14
    const bob=show?0:Math.sin(t*2.33)*(1-stand)*(1-fast)
    const stride=p.stepForward??1,sideLean=(p.stepRight||0)*running
    const twist=running*Math.sin(((p.stride||0)+.24)*TAU)*.148*stride
    this.upper.rotation.x=lerp(-rush*.273-.063+bob*.019-stand*.021-(.093+.087*stride)*running-.2*(p.impact||0)-.247*dash,0,closing)
    this.upper.rotation.z=(bank*.132+twist*.31-sideLean*.102)*(1-closing)
    this.upper.rotation.y=(-bank*.161+twist)*(1-closing)
    this.head.rotation.y=(bank*.45+(show?.08*Math.sin(t*.8):0)-twist*.68)*(1-closing)
    this.head.rotation.x=lerp(.022+rush*.55+stand*.058+.21*running-.073*dash,-.499,closing)
    const sword=show?null:p.blade
    if(sword){
       const [arc,lift]=sword.angles,k=sword.weight
       const turn=-.19*arc*k
       this.upper.rotation.y+=turn
       this.upper.rotation.x+=k*(.21*lift-.07)
       this.upper.rotation.z+=k*(.13*arc-.07)
       this.head.rotation.y-=turn*.87
       this.head.rotation.x-=k*.14*lift
    }
    this.head.position.y=2.72+RIG.collar-closing*1.54
    this.head.position.z=-.047+closing*.27
    this.mat.uniforms.reactor.value=boost
    this.silk.update(t,fast,bank,stand,boost,ramp(0,.44,tJet))
    this.airframe.pose(tJet,bank)
    for(let {s,shoulder,elbow,hip,knee,ankle,main,flap,pod,tail,mount,rotor} of this.sides){
      const drift=Math.sin(t*1.8+s*.85)*(1-stand)*(1-fast)
      const leg=show?{hip:RIG.hipBend,knee:RIG.kneeBend,ankle:-RIG.hipBend-RIG.kneeBend,spread:RIG.stance,swing:0}:legPose(p,s)
      shoulder.rotation.set(lerp(-.284-.685*rush+.167*stand+drift*.049+leg.swing*1.27*stand,-.054,closing),
         lerp(.044,.255,closing)*s,s*lerp(.266+.251*rush+bank*s*.19+.031*bob+.134*Math.abs(sideLean),.169,closing))
      shoulder.position.y=1.94+RIG.collar-1.36*latch
      elbow.rotation.x=lerp(.497-.182*rush-.162*stand+.682*running,.12,closing)
      elbow.rotation.z=-s*lerp(.084,.219,closing)
      if(sword&&s===1){
         const [arc,lift]=sword.angles,k=sword.weight
         const cross=Math.sin(arc),extend=Math.cos(arc)
         shoulder.rotation.x=lerp(-.12+.034*drift,.82+.46*lift+.25*extend,k)
         shoulder.rotation.y=lerp(-.24,-.82*cross+.19,k)
         shoulder.rotation.z=lerp(.61,.29+.46*cross,k)
         elbow.rotation.x=lerp(.42,.65-.31*extend+.32*Math.max(0,lift),k)
         elbow.rotation.z=-.055-.17*k
      }else if(sword){
         shoulder.rotation.x-=.52*sword.weight
         shoulder.rotation.z-=.37*sword.weight
         elbow.rotation.x+=.31*sword.weight
      }
      if(p.dodge)shoulder.rotation.z+=p.dodge*.17
      hip.rotation.order='ZXY'
      hip.rotation.x=lerp(lerp(.232+s*.177+drift*.049,-.326+s*.089,rush)*(1-stand)+stand*leg.hip,.092,latch)
      hip.rotation.z=s*lerp(lerp(.126+.024*drift+.062*fast,leg.spread,stand),.035,latch)
      knee.rotation.x=lerp(lerp(-.417-s*.171+drift*.065,-.269-s*.056,rush)*(1-stand)+stand*leg.knee,-.154,latch)
      if(sword&&!stand){
         hip.rotation.x+=sword.weight*s*.24
         knee.rotation.x-=sword.weight*(s===1?.37:.09)
      }
      ankle.rotation.x=lerp(lerp(-.367-rush*.084,leg.ankle,stand),-1.356,latch)
      ankle.rotation.z=-s*leg.spread*stand
      const fold=ramp(.19,.795,tJet),rail=ramp(.087,.854,tJet)
      main.rotation.order='ZYX'
      main.rotation.set(lerp(.119+boost*.211,0,fold),s*lerp(-(.079+fast*.32+boost*.103),[.263,.201,.389][this.frame],fold),
         lerp(s*((.076+bob*.022)*(1-stand)+.22*stand-.18*rush)+bank*.21,s*-1.114,fold))
      flap.rotation.order='ZYX'
      flap.rotation.set(lerp(.123+boost*.17,0,fold),s*lerp(-(.13+fast*.438),.458,fold),
         lerp(s*(-.054-.117*stand-.132*rush)+bank*.197,-s*.726,fold))
      mount.rotation.z=bank*.05*(1-fold)
      mount.position.y=1.63+RIG.collar-.995*fold
      mount.position.z=1.18-.461*fold
      tail.rotation.set(lerp(-.069+rush*.34-.159*stand-bob*.061,.36,fold),-s*lerp(.018-.042*fast,.315,fold),s*lerp(.184+.284*fast-.113*stand,.413,fold))
      if(sword){
         // Raise the split wings out of the blade's silhouette on both sides.
         main.rotation.z+=s*.25
         flap.rotation.z+=s*(.82+.06*sword.weight)
         tail.rotation.z-=s*.28
      }
      tail.position.set(s*(1.37+.51*rail),-.087-2.035*rail,1.012-.4*rail)
      pod.position.set(s*(1.327+1.616*Math.sin(PI*rail)+.215*rail),lerp(1.32+RIG.collar,-6.338,rail),lerp(2.079,1.173,rail))
      pod.rotation.x=lerp(lerp(.655+.181*fast+s*bank*.056,.125-this.upper.rotation.x,dash),PI*.5,rail)
      pod.rotation.y=s*(.083+.053*dash)*(1-rail)
      rotor.rotation.z=-s*t*(2.1+8.8*fast+7.7*boost)
    }
 }
}
