# 车道任务书 · douyin/（抖音小站版「随机圣诞树贺卡」）

## 0. 先读（顺序不能变）

1. `~/.agents/skills/douyin-interact-bridge-skill/SKILL.md` 与 `references/canvas2d.md`、`references/container.md`、`references/dy.md` —— **容器规范以随包 skill 为准**，本任务书与它冲突时听它的。
2. `docs/SPEC.md`（用户原话需求 + 已定死设定 + 机器验收）
3. `docs/ART-REFS.md` + `docs/refs/ref_1..3.jpg`（视觉参考）

## 1. 本轮目标

在 `douyin/` 下用 CLI 建工程并完整实现「随机圣诞树贺卡」的抖音小站版本：

```bash
env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli template ~/xmas-card-dy/douyin \
  --engine canvas --name "随机圣诞树贺卡" --json
```

流程（Feed → 详情）：

- **Feed**：一张能一眼看懂的信封封面 + 平台主按钮（文案/样式不可自定义），首屏在 `dy.deferFeedReady()` 回调里置就绪。
- **详情**：① 选收件人名字（预设点选）→ ② 选配色（预设点选）→ ③ 选祝福语（预设点选）→ ④ 生成：树藏进信封 → 点信封打开 → 发光圣诞树 + 祝福语出现 → 可再生成一棵（重新随机）。
- 抖音容器**禁止自由文本录入**（含自绘键盘）：名字 / 祝福语 / 颜色全部是点选预设，各 6–8 个，清单写进 `docs/DESIGN.md`。
- 树用程序化绘制，**同一组预设选择必须产出同一棵树**（选择参与随机种子派生），换选择换树。

## 2. 实现硬约束（随包 skill 的规则，违反即 check 不通过）

- Feed 与详情**两个文件**（`scenes/feed.js`、`scenes/detail.js`），共用逻辑抽共享模块。
- Feed 只用独立单击：禁双击/连击/拖动/滑动/长按；可点区域 ≥ 88×88；无业务弹窗/Toast/二级面板。
- 坐标走模板 `pointer-coordinates.js`，绘制与命中同一套坐标。
- 生命周期只注册 `dy.onLifecycleChange(fn)` 一个入口。
- 零外链资源：`grep -rn 'https\?://' douyin/` 只允许命中平台 SDK。
- 竖屏 9:16。

## 3. 机器验收（自己跑通，数字写进报告）

1. `env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check douyin --json > /tmp/chk.json 2>/tmp/chk.err` → `ok:true`、`errors` 为空（解析前把输出落文件，别直接管道）。
2. `npm test`（`node --test`，不要传目录）断言：三组预设选择各自能改变随机种子 → 画面像素 hash 不同；同一组选择两次生成 hash 相同；「重新生成」后状态复位（回到选择态、已选清空或保留由你定但要断言）；Feed 模式与 detail 模式画布都非空；命中区不重叠且在安全区内。
3. `preview douyin --no-open` 无头自检不白屏（常驻任务，用 nohup 落日志后读，别前台等）。
4. 无外链资源。
5. 若需要在手机浏览器里看效果，加 dev-only 入口：URL 带 `?scene=detail` 或 `#detail` 直达详情页，不带参数时行为与容器内一致，并把该断言进 `npm test`。

## 4. 提交

- worktree `~/xmas-card-dy`，分支 `feat/douyin`（已准备好）。
- 提交作者用本仓库配置身份，不要加 co-author；`git push origin feat/douyin`（`failed to get/store: -25308` 可忽略，用远端 sha 确认）。
- 不要动 `web/`、不要改 `docs/SPEC.md` 的已定死设定、不要 `publish`（用户没说要投稿）、不要上传。
- 报告写进 `docs/briefs/REPORT-douyin.md`：预设清单、树生成算法、验收每条实际输出摘要、`check` 的 ok/errors。
