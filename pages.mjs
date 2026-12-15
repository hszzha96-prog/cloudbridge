// Only opt into the public room service in the Pages build. The same JS can
// still run with the bundled local server or as an entirely offline file.
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
copyFileSync('云桥战纪.html','1.0.0/index.html')
const html=readFileSync('云桥战纪2.html','utf8')
assert.ok(html.includes('<head>'))
writeFileSync('2.0.0/index.html',html.replace('<head>','<head>\n<meta name="cloudbridge-rooms" content="online"><meta name="referrer" content="no-referrer">'))
