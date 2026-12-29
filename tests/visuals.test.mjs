import {register} from 'node:module'
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {preset,autoScale} from '../src/quality.js'
import {RIG,BOOT_HEIGHT,FOOT} from '../src/rig.js'
import {chassisDrop,legPose} from '../src/locomotion.js'
import {Flight,IDLE} from '../src/flight.js'
register('./mesh-loader.mjs',import.meta.url)
const {Mecha,PAINT,FRAMES,FINISH}=await import('../src/mech.js')
const {views,frameHangar}=await import('../src/hangar.js')
const cfg={frame:0,paint:6,finish:0,pennants:true}
const mech=new Mecha(new T.Scene(),cfg)

test('HD renders 2560 × 1440 at a 1080p window and a 720p window still gets at least 1080p',()=>{
 const a=preset({width:1920,height:1080,scale:.6})
 assert.deepEqual([a.width,a.height,a.samples],[2560,1440,4])
 const p=preset({width:1280,height:720})
 assert.ok(p.width>=1920&&p.height>=1080)
 const high=preset({width:1920,height:1080,dpr:2,index:4})
 assert.deepEqual([high.width,high.height,high.samples],[3840,2160,4])
})
test('Adaptive scaling has a floor and cannot shrink a locked setting',()=>{
 let v=1
 for(let k=0;k<10;k++)v=autoScale(v,51,160)
 assert.equal(v,.84)
 for(const index of [1,2,3,4]){
    const q={index,width:1471,height:888,dpr:1.5}
    assert.deepEqual(preset({...q,scale:v}),preset(q))
 }
 for(let k=0;k<5;k++)v=autoScale(v,14,251)
 assert.equal(v,1)
})
test('All presets respect surface and sample limits in wide and portrait windows',()=>{
 for(let index=0;index<5;index++){
  for(const [width,height] of [[1920,1080],[5760,1920],[1280,720],[390,840],[375,812],[812,375],[2560,1600]]){
    const p=preset({width,height,dpr:2.5,index,maxSamples:2,maxSize:4096})
    assert.ok(Math.abs(p.width/p.height-width/height)<.005)
    assert.ok(p.width<=4096&&p.height<=4096&&p.samples<=2)
    assert.ok(p.width*p.height<=8300000)
  }
 }
})
test('Standing shins are independent of boot height, both soles lie flat on the deck',()=>{
 const bot=mech
 for(let frame=0;frame<FRAMES.length;frame++){
   bot.configure({...cfg,frame})
   bot.pose({},3,true);bot.root.updateMatrixWorld(true)
   for(const {hip,knee,ankle} of bot.sides){
     const point=new T.Vector3(),q=new T.Quaternion()
     assert.ok(Math.abs(hip.getWorldPosition(point).distanceTo(knee.getWorldPosition(new T.Vector3()))-RIG.thigh)<.0001)
     assert.ok(Math.abs(knee.getWorldPosition(point).distanceTo(ankle.getWorldPosition(new T.Vector3()))-RIG.shin)<.0001)
     assert.ok(ankle.getWorldQuaternion(q).angleTo(new T.Quaternion())<.000001)
     const floor=new T.Box3().setFromObject(ankle,true).min.y
     assert.ok(Math.abs(floor+BOOT_HEIGHT)<.01,'boot mismatch '+floor)
     assert.ok(Math.abs(floor+FOOT-RIG.deck)<.01)
   }
 }
})
test('Actual support soles stay planted through walking, sprinting, turns and reverse steps',()=>{
 const bot=new Mecha(new T.Scene(),cfg)
 const f=new Flight();f.deploy(0)
 const p=f.p,point=new T.Vector3()
 let contacts=0
 for(const move of [{thrust:1},{thrust:1,boost:true},{turn:-1},{thrust:-1},{}]){
   for(let frame=0;frame<105;frame++){
     f.update(1/60,{...IDLE,...move})
     assert.ok(p.grounded)
     bot.root.position.y=p.y-chassisDrop(p)
     bot.pose(p,f.time);bot.root.updateMatrixWorld(true)
     for(const {ankle,s} of bot.sides){
       if(legPose(p,s).lift>1e-6)continue
       const height=ankle.getWorldPosition(point).y-RIG.sole-p.ground-RIG.deck
       assert.ok(Math.abs(height)<.04,'foot drift in metres '+height)
       contacts++
     }
   }
 }
 assert.ok(contacts>330)
})
test('Ground dash directs both main and ankle jets aft on every chassis and cuts them when running',async()=>{
 const {JetFX}=await import('../src/effects.js')
 const scene=new T.Scene(),bot=new Mecha(scene,cfg),jets=new JetFX(scene,bot)
 const cam=new T.PerspectiveCamera()
 cam.position.set(7,12,30)
 for(let frame=0;frame<FRAMES.length;frame++){
   bot.configure({...cfg,frame})
   const f=new Flight();f.deploy(0)
   const p=f.p,origin=new T.Vector3(0,p.ground,0)
   p.yaw=frame*.87
   const rear=new T.Vector3(-Math.sin(p.yaw),0,Math.cos(p.yaw))
   const render=(force=false)=>{
      bot.root.position.set(p.x,p.y-p.ground-chassisDrop(p),p.z)
      bot.root.rotation.set(0,-p.yaw,0,'YXZ')
      bot.pose(p,f.time);bot.root.updateMatrixWorld(true)
      jets.update(p,f.time,cam,origin,force)
   }
   f.update(.43,{...IDLE,boost:true})
   render(true)
   assert.ok(p.grounded&&!jets.wave.visible)
   for(const fx of jets.sides)for(const plume of [fx.jet,fx.vernier]){
      const axis=new T.Vector3(0,0,1).applyQuaternion(plume.quaternion)
      assert.ok(axis.dot(rear)>.9,'thrust pointing away from heading')
      assert.ok(plume.material.uniforms.heat.value>.35&&plume.scale.z>6)
   }
   f.update(.6,{...IDLE,thrust:1})
   render()
   for(const fx of jets.sides)for(const plume of [fx.jet,fx.vernier]){
      assert.equal(plume.material.uniforms.heat.value,0)
   }
 }
})
test('Every folded chassis puts its nose forward and both engine exits aft',()=>{
 const bot=new Mecha(new T.Scene(),cfg)
 for(let frame=0;frame<FRAMES.length;frame++){
   bot.configure({...cfg,frame})
   const f=new Flight();f.transform()
   for(let n=0;n<120;n++)f.update(1/60,{...IDLE,boost:true})
   assert.equal(f.p.jet,1)
   bot.root.rotation.set(-Math.PI/2,0,0,'YXZ')
   bot.pose(f.p,f.time)
   bot.root.updateMatrixWorld(true)
   bot.root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
   assert.ok(bot.airframe.nose.getWorldPosition(new T.Vector3()).z<-8)
   for(const {nozzle,pod} of bot.sides){
      const axis=nozzle.getWorldPosition(new T.Vector3()).sub(pod.getWorldPosition(new T.Vector3())).normalize()
      assert.ok(axis.z>.97,'nozzle facing '+axis.toArray())
   }
 }
})
test('All three frames keep indexed bevel, trim and UV channels intact on loadout changes',()=>{
 for(let frame=0;frame<FRAMES.length;frame++){
   for(let paint=0;paint<PAINT.length;paint++){
     const pennants=paint%2===0
     mech.configure({frame,paint,finish:paint%FINISH.length,pennants})
     assert.equal(mech.silk.nodes.every(n=>n.visible),pennants)
   }
   mech.pose({},.1,true)
   mech.root.updateMatrixWorld(true)
   mech.root.traverse(o=>{
     if(!o.isMesh)return
     const g=o.geometry,vertices=g.attributes.position.count
     assert.ok(g.index.array.every(i=>i<vertices))
     for(const a of Object.values(g.attributes)){
       assert.equal(a.count,vertices)
       assert.ok(a.array.every(Number.isFinite))
     }
   })
 }
})
test('Pennants, hinge transforms and nozzle positions remain finite while banking',()=>{
 for(let frame=0;frame<FRAMES.length;frame++){
    mech.configure({...cfg,frame})
    for(let j=0;j<128;j++){
      const t=j/8
      mech.pose({speed:(j%48)*5,bank:.71*Math.sin(t),boost:(j%9)/9,stand:0},t)
      mech.root.updateMatrixWorld(true)
      for(const side of mech.sides){
        for(const a of [side.tip,side.nozzle,side.knee,side.elbow]){
          assert.ok(a.matrixWorld.elements.every(Number.isFinite))
        }
      }
      for(const o of mech.silk.nodes)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))
    }
 }
})
test('Deployed pennants and long fins clear the landing surface for a full idle cycle',()=>{
 for(let frame=0;frame<FRAMES.length;frame++){
   mech.configure({...cfg,frame})
   for(let j=0;j<90;j++){
     mech.pose({},.12*j,true)
     const low=new T.Box3().setFromObject(mech.root,true).min.y
     assert.ok(low>=-BOOT_HEIGHT-.012,'deck penetration '+low)
   }
 }
})
test('360° hangar inspection fits the wings and the feet inside the clear area',()=>{
 const camera=new T.PerspectiveCamera(37,16/9,.35,360),p=new T.Vector3()
 for(let frame=0;frame<FRAMES.length;frame++){
   mech.configure({...cfg,frame})
   mech.pose({},2,true)
   mech.root.position.y=BOOT_HEIGHT-5.398
   mech.root.updateMatrixWorld(true)
   const samples=[]
   mech.root.traverse(o=>{
     if(!o.isMesh)return
     const attr=o.geometry.attributes.position
     for(let i=0;i<attr.count;i++){
        p.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld)
        if(p.y>7||p.y<-4||Math.abs(p.x)>7.5)samples.push(p.clone())
     }
   })
   for(const [w,h,x,y,aw,ah] of [[1920,1080,24,97,1410,880],[390,844,14,61,362,505],[844,390,24,61,552,270],[1280,720,24,84,865,553]]){
     for(let step=0;step<60;step++){
       const area={left:x,top:y,width:aw,height:ah}
       frameHangar(camera,{...views[0],area,shot:0,yaw:Math.PI*step/30},frame,w,h)
       const bounds=new T.Box3()
       for(const vertex of samples)bounds.expandByPoint(p.copy(vertex).project(camera))
       const left=(1+bounds.min.x)*w/2,right=(1+bounds.max.x)*w/2,top=(1-bounds.max.y)*h/2,bottom=(1-bounds.min.y)*h/2
       assert.ok(left>=x&&right<=x+aw&&top>=y&&bottom<=y+ah,JSON.stringify({frame,w,h,left,right,top,bottom,area}))
     }
   }
 }
 mech.root.position.y=0
})
