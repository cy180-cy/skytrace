import * as T from 'three'
import {realmModel} from './realm-models.js'

// Render the actual combat mesh once per realm. The same renderer is used
// for flight and the chart. No new graphics context or downloaded art.
const portraits=new Map()
function portrait(renderer,r){
   if(portraits.has(r.id))return portraits.get(r.id)
   const w=1056,h=536,scene=new T.Scene(),rig=realmModel(r,'boss',true)
   const camera=new T.OrthographicCamera(-1,1,1,-1,.1,180)
   const cache=new T.WebGLRenderTarget(w,h,{samples:Math.min(4,renderer.capabilities.maxSamples)})
   const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),color=renderer.getClearColor(new T.Color())
   try{
      const v=[.27,.68,.31,.32,.86][r.index]
      rig.pose({spec:{scale:1},x:0,y:0,z:0,yaw:-v,pitch:[-.18,-.11,-.12,-.02,-.32][r.index],
         bank:[0,.07,0,-.08,.16][r.index],entry:1,charge:.14,flash:0,delay:0},{x:0,z:0},[0,.15,1.94,1.76,.48][r.index])
      const root=rig.root
      scene.add(root)
      const bounds=new T.Box3().setFromObject(root,true),size=bounds.getSize(new T.Vector3())
      root.position.sub(bounds.getCenter(new T.Vector3()))
      const half=Math.max(size.x*h/w,size.y)*.546
      camera.left=-half*w/h;camera.right=-camera.left;camera.top=half;camera.bottom=-half
      camera.position.set(0,0,-86);camera.lookAt(0,0,0);camera.updateProjectionMatrix()
      renderer.setRenderTarget(cache);renderer.setClearColor(0,0);renderer.clear()
      renderer.render(scene,camera)
      renderer.setRenderTarget(previous)
      const raw=new Uint8Array(w*h*4)
      renderer.readRenderTargetPixels(cache,0,0,w,h,raw)
      const image=new ImageData(w,h),stride=4*w
      for(let y=0;y<h;y++)image.data.set(raw.subarray(y*stride,(y+1)*stride),(h-1-y)*stride)
      portraits.set(r.id,image)
      return image
   }finally{
      renderer.setRenderTarget(previous);renderer.setClearColor(color,alpha)
      rig.mat.dispose();cache.dispose()
   }
}
export function displayBoss(app,host,realm){
   const canvas=host.querySelector('canvas')
   const image=portrait(app.stage.pipe.renderer,realm)
   canvas.width=image.width;canvas.height=image.height
   canvas.getContext('2d').putImageData(image,0,0)
}
