import * as T from 'three'
import {shader,uniform,vec} from './graphics.js'
import {MeshWriter,solidVert,hardNormal} from './geometry.js'
import {arc,bladeDirection,CUTS,LENGTH} from './blade.js'
import {ramp,PI,TAU} from './math.js'

const obsidian=0x112139,steel=0x637d9b,porcelain=0xeaf7ff,crimson=0xbd1930,gold=0xffbc55
const flux=1,rim=2,gilt=3
// One closed, double-sided assembly. Both faces carry the guard, inlays
// and bevels so the reverse cut exposes a finished blade too.
function forge(){
   const b=new MeshWriter()
   b.column(0,-1.82,0,.24,.32,3.2,obsidian,12)
   for(let j=0;j<13;j++)b.ring(0,-1.44+j*.193,0,.308,.063,.09,j%4?steel:gold,12)
   b.loft([[-2.28,.06,.06],[-1.83,.87,.72],[-1.52,.8,.73],[-1.37,.54,.54]],gold,gilt)
   b.ring(0,-1.7,0,.45,.1,.094,porcelain,12,flux)
   b.loft([[.83,.69,.58],[1.02,1.26,.87],[1.94,1.85,.78],[2.85,1.34,.59]],obsidian)
   b.ring(0,1.01,0,.58,.12,.19,gold,12,gilt)

   // Linked diamond cross-sections form the steel spine and two luminous
   // cutting edges. No texture planes or cylindrical beam stand-ins.
   const sections=[[1.86,.59,.23],[3.21,1.03,.34],[4.42,1.16,.31],[6.1,1.021,.26],
     [12.64,.773,.203],[15.7,.61,.157],[17.23,.364,.072],[LENGTH,.006,.006]]
   const strips=[
     [0,.66,.092,.72,porcelain,flux],
     [.092,.72,.17,1,steel,0],
     [.17,1,.36,.79,obsidian,0],
     [.36,.79,.404,.84,gold,gilt],
     [.404,.84,.54,.46,porcelain,0],
     [.54,.46,.61,.54,steel,0],
     [.61,.54,.94,.22,porcelain,flux],
     [.94,.22,1,0,porcelain,rim]
   ]
   for(const s of [-1,1])for(const face of [-1,1]){
      for(const [left,h1,right,h2,col,tag] of strips){
         let prev
         for(const [y,w,h] of sections){
            const l=b.v(s*w*left,y,face*h*h1,col,tag)
            const r=b.v(s*w*right,y,face*h*h2,col,tag)
            if(prev)b.quad(prev[0],prev[1],r,l)
            prev=[l,r]
         }
      }
   }
   // Swept guard fins echo the wing panels on the pilot's back. The
   // central circular power cell sits above the joint between the fins.
   for(const s of [-1,1]){
      const panel=(pts,depth,color,tag=0,bevel=.08)=>b.plate(0,0,0,pts.map(([x,y])=>[s*x,y]),depth,color,tag,bevel)
      panel([[.08,1.22],[1.54,1.19],[2.24,1.79],[2.65,3.85],[.72,2.64]],.62,obsidian)
      panel([[.58,1.44],[1.37,1.5],[2.08,2.21],[2.58,3.74],[1.19,2.71]],.72,porcelain)
      panel([[.84,1.5],[1.48,1.48],[2.23,2.23],[1.13,1.96]],.76,crimson)
      panel([[1.13,2.49],[2.61,3.87],[2.23,2.94],[1.49,2.31]],.79,gold,gilt)
      panel([[1.25,2.45],[2.22,3.22],[1.71,2.46]],.83,obsidian)
      panel([[1.16,2.16],[1.82,2.19],[1.54,2.33]],.84,porcelain,flux)
      panel([[.38,1.36],[2.24,.29],[1.61,1.65],[.86,2.08]],.39,obsidian)
      panel([[.73,1.34],[2.23,.29],[1.29,1.51]],.47,gold,gilt)
      panel([[.16,1.76],[1.04,2.3],[1.36,4.08],[.46,5.84],[.14,3.15]],.755,obsidian)
      panel([[.35,2.05],[1.21,3.11],[1.35,4.09],[.51,5.71],[.76,3.57]],.836,porcelain)
      panel([[.92,3.42],[1.36,4.11],[.57,5.58]],.89,crimson)
      panel([[.19,2.26],[.75,3.32],[.28,6.95],[.15,4.18]],.79,gold,gilt)
      panel([[.22,2.62],[.53,3.43],[.27,5.72]],.832,obsidian)
      panel([[.27,3.02],[.41,3.49],[.28,4.86]],.866,porcelain,flux)
      for(let j=0;j<3;j++)panel([[.48,6.35+j*.39],[.84,6.08+j*.39],[.75,6.33+j*.39],[.45,6.5+j*.39]],.416,gold,gilt,0)
      panel([[.09,12.55],[.44,13.33],[.15,15.87]],.322,obsidian)
      panel([[.127,13.01],[.36,13.46],[.146,15.05]],.363,gold,gilt)
   }
   b.plate(0,0,0,[[0,.66],[1.08,1.95],[0,3.62],[-1.08,1.95]],.88,gold,gilt)
   b.plate(0,0,0,[[0,.91],[.852,1.95],[0,3.28],[-.852,1.95]],.97,obsidian)
   for(const s of [-1,1]){
      for(const [r,width,z,color,tag] of [[.703,.12,.5,gold,gilt],[.55,.14,.54,steel,0],[.438,.081,.61,porcelain,flux],[.337,.132,.65,obsidian,0]]){
         b.ring(0,1.96,s*z,r,width,.119,color,24,tag,PI/2)
      }
      b.plate(0,1.96,.75*s,[[0,.373],[.244,0],[0,-.373],[-.244,0]],.105,porcelain,rim)
      for(let j=0;j<8;j++){
         const theta=j*TAU/8
         b.box(.78*Math.cos(theta),1.96+.78*Math.sin(theta),s*.54,.18,.072,.11,j%2?steel:gold,gilt,0,0,theta)
      }
   }
   return b.geometry()
}
function bladeMaterial(){
   return shader(solidVert,hardNormal+`
     varying vec4 paint;
     varying vec3 wp,local;
     uniform float clock,heat,energy,night;
     uniform vec3 sun;
     void main(){
        vec3 N=faceNormal(wp),V=normalize(cameraPosition-wp);
        float light=clamp(dot(N,sun)*.5+.5,0.,1.);
        float rim=pow(1.-abs(dot(V,N)),3.);
        float glint=pow(max(0.,dot(N,normalize(sun+V))),28.);
        vec3 c=paint.rgb*(.54+.52*light-.13*night)+vec3(.52,.76,1.)*rim*.19+glint*.68;
        float pulse=pow(.5+.5*cos(local.y*1.19-clock*5.),7.);
        vec3 plasma=mix(vec3(.025,.89,1.52),vec3(1.66,.39,.045),heat);
        if(paint.w>.5&&paint.w<2.5){
           c=plasma*(.87+.36*energy+.45*pulse);
           if(paint.w>1.5)c+=vec3(.76,.83,.82);
        }else if(paint.w>2.5){
           c=paint.rgb*(.85+.3*light)+glint*.71+vec3(.23,.1,.02)*(pulse+energy);
        }
        gl_FragColor=vec4(c,1.);
     }
   `,{heat:uniform(0),energy:uniform(0)},{side:T.DoubleSide})
}

const STEPS=36
function ribbon(){
   const geometry=new T.BufferGeometry(),uv=[],indices=[]
   const positions=new T.BufferAttribute(new Float32Array((STEPS+1)*6),3).setUsage(T.DynamicDrawUsage)
   for(let i=0;i<=STEPS;i++){
      uv.push(i/STEPS,0,i/STEPS,1)
      const j=i*2
      if(i)indices.push(j-2,j-1,j,j,j-1,j+1)
   }
   geometry.setAttribute('position',positions)
   geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geometry.setIndex(indices)
   const material=shader(`
      varying vec2 vUv;
      void main(){
         vUv=uv;
         gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
   `,`
      varying vec2 vUv;
      uniform float heat,fade;
      void main(){
         float r=vUv.y,edge=1.-r;
         float tail=(1.-vUv.x)*(1.-vUv.x);
         float w=.33*r*r+.67*exp(-edge*7.);
         float trace=exp(-abs(edge-.033)*145.)+.44*exp(-abs(edge-.12)*160.);
         float filaments=.15*pow(.5+.5*cos(77.*r+vUv.x*.9),6.);
         vec3 hue=mix(vec3(.015,.66,1.32),vec3(1.53,.32,.04),heat);
         vec3 c=hue+vec3(.38,.79,.75)*trace;
         gl_FragColor=vec4(c,(w+trace+filaments*r)*tail*fade);
      }
   `,{heat:uniform(0),fade:uniform(0)},{transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,blending:T.AdditiveBlending})
   const m=new T.Mesh(geometry,material)
   m.frustumCulled=false;m.renderOrder=20
   return m
}
const cyan=[.01,.83,1.56],ice=[.8,1.4,1.72],amber=[1.62,.44,.04]
export class SwordFX{
 constructor(parent){
    this.mesh=new T.Mesh(forge(),bladeMaterial())
    this.trace=ribbon()
    this.basis=new T.Matrix4()
    this.edge=vec();this.width=vec();this.normal=vec()
    parent.add(this.mesh,this.trace)
 }
 update(b,o,t,mech,hide,fx){
    const p=b.flight.p,pose=p.blade,mesh=this.mesh,trail=this.trace
    mesh.visible=!!pose&&(!hide||b.view.index===2)
    trail.visible=false
    if(!mesh.visible)return
    const hand=mech?.sides.find(part=>part.s===1)?.elbow
    const start=mesh.position
    if(hand)hand.localToWorld(start.set(-.13,-2.54,-.455))
    else start.set(p.x-o.x+3.2*Math.cos(p.yaw),p.y-.55,p.z-o.z+3.2*Math.sin(p.yaw))
    const {move,angles,phase,weight,sweep}=pose
    const pitch=move?pose.pitch:b.view.aimPitch??p.pitch
    const heavy=move===4,heat=heavy?weight:move===3?.42*weight:0
    const color=heavy?amber:cyan
    const edge=this.edge.copy(bladeDirection(p.yaw,pitch,angles))
    const width=this.width.copy(bladeDirection(p.yaw,pitch,[angles[0],angles[1]-PI/2]))
    this.normal.crossVectors(width,edge)
    this.basis.makeBasis(width,edge,this.normal)
    mesh.quaternion.setFromRotationMatrix(this.basis)
    mesh.rotateY(angles[2])
    mesh.material.uniforms.heat.value=heat
    mesh.material.uniforms.energy.value=weight
    const along=r=>start.clone().addScaledVector(edge,r)
    const guard=along(1.96),tip=along(LENGTH)
    fx.glow(guard,1.62+1.31*weight,color,.65+.35*weight)
    fx.glow(tip,.8+.78*weight,ice,.81)
    fx.line(along(3.8),tip,2.16+.62*weight,color,.27+.16*weight)
    const spot=along(3.7+14*((t*.71)%1))
    fx.glow(spot,.72,ice,.42)
    if(!move)return
    const cut=CUTS[move]
    if(heavy&&phase<cut.wind){
       for(let j=0;j<8;j++){
          const u=(j/8+phase*2)%1
          const a=along(3+u*14),r=1.42*(1-u)
          a.x+=Math.sin(j*9)*r;a.y+=Math.cos(j*9)*r
          fx.line(a,a.clone().addScaledVector(edge,.68),.075,amber,weight)
       }
    }
    if(!sweep||phase>cut.end+.28)return
    trail.visible=true
    const attr=trail.geometry.attributes.position
    const fade=1-ramp(cut.end,cut.end+.28,phase)
    trail.material.uniforms.fade.value=fade*(heavy?1.21:.96)
    trail.material.uniforms.heat.value=heat
    const dir=vec()
    for(let i=0;i<=STEPS;i++){
       const age=i/STEPS,sample=phase-age*.29
       dir.copy(bladeDirection(p.yaw,pitch,arc(move,sample,pose.rest)))
       const inner=3.4+age*7.1,outer=LENGTH*(1-age*.056)
       attr.setXYZ(i*2,start.x+dir.x*inner,start.y+dir.y*inner,start.z+dir.z*inner)
       attr.setXYZ(i*2+1,start.x+dir.x*outer,start.y+dir.y*outer,start.z+dir.z*outer)
       if(i%3===0&&sample>cut.wind){
          const point=start.clone().addScaledVector(dir,outer+.44+Math.sin(i)*.49)
          fx.glow(point,i%2?.21:.38,i%2?color:ice,(1-age)*fade)
       }
    }
    attr.needsUpdate=true
 }
}
