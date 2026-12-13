# 车道任务书 · iOS 保存到相册 + 树态按钮不互斥

## 0. 用户原话

> 「刚刚用了苹果手机 发现保存贺卡图没有保存到相册 为什么」

诊断（已确认的现状）：`#btn-save-png` 走的是 `<a download>` + blob 下载。**iOS Safari 不支持把 blob 下载直接写进「照片」**：要么落在「文件」App，要么什么都不发生；微信/抖音内置浏览器更是直接拦下载。所以按钮在 iPhone 上等于没生效。

## 1. 本轮目标：让 iPhone 用户真的把 1080×1920 贺卡图存进相册

必须实现**分级策略**（按能力探测，不要按 UA 猜）：

1. **优先 `navigator.share({ files: [File] })`**：先生成 PNG File（`new File([blob], 'xmas-card.png', {type:'image/png'})`），用 `navigator.canShare({files:[file]})` 探测；可用就走系统分享面板——iOS 上用户点「存储图像」即进相册。
2. **不可用时退化为「预览 + 长按保存」**：把 PNG 渲染成全屏预览层（`<img>` 显示 dataURL/blob），层内明确提示「长按图片 → 存储到照片」；点遮罩关闭。这个面板不是业务弹窗违规问题（那是抖音容器的规则，H5 不受限），但样式要与现有分享面板一致。
3. **桌面/安卓 Chrome 保留** 原 `<a download>` 快速下载路径（探测下载能力后再选，不要在 iOS 上尝试 download）。
4. 三条路径都要有：保存成功/失败时给出画面内 toast 文案（区分「已调用分享」「请长按图片保存」）。
5. 分享链接那条不受影响。


## 1.5 同轮一起修：树态按钮不该互斥（用户原话）

> 「我点了那个解开信封之后啊 我那个重新生成怎么就消失了？我认为它两个按钮不应该互相冲突啊…我解开信封，那我还可以立即回去重新制作的呀，就是我发现这个按钮要合上信封之后才能点」

- 拆开信封进入树画面后，**「重新制作」和「合上信封」必须同时可用**，不需要先合上信封。
- 「重新制作」= 回到填写态（名字/祝福/配色/字体/定制色保留为当前值，可直接改；或按你现有语义「清空重来」—— 保持与合上信封后再点重新制作的行为**完全一致**，不要出现两套语义）。
- 「合上信封」= 回到信封态（原行为不变）。
- 390×844 下两个按钮都在安全区内、互不遮挡、可点高度 ≥44px；不新增业务弹窗。
- Playwright 断言：树态下两个按钮同时可见可点；点「重新制作」直接回到 compose 态（`body[data-state="compose"]`），不需要先点「合上信封」；点「合上信封」仍回到 envelope 态。

## 2. 机器验收（自己跑，数字进报告）

1. Playwright 断言：在 `hasTouch` + iOS UA 模拟上下文中点保存 → `navigator.share` 被 mock 时调用参数含 1 个 `image/png` 文件；`navigator.canShare` 返回 false 时出现预览层且 `<img>` 的 naturalWidth=1080/naturalHeight=1920，提示文案含「长按」。
2. 桌面上下文仍走下载（`waitForEvent('download')` 拿到 1080×1920、>80KB 的 PNG）。
3. 原有断言全部保留：15 项 `npx playwright test --repeat-each=3` 默认 workers 稳定全绿（字体/定制色/零压树/短祝福/子路径 MIME）。
4. `console.error` = 0，首屏仍 <1.2MB。
5. 树态两个按钮同时可用（见 1.5 节断言）通过。

## 3. 提交

- worktree `~/xmas-card-ios`，分支 `feat/ios-save`（从 main 起）。
- 作者用仓库配置身份，不加 co-author；`git push origin feat/ios-save`。
- 不要动 `douyin/`，不改 `docs/SPEC.md` 已定死设定，不部署。
- 报告 `docs/briefs/REPORT-ios-save.md`：三档策略的判定逻辑、mock 测试输出、以及「iOS 上用户点哪一步能进相册」的一句话说明（我要拿去回用户）。
