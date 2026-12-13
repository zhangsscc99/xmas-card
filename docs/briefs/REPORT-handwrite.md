# 交付报告 · 手写字体 + 树左侧竖排祝福车道（feat/handwrite）

## 1. 交付概览

本轮在 `~/xmas-card-hw`（分支 `feat/handwrite`）完成以下两项主交付：

1. **新增 3 套开源可商用（SIL OFL 1.1）中英文成对手写字体**（与原有 6 款并列，共 9 款 + 随机）：
   - `longcang`：**龙藏手写 + Caveat**（钢笔/中性笔手写楷书带行意，首推最贴近参考图 `docs/refs/handwrite-ref.jpg`）
   - `yozai`：**悠哉手写 + Kalam**（清秀硬笔日常手写楷体）
   - `mashanzheng`：**马善政楷书 + Sacramento**（笔锋饱满毛笔行楷 + 复古英文花体）
   - 全部本地打包为 WOFF2 子集、零外链、按需懒加载，**每对中英文合计均 ≤ 350 KB**。
2. **树左侧竖排文字区 + 圣诞树右移让位单源布局引擎**（[`web/assets/vertical-layout.js`](../../web/assets/vertical-layout.js)）：
   - 第一列 `To <名字>`，第二列（长祝福自动拆 2 列）祝福语；
   - 默认传统竖排 **右→左（`d=rtl`）**，并同步提供现代竖排 **左→右（`d=ltr`）** 变体，填写页可切换并编解码至分享链接 `?d=rtl|ltr`；
   - 完整处理角标点右上偏移、直角引号/破折号/括号 90° 竖排旋转、英文/数字纵中横与 90° 竖轴旋转、40 字长祝福自动拆列缩放、空名/默认祝福回退；
   - 同步修复了树背景椭圆光晕边缘截断（改为椭圆仿射径向渐变，平滑淡出零硬边），并完成 `web/assets/app.js` 的全链路接入。
3. **样张与文档**：
   - 整屏实渲染样张：[`docs/handwrite-samples.png`](../handwrite-samples.png)（`1080×2187`，2×2 四块完整 9:16 整屏画面：含 3 组右→左与 1 组左→右对照，全部真实加载本地 WOFF2 渲染）；
   - 可复跑样张脚本：[`scripts/make-handwrite-samples.mjs`](../../scripts/make-handwrite-samples.mjs)；
   - 字体与竖排版式规范文档：[`docs/HANDWRITE.md`](../HANDWRITE.md)。

---

## 2. 新增手写字体清单（含中英搭档精确体积）

| 序号 | 参数 `f` | 中文名 / 英文搭档 | CSS 族名（中 / 英） | 许可证 | 本地 WOFF2 文件 | 字节数（中 + 英 = 合计） | 字形数（汉字 / 拉丁） | 加载方式 |
| :---: | :---: | --- | --- | :---: | --- | ---: | ---: | :---: |
| 1 | `longcang` | 龙藏手写 + Caveat | `XmasLongCang` / `XmasCaveat` | SIL OFL 1.1 | `long-cang.woff2` + `caveat-latin.woff2` | 305,220 + 39,608 = **344,828 B**（336.7 KB） | 932（793 汉字）+ 96 | 懒加载 |
| 2 | `yozai` | 悠哉手写 + Kalam | `XmasYozai` / `XmasKalam` | SIL OFL 1.1 | `yozai.woff2` + `kalam-latin.woff2` | 321,920 + 7,528 = **329,448 B**（321.7 KB） | 1,283（1,106 汉字）+ 96 | 懒加载 |
| 3 | `mashanzheng` | 马善政楷书 + Sacramento | `XmasMaShanZheng` / `XmasSacramento` | SIL OFL 1.1 | `ma-shan-zheng.woff2` + `sacramento-latin.woff2` | 321,980 + 16,140 = **338,120 B**（330.2 KB） | 887（748 汉字）+ 96 | 懒加载 |

原有 6 款字体（`wenkai`、`serif`、`sans`、`kuaile`、`zhimang`、`smiley`）全部完整保留于 `web/assets/fonts/`，默认首屏仅加载 `noto-serif-sc.woff2`（344,440 B / 336.4 KB）。

---

## 3. 竖排几何实测数字

所有几何数字均来自真实 Chromium 渲染后的 DOM `getBoundingClientRect()`、布局引擎 `window.__XMAS_LAYOUT__` / `window.__XMAS_POSTER_LAYOUT__`，以及对 `#tree-canvas` 逐像素扫描得到的真实发光树体最左边界 `actualTreeMinX`：

| 测试场景 | 画布尺寸 | 祝福列数 | 左侧安全边距 `leftMargin` | 实测文字包围盒 `textBox` (x / y) | 树包围盒左缘 `treeBox.left` | 实测发光像素最左 `actualTreeMinX` | 实测文字↔树间距（安全阈值） | 结论 |
| --- | :---: | :---: | ---: | --- | ---: | ---: | ---: | :---: |
| 标准短祝福（`小星` + 14 字，`longcang` `rtl`） | `390×844` | 1 列 | 17 px | `x: 48.3–115.8` · `y: 184.0–557.0` | `154.6–158.9` | `160.0–164.5` | **38.8–43.1 px**（≥ 16 px） | PASS |
| 极限 16 字名 + 40 字祝福（`yozai` `rtl`） | `390×844` | 2 列 | 17 px | `x: 35.4–123.7`（全在 `[17, 135]` 内） | `153.6` | ≥ `153.6` | **29.9 px**（≥ 16 px） | PASS |
| 极限 16 字名 + 40 字祝福（`yozai` `rtl` 实屏） | `1080×1920` | 2 列 | 48 px | `x: 98.4–343.1`（全在 `[48, 374]` 内） | `425.3` | ≥ `425.3` | **82.2 px**（≥ 44 px） | PASS |
| 极限 16 字名 + 40 字祝福（`yozai` `rtl` 导出成图） | `1080×1920` | 2 列 | 82 px | `x: 116.2–361.0`（全在 `[82, 382]` 内） | `432.7` | — | **71.7 px**（≥ 44 px） | PASS |
| 样张 01（`longcang` `rtl` 16 字） | `1080×1920` | 1 列 | 82 px | `x: 152.0–339.1` | `435.0` | — | **95.9 px**（≥ 44 px） | PASS |
| 样张 02（`yozai` `rtl` 英文名 + 28 字） | `1080×1920` | 2 列 | 82 px | `x: 116.2–361.0` | `434.0` | — | **72.9 px**（≥ 44 px） | PASS |
| 样张 03（`mashanzheng` `rtl` 25 字） | `1080×1920` | 2 列 | 82 px | `x: 116.2–361.0` | `434.2` | — | **73.2 px**（≥ 44 px） | PASS |
| 样张 04（`longcang` `ltr` 变体对比） | `1080×1920` | 1 列 | 82 px | `x: 131.7–318.8` | `445.8` | — | **127.1 px**（≥ 44 px） | PASS |

- 列序断言验证：`rtl` 下 `domRecipient.left > domBlessing.right`（`To 名字` 严格位于右侧靠近圣诞树）；`ltr` 下 `domRecipient.right < domBlessing.left`（`To 名字` 严格位于左侧）。
- 空名 / 默认祝福回退验证：分享链接缺省 `m` 时自动填充确定性默认祝福语；`computeCardLayout` 空名空祝福兜底返回 `To 挚友` + 默认祝福且满足全部几何不重叠约束。

---

## 4. 机器验收结果与测试输出摘要

测试命令：`cd web && npx playwright test --repeat-each=3`（Chromium 无重试，5 用例 × 3 轮 = 15 用例）

| 验收项 | 规格要求 | 实测结果（3 轮连跑） | 结论 |
| --- | --- | --- | :---: |
| 1. 新字体加载与无 tofu | `document.fonts.check === true`、渲染无方框缺字 | 3 对新中英手写字体 + 6 款原有字体全部 `document.fonts.check === true`；逐字 Canvas 像素校验无空白、无 `.notdef` tofu | PASS |
| 2. 竖排文字区几何不重叠 | 完全在左侧空白区，与树包围盒不重叠（≥安全值） | DOM 包围盒、布局引擎与 `#tree-canvas` 实测发光像素最左边界均严格不重叠（`390×844` 间距 29.9–43.1px ≥ 16px；`1080×1920` 间距 71.7–127.1px ≥ 44px） | PASS |
| 3. 40 字祝福 + 16 字名字极限 | `390×844` 与 `1080×1920` 均不溢出、不越界、不压树 | 40 字祝福自动拆 2 列，16 字名字自适应缩放；两分辨率实屏与 1080×1920 成图全部通过 | PASS |
| 4. 换字体 / 换列序 hash 不同 & 同链接同 hash | 换字体/列序 canvas 像素 hash 不同；同链接两次打开同 hash | 9 款字体产出 **9/9 互异** 1080×1920 成图 SHA-256；同文案切换 `d=rtl` (`dcdb90169be97d78`) vs `d=ltr` (`1ecc540453abca40`) hash 不同；跨全新上下文两次打开 `rtl` / `ltr` 均 100% 同 hash | PASS |
| 5. 首屏体积、懒加载、触控、零错与 3 连跑 | `< 1.2 MB`、无横向滚动、可点 ≥44px、`console.error = 0`、`--repeat-each=3` 全绿 | 首屏总传输 **493,081 B（481.5 KB < 1.2 MB）**，首屏仅加载 `noto-serif-sc.woff2`；零外链；所有 22 个可点元素 ≥ 44px；`console.error = 0`；**15/15 passed（2.3m）** | PASS |

### `npx playwright test --repeat-each=3` 输出摘要

```text
Running 15 tests using 1 worker

[METRICS-MAIN] firstLoadBytes=493081 initialFonts=noto-serif-sc.woff2 openDurationMs=1223 nonEmptyRatio=25.20% luminousRatio=20.75% textBox=(48.3,184.0,115.8,557.0) treeBoxLeft=158.9 actualTreeMinX=164.5 gap=43.1px(min>=16px) posterBytes=2237586 posterDims=1080x1920 consoleErrors=0
  ✓   1 首屏排版、懒加载预算(<1.2MB)、三态流畅切换、竖排几何不重叠、1080x1920 PNG 保存与零报错 (2.7s)
[METRICS-HASH] base1=c4a07938cfce2e16 base2=c4a07938cfce2e16 posterRtl=dcdb90169be97d78 posterLtr=1ecc540453abca40 diffName=ee86f0f903cfb0f6 diffColor=f398d17e4271e1f4 diffBlessing=68568f1b71ee2d5c
  ✓   2 分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语/列序不同 hash） (13.7s)
[METRICS-FONTS] unique=9/9 longcang:1cb0154796a4 yozai:c5339a802411 mashanzheng:ca231aa8ab42 wenkai:9557585aa5a5 serif:a4710f319ded sans:146f6a929727 kuaile:b3daeddf641e zhimang:c12c604154d9 smiley:43bc2235b61b
  ✓   3 手写与全套字体验收: 9 款字体(含 3 对中英手写)全部加载生效无 tofu、成图像素 hash 两两不同 (20.1s)
[METRICS-STRESS] 390x844_rtl(textBox=35.4..123.7, treeLeft=153.6, gap=29.9px, cols=2) 1080x1920_live(textBox=98.4..343.1, treeLeft=425.3, gap=82.2px) 1080x1920_poster(textBox=116.2..361.0, treeLeft=432.7, gap=71.7px)
  ✓   4 竖排边界压力验收: 40字祝福 + 16字名字 + 空名/默认祝福回退，390x844 与 1080x1920 均不溢出不压树 (7.7s)
  ✓   5 子路径 /xmas/ 静态部署兼容性、字体体积(<=350KB/对)与 MIME 类型及未知路径 404 检查 (2.1s)

  ... (Repeat 2 & Repeat 3 全部通过，关键 hash 与几何指标完全一致) ...

  15 passed (2.3m)
```

---

## 5. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何服务器部署操作。
- 使用仓库配置作者身份提交至分支 `feat/handwrite` 并推送 `origin feat/handwrite`（未添加 co-author）。
