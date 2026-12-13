# 交付报告 · iOS 保存到相册三档能力探测 + 树态双按钮不互斥（feat/ios-save）

## 1. 给用户的一句话说明（iPhone 上点哪一步能进相册）

> **在 iPhone 上点「保存贺卡图」后：若弹出系统分享面板，点一下里面的「存储图像」即直接存入相册；若当前处于 HTTP 或微信/抖音内置浏览器，画面会弹出 1080×1920 高清预览图，直接「长按图片 → 存储到照片」即可进相册。**

---

## 2. 交付概览

本轮在 `~/xmas-card-ios`（分支 `feat/ios-save`，基于 `main`）完成两项核心改动，并完整保留既有分享链接、竖排文字、9 款字体、自定取色板、蝴蝶结信封与短祝福（≤16 字）设定：

1. **按能力探测的三档 PNG 保存策略（零 UA 猜测）**（[`web/assets/app.js`](../../web/assets/app.js)、[`web/index.html`](../../web/index.html)、[`web/assets/styles.css`](../../web/assets/styles.css)）：
   - 先通过 `exportPosterPngBlob(currentModel)` 生成 1080×1920 PNG `Blob` 并构造标准 `new File([blob], fileName, { type: 'image/png' })`；
   - **全程不使用 `navigator.userAgent` 猜测设备**，完全按浏览器能力分级判定：

| 档位 | 能力探测条件 | 执行动作 | 画面内 Toast 文案 | 覆盖场景 |
| :---: | --- | --- | --- | --- |
| **桌面直下档** | `matchMedia('(hover: hover) and (pointer: fine)')` 且非 `(pointer: coarse)`、`maxTouchPoints === 0` 且 `'download' in HTMLAnchorElement.prototype` | `<a download>` + ObjectURL 快速下载 PNG | `已保存 1080×1920 圣诞贺卡图` | 桌面 Chrome / Safari / Edge / Firefox（即使 macOS Chrome 暴露 `canShare` 仍走直下） |
| **一档：Web Share 文件分享** | 触屏/移动端优先探测 `typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [pngFile] })` | 调用 `navigator.share({ files: [pngFile], title, text })` 唤起系统分享面板 | 成功：`已调用分享，点「存储图像」即可进相册`；用户取消（`AbortError`）：`已取消分享，可再次点击保存` | iPhone Safari（HTTPS）等支持文件分享的移动端浏览器；若发生非 `AbortError` 异常（如 `NotAllowedError` / WebView 拒绝），自动无缝降级至二档预览层 |
| **二档：全屏预览 + 长按保存** | 触屏端 `canShare({ files })` 不可用 / 返回 `false`，或一档分享发生非取消异常时 | 将 PNG 转为 `data:image/png;base64,...` 渲染至全屏预览层 `#save-preview-modal`（`<img>` 原尺寸 1080×1920，显式开启 `-webkit-touch-callout: default`），展示「长按图片 → 存储到照片」；点遮罩 / 右上角 `✕` / `Esc` 关闭 | `请长按图片保存` | iPhone Safari（HTTP 如 `http://openfolio.uk/xmas/`）、微信/抖音内置 WKWebView 等所有无法直下进相册的移动端环境（绝不在 iOS 上尝试 `<a download>`） |

   - 分享链接（`#btn-env-share`、`#btn-share-link`、`#share-modal`）保持原样未受影响。

2. **树态双按钮同时可用不互斥（1.5 节）**（[`web/index.html`](../../web/index.html)、[`web/assets/app.js`](../../web/assets/app.js)）：
   - 拆开信封进入树画面后，顶部导航栏同时常驻 **`#btn-tree-remake`（「重新制作」，左上）** 与 **`#btn-tree-envelope`（「合上信封」，右上）**；
   - 点击「重新制作」无需先合上信封，直接调用 `enterComposeState({ resetUrl: true, prefillFromCurrent: true })` 回到 `body[data-state="compose"]`，与合上信封后再点 `#btn-env-edit` 的回填语义 **100% 一致**（保留名字、祝福、配色/定制色、字体与列序）；
   - 点击「合上信封」仍调用 `enterEnvelopeState(currentCard, { syncUrl: false })` 回到 `body[data-state="envelope"]`；
   - `390×844` 实测几何：`#btn-tree-remake` 为 `104×44 px`（`x=16`），`#btn-tree-envelope` 为 `104×44 px`（`x=270`），两按钮水平净距 **`150 px`**，全部位于安全区内、可点高度均 `≥ 44px`、互不遮挡、无新增业务弹窗。

---

## 3. 机器验收结果（`npx playwright test --repeat-each=3`，默认 workers）

执行命令：`cd web && npx playwright test --repeat-each=3`（仓库默认 `workers: 1`、`retries: 0`）。

| 验收项 | 规格要求 | 3 轮连跑实测结果（18/18 全绿） | 结论 |
| --- | --- | --- | :---: |
| 默认命令 3 连跑稳定性 | `npx playwright test --repeat-each=3` 稳定全绿 | **18 passed (5.5m)**，零失败、零重试 | PASS |
| iOS 模拟上下文 `navigator.share` mock | `hasTouch` + iOS UA，传参含 1 个 `image/png` 文件 | 3/3 轮命中：`files.length === 1`、`type === 'image/png'`、`1080×1920`、`2,814,171 B (> 80KB)`、Toast 含「已调用分享」 | PASS |
| iOS 模拟上下文 `canShare=false` 降级 | 弹出全屏预览层、`<img>` 1080×1920、提示含「长按」、点遮罩关闭 | 3/3 轮命中：`#save-preview-modal` 可见、`naturalWidth=1080 / naturalHeight=1920`、提示文案「长按图片 → 存储到照片」、Toast 含「请长按图片保存」、点击遮罩关闭生效 | PASS |
| `navigator.share` 拒绝自动降级（加测） | 非 `AbortError`（`NotAllowedError`）无缝降级预览层 | 3/3 轮命中：自动弹出 `1080×1920` 预览层，零 `console.error` | PASS |
| 桌面上下文直下下载 | `waitForEvent('download')` 拿到 `1080×1920`、`> 80KB` PNG | 3/3 轮命中：`1080×1920`、`2,814,171 B (> 80KB)`，无预览层弹出，Toast 正常 | PASS |
| 树态双按钮不互斥（1.5 节） | 同时可见可点、`≥44px`、安全区内不遮挡；点「重新制作」直达 `compose`（与合上信封后再点语义一致）；点「合上信封」回 `envelope` | 3/3 轮命中：`remake=104×44@16`、`env=104×44@270`、间距 `150px`；直点回 `compose` 且表单回填字段与合信封路径完全一致；点「合上信封」回 `envelope` | PASS |
| 原有 15 项核心验收全部保留 | 字体 / 定制色 / 零压树 / 短祝福 / 子路径 MIME / 首屏 `<1.2MB` / `console.error=0` | 15/15 全部稳定通过：首屏 **`565,443 B`（552.2 KB < 1.2 MB）**、拆信 `1351–1366ms ≤ 2500ms`、实屏与成图文字压树像素均为 `0`、9/9 字体 hash 唯一、`console.error = 0`、零外链 | PASS |

### 原始实测日志摘要

```text
$ cd web && npx playwright test --repeat-each=3
Running 18 tests using 1 worker

[METRICS-MAIN] firstLoadBytes=565443 openDurationMs=1353 treeBox=367x547 treeWidthRatio=94.0% centerOffset=0.00% liveOverlapPx=0 liveGapPx=35.7 liveTreeLit=28.0% liveTextArea=5.0% posterOverlapPx=0 posterGapPx=42.72 posterTreeLit=33.4% posterTextArea=6.1% minGlyphContrast=15.18:1(p90=15.18:1) posterBytes=2924352 posterRibbonLit=51.1% consoleErrors=0
  ✓   1 …蝴蝶结信封拆信(<=2.5s)、94%居中树与逐字对比度、1080x1920成图丝带 (2.7s)
[METRICS-CUSTOM] sameHash=b604be789a4f==b604be789a4f hslDistinct=4/4 extremes=[纯黄#ffff00(bgLum=0.011,textCR=16.13,accentCR=14.88,glyphMin=11.94/11.94); 纯蓝#0000ff(bgLum=0.0034,textCR=17.67,accentCR=9.88,glyphMin=12.4/12.4); 近黑#050505(bgLum=0.004,textCR=17.68,accentCR=9.58,glyphMin=11.94/11.94); 近白#fafafa(bgLum=0.0092,textCR=16.25,accentCR=8.87,glyphMin=12.77/12.77)] invalidFallback=6/6->rose
  ✓   2 …实时预览、同链接同hash、改H/S/L异hash、极端色对比度与非法值回退 (34.1s)
[METRICS-HASH] presetsUnique=5/5 base=c67a7c8a2097 posterRtl=c8d15bb5ab47 posterLtr=53fc5ea0fa46
  ✓   3 …性与差异性（6 个现有配色完整保留 + 名字/颜色/祝福/列序异 hash） (21.2s)
[METRICS-FONTS] unique=9/9 longcang:e11676f3a8 yozai:9230d52ede mashanzheng:8ccb9522c8 wenkai:d5aab52494 serif:284251b2b9 sans:c0d89ecbeb kuaile:80baefafb2 zhimang:445fe0de3c smiley:b6c7e80a96
  ✓   4 …套字体验收: 9 款字体全部加载生效无 tofu、成图像素 hash 两两不同 (22.9s)
[METRICS-STRESS] 16+16_390x844(tree=367x548,ratio=94.0%,overlapPx=0,gapPx=20.5,recFont=19.8px,blessFont=15.8px,cols=1,minCR=14.87/14.87) 16+16_1080x1920_poster(tree=1010x1495,ratio=93.5%,overlapPx=0,gapPx=35.78,recFont=47.8px,blessFont=38.3px) 16+16_1080x1920_live(overlapPx=0,gapPx=28.23) trunc41->16=PASS legacy40->16=PASS
  ✓   5 …与旧长链降级 + 390x844与1080x1920实屏/成图及 /xmas/ 子路径验收 (15.8s)
[METRICS-IOS-SAVE] iosShareFile=image/png(2814171B,1080x1920) iosPreviewFallback=1080x1920(hint="长按图片 → 存储到照片") iosShareRejectDegrade=1080x1920 desktopDownload=2814171B(1080x1920) treeButtons(remake=104x44@16,env=104x44@270,gap=150px)
  ✓   6 …canShare=false 全屏预览长按层、桌面直接下载）+ 树态双按钮不互斥 (12.8s)

  ... (Repeat 2 & Repeat 3 全部 12 项同样全绿，关键像素 hash 与指标 100% 一致) ...

  18 passed (5.5m)
```

---

## 4. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何部署操作。
- 零 UA 探测（`web/assets/` 中无任何 `userAgent` 引用），完全基于能力探测分级。
- 仅使用仓库配置作者身份提交至分支 `feat/ios-save` 并推送 `origin feat/ios-save`（未添加 co-author）。
