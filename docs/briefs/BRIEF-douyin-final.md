# 车道任务书 · 抖音小站版最终同步（对齐当前网页版：横排 + 42 句祝福 + 定制色 + 蝴蝶结）

## 0. 背景

网页版已定型并上线（https://openfolio.uk/xmas/）：**横排**文字（竖排已按用户要求删除）、树 94% 原比例居中、手写字体 3 款 + 英文手写搭档、9 款字体可选、定制取色板（内含折叠）、蝴蝶结丝带信封、祝福语库 **42 句（中 32 + 英 10，全部 ≤16 字）**、保存分享兜底、树态双按钮不互斥。

`douyin/` 上一轮同步的是**竖排**版本，现在必须对齐「横排 + 42 句」这两项，并把其余项逐条核对。

先读：`docs/briefs/REPORT-horizontal.md`、`docs/briefs/REPORT-blessings.md`、`docs/briefs/REPORT-douyin-sync.md`、`~/.agents/skills/douyin-interact-bridge-skill/`（SKILL.md + references/container.md、sdk.md、canvas2d/）。

## 1. 本轮目标（只改 `douyin/`）

1. **版式改横排**：删掉抖音版里的竖排逻辑，与网页版新横排一致（树右侧为主视觉、文字横排且**不得压住树体发光像素**，断言：文字包围盒内树像素 = 0）。列序参数/切换如果有，一并删除。
2. **祝福语库同步 42 句**（中 32 + 英 10，≤16 字）：抖音禁自由文本，所以是**点选预设**，数量按容器体验取舍（若 42 个点选太密，可分组：先把「风格/语气」分成 4 组，再在组内选句；单屏可见数量与分页方式你定并说明），英文句必须用手写英文字搭档渲染（`dy.loadFont`）。
3. **核对并保留**：定制取色（内联展开 + 再点收起 + 保留颜色）、蝴蝶结丝带信封与开封动画、树 ≥92% 画布宽居中、零外链、`?scene=detail` dev 入口、云存档。
4. **浏览器可看**：确保在不带参数时行为与容器一致，带 `?scene=detail` 时直接进详情页（我会把它挂到 `https://openfolio.uk/xmas-dy/` 给用户手机预览）。

## 2. 机器验收（自己跑，数字进报告）

1. `check douyin --json` → `ok:true`、`errors` 为空（先落文件再解析）。
2. `node --test` 全绿（不传目录），断言至少覆盖：横排文字包围盒内树像素 = 0（画布像素扫描）、42 句池子完整性（中文 32 / 英文 10 / 每句 ≤16 字）、英文句命中手写体、定制色三段式（开→关→再开保色）、换句/换色后画面 hash 变化、状态复位、命中区不重叠且在安全区内、零外链。
3. `preview douyin --no-open` 不白屏（nohup 落日志后读）。
4. 产物总字节与字体字节写进报告。
5. 出 2 张整屏样张：`docs/douyin-horizontal.png`（横排成品）+ `docs/douyin-picker.png`（选句/选色界面），标注实测数字。

## 3. 提交

- worktree `~/xmas-card-dy3`，分支 `feat/douyin-final`（从最新 main 起）。
- 作者用仓库配置身份，不加 co-author；`git push origin feat/douyin-final`。
- **不要 upload / publish**，不要动 `web/`，不改 `docs/SPEC.md` 已定死设定。
- 报告 `docs/briefs/REPORT-douyin-final.md`：与网页版的差异清单（哪些一致、哪些按容器规则必须不同及原因）、体积、验收输出摘要。
