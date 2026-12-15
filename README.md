# 云桥战纪 · 1.0.0

[在线游玩](https://hszzha96-prog.github.io/cloudbridge/1.0.0/)　·　[离线下载](https://github.com/hszzha96-prog/cloudbridge/releases/tag/1.0.0)　·　[玩法与操作](1.0.0/guide.md)

![云桥战纪的三路浮岛棋盘](v1.webp)

从 20 名英雄中挑选阵容，在三座云桥上交锋。每回合布阵后自动战斗，下一回合从随机祝福中选一项。先拆掉对方两座塔即可取胜。支持三档人机难度和同屏双人。

## 运行

浏览器直接打开 `1.0.0/index.html` 或下载的 HTML 即可游玩。进度存放在当前浏览器，清除站点数据会删除存档。

如需从源码构建，在仓库根目录用 Node.js 18 或更新版本执行以下命令。

```sh
npm install
npm test
node build.mjs
```

生成的 `云桥战纪.html` 与网页目录中的 `1.0.0/index.html` 对应。使用的 Three.js 许可见 [vendor/three-LICENSE.txt](vendor/three-LICENSE.txt)。
