# EMBERFALL · 余烬求生 — 工作日志

比赛：best-survival-game-20261130-2200（开赛 2026-12-01 06:00 北京时间，截止 2026-12-02 06:00）
工作目录：`~/workspace/makefun-survival-game-v2/`
构建时间：2026-12-01 06:27–07:10（北京时间），开赛后全新会话从头重做。
旧版目录 `~/workspace/makefun-survival-game-v2/../makefun-survival-game/` 没有打开、读取或复制过任何代码文件。

## 做了什么

1. 读工具包 RULES.txt：gate 规则（game/ ≤993 文件、≤48MiB；截图 3–4 张、各 ≤256KiB、长边 ≤1280、短边 ≥480；dossier 必须由 buildDossier 生成；main.ts 必须自己写）。
2. 从头写游戏（设计见 README.md）：
   - `game/index.html` + `game/src/` 8 个文件：config.js（调参/配色）、random.js（种子随机）、world.js（昼夜/采集/合成/狼群/饥饿）、input.js、audio.js（Web Audio 合成音效）、render.js（画面/光照/HUD）、shots.js（截图场景+自动演示）、main.js（循环/镜头/?shot=/?debug=1）。
   - 世界 2560×1800，镜头跟随；白天 120 秒（62% 白天）；树 3 下、石头 2 下、灌木/草 1 下，资源点再生；火把/长矛/营火/木墙；夜里狼 2 只起、每天多 1 只，咬 9 伤，天亮逃走；饥饿夜里掉更快，饿空扣血；雨、萤火虫、东北角静水塘；得分=天数+打狼+采集+建造。
3. `vendor/makefun-game.ts` 从工具包 starter 原样复制，sha256 核对一致：`dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`。
4. `main.ts` 自己写（复制 game/ + screenshots/，调 buildDossier 写 dossier.json，附前置检查）；`serve.ts` 自己写；MIT LICENSE 署名小李子；`shots.json` 定义 4 个截图场景。
5. 截图：无头 Chrome（/opt/meta-chromium/chrome）真实渲染 `?shot=` 场景，CDP 抓图。
6. CDP 真机试玩：空格开始、WASD 移动、点击采集、E 吃、1/2/3/4 合成建造、C 烤浆果、P 暂停、入夜刷狼、长矛打狼、狼咬死、空格重开，全部通过（见下）。
7. `MAKEFUN_OUTPUT_DIR=out node main.ts` exit 0；两次运行输出字节完全一致（diff -r 无差异）。

## 发现的问题与解决

- **Chrome 启动被拒**：这台定制 Chrome 要求 WebGL 域策略文件，否则拒绝启动。解决：写策略文件 `/tmp/webgl-policy.txt`（内容 `hatch-webgl-allowed-domains-v1\nexample.com\n`），用 `--hatch-validate-webgl-allowed-domains --version` 校验通过，再以 `--hatch-webgl-allowed-domains-file` + `--hatch-webgl-allowed-domains-sha256` 启动。
- **本地网络访问检查**：Chrome 以 `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS` 拒绝 http://localhost:8091/（`--disable-features=local-network-access-check` 无效）。解决：测试改用 `file://` + `--allow-file-access-from-files` 打开游戏；提交的产物仍是标准 HTTP 静态文件，不受影响。
- **render.js 漏导入**：用了 `SCREEN_PLAY` 但没从 world.js 导入，每帧抛错、HUD 不画。修导入后通过。
- **标题页署名压到建造栏**：署名从 y=690 移到 y=600。
- **建造截图玩家被营火挡住**：玩家改站到营火右下方（fire.x+110, fire.y+95）。
- **CDP 驱动卡住**：一段用 `new Image()` 测尺寸的 eval 永不 resolve，已删；改用 Python 读 JPEG 头确认尺寸。

## 截图清单（screenshots/，均为 1280×720 JPEG）

| 文件 | 场景 | 大小 |
|---|---|---|
| 1-start.jpg | 标题画面（EMBERFALL + HUD） | 57,243 字节 |
| 2-play.jpg | 白天采集（玩家砍树、+2 木头飘字、池塘） | 42,675 字节 |
| 3-night.jpg | 夜里营火 + 3 只狼 + 萤火虫 | 36,823 字节 |
| 4-build.jpg | 营火 + 木墙，下雨 | 42,722 字节 |

每张 ≤256KB，已目视确认内容真实、无编辑。

## CDP 试玩结果（21/21 通过，最后一次运行）

- 标题画面加载、空格开始、WASD 移动（y 1020→878）
- 点树 3 下得木头 2、点灌木得浆果 3、E 吃浆果（饥饿 50→68）
- 1 造火把、2 造长矛、3+点击造营火、4+点击造木墙、C 在营火边烤浆果
- P 暂停/恢复
- 入夜刷狼 2 只；长矛点击打死 1 只狼（22 伤，打跑数 1）
- 熄火把、9 点血、放狼，狼咬死玩家；空格重开（满血第 1 天）
- 全程无 console 错误/异常

## main.ts / dossier

- `MAKEFUN_OUTPUT_DIR=out node main.ts`：exit 0，输出 `EMBERFALL handed in: game/ + 4 screenshots + dossier.json (314573 bytes)`。
- `out/dossier.json` 314,573 字节，schema `makefun/dossier/v1`。
- 官方 CLI 检查（`makefun.mjs check --repo . --worktree`）：4 项通过（competition_open、snapshot 34 文件、license_osi MIT、entrypoint main.ts node22）；1 项失败 transcripts_present（transcripts 由主代理在打包提交时提供）；5 项提交时检查（仓库公开、归属、开赛后创建、commit 已推送、快照不重复）待主代理提交时处理。
- 注意：check 输出提示本机 kit 是 level 77、线上是 level 80，建议重下 kit——未采纳，等主代理决定。

## 未解决的问题

- 无。游戏、截图、试玩、dossier 全部通过。未提交——提交由主代理做（需新建开赛后创建的公开 GitHub 仓库、加 .makefun/owner.json、bundle transcripts、makefun submit）。
