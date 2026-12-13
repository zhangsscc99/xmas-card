# 交付报告 · 祝福语库扩容（中英混合，feat/blessings）

## 1. 交付概览与句数统计

本轮在 `~/xmas-card-bless`（分支 `feat/blessings`，基于 `main`）将 `web/assets/palettes.js` 中原有的 6 句默认祝福语扩充为 **42 句中英混合祝福池**，同时保留界面 `MAX_BLESSING_LEN = 16` 字数上限、自由输入、分享链接无状态编码、9 款字体、自定取色板、蝴蝶结信封、94% 居中树零压树及 iOS 三档保存能力：

| 维度 | 规格要求 | 实际交付结果 | 结论 |
| --- | --- | --- | :---: |
| **总句数** | ≥30 中文 + ≥8 英文 | **42 句**（去重 42/42，零重复） | PASS |
| **中文祝福句数与风格** | ≥30 句，覆盖温柔 / 简洁 / 文艺 / 俏皮，全部 ≤16 字，无 AI 腔 / 避免「愿你…」千篇一律 | **32 句**（温柔 8 / 简洁 8 / 文艺 8 / 俏皮 8；0 句「愿你…」开头；100% 字符命中全部 9 款内置中文字体 WOFF2 子集，零 tofu） | PASS |
| **英文祝福句数** | ≥8 句（≤34 字符），混入同一「换一句」轮换池 | **10 句**（13–16 字符，同时满足 ≤16 字与 ≤34 字符；100% ASCII 可打印字符命中 Caveat / Kalam / Sacramento） | PASS |
| **最长句长度** | 中文 ≤16 字，英文 ≤34 字符（且全池 ≤16 字） | 最长中文 **13 字**（`树都给你点亮了，快许个大愿`）；最长英文 **16 字符**（`Merry Christmas!`）；全池最长 **16 字** | PASS |
| **默认空祝福来源** | 空祝福时从新池子取值 | `pickDefaultBlessing(prng)` 直接从 42 句 `DEFAULT_BLESSINGS` 确定性抽样（600 组 seed 覆盖 42/42 句） | PASS |

### 完整祝福语清单（按「换一句」轮换池实际顺序）

轮换池采用 **「中英交替 + 中文四风格轮转」** 编排：前 8 组按 **3 中文（温柔/简洁/文艺/俏皮交替）+ 1 英文** 排列，最后 2 组为 **4 中文 + 1 英文**，第 1 句保留经典 `圣诞快乐，岁岁常安`，用户连点「换一句」仅 4 次即可刷到洋气英文手写祝福，同时不会连续撞到单一语气：

- **中文 · 温柔（对爱人/家人，8 句）**：`圣诞快乐，岁岁常安`(9)、`冬夜很长，还好有你在`(10)、`这棵树亮着，我也一直在`(11)、`把今年最暖的星光留给你`(11)、`天冷记得加衣，早点回家`(11)、`往后每个冬天，都一起过吧`(12)、`今夜的雪和星光，都偏爱你`(12)、`不急着长大，平安开心就好`(12)
- **中文 · 简洁（对同事/普通朋友，8 句）**：`平安喜乐，不止今夜`(9)、`星光常伴，万事胜意`(9)、`圣诞快乐，新岁顺意`(9)、`冬日晴朗，万事顺心`(9)、`新岁安康，来年更好`(9)、`雪落成诗，喜乐常在`(9)、`冬夜安暖，一切都好`(9)、`星河长明，好运常来`(9)
- **中文 · 文艺（对闺蜜/自己，8 句）**：`漫天雪花，先落进你眼里`(11)、`把一年的微光，折进这封信`(12)、`冬夜温暖，所念如愿`(9)、`山海远行，你自清风朗晴`(11)、`夜色温柔，正好照见心上光`(12)、`风雪再冷，心里也有花开`(11)、`慢一点没关系，星光会等你`(12)、`星河璀璨，人间值此一晚`(11)
- **中文 · 俏皮（对好友，8 句）**：`叮咚！你的冬日好运已到`(11)、`圣诞快乐！明年一起暴富`(11)、`不许不开心，今晚我说了算`(12)、`树都给你点亮了，快许个大愿`(13)、`吃好笑好，明天更比今天甜`(12)、`今晚暴富和暴美，你全都要`(12)、`收下这棵树，来年好运翻天`(12)、`别总忙个不停，今晚先开心`(12)
- **英文 · 手写体（10 句）**：`Merry Christmas!`(16)、`Love & Starlight`(16)、`Warm & Bright`(13)、`Peace & Wonder`(14)、`Stay Cozy & Kind`(16)、`Joy to Your Year`(16)、`Shine On Tonight`(16)、`Magic in the Air`(16)、`Cheers to You!`(14)、`Sweet Winter Eve`(16)

---

## 2. 中英混排策略与手写英文字体搭配

### 2.1 手写英文搭档字体映射（不退回系统字体）

在 [`web/assets/fonts.js`](../../web/assets/fonts.js) 中保留原有 3 款手写中文字体固定搭档，同时为其余 6 款中文字体按气质映射对应的本地手写英文搭档（仅在当前祝福为英文时按需懒加载，**首屏仍只加载 `noto-serif-sc.woff2`**，零外链、首屏传输 `< 1.2MB`）：

| 中文字体 | 手写英文搭档字体（`FontFace` 家族名） | 本地 WOFF2 文件 |
| --- | --- | --- |
| 龙藏手写 (`longcang`) / 霞鹜文楷 (`wenkai`) / 思源黑体 (`sans`) | **Caveat** (`XmasCaveat`) | `caveat-latin.woff2` (39 KB) |
| 悠哉手写 (`yozai`) / 站酷快乐体 (`kuaile`) / 得意黑 (`smiley`) | **Kalam** (`XmasKalam`) | `kalam-latin.woff2` (7.4 KB) |
| 马善政楷书 (`mashanzheng`) / 思源宋体 (`serif`) / 志莽行书 (`zhimang`) | **Sacramento** (`XmasSacramento`) | `sacramento-latin.woff2` (16 KB) |

### 2.2 英文竖排渲染策略与实测尺寸

在 [`web/assets/vertical-layout.js`](../../web/assets/vertical-layout.js) 与 [`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js) 中，对纯英文祝福启用 **「整段顺时针旋转 90° 手写拉丁块」** 策略（不逐字母竖排、不在单词中间截断、不强加中文弯角引号 `「」`）：

- **整段连贯书写**：`tokenizeVerticalText` 将英文祝福作为单一 `rotated-latin` 词元整段顺时针旋转 90° 贴合竖排中轴，保留 Caveat / Kalam / Sacramento 的连笔与字偶距；若外部传入 >16 字符英文则仅在空格词界处折行。
- **精准测量与零压树**：`createLatinMeasurer` 使用实际手写英文栈测量真实字宽，列宽按 `1.32 × blessFontSize` 为手写体上下伸部留足余量，两端预留 `0.36 × blessFontSize` 斜体笔锋留白，继续参与逐行树轮廓扫描二分避让，保证实屏与 `1080×1920` 成图 **文字包围盒内树发光像素 = 0**；同时将旋转英文块沿纵轴切分为多段 `glyphCells` 执行逐段 WCAG 2.1 对比度采样。
- **「换一句」无卡死轮换**（[`web/assets/app.js`](../../web/assets/app.js)）：顺序遍历整个 42 句 `DEFAULT_BLESSINGS`，若当前索引恰好等于输入框已有内容则自动顺延一位，连点 44 次（42+2）覆盖全部 42 句且相邻两击绝不重复。

| 实测场景 | 英文祝福 / 字体搭配 | 旋转英文块实测尺寸 | 整体 `textBox` 尺寸 | 右缘→树轮廓净距 | 压树发光像素 |
| --- | --- | :---: | :---: | ---: | :---: |
| `390×844` 实屏 | `Merry Christmas!` (16c) · 龙藏 + Caveat | `22 × 134 px`（字号 `22.0px`） | `70 × 166 px` | **+47.70 px** | **0 px** |
| `390×844` 实屏 | `Love & Starlight` (16c) · 马善政 + Sacramento | `22 × 130 px`（字号 `22.0px`） | `70 × 162 px` | **+48.70 px** | **0 px** |
| `390×844` 实屏 | `Merry Christmas!` (16c) · 悠哉 + Kalam | `22 × 162 px`（字号 `22.0px`） | `70 × 166 px` | **+36.19 px** | **0 px** |
| `1080×1920` 实屏 | `Sweet Winter Eve` (16c) · 思源宋体 + Sacramento | `61 × 400 px` | `195 × 456 px` | **+83.60 px** | **0 px** |
| `1080×1920` 成图 | `Merry Christmas!` (16c) · 龙藏 + Caveat | 整段旋转 90° | `195 × 459 px` | **> 0 px（零重合）** | **0 px** |

---

## 3. 对照样张

真实整屏对照样张已生成至 [`docs/blessings-samples.png`](../blessings-samples.png)（由 [`scripts/make-blessings-samples.mjs`](../../scripts/make-blessings-samples.mjs) 实屏抓取），包含 **中文 4 句（温柔 10 字 / 简洁 9 字 / 文艺 12 字 / 俏皮 13 字）+ 英文 2 句（Caveat 16 字符 / Sacramento 16 字符）**，每张卡片标注风格、字体搭配、精确字数/字符数、实测包围盒与零压树净距。

---

## 4. 机器验收输出摘要

### 4.1 祝福语池脚本断言（`node scripts/verify-blessings.mjs`）

```text
=== BLESSING POOL AUDIT PASS ===
Total blessings : 42 (unique=42)
Chinese count   : 32 (>= 30) | styles={"warm":8,"concise":8,"poetic":8,"playful":8}
English count   : 10 (>= 8)
Longest Chinese : 13 chars (<= 16) -> "树都给你点亮了，快许个大愿"
Longest English : 16 chars (<= 16 & <= 34) -> "Merry Christmas!"
Longest Overall : 16 chars (<= 16) -> "Merry Christmas!"
Default picker  : 42/42 pool entries reachable
```

### 4.2 Playwright 三连跑（`cd web && npx playwright test --repeat-each=3`，默认 `workers: 1`）

- **总结果**：**`21 passed (6.7m)`**（原有 6 组 × 3 = 18 项全部保留并全绿 + 新增祝福语库扩容断言 × 3 = 3 项全绿），零失败、零重试、`console.error = 0`、零外链。
- **首屏体积**：`576,864 B`（`563.3 KB < 1.2 MB`），首屏仅拉取 `noto-serif-sc.woff2`。
- **新增断言 3 轮日志摘要**：

```text
Repeat 1:
[METRICS-BLESSINGS] pool=42(zh=32,en=10) inspireClicks=44->unique=42 sampled3UniquePosterHash=3/3 ["Love & Starlight"(16c,hash=b6a53341cf,liveBox=70x156,posterBox=195x432); "Merry Christmas!"(16c,hash=1bae6ccd02,liveBox=70x166,posterBox=195x459); "Joy to Your Year"(16c,hash=d65c289457,liveBox=70x152,posterBox=195x421)] partners=[longcang->XmasCaveat@390x844(rot=22x124,gap=50.7px); yozai->XmasKalam@390x844(rot=22x162,gap=36.19px); serif->XmasSacramento@390x844(rot=22x138,gap=49.7px); serif->XmasSacramento@1080x1920(rot=61x382,gap=102.92px)]

Repeat 2:
[METRICS-BLESSINGS] pool=42(zh=32,en=10) inspireClicks=44->unique=42 sampled3UniquePosterHash=3/3 ["Magic in the Air"(16c,hash=6f7651e8cc,liveBox=70x155,posterBox=195x430); "Shine On Tonight"(16c,hash=264a8bd54b,liveBox=70x162,posterBox=195x448); "Peace & Wonder"(14c,hash=c640a89ccf,liveBox=70x153,posterBox=195x425)] partners=[longcang->XmasCaveat@390x844(rot=22x123,gap=50.7px); yozai->XmasKalam@390x844(rot=22x163,gap=46.2px); serif->XmasSacramento@390x844(rot=22x133,gap=47.2px); serif->XmasSacramento@1080x1920(rot=61x369,gap=114.44px)]

Repeat 3:
[METRICS-BLESSINGS] pool=42(zh=32,en=10) inspireClicks=44->unique=42 sampled3UniquePosterHash=3/3 ["Peace & Wonder"(14c,hash=c640a89ccf,liveBox=70x153,posterBox=195x425); "Sweet Winter Eve"(16c,hash=b1a12947ca,liveBox=70x165,posterBox=195x456); "Shine On Tonight"(16c,hash=264a8bd54b,liveBox=70x162,posterBox=195x448)] partners=[longcang->XmasCaveat@390x844(rot=22x122,gap=50.2px); yozai->XmasKalam@390x844(rot=22x164,gap=43.7px); serif->XmasSacramento@390x844(rot=22x144,gap=49.7px); serif->XmasSacramento@1080x1920(rot=61x400,gap=83.6px)]

21 passed (6.7m)
```

---

## 5. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何部署操作。
- 仅使用仓库配置作者身份提交至分支 `feat/blessings` 并推送 `origin feat/blessings`（未添加 co-author）。
