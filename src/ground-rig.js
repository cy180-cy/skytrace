import * as T from 'three'
import {combatMetal} from './hostiles.js'
import {MeshWriter} from './geometry.js'
import {clamp,PI,TAU} from './math.js'
import {plainHeight} from './world.js'
import {chassisHeight} from './ground.js'

const soot=0x101624,steel=0x344159,titanium=0xc6d7e4,eye=0xff3934
const dyes=[
  [0xc14225,0xffb23b,0x4f2021],
  [0xddebfe,0x46edff,0x255998],
  [0x522d2e,0xff6b15,0x280f1b],
  [0x3a265e,0xf65cff,0x161127],
  [0x197e90,0x3effc6,0x132645]
]
const up=new T.Vector3(0,1,0)
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)

function armour(i,heavy,mat){
   const [paint,light,shade]=dyes[i],b=new MeshWriter(),head=new MeshWriter()
   const w=heavy?8.4:i===4?7.4:5.5
   b.loft([[-2.1,w*.56,7],[-1.4,w,9.4],[.72,w,10.2],[2.4,w*.63,7.5]],soot)
   b.loft([[-1.09,w+.35,9.6],[-.68,w+.68,9.7],[-.48,w+.61,9.6]],shade)
   // Overlapping dorsal armour, luminous vents and recessed shoulder actuators.
   for(let j=0;j<4;j++){
      const z=3.9-j*2.21,y=.74+.72*Math.sin(j*.96)
      b.loft([[y-1.3,w+.84,3.35,0,z],[y+.14,w+.26,3.49,0,z+.32],[y+.83,w*.62,2.94,0,z+.47]],j%2?paint:shade)
      b.box(0,y+.847,z+.4,w*.43,.14,.23,light,2)
      for(const s of [-1,1]){
         b.box(s*(w*.5+.32),y-.57,z,.32,.41,1.64,j===3?eye:light,2,0,0,-s*.17)
         b.box(s*w*.46,y+.08,z+.47,.43,.41,2.76,steel,0,0,0,-s*.21)
      }
   }
   head.loft([[-1.58,2.8,2.8,0,-.4],[-.6,4.9,4.48],[.85,5.17,3.93],[2.16,2.74,2.84,0,.82]],shade)
   head.plate(0,0,-2.22,[[-2.68,.79],[0,.28],[2.68,.79],[1.37,-.68],[0,-1.03],[-1.37,-.68]],.75,soot)
   head.plate(0,0,-2.68,[[-2.16,.31],[0,.01],[2.16,.31],[1.14,-.42],[0,-.61],[-1.14,-.42]],.23,eye,2)
   head.box(0,-.18,-2.818,.51,.48,.08,0xffe287,2)
   head.plate(0,0,-1.7,[[-2.88,1.38],[0,2.47],[2.88,1.38],[1.76,.74],[0,.38],[-1.76,.74]],1.12,paint)
   head.loft([[-2.03,1.29,1.9,0,-1.35],[-1.61,2.71,2.48,0,-1.4],[-.96,2.93,2.78,0,-1.15]],steel)
   for(const s of [-1,1]){
      head.beam([s*1.42,-.7,-2.04],[s*1.31,-2.44,-2.89],.43,titanium)
      if(!heavy&&(i===0||i===1)){
         head.plate(0,0,0,[[s*.53,1.8],[s*3.69,4.76,1.5],[s*3.22,1.24],[s*2.17,.7]],1.32,paint)
         head.beam([s*1.94,1.79,-.78],[s*3.06,3.27,.02],.19,light,2)
      }
      if(i===1)for(let j=0;j<5;j++){
         b.crystal(s*2.48,1.02,-2+j*1.51,.96,(j===2?6:3.12)+j*.45,j%2?light:paint,1,5,s*(1.18+j*.38))
      }
      if(i===2){
         head.plate(0,0,-.36,[[s*1.97,.1],[s*4.83,1.84],[s*4.41,4.56,-1.27],[s*3.57,2.93],[s*1.88,1.4]],1.91,light,1)
         for(let j=0;j<3;j++){
            const x=s*2.85,z=j*2.53-1.5
            b.column(x,1,z,1.35,1.13,2.56+j*.6,shade,7)
            b.ring(x,3.58+j*.6,z,.95,.35,.29,light,10,2)
            b.column(x,3.62+j*.6,z,.63,.42,.46,0xffd844,6,2)
         }
      }
      if(i===3){
         for(let k=0;k<2;k++){
            const j=head.p.length
            head.plate(0,0,0,[[0,0],[3.65,.23],[8.95,4.41],[3.76,2.26],[1.32,2.23]],.68,k?light:paint,k?2:0)
            head.move(j,s*1.91,.02,k?-.9:.14,s*.59,-.24,0,s,k?.55:1.12,1)
         }
      }
      if(i===4||i===1&&heavy){
         // The ice crab's claws hinge higher than the coastal pincers.
         const start=head.p.length
         head.beam([s*2,.1,1],[s*5,-1.09,-1.17],1.56,steel)
         for(const top of [-1,1]){
            head.plate(s*5.27,-.72,-2.1,[[0,0],[s*.45,top*2.87],[s*2.34,top*4.02,-3.1],[s*1.65,top*1.67],[s*1.41,.14*top]],1.88,paint)
            head.beam([s*6.52,-.68+top*1.06,-3.13],[s*7.59,-.75+top*3.94,-5.16],.27,light,2)
         }
         head.move(start,s*(i===4?1.1:.56),i===4?1.47:2.59,.83,0,-.12,0,1.12,1,1)
      }
      if(heavy){
         // Wide shoulder chevrons and the second pair of eyes distinguish
         // the six-legged fire support silhouette even from head-on.
         head.plate(0,0,-1.66,[[s*.2,1.9],[s*2.81,3.18],[s*4.6,2.1],[s*4.32,.1],[s*2.72,-.65],[s*1.98,.53]],1.51,paint)
         head.beam([s*2.24,1.17,-2.52],[s*3.6,1.56,-2.52],.35,eye,2)
         head.beam([s*3.53,.15,-2.27],[s*2.57,-1.97,-3.96],.61,titanium)
         if(i===0||i===3){
            b.beam([s*3.1,.52,.84],[s*6.45,4.39,.41],1.27,steel)
            b.plate(0,0,.1,[[s*3.1,.4],[s*5.12,4.47],[s*9.02,6.34],[s*6.55,.7]],2.33,paint)
            b.beam([s*5.25,4.11,-1.18],[s*8.72,6.09,-1.18],.28,light,2)
            b.beam([s*5.47,3.11,-1.18],[s*7.15,4.02,-1.18],.21,eye,2)
         }
         if(i===2||i===4)for(let j=0;j<3;j++){
            const v=1.7+j*.86
            b.crystal(s*v,1.8,j*.92,1.12,6.18-1.17*j,j===0?light:paint,j===0?2:0,5,s*(1+j*.93))
         }
         const x=s*3.61
         b.loft([[.2,2.84,6.84,x,1.3],[2.22,3.16,7.38,x,1.37],[3.62,1.83,5.18,x,2.03]],paint)
         for(let d=0;d<2;d++){
            const y=1.35+d*1.38
            b.box(x,y,-3.21,1.21,1.05,5.12,soot)
            b.box(x,y,-4.15,1.41,1.29,1.97,steel)
            b.box(x,y,-5.82,.9,.71,.11,light,2)
            b.box(x,y+.65,-4.2,.31,.12,1.83,light,1)
         }
      }
   }
   if(i===2){
      head.loft([[.02,1.51,1.68,0,-2.72],[1.86,1.21,1.56,0,-3.5],[4.3,.12,.11,0,-5.9]],0xffac42,2)
      head.box(0,.66,-3.11,.74,.13,1.21,titanium)
   }
   if(i===0&&!heavy){
      for(let j=0;j<3;j++)b.beam([0,1+j,3.5+j*1.6],[0,2.4+j,5.6+j*1.6],1.01-j*.17,j===2?light:paint,j===2?2:0)
   }
   const body=b.mesh(mat),mask=head.mesh(mat)
   body.add(mask)
   return {body,mask}
}

// Six heavy legs use the same three batches as four light ones. Two rigid
// segments meet at an outward knee; only the recovering foot leaves the soil.
function joints(mat,count,paint,light){
   const upper=new MeshWriter(),lower=new MeshWriter(),sole=new MeshWriter()
   upper.loft([[0,1.38,1.52],[.25,2.24,2.28],[.78,2.15,2.07],[1,1.57,1.65]],paint)
   upper.box(0,.53,-1.08,.56,.49,.21,light,2)
   upper.box(0,.53,1.08,.56,.49,.21,light,2)
   lower.loft([[-.08,1.25,1.21],[.43,1.99,1.84],[.8,1.52,1.51],[1,.64,.86]],steel)
   lower.loft([[.1,1.8,1.89],[.42,2.14,2.1],[.53,1.93,1.9]],paint)
   lower.column(0,.59,0,1.03,.91,.05,light,8,2)
   sole.loft([[0,1.72,2.76,0,-.41],[.36,1.89,2.88,0,-.41],[1.35,1.11,1.42]],soot)
   sole.box(0,.51,-1.49,1.37,.24,.79,paint)
   return [upper,lower,sole].map(b=>{
      const mesh=new T.InstancedMesh(b.geometry(),mat,count)
      mesh.frustumCulled=false
      return mesh
   })
}
export function walkerModel(realm,heavy){
   const root=new T.Group(),i=realm.index,rows=heavy?3:2,crab=heavy||i===4
   const mat=combatMetal(),[paint,light]=dyes[i],{body,mask}=armour(i,heavy,mat)
   const legs=joints(mat,rows*2,paint,light),joint=new T.Object3D()
   root.add(body,...legs)
   const delta=vec(),hip=vec(),foot=vec(),knee=vec(),bend=vec()
   const place=(mesh,n,from,to)=>{
      joint.position.copy(from)
      if(to){
         delta.subVectors(to,from)
         joint.scale.set(1,delta.length(),1)
         joint.quaternion.setFromUnitVectors(up,delta.normalize())
      }else{
         joint.rotation.set(0,0,0);joint.scale.setScalar(1)
      }
      joint.updateMatrix();mesh.setMatrixAt(n,joint.matrix)
   }
   const shadow=new T.Mesh(new T.PlaneGeometry(2,2).rotateX(-PI*.5),new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying vec2 v;
         void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v;
         void main(){gl_FragColor=vec4(.037,.051,.107,.45*(1.-smoothstep(.05,1.,dot(v,v))));}`
   }))
   shadow.scale.set(crab?9.65:7.43,1,9.65)
   shadow.position.y=-chassisHeight+.14;root.add(shadow)
   return {root,mat,legs,pose(e,o,t){
      const s=e.spec.scale,sn=Math.sin(e.yaw),cs=Math.cos(e.yaw)
      root.position.set(e.x-o.x,e.y,e.z-o.z)
      root.rotation.y=-e.yaw;root.scale.setScalar(s)
      // Align the contact shadow to the local slope in the walker's frame.
      const dx=cs*s*4,dz=sn*s*4
      const across=plainHeight(e.plain,e.x-dx,e.z-dz)-plainHeight(e.plain,e.x+dx,e.z+dz)
      const along=plainHeight(e.plain,e.x+dz,e.z-dx)-plainHeight(e.plain,e.x-dz,e.z+dx)
      shadow.quaternion.setFromUnitVectors(up,delta.set(across,8*s,along).normalize())
      const v=Math.hypot(e.vx,e.vz),run=clamp(v/8),phase=e.tread*TAU
      const side=(e.vx*cs+e.vz*sn)/Math.max(1,v),ahead=(e.vz*cs-e.vx*sn)/Math.max(1,v)
      mat.uniforms.charge.value=e.charge;mat.uniforms.impact.value=e.flash
      body.position.y=.115*Math.sin(3*t+e.slot)+.23*run*Math.cos(2*phase)-.63*e.charge
      body.rotation.set(.022*run*Math.sin(phase*2),0,-side*.045)
      mask.position.set(0,.62+e.charge*.36,-4.48+Math.max(0,e.delay)*3)
      mask.rotation.x=e.pitch*.7+.13*e.charge
      mask.scale.setScalar(e.broken?.91:1)
      for(let n=0;n<2*rows;n++){
         const sign=n%2?1:-1,j=n>>1,end=j*2/(rows-1)-1
         const a=phase+PI*((n+j)%2)
         const swing=-run*1.73*Math.cos(a),lift=run*1.29*Math.max(0,Math.sin(a))
         hip.set(sign*(crab?3.08:1.73),-.55+body.position.y,end*3.21)
         foot.set(sign*(crab?6.24:3.22)+swing*side,0,end*(crab?5.93:4.19)+swing*ahead)
         const x=e.x+(foot.x*cs-foot.z*sn)*s,z=e.z+(foot.x*sn+foot.z*cs)*s
         foot.y=(plainHeight(e.plain,x,z)-e.y)/s+lift+.08
         place(legs[2],n,foot)
         foot.y+=.78
         delta.subVectors(foot,hip)
         const d=delta.length(),a1=crab?3.77:2.72,a2=crab?5.12:3.77
         const along=clamp((a1*a1-a2*a2+d*d)/(2*d),-a1,a1)
         delta.normalize()
         bend.set(crab?sign:.21*sign,crab?.94:.09,crab?end*.49:-end)
         bend.addScaledVector(delta,-bend.dot(delta)).normalize()
         knee.copy(hip).addScaledVector(delta,along).addScaledVector(bend,Math.sqrt(Math.max(0,a1*a1-along*along)))
         place(legs[0],n,hip,knee);place(legs[1],n,knee,foot)
      }
      for(const mesh of legs)mesh.instanceMatrix.needsUpdate=true
   }}
}
