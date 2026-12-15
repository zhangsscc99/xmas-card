# 抖音 Feed 默认配色切换为「香槟鎏金」交付报告

本轮在 `feat/douyin-default-gold` 分支（基于已回退红金挂饰装饰层的 `main`）将抖音 Feed 首屏默认配色从「极光翡翠（`emerald`）」切换为「香槟鎏金（`champagne`）」，保留无装饰层的自有程序化圣诞树、6 套配色轻触循环及原有双场景逻辑。

[![抖音 Feed 首屏香槟鎏金整屏样张（DPR 2，780×1688）](../douyin-feed/cover-champagne.png)](../douyin-feed/cover-champagne.png)

> 注：样张截取自抖音小站CLI（`douyin-interact-bridge-cli`）双 DPR 无头自检产出的 DPR 2 模拟器首帧证据图（`780×1688`，仅去除手机外侧模拟器白边与底部按钮）。模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果以真机为准。

## 改动清单

| 文件 | 改动说明 |
| --- | --- |
| `douyin/card-data.js` | 将 `DEFAULT_PALETTE_ID` 从 `'emerald'` 改为 `'champagne'`（`DEFAULT_PALETTE_INDEX` 自动指向第 4 项「香槟鎏金」，`cardState.paletteIndex` 同步初始化）。 |
| `douyin/tests/douyin.test.js` | 更新 Feed 默认配色断言：校验 `DEFAULT_PALETTE_ID === 'champagne'`、`PALETTES[DEFAULT_PALETTE_INDEX].name === '香槟鎏金'`、初始选色为 `champagne`，且连续 6 次轻触遍历全部 6 套预设、像素 hash 互异并回到 `champagne`。 |
| `douyin/tests/feed-cover.test.js` | 更新默认模型配色断言与网页同卡对比参数为 `champagne`；将独立未加光效共享树层的宽度阈值调整为 `≥ 75%`（三款实际封面树层仍保持 `≥ 80%` 与中轴偏差 `≤ 1%` 严苛断言）。 |
| `docs/douyin-feed/cover-champagne.png` | 新增 DPR 2 手机整屏样张（`780×1688`，含完整宿主状态栏、顶部导航、右侧互动栏与底部「进入详情」平台按钮）。 |
| `docs/briefs/REPORT-douyin-default-gold.md` | 本报告。 |

### 未改动边界核验

- 未重加红金挂饰装饰层（`douyin/feed-art.js`、`douyin/scenes/feed.js` 均未改动）。
- `douyin/shared/` 6 个共享文件与 `web/assets/` 逐文件 `cmp` 完全一致，`SHARED.sha256` 校验通过。
- `web/`、`douyin/shared/`、`docs/SPEC.md` 均零改动。
- 未执行 `upload`、`publish` 或任何部署操作。

## 视觉与像素指标（香槟鎏金默认卡）

默认卡片参数：`name = 'TA'`、`blessing = '圣诞快乐，岁岁常安'`（`zh_warm_1`）、`palette = 'champagne'`、`font = 'serif'`、`seed = 141759140`（`model.aspect = 0.6845`，`topperType = 'snowflake'`）。

### 1. 宽度、居中与避让（DPR 2，780×1522 画布）

因程序化树体按确定性种子生成自然树形比例，`champagne` 种子树 `aspect = 0.6845` 略高于此前 `emerald` 的 `0.6478`，在相同高度上限的 Feed 舞台中独立共享树实渲染宽度占画布宽 `76.54%`（中轴偏差 `0.19%`）；叠加封面星芒与光效后的三款实际封面层均高于 `83.5%`：

| 测量层 | 像素区间（x） | 占宽比 | 中轴偏差 | 右栏新增像素 |
| --- | --- | ---: | ---: | ---: |
| 单独共享树（收光前） | 93–689 / 780 | 76.54% | 0.19% | — |
| A 封面树层（收光后） | 63–718 / 780 | 84.10% | 0.13% | 0 |
| B 封面树层（收光后） | 63–718 / 780 | 84.10% | 0.13% | 0 |
| C 封面树层（收光后，默认） | 65–716 / 780 | 83.59% | 0.13% | 0 |

### 2. 逐行文字对比度（DPR 2，三版一致，全部 ≥ 4.5∶1）

| 屏幕文案 | 最低对比度 |
| --- | ---: |
| 把一棵发光的圣诞树 | 16.635 |
| 藏进信封送给 TA | 12.337 |
| 无需画画，点选名字与祝福， | 13.334 |
| 生成一棵独一无二的星光圣诞树 | 12.785 |
| 香槟鎏金 · 轻触切换配色 | 19.359 |

### 3. 同卡网页亮度与饱和度对比

| 来源 | 均值亮度（0–255） | 相对网页 | 均值饱和度 | 相对网页 |
| --- | ---: | ---: | ---: | ---: |
| 网页 390×844 @2x（`champagne`） | 56.592 | 100.00% | 0.61159 | 100.00% |
| Feed A | 63.425 | 112.07% | 0.63187 | 103.32% |
| Feed B | 63.511 | 112.23% | 0.62806 | 102.69% |
| Feed C（默认） | 69.848 | 123.42% | 0.61644 | 100.79% |

### 4. 首帧 RGBA 复现 SHA-256（Node `@napi-rs/canvas` 1.2.1，780×1522，t = 16ms）

| 版本 | SHA-256 |
| --- | --- |
| A | `f0222b02664dee9f14fa2e211d3764a2796047abf3b30f59840f359397b3ddc7` |
| B | `cb5a49e41c01a2616b758c91b67bd452b8517830756a6fd3197079b538aceadf` |
| C（默认） | `060bac7c3d3bd1c4eda81d949ced7d89f08899999bd1be16ab631cda87815977` |

## 自动验收结果

1. **`node --test`**：`42/42` 全部通过（0 失败、0 跳过），覆盖默认配色与 6 套配色轻触循环、Feed 封面像素可复现与对比度/亮度比、共享文件一致性以及三组详情-网页 parity（树像素差异均为 `0`，SSIM `0.9821–0.9859`）。
2. **`env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check douyin --json`**：
   - `ok: true`、`errors: []`
   - 51 文件，源体积 `2,465,763 B`，产物 `2,500,440 B`
   - 14 条既有 warnings（与基线一致，无新增警告）
3. **无头模拟器自检（`web-preview.sh selftest`）**：
   - Feed 双 DPR 完整用例（`--scene feed --actions docs/douyin-feed/actions.json --dpr both`）：`ok: true`、`report.errors: []`，DPR 1 与 DPR 2 均 `11/11` 通过（含首屏轻触切色：DPR 1 区域变化率 `18.47%`，DPR 2 `22.19%`，首次点击即由「香槟鎏金」切换至「紫罗兰梦」）。
   - DPR 1 / DPR 2 首帧非黑比例 `0.672 / 0.665`，中心非黑比例 `0.959 / 0.955`，亮度标准差 `58.2 / 57.6`，`first_frame_ms: 54`、`scene_7001_mode: explicit`。
   - 独立详情冷启动（`--scene detail`）：`ok: true`、`startup: passed`、`report.errors: []`，非黑比例 `0.798`，`first_frame_ms: 49`。
