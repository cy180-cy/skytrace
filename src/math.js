export const PI=Math.PI, TAU=PI*2, DEG=PI/180
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
export const lerp=(a,b,t)=>a+(b-a)*t
export const damp=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-dt*rate))
export const wrap=(x,m)=>(x%m+m)%m
export const angle=x=>wrap(x+PI,TAU)-PI
export const smooth=x=>x*x*(3-2*x)
export const ramp=(a,b,x)=>smooth(clamp((x-a)/(b-a)))
export const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)
export const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
export const toward=(x,y,s)=>x+clamp(y-x,-s,s)
export function hash(x,z,seed=0){
 let h=Math.imul(x,0x1f1f1f1f)^Math.imul(z,0x6c8e9cf5)^seed
 h=Math.imul(h^(h>>>16),0x21f0aaad)
 h=Math.imul(h^(h>>>15),0x735a2d97)
 return (h^(h>>>15))>>>0
}
export function random(seed){
 return ()=>{
  seed=(seed+0x6D2B79F5)|0
  let t=Math.imul(seed^seed>>>15,seed|1)
  t^=t+Math.imul(t^t>>>7,t|61)
  return ((t^t>>>14)>>>0)/4294967296
 }
}
export function noise(x,y,seed=0){
 const i=Math.floor(x),j=Math.floor(y),tx=smooth(x-i),ty=smooth(y-j)
 return lerp(lerp(hash(i,j,seed),hash(i+1,j,seed),tx),lerp(hash(i,j+1,seed),hash(i+1,j+1,seed),tx),ty)/2147483648-1
}
export const formatKm=m=>m<990?Math.round(m)+' m':(m*.001).toFixed(2)+' km'
export function timer(seconds){
 const n=Math.round(Math.max(0,seconds)*100)
 return fixed(Math.floor(n/6000))+':'+fixed(Math.floor(n/100)%60)+'.'+fixed(n%100)
}
export const fixed=n=>String(n).padStart(2,'0')
