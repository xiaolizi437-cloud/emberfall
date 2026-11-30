# EMBERFALL · 余烬求生

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/xiaolizi437-cloud/emberfall/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/xiaolizi437-cloud/emberfall/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

一座 2560×1800 的野外，一个人，一团火。白天 120 秒一个轮回：62% 是白天，之后入夜。
白天砍树、采石、摘浆果、割纤维；入夜狼群来了，靠火把、长矛、营火和木墙活到天亮。
饿了会掉血，营火边能回血、能把浆果烤熟。东北角有静水塘，夜里有萤火虫，下雨是常事。

## 玩法

- **移动**：WASD / 方向键
- **采集 / 战斗**：鼠标点击（树要砍 3 下）
- **合成建造**：`1` 火把（1 木 + 1 纤维，照明、吓狼）· `2` 长矛（2 木 + 1 石，22 伤）·
  `3` 营火（3 木 + 2 石，照明 260、附近回血、狼不敢靠近）· `4` 木墙（2 木，挡狼）
- **吃东西**：`E`（浆果 +18 饱食，烤熟的 +35 饱食 +8 生命）
- **烤浆果**：`C`（站在营火边）
- **暂停 / 静音**：`P` / `M`
- **开始 / 重开**：`空格`

夜里每晚来 2 只狼，之后每天多 1 只；狼追咬 9 点伤害，天亮逃走。
得分 = 存活天数 + 打跑的狼 + 采集数 + 建造数。

## 本地运行

```sh
node serve.ts            # http://localhost:8080
```

截图场景（`?shot=start|play|night|build&seed=20261201`）用真实规则自动演示，
见 `game/src/shots.js`。

## 结构

```
game/
  index.html            页面
  src/
    config.js           调参与配色
    random.js           种子随机
    world.js            规则：昼夜、采集、合成、狼群、饥饿
    input.js            键盘鼠标
    audio.js            Web Audio 合成音效
    render.js           画面、光照与 HUD
    shots.js            截图场景与自动演示
    main.js             循环、镜头、?shot= 与 ?debug=1
main.ts                 交卷程序：拷 game/ 与 screenshots/，写 dossier.json
serve.ts                本地静态服务器
```

## 参赛

比赛：[Make the best survival game](https://make.fun/c/best-survival-game-20261130-2200) ·
提交：`MAKEFUN_OUTPUT_DIR=out node main.ts`

作者：小李子 · 许可证：MIT
