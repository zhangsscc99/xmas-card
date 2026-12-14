# 车道任务书 · 抖音版视觉还原度审计与修复（用最强视觉模型）

## 0. 背景与用户反馈

> 「移植得有点差 你让neon移植的吗」

事实：抖音版上一轮是 `agy gemini-4-neon-high` 做的功能同步。用户看过预览后认为**移植质量差**。本轮由你（视觉能力更强的一档）做「审计 + 修复 + 复验」，目标是把抖音版**视觉与版式对齐网页版**。

## 1. 参照物（必须先看清两边）

- 网页版（唯一设计真相）：**https://openfolio.uk/xmas/** —— 竖屏 390×844 手机打开，走完流程到树画面；`docs/polish-showcase.png`、`docs/layout-horizontal.png`、`docs/blessings-samples.png` 是它的成图快照。
- 抖音版（要修）：`douyin/` 工程；浏览器直达详情页 **https://openfolio.uk/xmas-dy/?scene=detail**（390×844 竖屏），也可用 `preview douyin --no-open` 本地模拟器。
- 抖音容器规范：`~/.agents/skills/douyin-interact-bridge-skill/`（SKILL.md + references/container.md、sdk.md、canvas2d/）。**容器规则优先**，与网页版冲突的地方（禁自由文本、禁业务弹窗、原生按钮样式不可改、安全区）必须保留差异并在报告里列明。

## 2. 本轮任务

1. **逐项对照审计**（先出表再改）：
   - 树的比例、构图位置（网页版：占宽 ~94%，居中；抖音版实测值？）
   - 发光/星尘/灯带密度与色带层次
   - 文字层级（名字 / 祝福 / 落款 的字号比例、行距、字重）
   - 字体（手写 3 款 + 英文搭档是否真的在用、是否回落系统字体）
   - 配色（6 套预设 + 定制色的色值是否与网页版一致，深色底亮度）
   - 信封与蝴蝶结丝带的造型、开封动画节奏
   - 按钮层级与文案、留白
   表里每行写：网页版值 / 抖音版值 / 差异 / 是否属容器强制差异。
2. **修到接近**：凡不是容器强制差异的，都改到与网页版一致（数值允许 ±5% 内，颜色按十六进制对齐）。
3. **容器合规不回退**：`check --json` 必须 `ok:true`、`errors` 为空；FORBIDDEN 列表（自由文本、业务弹窗/Toast、自建分享面板、外链）一条不许碰。
4. **复验**：改完重新出 2 张整屏截图与网页版并排对比图（`docs/douyin-fidelity-before-after.png`），并给出对齐后的数值表。

## 3. 机器验收

1. `check douyin --json` → `ok:true`、`errors` 为空。
2. `node --test` 全绿（现有 13 项全保留；新增/加强：树占宽比例断言、9 款字体 hash 唯一、定制色同参数同 hash、横排文字包围盒内树像素 = 0）。
3. `preview douyin --no-open` 不白屏（nohup 落日志后读）。
4. 报告里的审计表**每行都有实测数字**，且明确列出「容器强制差异」清单（例：主按钮样式不可改、禁自由文本 → 名字/祝福用点选分组）。
5. 零外链。

## 4. 提交

- worktree `~/xmas-card-dy4`，分支 `feat/douyin-fidelity`（从 main 起）。
- 作者用仓库配置身份，不加 co-author；`git push origin feat/douyin-fidelity`。
- **不要 upload / publish**（我会自己重传拿新二维码），不要动 `web/`，不改 `docs/SPEC.md` 已定死设定。
- 报告 `docs/briefs/REPORT-douyin-fidelity.md`。
