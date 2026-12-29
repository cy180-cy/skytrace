// No WebGL context needed for the mechanical tests. The texture loader is
// unused here; the actual embedded pixels are checked by tools/verify.mjs.
export async function load(url,context,next){
 if(url.endsWith('.png'))return {format:'module',source:'export default ""',shortCircuit:true}
 return next(url,context)
}
