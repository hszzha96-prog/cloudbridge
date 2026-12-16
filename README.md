# 云桥战纪

**[进入游戏，选择版本](https://hszzha96-prog.github.io/cloudbridge/)**　·　[全部下载](https://github.com/hszzha96-prog/cloudbridge/releases)

| 版本 | 玩法 | 入口 |
| --- | --- | --- |
| **2.1 · 即时对战** | 双桥即时出牌，25 名英雄与 4 张法术卡，加时赛、四个竞技场主题和每日任务。分享链接，在线 1 对 1 或 2 对 2。 | [开始对战](https://hszzha96-prog.github.io/cloudbridge/2.0.0/) · [下载](https://github.com/hszzha96-prog/cloudbridge/releases/tag/2.0.0) · [玩法](2.0.0/guide.md) |
| **1.0.0 · 回合布阵** | 三路自动战斗，每回合选牌、调整站位，最多七回合。支持同屏双人。 | [开始布阵](https://hszzha96-prog.github.io/cloudbridge/1.0.0/) · [下载](https://github.com/hszzha96-prog/cloudbridge/releases/tag/1.0.0) · [玩法](1.0.0/guide.md) |

[![云桥战纪 2.0.0 双桥战场](v2.webp)](https://hszzha96-prog.github.io/cloudbridge/2.0.0/)

## 分享链接，在线对战

1. 房主打开 [即时对战网页版](https://hszzha96-prog.github.io/cloudbridge/2.0.0/)，点「对战房间」，选择人数和电脑难度，再点「创建房间」。
2. 点「复制邀请链接」发给朋友，给真人留出空位。朋友打开链接后点「加入房间」，无需安装、登录或连接同一 Wi-Fi。也可从大厅手输六位房间号。
3. 等大家入座后，房主点「开始对战」。2 对 2 可以选队，人数不够时再点「电脑补齐」。

有邀请链接或房间号的人可以占用空位，请只分享给一起玩的朋友。网页对局经过公网房间服务，英雄等级和卡组使用各自的本地进度。

## 离线与局域网

- **离线游玩**　下载对应 Release 中的 HTML，用浏览器打开即可。两个版本的进度独立保存。
- **局域网对战**　在同一可信网络中也可使用原有的本地服务。房主下载 [2.0.0 联机包](https://github.com/hszzha96-prog/cloudbridge/releases/download/2.0.0/Cloudbridge-2.0.0-LAN.zip)，完整解压后，在目录中运行 `node realtime/server.mjs --lan`。Mac 也可以双击 `启动联机.command`。朋友接入同一可信局域网，打开房主分享的链接即可加入。
- **保留进度**　进度由浏览器在本地保存。2.0.0 切换设备、浏览器或网址前，先点大厅右上角的存档按钮导出 JSON，再从新入口导入。没有云端同步。

## 从源码运行

游戏构建及局域网服务需要 Node.js 18 或更新版本。完整测试使用 Node.js 24 的内置 SQLite。在项目根目录执行以下命令。

```sh
npm install
npm test
npm run build
```

- `src/` 和 `realtime/src/` 分别存放回合版和即时版源码，构建后生成两个独立的 HTML 文件。
- `pages.mjs` 同时生成 GitHub Pages 版本。网页启用在线房间，离线和局域网版仍可独立运行。`npm start` 启动局域网服务。
- `realtime/online/` 包含线上 Worker 的房间逻辑、入口 `service.js`、D1 表结构及测试。客户端以 HTTPS 访问线上服务，只有游戏站点可以跨域访问。
- 首版可单独检出标签 `1.0.0`。标签 `2.0.0` 保留两个版本和选择页。Three.js 许可见 [vendor/three-LICENSE.txt](vendor/three-LICENSE.txt)。
