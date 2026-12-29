// The renderer draws into the requested number of real pixels. '高清' and
// '超清' stay locked even if the framerate dips during a streaming spike.
export const QUALITY=['自动','省电','均衡','高清','超清 4K']
export function preset({width,height,dpr=1,index=3,scale=1,maxSize=8192,maxSamples=4,coarse=false}){
 const w=Math.max(1,width),h=Math.max(1,height),area=w*h
 const pixel=Math.max(1,Math.min(dpr,3))
 const limits=[coarse?2230000:4350000,1088000,2650000,5120000,8294400]
 const budget=Math.sqrt(limits[index]/area)
 const high=Math.max(pixel,1.16,Math.min(1.7,Math.sqrt(3686400/area)))
 const density=[Math.max(pixel,1.08),Math.min(pixel*.81,1.18),Math.max(pixel,1.0),high,budget][index]
 const ratio=Math.min(budget,density,maxSize/w,maxSize/h)*(index===0?scale:1)
 const reduced=index===0 && scale<.91
 const samples=[coarse||reduced?0:2,0,2,4,4][index]
 return {
   width:Math.max(8,Math.round(w*ratio)),height:Math.max(8,Math.round(h*ratio)),
   samples:Math.min(samples,maxSamples),
   sky:[.95,.74,.93,1,1][index],
   detail:[reduced?.95:1.14,.52,1,1.32,1.62][index],
   sight:[reduced?4150:4930,3350,4480,5660,6420][index]
 }
}
export function autoScale(scale,ms,frames){
 if(frames<145)return scale
 if(ms>33)return Math.max(.84,scale-.08)
 if(ms<19.6 && frames>=240)return Math.min(1,scale+.08)
 return scale
}
export function defaultQuality(){
 return matchMedia('(pointer: coarse)').matches?0:3
}
