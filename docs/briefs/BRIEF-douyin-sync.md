# 车道任务书 · 抖音小站版同步（手写字体 + 竖排 + 调色板 + 蝴蝶结信封 + 树原比例）

## 0. 先确认工具与规范

- CLI：Mac 上 `~/.local/bin/douyin-interact-bridge-cli`（v1.2.0），随包规范在 `~/.agents/skills/douyin-interact-bridge-skill/`（`SKILL.md` + `references/container.md`、`sdk.md`、`canvas2d/`）。**容器规则以随包规范为准**。
- 现状：`douyin/` 工程已建好并合并（Feed 封面 + 详情页点选预设 → 生成 → 树藏信封 → 开封 → 可重新随机），`check --json` → `ok:true`，`node --test` 8 项通过，零外链，产物 316KB。
- 参考：网页版已做的改动在 `web/`（`feat/handwrite`、`feat/polish` 分支）：3 款手写中文（龙藏/悠哉/马善政楷）+ 英文手写搭档（Caveat/Kalam/Sacramento）、树左侧竖排 `To 名字` + 祝福语、定制取色板、蝴蝶结丝带信封、树比例回到原版大尺寸。

## 1. 本轮目标：把这些同步进 `douyin/`（只改 douyin/）

1. **手写字体**：从网页版的子集 woff2 里挑 **2–3 款中文手写 + 1–2 款英文字搭档**放进 `douyin/fonts/`（抖音产物随包，不能懒加载，所以要报总体积与取舍理由）。详情页提供字体切换（点选）。`dy.loadFont` / FontFace 按随包规范接。
2. **竖排文字版式**：树在右、文字在左，第一列 `To 名字`、第二列祝福语，竖排，默认右→左，另留左→右作为可选（点选）。中文标点竖排形态、数字/英文处理照网页版方案；40 字祝福自动拆列/缩字号，不溢出、**不进入右侧互动控件避让区、不越出安全区**。
3. **调色板（定制取色）**：在现有 6 个配色预设下面加「定制颜色」，**内联展开在画布内**（容器禁业务弹窗/Toast/二级面板，不能做弹层）。可点选/拖动调色相、饱和度、亮度并显示 HEX；用户只给主色，其余派生；对比度与层次要求同网页版。
4. **蝴蝶结丝带信封**：信封加蝴蝶结（缎面高光、双环两尾结心、颜色跟随配色），并参与开封动画。
5. **树比例**：回到原版大尺寸（网页版口径 ≥92% 画布宽、居中；抖音画布按安全区适配，给实测数字），不要再压窄。

## 2. 机器验收（自己跑，数字进报告）

1. `env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check douyin --json > /tmp/chk.json 2>/tmp/chk.err` → `ok:true`、`errors` 为空（先落文件再解析）。
2. `node --test` 全绿（不传目录），新增断言至少覆盖：字体切换改变画面 hash、列序切换改变 hash、定制色改变 hash 且同参数两次生成 hash 相同、40 字边界不溢出、信封开封状态机复位、命中区不重叠且在安全区内、零外链。
3. `preview douyin --no-open` 不白屏（常驻任务，nohup 落日志后读）。
4. 产物体积：报 `douyin/` 总字节与字体字节，说明是否在抖音包体限制内（若规范里有上限，引用规范条款）。
5. `?scene=detail` / `#detail` dev 入口保持可用，并进测试。

## 3. 提交

- worktree `~/xmas-card-dy2`，分支 `feat/douyin-sync`（从 main 起，只动 `douyin/`）。
- 作者用仓库配置身份，不加 co-author；`git push origin feat/douyin-sync`。
- **不要 upload / publish**（用户没说要投稿），不要动 `web/`，不改 `docs/SPEC.md` 已定死设定。
- 报告 `docs/briefs/REPORT-douyin-sync.md`：字体取舍与体积、竖排与安全区数字、调色板实现方式（为何不是弹层）、验收输出摘要。
