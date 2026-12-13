# 交付报告 · 保存链路加固（`feat/save-hardening`）

## 1. 问题根因与修复概览

在暴露了 `navigator.share` / `navigator.canShare` 但调用 `navigator.share()` 后 Promise 永不 settle 的运行环境（桌面 Chrome headless 移动模拟、部分静默吞掉分享面板的 WebView）中，原 `handleSavePng` 会无限期 `await navigator.share(...)`，导致 `#btn-save-png` 一直卡在「生成中…」禁用态，既无分享弹窗也不降级。

本轮在分支 `feat/save-hardening`（基于 `main` `631a05f`，工作树 `/Users/wangyuting/xmas-card-harden`）完成以下四项加固：

1. **`navigator.share` 超时竞态 + 统一非取消降级**（[`web/assets/app.js`](../../web/assets/app.js)）：
   - 新增 `invokeShareWithTimeout(shareData, SHARE_TIMEOUT_MS)`，使用 `Promise.race` 为 `navigator.share` 增加 **`1500ms`** 超时保护（`ShareTimeoutError`），计时器在 `finally` 中及时清理，并对原始 `sharePromise` 挂载 `.catch(() => {})` 避免超时后的迟发拒绝触发 `unhandledrejection`。
   - 选用 `1500ms` 竞态阈值确保「点击按钮 → 导出 1080×1920 PNG → 超时触发 → 转码并渲染 `#save-preview-modal`」端到端总耗时稳定控制在 **1.92s 左右（≤ 2.5s）**。
   - 无论 `share()` 超时未 settle 还是抛出非 `AbortError`（如 `NotAllowedError`、WebView 拒绝），均自动降级到「全屏预览 + 长按保存」（`#save-preview-modal`，原图 1080×1920），弹出对应提示（超时：`系统分享无响应，请长按图片保存`；其他降级：`请长按图片保存`），并在 `finally` 中无条件恢复按钮文案与可点状态。
2. **`AbortError`（用户取消分享）精准反馈**（[`web/assets/app.js`](../../web/assets/app.js)）：
   - 捕获 `err.name === 'AbortError'` 后不弹出预览层，立即恢复按钮文案为「保存贺卡图」并解除禁用，Toast 提示 `已取消分享，可再次点击保存`。
   - 同时引入 `saveOpSeq` 与 `cachedPoster`（按当前 `currentModel` 键控，切卡/返表单自动失效）防重入与防跨屏串态，并让多次预览/保存复用到同一张确定性 1080×1920 成图。
3. **保存区常驻「预览 / 长按保存」入口**（[`web/index.html`](../../web/index.html)、[`web/assets/styles.css`](../../web/assets/styles.css)、[`web/assets/app.js`](../../web/assets/app.js)）：
   - 在树态底部保存区新增常驻按钮 `#btn-preview-save`（文案 **`预览 / 长按保存`**），与主操作 **`保存贺卡图`**（`#btn-save-png`）及 **`分享链接`**（`#btn-share-link`）三者文案清晰区分。
   - 点击 `#btn-preview-save` 直接打开 1080×1920 全屏预览层（不触发 `navigator.share` 或 `<a download>`），即使系统分享已成功也可随时再次点击进入预览长按保存。
   - `390×844` 实测尺寸 `358×44 px`（`y=790`，底边 `834 ≤ 844`），高度 `≥ 44px`、与主操作行无重叠；同步将树态 `.toast` 抬升至 `bottom: calc(146px + var(--safe-bottom))` 并加 `pointer-events: none`，避免遮挡或拦截保存区按钮点击。
4. **Playwright 自动化加固断言**（[`web/e2e/xmas-card.spec.mjs`](../../web/e2e/xmas-card.spec.mjs) 用例 7）：
   - **7a（永不 resolve mock）**：mock `navigator.share` 返回 `new Promise(() => {})` → 断言 **2.5s 内**出现 `#save-preview-modal`、`#save-preview-img` 加载完成且自然尺寸 `1080×1920`、`#btn-save-png` 解除禁用并恢复为「保存贺卡图」、Toast 含「请长按图片保存」、零报错。
   - **7b（`AbortError` mock）**：mock `navigator.share` 抛 `DOMException(..., 'AbortError')` → 断言不弹出 `#save-preview-modal`（等待 200ms 复核仍隐藏）、按钮恢复为「保存贺卡图」且可点、Toast 含「取消」与「可再次点击」、零报错。
   - **7c（正常 resolve mock + 常驻入口复测）**：校验保存区三按钮文案唯一且 `≥ 44px` 无重叠 → mock `navigator.share` 正常 resolve → 断言成功 Toast（「已调用分享」）、无预览层、按钮恢复 → 紧接着点击 `#btn-preview-save` → 断言打开 `1080×1920` 预览层且未二次触发 `navigator.share`、按钮文案恢复、点击遮罩正常关闭。

---

## 2. 机器验收结果（`npx playwright test --repeat-each=3`，默认 workers）

执行命令：`cd web && npx playwright test --repeat-each=3`（默认 `workers: 1`、`retries: 0`）。

| 验收项 | 规格 / 断言要求 | 3 轮连跑实测结果（21/21 全绿） | 结论 |
| --- | --- | --- | :---: |
| 全量 3 连跑稳定性 | `npx playwright test --repeat-each=3` 默认 workers 全绿 | **21 passed (5.9m)**，零失败、零重试 | PASS |
| 7a：`share()` 永不 resolve 超时降级 | `≤ 2500ms` 出现 `#save-preview-modal`（`img 1080×1920`）且按钮文案恢复 | 3/3 轮命中：端到端耗时 **`1926ms / 1916ms / 1937ms`（均 ≤ 2500ms）**，`1080×1920`，按钮恢复「保存贺卡图」，Toast 含「请长按图片保存」 | PASS |
| 7b：`share()` 抛 `AbortError` | 不出现预览、按钮恢复、Toast 提示取消 | 3/3 轮命中：`#save-preview-modal` 始终隐藏，按钮恢复「保存贺卡图」，Toast 含「取消」与「可再次点击」 | PASS |
| 7c：`share()` 正常 resolve + 常驻预览入口 | 成功 Toast、按钮恢复；分享成功后点 `#btn-preview-save` 仍可进预览 | 3/3 轮命中：成功 Toast 含「已调用分享」，按钮恢复；保存区按钮 `358×44@y790`（`≥ 44px`、零重叠）；再点 `#btn-preview-save` 打开 `1080×1920` 预览且不重复调用 `share()` | PASS |
| 原有用例 1–6 全量回归 | 首屏 `<1.2MB`、拆信 `≤2.5s`、零压树、9 字体、定制色、iOS 三档、树态双按钮 | 18/18 全部稳定通过：首屏 **`571,409 B`（558.0 KB < 1.2 MB）**、拆信 `1349–1367ms ≤ 2500ms`、实屏与成图压树像素 `0`、9/9 字体 hash 唯一、`console.error = 0` | PASS |

### 原始实测关键日志

```text
$ cd web && npx playwright test --repeat-each=3
Running 21 tests using 1 worker

# Repeat 1
[METRICS-MAIN] firstLoadBytes=571409 openDurationMs=1351 treeBox=367x547 treeWidthRatio=94.0% centerOffset=0.00% liveOverlapPx=0 liveGapPx=32.39 posterOverlapPx=0 posterGapPx=42.44 minGlyphContrast=15.18:1(p90=15.18:1) posterBytes=2913456 posterRibbonLit=51.1% consoleErrors=0
[METRICS-IOS-SAVE] iosShareFile=image/png(2814171B,1080x1920) iosPreviewFallback=1080x1920(hint="长按图片 → 存储到照片") iosShareRejectDegrade=1080x1920 desktopDownload=2814171B(1080x1920) treeButtons(remake=104x44@16,env=104x44@270,gap=150px)
[METRICS-SAVE-HARDENING] hungFallbackMs=1926ms(<=2500ms,1080x1920) abortModalHidden=true resolveOkCalls=1 postSharePreview=1080x1920 previewBtn=358x44@y790

# Repeat 2
[METRICS-SAVE-HARDENING] hungFallbackMs=1916ms(<=2500ms,1080x1920) abortModalHidden=true resolveOkCalls=1 postSharePreview=1080x1920 previewBtn=358x44@y790

# Repeat 3
[METRICS-SAVE-HARDENING] hungFallbackMs=1937ms(<=2500ms,1080x1920) abortModalHidden=true resolveOkCalls=1 postSharePreview=1080x1920 previewBtn=358x44@y790

  21 passed (5.9m)
```

---

## 3. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何部署操作。
- 延续零 UA 探测原则（`web/assets/` 中 `userAgent` 命中数为 `0`）。
- 使用仓库配置作者身份提交至分支 `feat/save-hardening` 并推送 `origin feat/save-hardening`（未添加 co-author）。
