# 拆掉星期一 · Demolish Monday

一款可直接在浏览器运行的 3D 体素建造与破坏沙盒。Three.js + 原生 JavaScript / CSS，零框架、零运行时依赖，构建产物是单个 HTML 文件。

程序化生成的虚构校园（教学楼、操场、食堂、宿舍、校门、树木与室内家具）全部由可独立破坏的体素构成；用五种玩具级道具把星期一拆成碎片，再用修复枪把它拼回来。

## 快速开始

需要 Node.js 18+（仅用于构建与本地预览，游戏本身不需要 Node）。

```bash
cd monday-smash
npm install          # 只装构建期依赖（three 用于内联引擎，puppeteer-core 用于回归测试）
npm test             # 构建 dist/index.html + 静态检查
npm run dev          # 构建并启动本地预览 http://localhost:4173
```

构建完成后也可以直接双击 `dist/index.html`，单文件自包含、离线可玩。

## 操作

| 按键 | 功能 |
| --- | --- |
| `W A S D` / 方向键 | 移动 |
| `空格` | 跳跃（带土狼时间与跳跃缓冲） |
| `Shift` | 奔跑 |
| 鼠标移动 | 视角 |
| 鼠标左键 | 使用当前道具 / 建造模式下放置 |
| 鼠标右键 | 建造模式下删除（非锁定状态可按住拖拽转视角） |
| `1` ~ `5` / 滚轮 | 切换道具；建造模式下切换材质 |
| `V` | 第一 / 第三人称切换（平滑过渡） |
| `Tab`（或 `B`） | 进入 / 退出建造模式 |
| `Ctrl + Z` / `Ctrl + Shift + Z` | 撤销 / 重做（最多 260 步） |
| `F` | 显示 / 隐藏性能面板 |
| `F5` | 快速存档（槽位 1） |
| `Esc` | 暂停菜单 |

主菜单提供：新游戏（校园）、空白地图、读取存档、画质设置、帮助、一键重置。

## 玩法与系统

**五种道具**（独立模型、动画、冷却与反馈）

| 道具 | 特点 | 冷却 | 范围 | 半径 | 单次体素上限 |
| --- | --- | --- | --- | --- | --- |
| 超级拳套 | 近距离重拳，小洞 | 0.30s | 3.2 | 0.95 | 10 |
| 卡通火箭筒 | 抛物线弹道 + 范围爆炸 | 1.25s | 80 | 3.2 | 78 |
| 巨型锤子 | 大范围重击，灰尘最多 | 0.92s | 4.4 | 2.2 | 34 |
| 激光枪 | 高速穿透，切线 | 0.15s | 44 | 0.8 | 9 |
| 修复枪 | 按原始快照还原建筑 | 0.20s | 17 | 2.4 | 90 |

**破坏**：Amanatides–Woo 体素 DDA 求交，球形 carve 按距离排序并限制体素数，保证每次只拆有限范围。破坏立即写回 `Uint8Array` 世界并标记脏区块，仅重建受影响区块，结果实时保留。动态碎片每次 5～42 个，全局上限 300，自动休眠回收。

**建造**：网格吸附、半透明放置预览（随视角 DDA 命中面吸附）、放置 / 拆除、12 种材质、撤销与重做；进入建造自动切到第一人称，退出恢复原视角。

**打击感**：镜头震动（按道具强度）、后坐 / 挥动动画、命中标记、短暂顿帧（hitstop）、卡通冲击波圆环、按材质区分的碎片颜色与音色，音效全部走 `DM.audio.play(key)` 接口，可直接替换为采样文件。

**双视角**：第一/第三人称共用同一组 yaw/pitch，保证两种视角瞄准一致；第三人称从 pivot 向后做体素 DDA 防穿墙（最小 0.85），切换时位置、FOV 平滑插值；第一人称有手臂与手持道具模型，第三人称有完整体素学生模型与走 / 跑 / 跳 / 攻击动画。

## 项目结构

```
monday-smash/
├─ package.json
├─ scripts/
│  ├─ build.mjs        # 模板 + 样式 + 引擎 + 脚本 → dist/index.html
│  ├─ check.mjs        # manifest 完整性、语法、占位符、IIFE 包装校验
│  └─ serve.mjs        # 本地静态服务（默认 4173）
├─ vendor/three.min.js # three@0.158.0 UMD，构建时内联
├─ src/
│  ├─ index.template.html
│  ├─ manifest.json    # CSS / JS 拼接顺序（新增文件必须登记）
│  ├─ styles/          # 00-base / 20-hud / 30-panels / 40-responsive
│  └─ js/
│     ├─ 01-config.js        # 方块表、道具表、画质、默认设置、音效表
│     ├─ 02-utils.js         # 数学、DOM、随机数、颜色工具
│     ├─ 03-audio.js         # WebAudio 合成音效
│     ├─ 04-scene-assets.js  # 天空、云、外围地面、尘埃粒子
│     ├─ 05-world.js         # 体素存储、edits、修复快照
│     ├─ 06-worldgen.js      # 程序化校园
│     ├─ 07-mesher.js        # 区块网格化：隐藏面剔除 + AO + 脏区块队列
│     ├─ 08-player.js        # AABB 碰撞、重力、跳跃、上台阶
│     ├─ 09-toolmodels.js    # 五种道具模型（FP 与角色手部共用）
│     ├─ 10-character.js     # 体素角色与动画
│     ├─ 11-viewmodel.js     # 第一人称手臂 / 道具视图与后坐
│     ├─ 12-effects.js       # 碎片池、尘埃、冲击波
│     ├─ 13-destruction.js   # DDA 射线、carve、restore
│     ├─ 14-feedback.js      # 震屏、顿帧、闪屏、时间缩放
│     ├─ 15-tools.js         # 开火、冷却、火箭 / 激光表现
│     ├─ 16-buildmode.js     # 建造预览、放置、拆除、撤销重做
│     ├─ 17-camera.js        # FP/TP 混合、防穿墙
│     ├─ 18-input.js         # 键鼠、指针锁、动作分发
│     ├─ 19-ui.js            # 菜单、HUD、暂停、设置、存档、帮助
│     ├─ 20-save.js          # localStorage 3 槽位 + 设置
│     ├─ 21-game.js          # 渲染器、光照、状态机、主循环、调试 API
│     └─ 22-main.js          # 启动入口
├─ tests/              # 无头 Chrome 回归脚本
└─ dist/index.html     # 构建产物（单文件，可直接运行）
```

## 性能设计

- 世界 `128 × 64 × 128`，Chunk `16³`，共 256 个区块；每个区块一个合并 Mesh，玻璃单独透明 Mesh。
- 网格化做邻居隐藏面剔除 + 顶点 AO + 顶点色，不透明面写入同一 BufferGeometry。
- 只重建 dirty chunk，按玩家距离排序、分帧处理队列（`processQueue(ms)`），启动时异步铺开。
- 碎片 / 尘埃 / 冲击波全部对象池化；碎片 300 上限，超限回收最旧；落地后休眠。
- 阴影贴图隔帧更新（`shadowMap.autoUpdate = false`），画质三档可调（像素比、阴影、抗锯齿、尘埃量、雾距）。

## 存档

- 槽位：`localStorage["dm.save.1..3"]`，保存 `edits`（方块差量）、玩家位置/朝向、破坏统计、游玩时长与种子。
- 设置：`localStorage["dm.settings"]`，独立于存档，重置地图不清设置。
- 读档时先按种子重新生成原始校园，再套用差量，保证存档体积小且兼容后续世界生成调整。

## 测试

```bash
npm test                     # 构建 + 静态检查（必须通过）
node tests/smoke.mjs         # 启动 / 菜单 / 无控制台错误
node tests/gameplay.mjs      # 27 项回归：移动、跳跃、视角、破坏、建造、存档、碰撞等
node tests/visual.mjs        # 生成界面截图到 /tmp
```

回归脚本依赖本机 Chrome 与 `puppeteer-core`，不纳入 CI。脚本顶部有 `CHROME` 常量，需按本机路径修改。headless 下 rAF 会被节流，游戏暴露了 `window.__DM__.step(frames, dt, renderEach)` 用于手动推帧。

## 扩展点

- **新方块**：在 `01-config.js` 的方块表追加定义（自动分配 id），需要出现在建造栏时加入 `DM.BUILD_PALETTE`。
- **新道具**：在 `DM.TOOLS` 追加一项，并在 `09-toolmodels.js` 的 `builders` 里补模型、`11-viewmodel.js` 的 `base` 里补持握姿态。
- **新地图**：`06-worldgen.js` 目前按 `DM.state.mapType` 分支；新增生成函数并在主菜单加按钮即可，存档只需记录 `mapType + seed + edits`。
- **多人**：世界是纯数据 + 差量编辑，天然适合房主权威同步；最小改动是把 `DM.world.set` 产生的 edit 广播给客户端，客户端套用后重建区块。

## 已知限制

- 地图一键导入 / 导出（JSON 文件）按需求留到后续版本，目前只做本地槽位存档。
- 暂不模拟整体建筑倒塌，破坏以局部体素移除为准。
- 多人模式尚未实现。
