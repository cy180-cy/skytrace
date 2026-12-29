import * as T from 'three'
import {uni,vec} from './graphics.js'
function map(size,layer){
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,4000)
 camera.layers.set(layer)
 const target=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType),depthBuffer:true})
 target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter
 return {camera,target}
}
export class SunShadows{
 constructor(){
   this.world=map(2048,2);this.local=map(1280,3)
   this.shadow=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
   this.pos=vec();this.last=vec(1e6,1e6,1e6)
   this.time=-1;this.tmp=vec();this.origin=vec();this.dir=vec()
 }
 capture(r,scene,a,p,radius,depth,mat){
    const cam=a.camera
    cam.left=cam.bottom=-radius
    cam.right=cam.top=radius
    cam.near=.1;cam.far=depth*2
    cam.position.copy(p).addScaledVector(uni.sun.value,depth)
    cam.lookAt(p);cam.updateProjectionMatrix();cam.updateMatrixWorld()
    mat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    r.setRenderTarget(a.target);r.render(scene,cam)
 }
 update(r,scene,origin,mech,force){
    const d=uni.detail.value,t=uni.clock.value
    const res=d>1.31?4096:d>1?3072:d<.6?1024:2048
    const p=this.pos.copy(mech.root.position)
    const target=this.world.target
    const needs=force||!origin.equals(this.origin)||target.width!==res||Math.abs(t-this.time)>.36||p.distanceToSquared(this.last)>2600||uni.sun.value.distanceToSquared(this.dir)>.00002
    scene.overrideMaterial=this.shadow
    const before=r.getRenderTarget()
    if(needs){
      this.last.copy(p);this.time=t;this.origin.copy(origin);this.dir.copy(uni.sun.value)
      target.setSize(res,res);uni.mapStep.value=1/res
      this.capture(r,scene,this.world,p,d<.6?940:1360,3340,uni.castProj.value)
      uni.castMap.value=target.depthTexture
    }
    this.capture(r,scene,this.local,mech.root.position,14.6,31,uni.selfProj.value)
    uni.selfMap.value=this.local.target.depthTexture
    r.setRenderTarget(before)
    scene.overrideMaterial=null
 }
}
