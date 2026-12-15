// GitHub Pages is static. Keep the original file for the LAN server and downloads.
import {copyFileSync, readFileSync, writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
copyFileSync('云桥战纪.html','1.0.0/index.html')
const source = readFileSync('云桥战纪2.html', 'utf8')
function replaceOnce(s, from, to) {
  assert.equal(s.split(from).length, 2, 'Expected a single occurrence of '+from)
  return s.replace(from, () => to)
}
const localRooms = replaceOnce(source, '/^https?:$/.test(location.protocol)', 'false')
const link = 'https://github.com/hszzha96-prog/cloudbridge/releases/download/2.0.0/Cloudbridge-2.0.0-LAN.zip'
// The pinned esbuild version emits non-ASCII text as Unicode escapes.
const ascii = s => s.replace(/[^\x00-\x7f]/g, c => '\\u'+c.charCodeAt(0).toString(16).padStart(4,'0').toUpperCase())
const pages = replaceOnce(localRooms, ascii('在游戏目录里双击 <b>启动联机.command</b>，保留打开的终端窗口。'),
  `房主先<a href="${link}" style="color:inherit;text-decoration:underline">下载联机包</a>并解压。Mac 双击 <b>启动联机.command</b>，或用 Node.js 18+ 运行 node realtime/server.mjs --lan。`)
writeFileSync('2.0.0/index.html', pages)
