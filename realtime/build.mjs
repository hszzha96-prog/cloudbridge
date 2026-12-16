import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=p=>fs.readFileSync(p,'utf8')
const code=execFileSync('../node_modules/esbuild/bin/esbuild',['src/main.js','--bundle','--format=iife','--target=es2021','--minify','--legal-comments=none'],{encoding:'utf8',maxBuffer:20e6})
let html=read('src/shell.html').replace('/*CSS*/',()=>read('src/style.css')+'\n'+read('src/battle.css')+'\n'+read('src/v21.css')).replace('/*JS*/',()=>code.replaceAll('</script','<\\/script')).replace('<!--LICENSE-->',()=>'<!--'+read('../vendor/three-LICENSE.txt')+'-->')
for(const key of ['sky','portraits','portraits2','arenas','lobby','icons','mobile','field']){
  const path=(['sky','portraits'].includes(key)?'../':'')+'art/'+key+'.webp'
  const data=fs.existsSync(path)?'data:image/webp;base64,'+fs.readFileSync(path).toString('base64'):''
  if(!data)console.log('Missing:',key)
  html=html.replaceAll('@'+key+'@',()=>data)
}
fs.writeFileSync('../云桥战纪2.html',html)
console.log('云桥战纪2.html',Buffer.byteLength(html))
