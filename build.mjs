import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
const read=p=>fs.readFileSync('src/'+p,'utf8')
const webp=p=>'data:image/webp;base64,'+fs.readFileSync('art/'+p+'.webp').toString('base64')
const code=execFileSync('node_modules/esbuild/bin/esbuild',['src/main.js','--bundle','--minify','--target=es2021','--format=iife','--legal-comments=none'],{encoding:'utf8',maxBuffer:20e6})
const html=read('shell.html').replace('/*CSS*/',()=>read('style.css')).replace('/*JS*/',()=>code.replaceAll('</script','<\\/script')).replace('<!--LICENSE-->',()=>'<!--'+fs.readFileSync('vendor/three-LICENSE.txt','utf8')+'-->')
 .replaceAll('@sky@',()=>webp('sky')).replaceAll('@art@',()=>webp('portraits')).replaceAll('@fallback@',()=>fs.existsSync('art/board.webp')?webp('board'):'')
fs.writeFileSync('云桥战纪.html',html)
console.log('云桥战纪.html',Buffer.byteLength(html),'bytes')
