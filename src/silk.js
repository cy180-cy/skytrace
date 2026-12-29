import * as T from 'three'
import {atm,shader,uniform,rgb,vec} from './graphics.js'

// Two pennants share a swivel at the hip. Integrate their tangent fields by
// arc length so the fabric cannot grow or shrink as the thrust changes.
// The crest travels from the knot to the free end, independent of framerate.
const N=52,S=8
function stream(){
 const p=new Float32Array((N+1)*(S+1)*3),uv=[],indices=[]
 const g=new T.BufferGeometry()
 for(let i=0;i<=N;i++)for(let j=0;j<=S;j++){
    const a=i*(S+1)+j
    uv.push(i/N,j/S)
    if(i&&j)indices.push(a-S-2,a-S-1,a,a-S-2,a,a-1)
 }
 g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(indices)
 return g
}
const palettes=[0xc33415,0x209f9f,0x8a1923,0x294cb2,0x7135a0,0x13705a,0xca122c,0xed4e18]
export class WindSilk{
 constructor(parent){
    this.color=uniform(rgb(palettes[6]))
    this.material=shader(`
       varying vec2 st;
       varying vec3 wp;
       void main(){st=uv;wp=(modelMatrix*vec4(position,1.)).xyz;
         gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}
    `,atm+`
       varying vec2 st;
       varying vec3 wp;
       uniform vec3 dye;
       void main(){
          float span=abs(st.y-.5)*2.;
          float point=st.x-.044*span;
          float stripe=1.-smoothstep(.011,.032,abs(span-.844));
          float edge=1.-smoothstep(.009,.025,abs(point-.852));
          float trim=1.-smoothstep(.002,.009,abs(point-.817));
          float weave=texture2D(stone,st*vec2(6.,.86)).g;
          vec3 N=normalize(cross(dFdx(wp),dFdy(wp)));
          vec3 V=normalize(cameraPosition-wp);
          vec3 base=dye*(.82+.25*weave+.08*sin(21.*st.y));
          float ink=max(max(stripe,edge),trim);
          base=mix(base,vec3(1.,.743,.37),ink*.99);
          float shine=pow(1.-clamp(dot(N,V),.0,1.),2.16);
          float sunlit=.59+.41*selfShade(wp,N);
          vec3 c=base*(.73+.38*max(0.,dot(N,sun))+.32*N.y)*sunlit;
          c+=vec3(.23,.151,.119)*shine+.19*base*abs(dot(N,sun));
          gl_FragColor=vec4(c,1.);
       }
    `,{dye:this.color},{side:T.DoubleSide})
    this.nodes=[0,1].map(()=>{
      const m=new T.Mesh(stream(),this.material)
      m.frustumCulled=false;m.layers.enable(3);parent.add(m)
      return m
    })
    this.pos=vec();this.tan=vec();this.bit=vec();this.cross=vec()
 }
 configure(config){
    this.color.value.copy(rgb(palettes[config.paint]??palettes[6]))
    for(let m of this.nodes)m.visible=config.pennants!==false
 }
 update(t,v,bank,stand,boost,retract=0){
    for(let k=0;k<2;k++){
      const obj=this.nodes[k]
      if(!obj.visible)continue
      const attr=obj.geometry.attributes.position
      const pos=this.pos.set(-1.55,-.026,.994)
      const len=(k===0?9.05:6.97)/N*(1-retract*.999)
      const flow=t*(2.64+v*4.27+boost*2.16)+k*1.28
      for(let i=0;i<=N;i++){
        const u=i/N,amp=.135+.85*Math.sqrt(u)
        const phase=u*8.12-flow
        const sway=Math.sin(phase)*amp,flutter=Math.cos(phase*1.74+k)*amp
        this.tan.set(
           -1.54*Math.exp(-u*4.19)-.425-k*.158-.161*v-bank*.58+flutter*.221,
           -.47-.142*k-.106*stand-.43*v+sway*(.62-.20*v)-.07*flutter,
           .641+1.163*v+.19*stand+.31*Math.cos(phase*.732)
        ).normalize()
        if(i)pos.addScaledVector(this.tan,len)
        this.bit.set(.183+sway*.41,.94-.28*stand,-.359+flutter*.62).cross(this.tan).normalize()
        this.cross.crossVectors(this.tan,this.bit).normalize()
        const w=(1-retract*.999)*(k?.21:.401)*(.41+.64*Math.sin(Math.min(1,3.89*u)*Math.PI*.5))*(1-.12*u)
        for(let j=0;j<=S;j++){
          const f=j/S*2-1
          const fold=(.19+.09*Math.cos(phase))*Math.cos(f*4+phase*.56)
          const cut=Math.max(0,(u-.91)/.09)*len*2.71*Math.abs(f)
          const width=f*w
          const crease=(fold+.046*Math.cos(f*10+phase*.81))*w
          const b=this.cross,r=this.bit,d=this.tan
          attr.setXYZ(i*(S+1)+j,pos.x+width*b.x+crease*r.x+cut*d.x,pos.y+width*b.y+crease*r.y+cut*d.y,pos.z+width*b.z+crease*r.z+cut*d.z)
        }
      }
      attr.needsUpdate=true
    }
 }
}
