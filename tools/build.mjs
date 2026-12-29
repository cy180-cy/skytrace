import {build} from 'esbuild'
import {readFile, writeFile, mkdir, stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
try{
 await Promise.all(['vapor','stone','mist','crag'].map(name=>stat('assets/'+name+'.png')))
}catch(err){
 if(err.code!=='ENOENT')throw err
 execFileSync(process.execPath,['tools/textures.mjs'],{stdio:'inherit'})
}
export async function bundle(dev=false){
 const out=await build({
    entryPoints:['src/main.js'],bundle:true,format:'iife',minify:!dev,
    target:['chrome110','safari16','firefox115'], write:false, legalComments:'none',
    charset:'utf8',define:{__TEST__:String(dev)},loader:{'.png':'dataurl'}
 })
 const [html,base,combat,boss,license]=await Promise.all(['src/shell.html','src/style.css','src/combat.css','src/boss.css','node_modules/three/LICENSE'].map(f=>readFile(f,'utf8')))
 const css=base+'\n'+combat+'\n'+boss
 const page=html.replace('/*STYLE*/',()=>css).replace('/*SCRIPT*/',()=>out.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')).replace('<!--LICENSE-->',()=>'<!-- Three.js\n'+license+'-->')
 const path=dev?'build/index.html':'../云巡 SKYTRACE.html'
 await mkdir('build',{recursive:true})
 await writeFile(path,page)
 console.log(dev?'Preview':'Release',resolve(path),Math.round(Buffer.byteLength(page)/1024),'KiB')
 return page
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url))await bundle(process.argv.includes('--dev'))
