# 车道交付报告 · douyin/（抖音小站版「随机圣诞树贺卡」）

## 1. 交付概览

已在分支 `feat/douyin` 完成 `douyin/` 抖音小站 Canvas 2D 互动内容工程与设计文档 `docs/DESIGN.md`，未触碰 `web/`、未修改 `docs/SPEC.md` 已定死设定、未执行 `upload`/`publish`。

### 工程文件结构

- `douyin/index.html`：竖屏 9:16（`openplay-orientation="portrait"`）入口与平台 SDK 引入
- `douyin/openplay.json`：声明 `detailEntry: "scenes/detail.js"` 分包入口
- `douyin/main.js`：统一入口（`dy.deferFeedReady()`、单一 `dy.onLifecycleChange(fn)`、安全区订阅与重排、`pointer-coordinates.js` 坐标换算、云存档、字体加载）
- `douyin/scenes/feed.js`：Feed 封面场景（深色星空发光圣诞信封封面；仅独立单击切换预览配色；无业务弹窗/Toast/二级面板；主入口留给平台侧主按钮）
- `douyin/scenes/detail.js`：详情页场景（点选预设 ①名字 → ②配色 → ③祝福 → ④封存进信封 → 点信封开封动画 → 发光圣诞树 + 祝福语 → 修改预设 / 再生成一棵）
- `douyin/card-data.js`：三组点选预设清单、确定性种子派生、Mulberry32 PRNG、树几何生成与双场景共享状态
- `douyin/tree-renderer.js`：夜空星尘、豪华圣诞信封（含开封光柱与星屑动画）与程序化发光圣诞树渲染器
- `douyin/ui-kit.js`：圆角按钮、星芒/心形绘制、换行排版与安全区命中检测工具
- `douyin/url-entry.js`：dev-only `?scene=detail` / `#detail` 直达详情页解析（无参数时与容器内行为完全一致）
- `douyin/detail/assets/card-config.json`：详情分包专属配置
- `douyin/package.json`、`douyin/tests/douyin.test.js`、`douyin/tests/mock-canvas.js`：`node --test` 自动化验收测试套件

## 2. 抖音预设点选清单（全部点选，零自由文本 / 无自绘键盘）

完整清单已同步写入 `docs/DESIGN.md`：

1. **收件人名字（6 个）**：`小满`（岁岁安澜）、`阿星`（星光同行）、`林溪`（冬日晴朗）、`知意`（心想事成）、`晚风`（温柔相伴）、`挚友`（圣诞快乐）
2. **圣诞树配色（6 个，深色夜空 + 霓虹发光）**：
   - `霓虹粉雪`（`#080612` + `#ff5fb2` / `#ffc2e2`，呼应参考素材 `docs/refs/ref_1..3.jpg`）
   - `极光青蓝`（`#050c18` + `#25f4ee` / `#9efcff`）
   - `星耀暖金`（`#0d0a06` + `#ffbe3b` / `#fff0b3`）
   - `冰晶银蓝`（`#060a1a` + `#60a5fa` / `#c7d2fe`）
   - `绯红暖夜`（`#14060b` + `#ff3b6b` / `#ffb4a2`）
   - `森屿霓绿`（`#05120d` + `#34d399` / `#fef08a`）
3. **祝福话语（6 个）**：
   - `平安喜乐，万事胜意` → 愿这棵星光树，带给你平安喜乐，万事胜意
   - `愿星光伴你温暖过冬` → 圣诞的钟声敲响，愿星光伴你温暖过冬
   - `好运常伴，岁岁如愿` → 枝头挂满许愿星，祝你好运常伴，岁岁如愿
   - `奔赴热爱，闪闪发光` → 新岁将至，愿你奔赴热爱，永远闪闪发光
   - `冬天快乐，永远开心` → 把整片星河藏进信封，祝你冬天快乐，永远开心
   - `岁岁年年，常伴左右` → 感谢这一年的相遇，愿我们岁岁年年，常伴左右

## 3. 程序化圣诞树生成算法

- **确定性种子派生**：`FNV-1a 32-bit` 对 `nameId|paletteId|greetingId|xmas-v1` 哈希得到无符号 32 位 `seed` 与 4 位十六进制编号（如 `#9D24`），由 **Mulberry32 PRNG** 驱动全部几何生成。同一组预设选择两次生成产出完全一致的种子与画面像素；改变三组预设中的任一项都会产出不同种子与不同树体画面。
- **分层渲染结构（无跨帧缓存 `CanvasGradient`，兼容安卓 Krypton/Skity）**：
  1. 16 段平滑深色夜空 + 9 层同心柔光晕 + 72 颗确定性闪烁星点
  2. 3 层同心霓虹椭圆底座光环 + 底部发光十字丝带礼盒
  3. 3D 螺旋霓虹灯带背面段（纵深缠绕）
  4. 520 颗按 5–7 层松枝波浪半径调制的闪烁星屑松针粒子
  5. 螺旋霓虹灯带正面 3 遍发光叠加（宽外晕 + 高饱和霓虹芯 + 亮白灯丝）+ 沿线光珠
  6. 14 颗彩光挂球 + 16 颗呼吸闪烁四角星芒 + 4 个挂树许愿星词
  7. 按配色与种子呈现的发光心形或五角星树顶装饰
- **信封开封动画**：约 0.65s `easeOutCubic`，封口翻起、火漆印渐隐、升腾光柱与星屑涌出，圣诞树随之显现。

## 4. 机器验收实际结果

### 4.1 抖音小站 CLI 校验（`check douyin --json`）

```text
命令：env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check douyin --json > /tmp/chk.json 2>/tmp/chk.err
退出码：0
ok: true
errors: []
warnings: 5（均为模板底座/适配层静态分析提示，无业务规则告警）
  - api.escape (dy-web-chunks/index.js): document.createElement()
  - api.escape (dy-web-chunks/index.js): document.createElement().getContext()
  - api.escape (dy-web-chunks/index.js): dy.getSafeArea().safeArea
  - api.ignored (dy-web-chunks/index.js): dy.vibrateShort
  - api.escape (dy-web-chunks/index.js): dy
包体 zip_bytes: 167,330 bytes（约 163.4 KiB，主包 + detail 分包，远低于 50 MiB 限额）
code_sha256: b3d9256197833c073e953df3034697701260534459427e0e88ab03573633c270
```

### 4.2 单元测试（`cd douyin && npm test`，即 `node --test`）

```text
tests: 8, pass: 8, fail: 0, duration_ms: 90.04
✔ 预设数量满足抖音容器规范（三组各 6–8 项，无自由文本）
✔ 同一组预设两次生成产出完全一致的随机种子与画面像素 hash
✔ 三组预设选择各自独立改变随机种子与画面像素 hash
✔ 详情流程完整闭环与「再生成一棵」状态复位断言
✔ Feed 模式与 Detail 模式（选择/信封/树）画布均非空且交互响应正确
✔ 全部命中区 >= 88×88、互不重叠且严格位于安全区内（FALLBACK / TIGHT / WIDE_DETAIL 三种安全区）
✔ dev-only URL 入口：?scene=detail / #detail 直达详情页，无参数与容器一致
✔ 零外链资源校验（除平台 SDK 与字体 OFL 许可外无 http/https）
```

### 4.3 无头模拟器完整自检（双 DPR 全流程交互 + 详情冷启动）与 `preview --no-open`

- **完整双 DPR 交互自检**（`web-preview.sh selftest douyin --actions /tmp/xmas-dy-actions.json --evidence /tmp/xmas-dy-ev/final-full`）：
  - 退出码：`0`，`ok: true`，`startup: passed`，`round_trip: passed`，`actions: passed`，`error: null`，`report.errors: []`
  - **DPR 1**：10/10 步全部通过（Feed 单击信封切配色 → 进详情选名字 → 下一步选配色 → 下一步选祝福 → 封存信封 → 点开信封展示树与祝福语 → 轻触树撒星屑 → 再生成一棵复位回选择态 → 返回 Feed → 重进详情）
    - 视觉非黑屏指标：`feed (0.739, std 42.0)`、`detail (0.931, std 46.6)`、`feed-return (0.885, std 43.6)`、`reenter-detail (0.882, std 48.2)`
  - **DPR 2**：10/10 步全部通过
    - 视觉非黑屏指标：`feed (0.739, std 41.5)`、`detail (0.931, std 45.9)`、`feed-return (0.739, std 41.9)`、`reenter-detail (0.820, std 44.3)`
- **独立详情冷启动自检**（`web-preview.sh selftest douyin --scene detail --evidence /tmp/xmas-dy-ev/final-detail`）：
  - 退出码：`0`，`ok: true`，`startup: passed`，`error: null`，`report.errors: []`
  - 视觉非黑屏指标：`non_black_ratio: 0.82`，`center_non_black_ratio: 0.994`，`luma_mean: 39.7`，`luma_std: 45.2`
- **视觉截图人工核验**：已读取 Feed 封面、详情选择页（名字/配色/祝福）、封存信封态、开封动画光柱、发光圣诞树展示态及再生成复位态全部真实截图，无白屏、无黑屏、无中文方框、无安全区遮挡。
- **常驻预览启动**：`douyin-interact-bridge-cli preview douyin --scene feed --no-open` 正常启动并输出本地模拟器地址（见交付回复）。

### 4.4 零外链资源扫描

```text
命令：grep -rn 'https\?://' douyin/ --exclude-dir=.douyin-interact-bridge-cli
命中仅限平台自带文件：
- douyin/douyin-interact-bridge-sdk.js:603（平台云存档 SDK 接口）
- douyin/fonts/OFL-NotoSansSC.txt:1,5（随包开源字体 OFL 许可证文本）
自研源码零外链。
```

### 4.5 验证边界说明

模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果（真机安全区、宿主手势、性能与字体回退）以真机验证为准；本轮未执行 `upload` / `publish`。
