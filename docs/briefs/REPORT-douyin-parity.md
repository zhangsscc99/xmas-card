# 抖音小站贺卡与网页版渲染一致性验收

2026-12-14 · `feat/douyin-parity` · 基线 `main@8da35fd`

三组树体在归一化后均为 **0 个 RGBA 像素差异**。把收件人和祝福一起计入，透明图层逐像素差异最大 **3.935%**。含夜空的贺卡 SSIM 最低 **0.98076**。详情页实际显示仍会受宿主安全区影响。

[三组并排图与差异热区](../douyin-parity/side-by-side.png) · [推荐流整屏](../douyin-parity/simulator-feed.png) · [详情页整屏](../douyin-parity/simulator-detail.png)

## 共享源码

`npm run sync-shared` 从 `web/assets/` 直接复制文件到 `douyin/shared/`，将下列清单同时写入标准输出和 [SHARED.sha256](../../douyin/shared/SHARED.sha256)。测试分别读取源文件和目标文件计算摘要，核对目录、清单和文件内容。出现差异时执行 `npm run sync-shared`，禁止手改副本。

```text
1742d50c4962b321259e40e145adbc2f29ef3d5eddd77348101cbd15eeca71ec  ambient-fx.js
495af8448074af08e20004bf0a52c533e512cbe85ca2fa9ed4aada399112ef02  card-layout.js
4f6f7e55cf338525ce109536853459f93b9a55b1a09dda9feb86cbe2118eb77e  fonts.js
5350c1836ae4aaf50fec895b7a11f0211a51e5a12ab96ce7da80a06133717c2d  palettes.js
86fe2f173b34abb3684fc63d3be035e3479c8c4a76a023a39ca064f8205bb731  prng.js
dab12f1dae8a2932cbd6e33320d427925d8380ee92c1d9f45ffd08812438386a  tree-renderer.js
```

- 四个指定模块为 `palettes.js`、`prng.js`、`tree-renderer.js`、`card-layout.js`。额外同步布局和渲染直接依赖的 `fonts.js` 以及网页星尘层 `ambient-fx.js`。
- `card-data.js` 从 `BLESSING_ENTRIES` 生成分组和原云档编号，按选项组合生成稳定种子。调用 `buildTreeModel` 时传入网页字段 name、blessing、palette、font、seed。5 个网页预设加一个共享定制色 `#4CEAEA` 保留 6 个点选位置。历史配色 ID 映射到对应网页预设或定制色。
- `stage.js` 给离屏画布提供实际视口框，调用 `renderTreeCanvas`，再把其返回的布局传给 `drawHorizontalTextOnCanvas`。两端共享同一套模型、轮廓扫描、树几何和排版。DPR 同网页上限为 2。背景适配网页 CSS 的两层渐变，星尘调用 `AmbientSky`。拆信后按网页的 540 ms 和 680 ms 两段时间推进。成品图层、静态背景按需缓存。
- 删除原抖音版独立树模型、树与信封绘制、横排引擎、配色算法及重复星形路径。`grep -rnE 'createLinearGradient|drawTree|fillStar' douyin/scenes` 返回零命中。测试还扫描其他业务模块，防止不同路径下出现独立实现。
- `web/` 和 `docs/SPEC.md` 无改动。未执行上传或发布。

## 像素实测

| 收件人、祝福 | 配色、字体、种子 | 树体不同像素 / 有效像素 | 树与题字 RGBA 差异 | 含背景像素差 | 含背景 SSIM | 截图 |
|---|---|---:|---:|---:|---:|---|
| 小满 · 圣诞快乐，岁岁常安 | rose · longcang · 4231094382 | 0 / 101263 | 3.517% | 2.408% | 0.98457 | [Web](../douyin-parity/rose-web.png) · [抖音](../douyin-parity/rose-douyin.png) · [差异](../douyin-parity/rose-diff.png) |
| 林溪 · Merry Christmas! | custom-6bffc9 · yozai · 3242905741 | 0 / 98895 | 3.765% | 2.792% | 0.98076 | [Web](../douyin-parity/custom-web.png) · [抖音](../douyin-parity/custom-douyin.png) · [差异](../douyin-parity/custom-diff.png) |
| 晚风 · Love & Starlight | champagne · mashanzheng · 3026361217 | 0 / 99588 | 3.935% | 2.868% | 0.98097 | [Web](../douyin-parity/gold-web.png) · [抖音](../douyin-parity/gold-douyin.png) · [差异](../douyin-parity/gold-diff.png) |

**测量范围**　Chrome 158.0.8127.108，390×844 CSS 像素，DPR 2。测试打开本地抖音详情入口，按预设恢复选择，生成并推进至树态。将同一组参数通过网页原 URL 编码器传入 `web/index.html`，点击信封，等待网页字体和最终树态就绪。两端各取 780×1688 画面，用相同缩放器归一到 390×844。未裁剪、平移配准或遮挡题字。

**判定方法**　网页取实际树 Canvas 和 DOM 题字。抖音取详情主画布合成贺卡之后、绘制操作按钮之前的帧，并读取该帧使用的透明图层。两端排除各自的操作栏和无固定种子的飘动星尘。这里测的是同视口贺卡，使用本地详情入口的安全区兜底。真机宿主界面、拆信动效和整个推荐流不在像素分数内。

1. 树体在网页树层 alpha 非零处比较完整 RGBA，要求差异为零。另将网页树与 DOM 题字的透明截图和抖音带题字图层逐像素比较，任一 RGBA 通道不同即计差异，分母为全部 329160 像素，要求 ≤5%。
2. 含背景成图以任一 RGB 通道差值大于 1 的像素占比计算，允许 CSS 与 Canvas 合成时 1 级舍入差，要求 ≤5%。SSIM 使用全部像素亮度、8×8 局部窗口均值，保留边缘不足 8 像素的窗口，常量取 (0.01×255)² 和 (0.03×255)²，要求 ≥0.95。
3. 热区图按最大 RGB 通道绝对差放大显示，越亮差异越大。主要差异来自 DOM 和 Canvas 的题字字形、星标及光晕。模拟器整屏另附，包含宿主和按钮。

## 因为容器规则而必然不同的部分

- 推荐流只接受独立点按，点信封换色。使用宿主主按钮进入详情，样式、文案、颜色均未定制。
- 详情只点选 6 个名字、5 组共 42 句祝福，可分页和随机换句。取色在画布内展开。无自由输入、业务弹窗、Toast、自建分享或外链跳转。使用宿主云存档。
- 按 `safeArea` 和 `avoidAreas` 更新交互区域，按钮热区至少 88×88 设计单位。若题字与宿主冲突或树底触及按钮，外壳整体移动或等比收纳透明图层，不重新排字或计算树的比例。
- 容器显示 Canvas。网页题字使用共享 DOM 出口，抖音使用同模块的 Canvas 出口。网页字体为 WOFF2，抖音用 `dy.loadFont` 注册本地 TTF，沿用 3 对中英文手写搭档和 1 个界面字体。网页的其他 6 个字体选项未加入抖音预设。

### 信封的实际来源和实现取舍

网页在线信封来自 `web/index.html` 的 HTML/SVG 和 `web/assets/styles.css` 的过渡动画。`tree-renderer.js` 导出的是海报蝴蝶结，没有完整信封绘制函数。用 `npm run envelope-assets` 从原页面冻结 CSS 过渡，生成 6 套带透明度的 9 帧图集及原网页姓名字层。两场景复用图集，运行时只做贴图和透明度合成。连续定制色的信封选最接近的离线图集，丝带颜色和动画采样可能与网页不同。贺卡树体和夜空始终使用实际定制色。该取舍未计入树态像素分数。

## 机器验收和复跑

在仓库根目录用 Node 22 和 `npm ci` 安装验收依赖。macOS 使用已安装的 Chrome，其他环境可设 `CHROME_PATH` 或运行 `npx playwright install chromium`。依赖只用于本地验收和生成素材。

| 验收项 | 结果 |
|---|---|
| `node --test` | 根目录和 `douyin/` 均为 16/16。原 13 项接入共享接口和真实光栅画布，新增哈希、无独立绘制、实时像素与 SSIM 3 项 |
| `npm run parity` | 重新生成三组原图、热区及并排图，输出逐组指标 |
| `douyin-interact-bridge-cli check douyin --json` | 抖音小站CLI 1.2.0，退出 0，`ok: true`，`errors: []`，容器探针 passed。对最终 ZIP 再检查亦通过 |
| 产物 | 解压 2,084,440 B，主包 2,033,596 B，详情分包 50,844 B，ZIP 1,611,551 B |
| ZIP SHA-256 | `4be59f7c6492d64dbfc4e81fe0177a1793c9b5dfcbf974571f3c0173948fed5e` |
| 外链 | 业务外链及远程资源 0。扫描 ZIP 文本文件，只有 CLI 生成的 game.js 内部虚拟源 game.local、平台云档接口和 OFL 许可文本含网址 |
| `douyin-interact-bridge-cli preview douyin --no-open` | 本地入口 HTTP 200。无头模拟器在同一代码指纹的最终 ZIP 上出画，双 DPR 各 12 步通过，往返和独立详情冷启动通过，运行错误为空 |

[模拟器用例](../douyin-parity/actions.json) 覆盖推荐流换色、收件人、定制配色、色相、英文分组与选句、封存、拆信、成树和合上信封。模拟器推荐流首帧非黑比例 0.588、亮度标准差 43.1，详情冷启动为 0.630 和 45.0。显式就绪回调分别为 10 ms 和 15 ms，仅代表模拟器观测。

```sh
S="$HOME/.agents/skills/douyin-interact-bridge-skill/scripts/web-preview.sh"
T="$(mktemp -d)"
douyin-interact-bridge-cli pack douyin --out "$T/card.zip" --json
bash "$S" selftest "$T/card.zip" --scene feed --dpr both --actions docs/douyin-parity/actions.json --evidence "$T/feed"
bash "$S" selftest "$T/card.zip" --scene detail --dpr 1 --evidence "$T/detail"
```

### CLI 的 12 条非阻断提醒

| 位置 | 提醒与处理 |
|---|---|
| shared/card-layout.js:849 | h5.dom-text。共享文件保留网页 DOM 出口，抖音调用 Canvas 出口 |
| shared/SHARED.sha256 | h5.unknown-type。只用于仓库校验，CLI 不将清单装包 |
| shared/tree-renderer.js:556 | canvas2d.review-gradient-fill-opacity。树层独立离屏合成，原生宿主渐变透明度需真机复核 |
| shared/card-layout.js:765 | perf.canvas2d-shadow-blur。共享题字用阴影，树态成品缓存后复用 |
| shared/tree-renderer.js:439 | perf.canvas2d-per-frame-gradient。展开时调用原渲染，稳定后不再每帧重建渐变 |
| shared/tree-renderer.js:900 | perf.canvas2d-shadow-blur。海报蝴蝶结源码保留，信封播放离线图集 |
| chunk-I5Y75MMW.js:2394、3016，index.js:341、380、478 | 5 条 api.escape。离屏上下文、画布、安全区对象跨函数传递，静态检查无法完整追踪 |
| index.js:449 | api.ignored。模拟器忽略振动，调用前检查宿主能力 |

模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果以真机为准。未验证真机字体、手势避让、渐变透明度、拆信性能和真实云档服务。
