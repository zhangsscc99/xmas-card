# 车道任务书 · 抖音版 = 网页版同一份渲染代码（直接复用，不许重写）

## 0. 用户原话

> 「你让neon移植的吗」「移植得有点差」「抄代码都不会抄的吗 完全还原」「代码复制粘贴你是不会吗」

结论：用户要的是**同一份代码**，不是「照着网页版再实现一遍」。上一轮的错就是让执行器手写了一套抖音版渲染（自己算比例、自己画树、自己排字），所以细节全对不上。

## 1. 做法（必须这么做，不许变通）

1. **把 `web/assets/` 里的纯渲染模块原样搬到 `douyin/`**（逐字节复制，不改内容）：
   - `palettes.js`（配色 + 42 句祝福 + 色值数学 + 对比度）
   - `prng.js`（确定性随机）
   - `tree-renderer.js`（树 + 星尘 + 灯带 + 信封 + 蝴蝶结 + 1080×1920 合成）
   - 横排文字排版模块（`web/assets/` 里现在的横排实现，整体复制）
   放 `douyin/shared/`，并写 `scripts/sync-shared.mjs`：从 `web/assets/` 复制这几份到 `douyin/shared/`，**同时打印并写入 `douyin/shared/SHARED.sha256`**。
2. **加防漂移断言**（进 `node --test`）：`douyin/shared/` 里每个文件与 `web/assets/` 同名文件的 sha256 必须完全一致；不一致就失败，提示「跑 npm run sync-shared」，禁止手改副本。
3. **抖音端只写容器外壳**：点选 UI（禁自由文本）、`dy` 生命周期、云存档、平台主按钮、安全区适配 —— 全部通过调用 `shared/` 的渲染函数出画面；**不许再有任何自绘的树/信封/文字排版实现**（`grep -rn "createLinearGradient\|drawTree\|fillStar" douyin/scenes` 里不得出现独立绘制树体的代码；全部走 shared）。
4. 渲染函数需要的尺寸/DPR 通过参数传入（网页端传 390×844 的 stage，抖音端传实际画布尺寸），**同一套布局算法**，不要为抖音重算比例。

## 2. 机器验收（这是本轮最硬的一条）

1. **像素级一致**：用同一组参数（名字/祝福/配色/字体/种子）：分别渲染网页版 390×844 的树画面与抖音版画布，把两张图缩放到同尺寸后计算差异，**像素差 ≤5%、SSIM ≥0.95**；参数换 3 组（含定制色、含英文祝福）都成立。截图与差异图存 `docs/douyin-parity/*.png`，数字写进报告。
2. `check douyin --json` → `ok:true`、`errors` 为空。
3. `node --test` 全绿：现有 13 项保留 + 新增「shared 与 web 同 sha256」「像素一致 SSIM≥0.95」「无自绘树体实现」。
4. `preview douyin --no-open` 不白屏；产物零外链；体积写进报告。
5. 出并排图 `docs/douyin-parity/side-by-side.png`（左 web、右 douyin、下差异热区）。

## 3. 容器规则不能破

`~/.agents/skills/douyin-interact-bridge-skill/`：禁自由文本（名字/祝福用点选预设，42 句分组点选）、禁业务弹窗/Toast、禁自建分享、平台主按钮样式不可改、按安全区适配。这些差异保留，并在报告里单独列「因为容器规则而必然不同的部分」。

## 4. 提交

- worktree `~/xmas-card-dy5`，分支 `feat/douyin-parity`（从 main 起）。
- 作者用仓库配置身份，不加 co-author；`git push origin feat/douyin-parity`。
- **不要 upload/publish**（我自己重传），不要动 `web/`（除了把要被复用的模块原样复制出去），不改 `docs/SPEC.md` 已定死设定。
- 报告 `docs/briefs/REPORT-douyin-parity.md`：复制清单 + sha256 + 像素差/SSIM 实测 + 容器强制差异清单。
