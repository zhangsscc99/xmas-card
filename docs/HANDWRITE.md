# 手写字体清单与树左侧竖排版式规范

本轮响应最新视觉与排版口径（参考 [`docs/refs/handwrite-ref.jpg`](./refs/handwrite-ref.jpg) 钢笔/中性笔手写楷书带行意风格），新增 **3 套开源可商用（SIL OFL 1.1）中英文成对手写字体**（与原有 6 款中文字体并列，共 9 款可选 +「随机字体」），并将圣诞树画面的文案版式全面升级为 **「树右移让位 + 左侧竖排手写信笺」**（第一列 `To 名字`，第二列祝福语，默认传统右→左并提供左→右变体）。

![手写字体 + 树左侧竖排祝福整屏样张](./handwrite-samples.png)

> 样张由 [`scripts/make-handwrite-samples.mjs`](../scripts/make-handwrite-samples.mjs) 通过 Playwright 调用真实 `web/` 渲染引擎与本地 WOFF2 子集生成（宽 `1080px` × 高 `2187px`，含 4 块 9:16 整屏实渲染：3 组右→左默认 + 1 组左→右对照）。可随时复跑：
> ```bash
> node scripts/make-handwrite-samples.mjs
> ```

---

## 1. 新增手写字体清单（中英文成对 · 零外链 · 每对 ≤ 350 KB）

全部采用 `fontTools`（`pyftsubset` + Brotli WOFF2）通过 [`scripts/subset-handwrite-fonts.py`](../scripts/subset-handwrite-fonts.py) 本地子集化，严格满足**单文件及「中文 + 英文搭档」合计均 ≤ 350 KB**，均采用 **SIL Open Font License 1.1（OFL-1.1）** 开源可商用许可，且在首屏完全不预加载（按需懒加载）。

| 序号 | URL 参数 `f` | 中文手写字体（CSS 注册族名） | 英文手写搭档（CSS 注册族名） | 来源仓库 | 许可证 | 本地 WOFF2 文件 | 字节数（中 + 英 = 合计） | 收录字形数（汉字 / 拉丁） | 风格定位与选型理由 |
| :---: | :---: | --- | --- | --- | :---: | --- | ---: | ---: | --- |
| 1 | `longcang` | **龙藏手写** · Long Cang（`XmasLongCang`） | **Caveat**（`XmasCaveat`） | [google/fonts `ofl/longcang`](https://github.com/google/fonts/tree/main/ofl/longcang) + [`ofl/caveat`](https://github.com/google/fonts/tree/main/ofl/caveat) | SIL OFL 1.1 | `long-cang.woff2`<br>`caveat-latin.woff2` | 305,220 B + 39,608 B<br>**= 344,828 B（336.7 KB）** | 932（793 汉字）<br>+ 96 拉丁 | **首推（最贴近参考图）**：钢笔/中性笔手写楷书带行意，清逸自然、有起收锋但不过度狂草；搭档 Caveat 纤细斜向手写英文。 |
| 2 | `yozai` | **悠哉手写** · Yozai（`XmasYozai`） | **Kalam**（`XmasKalam`） | [lxgw/yozai-font](https://github.com/lxgw/yozai-font) + [google/fonts `ofl/kalam`](https://github.com/google/fonts/tree/main/ofl/kalam) | SIL OFL 1.1 | `yozai.woff2`<br>`kalam-latin.woff2` | 321,920 B + 7,528 B<br>**= 329,448 B（321.7 KB）** | 1,283（1,106 汉字）<br>+ 96 拉丁 | **清秀硬笔手账感**：笔画舒展温润的日常硬笔手写楷体，长祝福竖排识读性极佳；搭档 Kalam 自然流畅手写英文。 |
| 3 | `mashanzheng` | **马善政楷书** · Ma Shan Zheng（`XmasMaShanZheng`） | **Sacramento**（`XmasSacramento`） | [google/fonts `ofl/mashanzheng`](https://github.com/google/fonts/tree/main/ofl/mashanzheng) + [`ofl/sacramento`](https://github.com/google/fonts/tree/main/ofl/sacramento) | SIL OFL 1.1 | `ma-shan-zheng.woff2`<br>`sacramento-latin.woff2` | 321,980 B + 16,140 B<br>**= 338,120 B（330.2 KB）** | 887（748 汉字）<br>+ 96 拉丁 | **笔锋饱满毛笔行楷**：墨韵醇厚、节庆与书笺仪式感最足；搭档 Sacramento 复古单线花体英文，呈现圣诞贺卡精致署名。 |

### 与原有 6 款字体并列与加载策略

- 填写页字体选区为 **3×3 网格（前 3 格高亮展示新增手写字体，后 6 格保留霞鹜文楷、思源宋体、思源黑体、站酷快乐体、志莽行书、得意黑）+ 全宽「✦ 随机字体」**，共 10 个选项，触控高度均 ≥ 44px。
- 英文手写搭档通过 `FontFace` 的 `unicodeRange: 'U+0020-007E, U+00B7'` 严格限定仅命中 ASCII 英文/数字/中点，中文与全角标点始终稳定落在配对中文字体上，避免西文引号抢占中文标点。
- 首屏默认仅加载 `noto-serif-sc.woff2`（336.4 KB），3 对新字体全部按需懒加载；分享链接携带 `?f=longcang|yozai|mashanzheng` 时仅拉取该组对应的中英两个 WOFF2 文件，绝不预加载其他字体。

---

## 2. 树左侧竖排版式规范（单源布局引擎 `web/assets/vertical-layout.js`）

H5 实屏树页（`#tree-canvas` + `#tree-vertical-text`）与 `1080×1920` 保存成图（Canvas 2D `exportPosterPngBlob`）完全共享同一布局引擎 `computeCardLayout()`，实现实屏与导出成图零偏差。

### 2.1 画面分区与树的让位策略

| 维度 | 移动端实屏（`390×844` 基准，按 `stageW/390` 等比缩放） | 导出成图（`1080×1920` 9:16 满幅） | 说明 |
| --- | --- | --- | --- |
| 左留白 `leftMargin` | `max(16, round(stageW × 0.044))` = **17 px** | **82 px**（内框 `x=60` 以内留 22 px 呼吸） | 文字最左边界绝不贴边 |
| 左侧竖排区 `textZone` | `x ∈ [17, 135]`（宽 118 px），`y ∈ [89, 734]`（高 645 px） | `x ∈ [82, 382]`（宽 300 px），`y ∈ [210, 1690]`（高 1480 px） | 严格避开顶部导航与底部按钮/元信息 |
| 安全间距 `minGap` | `max(16, round(stageW × 0.041))` = **16 px** | **44 px** | 树左边缘与文字右边缘之间的强制安全走廊 |
| 右侧圣诞树区 `treeZone` | `x ∈ [151, 378]`（宽 227 px），`y ∈ [81, 731]` | `x ∈ [426, 1004]`（宽 578 px），`y ∈ [215, 1715]` | 树心右移至 `x ≈ 67.8%`（`390` 宽下 `cx=264.5`；`1080` 宽下 `cx=715`） |
| 树体尺寸与光晕限幅 | `maxW ≤ (treeZone.width / 2) / 1.22`，树体+外星屑+椭圆光晕均严格收敛于 `±1.20 × maxW` | 同左（`treeBox` 宽 ≈ 550 px，高 ≈ 1460 px） | 不压字、不挤出画布、保持修长优雅的 9:16 视觉比例 |

### 2.2 列序（默认右→左 + 左→右变体）

- **默认：`rtl`（传统竖排 · 右→左，URL 参数 `d=rtl`）**
  - 最靠树的一列（右起第 1 列）：`✦` 装饰星 + `To <名字>`
  - 向左第 2 列（长祝福时继续向左延展第 3 列）：竖排祝福语（略低 `26 × scale` 起笔，形成传统信笺错落落款节奏）
- **变体：`ltr`（现代竖排 · 左→右，URL 参数 `d=ltr`）**
  - 最左第 1 列：`✦` 装饰星 + `To <名字>`
  - 向右第 2 列（及第 3 列）：竖排祝福语依次向右靠近圣诞树
- 填写页提供「左侧竖排列序」2 选项单选组（按钮高度 46 px ≥ 44 px），选择结果写入分享链接 `?d=rtl|ltr` 与草稿，打开链接自动还原。

### 2.3 字号层级、列距与字距

（下表为 `scale = stageW / 390` 基准像素值，在 `1080×1920` 下约 ×2.77 倍）

| 元素 | 单列祝福（≤ 18 字） | 双列祝福（19–40 字） | 列宽 / 行内步进 |
| --- | --- | --- | --- |
| 收件人列 `To <名字>` | 基准 `24.5 × scale`（`1080` 宽约 67.8 px） | 基准 `22.5 × scale`（`1080` 宽约 62.3 px） | 列宽 `max(fontSize × 1.24, 24 × scale)`；汉字步进 `1.18 × fontSize` |
| 祝福语列 | 基准 `19.0 × scale`（`1080` 宽约 52.6 px） | 基准 `16.8 × scale`（`1080` 宽约 46.5 px） | 列宽 `max(fontSize × 1.22, 18 × scale)`；汉字步进 `1.18 × fontSize` |
| 主列间距 `mainGap`（名 ↔ 祝福） | `14 × scale` | `11 × scale` | 清晰区分收件人与正文层级 |
| 副列间距 `subGap`（祝福 1 ↔ 2） | — | `8.5 × scale` | 紧凑连贯的阅读韵律 |

### 2.4 标点、英文与数字竖排规则

1. **角标点（`，。、；：,.;:`）**：保持自然形态，在单元格内向右上方偏移 `(+0.28 × fontSize, -0.24 × fontSize)`，步进压缩至 `0.84 × fontSize`，符合传统中文竖排右上角顿点视觉习惯。
2. **竖轴旋转标点（`「」『』（）《》〈〉—…～-`）**：顺时针旋转 `90°` 沿竖轴居中排布；弯引号/直引号 `“”‘’""''` 自动转换为 `「」『』` 后旋转 `90°` 形成标准竖排直角引号 `﹁﹂﹃﹄`；祝福语首尾自动轻缀 `﹁` / `﹂`（72% 透明度）。
3. **叹号与问号（`！？`）**：保持直立居中。
4. **英文与数字**：
   - `To` 前缀及 2 位数字/双字母（如 `25`、`12`）：采用 **纵中横（tate-chu-yoko）** 水平直立排布；
   - 单英文字母/单数字：直立排布；
   - 3 字符及以上连续拉丁/数字词（如 `Alice`、`2026`）：调用配对英文手写字体顺时针旋转 `90°` 沿竖轴排布，并通过 Canvas `measureText` 精确测量纵向步进。

### 2.5 40 字上限祝福、16 字名字与空名/默认祝福边界策略

- **长祝福拆列**：`splitBlessingColumns()` 对 ≤ 18 字保持单列；19–40 字在中间 `[36%, 64%]` 区间内优先寻找标点（`，。！？、；：～`）后自然断列拆成 2 列，无标点时均匀对半拆列。
- **双维防溢出自适应**：
  1. 纵向：优先压缩祝福列错落落差 `blessStepDown`，若单列仍超 `maxColH` 则按 `maxColH / total × 0.96` 等比缩小字号；
  2. 横向：若所有列总宽超出 `textZone.width - 4 × scale`，整体等比收缩字号、列宽与列距；
  3. 保证即便在 **16 字名字 + 40 字祝福** 极限输入下，在 `390×844` 与 `1080×1920` 均零溢出、零越界、与树保持 ≥ `minGap` 的安全间距。
- **空名 / 默认祝福回退**：祝福留空时由 `buildCardPayload()` 基于确定性种子自动选取圣诞默认祝福语；布局引擎 `computeCardLayout()` 对空名/空祝福内置兜底（`To 挚友` + `圣诞快乐，岁岁常安`），避免出现孤立 `To` 或空列。
