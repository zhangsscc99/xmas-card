# 抖音 Feed 封面改为「大圣诞树 + 详情页诱人文案」验收报告

2026-12-15 · `feat/douyin-feed` · 任务书 [BRIEF-douyin-feed.md](./BRIEF-douyin-feed.md)

将抖音 Feed 推荐流首屏主视觉从「小信封卡 + 功能提示语」升级为「**程序渲染的极光翡翠发光大圣诞树 + 详情页同款诱人两行主标题与副标题**」：树体直接复用 `douyin/shared/tree-renderer.js` 的 `renderTreeCanvas` 同一内核与离屏多配色缓存，宽占画布 `>= 80%` 且严格锁定在物理屏幕水平中轴（偏差 `0.00%`），默认呈现**极光翡翠（`emerald`）**绿树，单击树身或安全区空白可在 6 套预设配色间即时切换；信封不再占 Feed 主视觉；详情页表单、22 称谓栅格、只读名字框、截屏友好态与树层像素 parity 全部原样保留。

[Feed 默认极光翡翠整屏样张](../douyin-feed/feed-green.png) · [Feed 单击切色后整屏样张](../douyin-feed/feed-other-color.png)

---

## 1. 改动清单（仅改 `douyin/` 与验收文档）

1. **默认配色切换为极光翡翠（[douyin/card-data.js](../../douyin/card-data.js)）**
   - 新增导出 `DEFAULT_PALETTE_ID = 'emerald'` 与 `DEFAULT_PALETTE_INDEX`（索引 `1`，即「极光翡翠」），并将 `cardState.paletteIndex` 初始值由 `0`（粉晶星尘）改为 `DEFAULT_PALETTE_INDEX`。
   - Feed 首帧默认渲染极光翡翠大圣诞树，单击通过 `cyclePalette()` 在 6 套预设间循环切换，并在切入详情页与云存档时自动同步当前已选配色。
2. **新增复用 `renderTreeCanvas` 的 Feed 树层缓存（[douyin/stage.js](../../douyin/stage.js)）**
   - 新增 `bakeFeedTree` 与 `showFeedTree`（固定烘焙视口 `FEED_TREE_STAGE = { width: 390, height: 724 }`），直接调用 `shared/tree-renderer.js` 的 `renderTreeCanvas(viewport, model, 1)` 绘制透明圣诞树（含五角树顶星/雪花/爱心顶饰、10 层羽状松枝、螺旋霓虹灯带、星尘光晕与底座礼盒），绝不另画一套树体代码。
   - 按 `palette.id / seed / cssW / cssH / dpr` 建立最多 8 项离屏缓存；首帧仅烘焙 1 次，动画帧与已切过的配色均为单次 `ctx.drawImage` 合成，零 `shadowBlur`、零每帧新建渐变。
3. **Feed 首屏重构（[douyin/scenes/feed.js](../../douyin/scenes/feed.js)）**
   - **主视觉**：移除 `showEnvelope`，以 `showFeedTree` 绘制居中发光大圣诞树（设计宽占比 `91.53%`，物理画布像素宽占比 `82.43%–91.42%`，物理中轴 `canvasWidth / 2` 偏差 `0.00%`）。
   - **顶部宣传文案**：换用详情页同款两行思源宋体主标题 + 最多两行无衬线副标题，字号随 `centerSafeBox` 对称安全宽度自适应，绝不越界或换行错乱。
   - **底部配色指示**：紧凑胶囊（`● <配色名> · 轻触切换配色`）+ 6 色点严格位于底座礼盒下方、宿主「进入详情」主按钮上方与安全区内。
   - **交互与热区**：`hitRects` 仅保留单一安全区内独立单击热区 `feed-tree`（留 4 du 内缩边距，尺寸 `>= 88×88`，绝不进入右侧互动控件 `avoidAreas`），严格禁止拖动、滑动与长按；单击触发配色切换、星光波纹、`AmbientSky` 星尘爆散、云档同步与轻震动。
4. **单测补强（[douyin/tests/douyin.test.js](../../douyin/tests/douyin.test.js)）**
   - 保留原有全部 33 项测试（同步 2 处旧 Feed 字段引用至 `tapZone` / `tree`），新增 4 项 Feed 专项测试，总计 **37/37 全绿**。

---

## 2. 树体占宽与物理中轴居中实测

| 测量场景 / 环境 | 物理屏宽 | 宿主安全区 / 避让（左 / 右） | 设计树宽 / 占比 | 物理像素树宽 / 占画布宽 | 树中心 x / 理论中轴 | 水平偏差（≤1%） | 单击热区（设计 / CSS px） | 避让判定 |
|---|---:|---|---:|---:|---:|---:|---|---|
| **Feed 模拟器** (`390×761`) | 390 px | 左 `12` / 右避让 `61`（可用右缘 `329`） | `659 du` (`91.53%`) | **`321.47 px` (`82.43%`)** | `195.00 / 195.00 px` | **`0.00%`** | `541×834 du` (`[63.0, 327.0] ≤ 329`) | PASS |
| **Feed 无宿主兜底** (`390×844`, `FALLBACK`) | 390 px | 左 `30.5` / 右 `78.1`（可用右缘 `311.9`） | `659 du` (`91.53%`) | **`356.54 px` (`91.42%`)** | `195.00 / 195.00 px` | **`0.00%`** | `424×793 du` (`[80.3, 309.7] ≤ 311.9`) | PASS |
| **Feed 无宿主宽右避让** (`390×844`) | 390 px | 左 `20` / 右避让 `84`（可用右缘 `306`） | `659 du` (`91.53%`) | **`356.54 px` (`91.42%`)** | `195.00 / 195.00 px` | **`0.00%`** | `402×743 du` (`[86.3, 303.7] ≤ 306`) | PASS |
| **透明树层实渲染像素扫描** (`390×724`, `alpha > 6`) | 390 px | `renderTreeCanvas` 原生输出 | `treeBox 94.00%` | **`353 px` (`90.51%`)** | `194.00 / 195.00 px` | **`0.26%`** | — | PASS |

---

## 3. 首屏出画耗时实测（目标 `< 1000 ms`）

| 观测环境 | 指标 | 实测耗时 | 判定（< 1s） |
|---|---|---:|---|
| 模拟器 Feed 首屏（**DPR 1**，`390×761`） | `first_draw_call` / `ready_callback`（首个可交互帧） | `7 ms` / **`31 ms`** | PASS |
| 模拟器 Feed 首屏（**DPR 2**，`780×1522`） | `first_draw_call` / `ready_callback`（首个可交互帧） | `12 ms` / **`44 ms`** | PASS |
| 模拟器独立详情冷启动（**DPR 1**，`390×844`） | `first_draw_call` / `ready_callback`（首个可交互帧） | `7 ms` / **`20 ms`** | PASS |
| Node `@napi-rs/canvas` 离屏树烘焙（`390×724`） | `bakeFeedTree` 单次冷烘焙 | **`43.9 ms`** | PASS |

---

## 4. 文案对照

| 位置 | 改动前 Feed（[douyin-feed-before.jpg](../refs/douyin-feed-before.jpg)） | 详情页头部（[douyin-detail-copy.jpg](../refs/douyin-detail-copy.jpg)） | 改动后 Feed（[feed-green.png](../douyin-feed/feed-green.png)） |
|---|---|---|---|
| 主标题第 1 行 | `随机圣诞树贺卡`（单行无衬线） | `把一棵发光的圣诞树`（思源宋体） | **`把一棵发光的圣诞树`**（思源宋体，自适应 `23.8–26.3 CSS px`） |
| 主标题第 2 行 | — | `藏进信封送给 TA`（思源宋体） | **`藏进信封送给 TA`**（思源宋体，两行不换行错乱） |
| 副标题 | `点信封切换配色 · 进详情定制贺卡` | `无需画画，点选名字与祝福，生成一棵独一无二的星光圣诞树` | **`无需画画，点选名字与祝福，`** / **`生成一棵独一无二的星光圣诞树`**（均衡两行，拼合逐字一致，最多两行） |
| 底部提示 | `To: TA · 霓虹粉雪` + 6 色点 | — | **`极光翡翠 · 轻触切换配色`**（随切色联动）+ 6 色点 |

---

## 5. 机器验收与模拟器自检摘要

| 验收项 | 结果 | 实测输出 |
|---|---|---|
| `douyin-interact-bridge-cli check douyin --json` | **通过** | `ok: true`，`errors: []`，`warnings: 14`（零新增告警），产物 `2,491,272 B`（49 文件） |
| `check-canvas2d.py` 静态策略检查 | **通过** | `ok: true`，`errors: []` |
| `node --test` | **37/37 全绿** | 保留原有全部 33 项（含 `douyin/shared/` 与 `web/assets/` 逐字节及 `SHARED.sha256` 一致；3 组详情树态实渲染树像素差异 `0`，SSIM `0.9859 / 0.9822 / 0.9821`；22 称谓栅格与只读名字框；截屏友好态；零外链；88×88 安全区避让），新增 4 项 Feed 验收断言全部通过 |
| 双 DPR 无头模拟器自检（`web-preview.sh selftest --scene feed --dpr both`） | **通过** | DPR 1 与 DPR 2 均通过（`ok: true`、`errors: []`、`startup: passed`、`round_trip: passed`、`actions: passed`）：Feed 首帧 `non_black_ratio 0.709 / 0.700`、`center_non_black_ratio 0.994 / 0.988`、`luma_std 52.7 / 52.0`；中轴单击切色区域变化 `19.8% / 21.1%`；进详情下滑 → 装进信封 → 拆信封展树 → 返回 Feed → 再进详情全链路通过 |
| 独立详情冷启动自检（`web-preview.sh selftest --scene detail`） | **通过** | `ok: true`、`errors: []`、`startup: passed`，`non_black_ratio: 0.813`，`ready_callback: 20 ms`，不白屏 |
| `douyin-interact-bridge-cli preview douyin --scene feed --no-open` | **通过** | 本地模拟器会话正常启动就绪 |
| 整屏样张人工看图核验 | **通过** | 已逐张核对 `docs/douyin-feed/feed-green.png`（极光翡翠五角星大树）与 `docs/douyin-feed/feed-other-color.png`（单击切至冰川蓝雾雪花大树）：顶部两行主标题与两行副标题清晰居中、无截断；绿色大圣诞树居中占屏醒目、底座礼盒完整露在配色胶囊之上、不被遮挡；右侧避让列与底部宿主「进入详情」主按钮清晰分离；全屏星空四角铺满 |
| 边界约束 | **通过** | 仅改 `douyin/`（未动 `web/`、`douyin/shared/`、`docs/SPEC.md`）；未执行 `upload` / `publish`；零外链、禁弹窗/Toast、云存档与平台主按钮全部保持不变 |
| 未覆盖项 | — | 模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果（真机安全区快照、触控与字体渲染）以抖音真机为准 |
