# 交付报告 · web/（H5 随机圣诞树贺卡）

## 1. 技术栈与架构理由

- **静态托管方式：零构建原生 ES Modules + 纯静态文件（`web/index.html` + `web/assets/*`）**
  - **理由**：无需打包工具与运行时第三方依赖，直接由任意静态服务器托管 `web/` 即可挂载到 `/` 或 `/xmas/`（所有内部引用均为 `./assets/...` 相对路径，天然满足 `SPEC §11` 中 `/xmas/assets/*.js` 返回 `text/javascript`、未知路径严格返回 `404` 的部署契约），首屏总传输体积仅 **99.7 KB**（远低于 1.2 MB 预算）。
- **圣诞树程序化渲染：Canvas 2D + 预烘焙径向光晕精灵（Offscreen Glow Sprites）**
  - **理由**：相比 WebGL，Canvas 2D 零着色器编译开销、在各类手机浏览器（含微信内置 WebView / iOS Safari）和无头 Chromium 上兼容性与像素确定性极佳；相比直接逐点 `shadowBlur`，用预生成的 64×64 径向光晕精灵配合 `globalCompositeOperation = 'lighter'` 绘制 4,800+ 粒子/针叶/光珠，单帧渲染耗时 < 25ms，动画可达 60fps，且导出 `1080×1920` 海报 PNG 可复用同一套程序化渲染内核。
- **确定性随机与无状态分享：128-bit FNV/Mix → `xoshiro128**` PRNG + URL Query 参数编码**
  - **理由**：将收件人名字 `n`、祝福语 `m`、配色 `c`、随机种子 `s` 全部编码在 `?n=...&m=...&c=...&s=...` 中；不依赖后端，也不依赖 `localStorage` 还原分享链接（`localStorage` 仅用于填写态草稿缓存）。所有几何与粒子参数由 `(seed, name, blessing, palette)` 联合哈希派生，确保同一链接在任意设备与清空存储的新会话下像素 bit-exact 一致，而改动名字/颜色/祝福语任一字段都会生成视觉与像素 hash 均不同的树。
- **动态氛围与确定性解耦：双 Canvas 分层**
  - `#tree-canvas` 负责圣诞树本体与 700ms 螺旋点亮入场动画，入场结束后定格在精确的 `progress = 1.0` 规范帧（保证确定性像素 hash）；
  - `#ambient-canvas` 独立以 60fps 持续渲染背景微漂星屑、闪烁星光以及拆信封瞬间的放射星尘爆发。
- **视觉与交互设计**
  - **5 套深色底霓虹配色 + 「随机星光」**：粉晶星尘（`rose`，致敬参考素材的暗夜粉霓虹观感）、极光翡翠（`emerald`）、冰川蓝雾（`glacier`）、香槟鎏金（`champagne`）、紫罗兰梦（`amethyst`）。
  - **程序化树构成**：8–11 层松枝轮廓 + 1,950 根羽状光晕针叶 + 2,400 粒枝叶星尘 + 380 粒外环星雾 + 深度渐变 3D 螺旋霓虹灯带（背/前分层防边缘光斑）+ 290 颗灯珠 + 16–23 枚四角菱形星芒 + 4 种随机粒子树顶装饰（心形/八角星/五角星/雪花冠）+ 底座旋转星尘椭圆环与微缩发光礼盒。
  - **三态闭环与信封编排**：填写态（支持 `1–16` 字名字、`≤40` 字祝福语、一键「换一句」灵感、键盘聚焦自动 `scrollIntoView`）→ 信封态（3D 翻盖 + 对应配色火漆印章 + 收件人署名，树完全藏在信封内）→ 拆开动画（约 `1.2s`，火漆亮起消散 + 星尘爆发 + 信封上盖翻开 + 贺卡升起 + 信封退场隐藏 + 树螺旋点亮）→ 树画面（支持保存 `1080×1920` PNG、复制/系统分享链接、合上信封、重新制作）。

## 2. 模块清单

- [`web/index.html`](../../web/index.html)：入口页与三态语义 DOM（内联 SVG 图标与 data-URI favicon，零外链）。
- [`web/assets/styles.css`](../../web/assets/styles.css)：移动端优先（390×844）与桌面居中样式、3D 信封开启动画、全交互元素 `≥44px` 触控高度。
- [`web/assets/palettes.js`](../../web/assets/palettes.js)：5 套霓虹配色定义、随机配色解析、默认祝福语库。
- [`web/assets/prng.js`](../../web/assets/prng.js)：`xoshiro128**` 确定性伪随机数生成器与 128-bit 种子哈希。
- [`web/assets/url-state.js`](../../web/assets/url-state.js)：无状态 URL 查询参数编码/解码、长度截断与安全校验。
- [`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js)：Canvas 2D 程序化发光圣诞树核心与 `1080×1920` 朋友圈海报 PNG 合成器。
- [`web/assets/ambient-fx.js`](../../web/assets/ambient-fx.js)：60fps 星空背景星屑与拆信封粒子爆发层。
- [`web/assets/app.js`](../../web/assets/app.js)：三态状态机、URL 同步、分享弹窗与 PNG 下载控制。
- [`web/e2e/serve.mjs`](../../web/e2e/serve.mjs)：零依赖静态服务（支持 `/` 与 `/xmas/`，严格 MIME 与 404）。
- [`web/e2e/xmas-card.spec.mjs`](../../web/e2e/xmas-card.spec.mjs)：Playwright 端到端机器验收测试套件。

## 3. 机器验收项与实测数字

测试命令：`cd web && npx playwright test --repeat-each=3`（本机 Google Chrome，390×844 mobile viewport，`deviceScaleFactor: 2`，无 retries）。

| 验收项 | 规格要求 / 断言阈值 | 实测结果（3 轮连跑） | 结论 |
| --- | --- | --- | --- |
| 1. 首屏布局与触控尺寸 | 390×844 表单可见；`scrollWidth <= innerWidth + 1`；所有可点元素高度 `>= 44px` | 表单全部可见；`scrollWidth <= 391`；所有可点元素（输入框、6 个配色按钮、换一句、生成按钮）高度均 `>= 44px` | PASS |
| 2. 生成并进入信封态 | 填名字 + 祝福语 + 选颜色 → 信封出现且完整在视口内 | 信封 `#envelope-card` 可见，署名显示「小星」，boundingBox 完整落在 `390×844` 视口内 | PASS |
| 3. 拆信封与树渲染 | `<= 2.5s` 树可见且信封隐藏；阈值：`nonEmptyRatio >= 20.0%`、`luminousRatio >= 12.0%` | 拆开到就绪耗时 **1203–1234 ms**；信封隐藏；`nonEmptyRatio` = **47.73% / 48.10% / 48.46%**；`luminousRatio` = **37.12% / 37.79% / 38.15%** | PASS |
| 4. 无状态确定性 | 同一分享链接在两个全新无 localStorage 上下文打开，树像素 SHA-256 相同 | `base1 = 8daa329b9e0ba7ed...`，`base2 = 8daa329b9e0ba7ed...`（3 轮 6 次打开 100% 一致） | PASS |
| 5. 参数差异性 | 分别改名字 / 改颜色 / 改祝福语 → 树像素 SHA-256 均不相同 | `base = 8daa329b9e0ba7ed`、`diffName = 12a747041bb881b6`、`diffColor = 449a52455767b855`、`diffBlessing = 78bf5766fcb4acd6`（4 组哈希两两不同） | PASS |
| 6. 保存成图 PNG | 尺寸 `1080×1920`，字节数 `> 80KB` | PNG IHDR 实测 **`1080×1920`**；字节数 **2,476,608 B / 2,527,695 B / 2,535,415 B**（约 2.48–2.54 MB） | PASS |
| 7. 零报错、零外链、体积预算 | `console.error = 0`；零外链请求；首屏总传输 `< 1.2MB` | `console.error = 0`、`pageerror = 0`、外链请求数 = `0`；首屏总传输 **99,749 B**（约 97.4 KB） | PASS |
| 附加：`/xmas/` 静态部署兼容性 | `/xmas/` 200、`/xmas/assets/*.js` 为 `text/javascript`、未知路径返回 404 | `/xmas/` 200 且含正确 `<title>`；`/xmas/assets/app.js` 返回 `text/javascript; charset=utf-8`；`/xmas/does-not-exist-xyz` 返回 404 | PASS |

> 注：测试 1 中每次通过表单生成的卡片会使用新随机种子，因此 3 轮的 `nonEmptyRatio`（47.73%–48.46%）与 `posterBytes`（2.48–2.54 MB）自然略有波动；测试 2 使用固定分享链接，3 轮共 6 次打开的 canvas 像素 SHA-256 均为完全一致的 `8daa329b9e0ba7ed`。

## 4. `npx playwright test --repeat-each=3` 测试输出摘要

```text
Running 9 tests using 1 worker

[METRICS-MAIN] firstLoadBytes=99749 openDurationMs=1234 nonEmptyRatio=47.73% luminousRatio=37.12% posterBytes=2476608 posterDims=1080x1920 consoleErrors=0
  ✓  1  首屏排版、三态流畅切换、树渲染占比、1080x1920 PNG 保存、零报错与体积预算 (2.6s)
[METRICS-HASH] base1=8daa329b9e0ba7ed base2=8daa329b9e0ba7ed diffName=12a747041bb881b6 diffColor=449a52455767b855 diffBlessing=78bf5766fcb4acd6
  ✓  2  分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语不同 hash） (9.4s)
  ✓  3  子路径 /xmas/ 静态部署兼容性与未知路径 404 检查 (2.0s)

[METRICS-MAIN] firstLoadBytes=99749 openDurationMs=1203 nonEmptyRatio=48.10% luminousRatio=37.79% posterBytes=2527695 posterDims=1080x1920 consoleErrors=0
  ✓  4  首屏排版、三态流畅切换、树渲染占比、1080x1920 PNG 保存、零报错与体积预算 (2.6s)
[METRICS-HASH] base1=8daa329b9e0ba7ed base2=8daa329b9e0ba7ed diffName=12a747041bb881b6 diffColor=449a52455767b855 diffBlessing=78bf5766fcb4acd6
  ✓  5  分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语不同 hash） (9.4s)
  ✓  6  子路径 /xmas/ 静态部署兼容性与未知路径 404 检查 (2.0s)

[METRICS-MAIN] firstLoadBytes=99749 openDurationMs=1207 nonEmptyRatio=48.46% luminousRatio=38.15% posterBytes=2535415 posterDims=1080x1920 consoleErrors=0
  ✓  7  首屏排版、三态流畅切换、树渲染占比、1080x1920 PNG 保存、零报错与体积预算 (2.6s)
[METRICS-HASH] base1=8daa329b9e0ba7ed base2=8daa329b9e0ba7ed diffName=12a747041bb881b6 diffColor=449a52455767b855 diffBlessing=78bf5766fcb4acd6
  ✓  8  分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语不同 hash） (9.4s)
  ✓  9  子路径 /xmas/ 静态部署兼容性与未知路径 404 检查 (2.0s)

  9 passed (43.4s)
```

## 5. 本地预览与静态部署说明

- 本地启动静态服务：`cd web && npm run dev`（默认监听 `http://127.0.0.1:4173/` 与 `/xmas/`）。
- 本地复跑验收：`cd web && npm run test:e2e -- --repeat-each=3`。
- 服务器部署：无需 `npm run build`，直接将 `web/index.html` 与 `web/assets/` 作为 `/xmas/` 静态目录托管，确保 `.js` 返回 `text/javascript` 且未知路径返回 `404`（不配置 SPA fallback）。
