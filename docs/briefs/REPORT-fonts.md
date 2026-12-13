# 交付报告 · web/ 字体选项车道（feat/fonts）

## 1. 选型方案与理由（6 款开源可商用中文字体）

针对用户反馈「默认字体不好看，希望多给几种字体选项挑」，本轮为 `web/` 精选 **6 款风格鲜明、全部采用 SIL Open Font License 1.1（开源可商用）** 的中文字体，完整覆盖「优雅衬线宋 / 干净现代黑体 / 温润手写楷 / 圆润俏皮圆体 / 复古毛笔行书 / 现代几何斜体」六大视觉风格，并额外在填写页提供「✦ 随机字体」选项：

| 序号 | 参数 `f` | 中文名 | 字体族名（原名 / CSS 注册族名） | 风格定位 | 选型理由 | 许可证 | 子集文件 | 字节数 | 收录字形（汉字） | 加载方式 |
| :---: | :---: | --- | --- | :---: | --- | :---: | --- | ---: | ---: | :---: |
| 1 | `serif` | 思源宋体 | Noto Serif CJK SC / `XmasNotoSerif` | 优雅衬线 | 经典出版级宋体，横细竖粗、端庄典雅，作为默认首屏字体兼具仪式感与稳妥审美 | SIL OFL 1.1 | `noto-serif-sc.woff2` | **344,440 B**（336.4 KB） | 1,940（1,781） | 默认首屏加载 |
| 2 | `sans` | 思源黑体 | Noto Sans CJK SC / `XmasNotoSans` | 干净黑体 | 现代极简无衬线体，深色夜空与霓虹光晕下通透利落、阅读负担最低 | SIL OFL 1.1 | `noto-sans-sc.woff2` | **344,944 B**（336.9 KB） | 2,410（2,251） | 按需懒加载 |
| 3 | `wenkai` | 霞鹜文楷 | LXGW WenKai Medium / `XmasLXGWWenKai` | 温润手写 | 兼具楷书风骨与手写温情，笔触亲切柔和，最贴近亲笔冬夜贺卡质感 | SIL OFL 1.1 | `lxgw-wenkai.woff2` | **344,816 B**（336.7 KB） | 1,656（1,497） | 按需懒加载 |
| 4 | `kuaile` | 站酷快乐体 | ZCOOL KuaiLe / `XmasZCOOLKuaiLe` | 圆润俏皮 | 圆润饱满带手绘弧度的俏皮圆体，轻松欢快、节日氛围浓厚，与严肃衬线形成强反差 | SIL OFL 1.1 | `zcool-kuaile.woff2` | **344,924 B**（336.8 KB） | 3,082（2,942） | 按需懒加载 |
| 5 | `zhimang` | 钟齐志莽行书 | Zhi Mang Xing / `XmasZhiMangXing` | 复古书法 | 飘逸奔放的中国毛笔行书，墨韵感强，较同系列毛笔体轮廓更紧凑、单款可装更多汉字 | SIL OFL 1.1 | `zhi-mang-xing.woff2` | **344,844 B**（336.8 KB） | 1,244（1,105） | 按需懒加载 |
| 6 | `smiley` | 得意黑 | Smiley Sans Oblique / `XmasSmileySans` | 现代几何 | 备受好评的人文几何微斜无衬线体，轮廓极为精炼，摩登轻快、海报辨识度拉满 | SIL OFL 1.1 | `smiley-sans.woff2` | **344,836 B**（336.8 KB） | 2,748（2,599） | 按需懒加载 |

- **子集化工艺**：使用 [`scripts/subset-fonts.py`](../../scripts/subset-fonts.py)（基于 `fontTools` + `brotli` 生成 WOFF2，去 hinting 与冗余表）配合 25 亿字语料字频排序的 3,500 常用字表 [`scripts/freq-chars-3500.txt`](../../scripts/freq-chars-3500.txt)：固定优先收录完整 ASCII（含数字 `0–9`、大小写字母、符号）、中英文标点与装饰星符、全套贺卡 UI 与默认祝福语、前 120 大中文姓氏与高频起名/节日字，再二分填充最高频汉字直至每款严格 `≤ 345,000 B`（均 `< 350 KB`）。
- **样张与清单文档**：
  - 样张图片：[`docs/font-samples.png`](../font-samples.png)（宽 `1080px` × 高 `1490px`，纵向 6 行，使用实际本地打包的 WOFF2 子集渲染「林晚」+「圣诞快乐，愿你万事胜意，岁岁常安」，全部经 `document.fonts.check` 校验为真）。
  - 样张脚本：[`scripts/make-font-samples.mjs`](../../scripts/make-font-samples.mjs)（Playwright 截图，可随时 `node scripts/make-font-samples.mjs` 复跑）。
  - 字体清单：[`docs/FONTS.md`](../FONTS.md)（完整记录中文名、字体族名、来源链接、许可证、字节数与一句话风格描述）。

## 2. 功能与性能实现要点

1. **填写页字体选择器与零跳动预览**：
   - 在 [`web/index.html`](../../web/index.html) 填写表单新增「贺卡字体风格」选区（3×2 六款字体按钮 + 全宽「✦ 随机字体」，共 7 项，高度均 `≥ 44px`），并附固定高度 `44px` 的实时预览条（`#font-preview`），用户输入名字或点选字体时实时预览效果且零布局跳动（CLS = 0）。
2. **严格按需懒加载与首屏预算**：
   - [`web/assets/fonts.js`](../../web/assets/fonts.js) 统一通过 `FontFace` API + `new URL('./fonts/' + file, import.meta.url)` 按需拉取，不在 CSS 中提前声明未使用字体的 `@font-face`；
   - 首屏仅加载默认字体 `noto-serif-sc.woff2`（336.4 KB），首屏总传输实测 **456,397 B（445.7 KB）**，远低于 `1.2 MB` 预算；未选中其他 5 款时零预加载请求；打开带 `?f=...` 的分享链接时仅拉取该链接指定的单款字体；
   - 切换字体时采用单调递增序号防竞态，先 `await face.load()` 与 `document.fonts.load(...)` 再更新 `--font-card`，确保无错字闪烁与无布局跳动。
3. **全链路生效（分享链接 + 信封 + 树画面 + 1080×1920 成图）**：
   - [`web/assets/url-state.js`](../../web/assets/url-state.js)：新增 `?f=<fontId>` 编解码（支持 `random` 确定性解析；兼容旧无 `f` 参数链接默认回退 `serif`）；
   - 信封收件人名字（`#envelope-recipient`）、树画面名字与祝福语（`#tree-recipient`、`#tree-blessing`）均绑定 `var(--font-card)`（`font-weight: 400` 避免手写/书法体伪粗体失真）；
   - [`web/assets/tree-renderer.js`](../../web/assets/tree-renderer.js)：`exportPosterPngBlob` 在绘制 `1080×1920` Canvas 前先 `await ensureFontLoaded(card.font)`，再以选定字体绘制收件人署名与祝福语，并在底栏标注当前配色与字体名；
   - [`web/e2e/serve.mjs`](../../web/e2e/serve.mjs)：补齐 `.woff2`（`font/woff2`）等字体 MIME 映射。

## 3. 机器验收实测数字

测试命令：`cd web && npx playwright test --repeat-each=3`（390×844 mobile viewport，`deviceScaleFactor: 2`，本机 Google Chrome，无 retries）。

| 验收项 | 规格要求 | 实测结果（3 轮连跑） | 结论 |
| --- | --- | --- | :---: |
| 1. 6 款字体加载与 Canvas 生效 | 逐款切换 `document.fonts.check === true` + 成图像素 SHA-256 两两不同 | 6/6 全部 `document.fonts.check === true`；信封/树画面 `computedStyle.fontFamily` 均命中对应族名；6 款 `1080×1920` 成图产出 **6/6 互不相同 SHA-256**（`serif:947525cafc8c`、`sans:ac2bb1cdad03`、`wenkai:72ca0bf69fed`、`kuaile:7a9f4c9ef5a7`、`zhimang:c2f01ffc7b02`、`smiley:d92f934d82ff`） | PASS |
| 2. 分享链接字体确定性与差异性 | 同链接两个全新上下文打开 hash 相同；换字体 hash 不同 | 同一 `?f=serif` 与 `?f=zhimang` 链接跨全新无 localStorage 上下文打开，树画布与 `1080×1920` 成图 SHA-256 100% 相同（`poster1=4c6b34d3a192efef`，`zhimang=c2f01ffc7b02`）；换字体（如 `zhimang` → `kuaile`）成图 hash 不同（`c2f01ffc7b02` vs `7a9f4c9ef5a7`） | PASS |
| 3. 首屏体积与按需懒加载 | 首屏总传输 `< 1.2 MB`，未选非默认字体不得预加载 | 首屏总传输 **456,397 B（445.7 KB）**；首屏仅请求 `noto-serif-sc.woff2`（1 个字体文件）；点选 `wenkai` 后才按需请求 `lxgw-wenkai.woff2`；零外链请求 | PASS |
| 4. 零报错与 3 次连跑全绿 | `console.error = 0`；`--repeat-each=3` 全绿 | `console.error = 0`、`pageerror = 0`；**12/12 passed（3 轮 × 4 用例，总耗时 1.5m）** | PASS |
| 5. 移动端排版与触控尺寸 | `390×844` 无横向滚动；所有可点元素高度 `≥ 44px` | `scrollWidth <= innerWidth + 1`；填写页全部 17 个可点元素（含 7 个字体按钮）高度均 `≥ 44px`；开封耗时 `1216–1226 ms`；树非空占比 `47.89%–48.52%`；发光占比 `37.35%–38.21%`；子路径 `/xmas/assets/fonts/*.woff2` 全部返回 `200` + `font/woff2` 且 `≤ 350 KB` | PASS |

### `npx playwright test --repeat-each=3` 实测输出摘要

```text
Running 12 tests using 1 worker

[METRICS-MAIN] firstLoadBytes=456397 initialFonts=noto-serif-sc.woff2 openDurationMs=1216 nonEmptyRatio=48.52% luminousRatio=38.21% posterBytes=2557720 posterDims=1080x1920 consoleErrors=0
  ✓   1 首屏排版、懒加载预算(<1.2MB)、三态流畅切换、树渲染占比、1080x1920 PNG 保存与零报错 (2.9s)
[METRICS-HASH] base1=8daa329b9e0ba7ed base2=8daa329b9e0ba7ed poster1=4c6b34d3a192efef poster2=4c6b34d3a192efef diffName=12a747041bb881b6 diffColor=449a52455767b855 diffBlessing=78bf5766fcb4acd6
  ✓   2 分享链接无状态确定性（两次打开同 hash）与差异性（改名字/颜色/祝福语不同 hash） (9.7s)
[METRICS-FONTS] unique=6/6 serif:947525cafc8c sans:ac2bb1cdad03 wenkai:72ca0bf69fed kuaile:7a9f4c9ef5a7 zhimang:c2f01ffc7b02 smiley:d92f934d82ff
  ✓   3 字体专项验收: 6 款字体全部加载生效(document.fonts.check=true)、成图像素 hash 两两不同、同链接同 hash (14.1s)
  ✓   4 子路径 /xmas/ 静态部署兼容性、字体 MIME 类型与未知路径 404 检查 (2.1s)

[METRICS-MAIN] firstLoadBytes=456397 initialFonts=noto-serif-sc.woff2 openDurationMs=1226 nonEmptyRatio=48.01% luminousRatio=37.64% posterBytes=2530214 posterDims=1080x1920 consoleErrors=0
  ✓   5 ... (2.7s)
[METRICS-HASH] base1=8daa329b9e0ba7ed base2=8daa329b9e0ba7ed poster1=4c6b34d3a192efef poster2=4c6b34d3a192efef diffName=12a747041bb881b6 diffColor=449a52455767b855 diffBlessing=78bf5766fcb4acd6
  ✓   6 ... (9.8s)
[METRICS-FONTS] unique=6/6 serif:947525cafc8c sans:ac2bb1cdad03 wenkai:72ca0bf69fed kuaile:7a9f4c9ef5a7 zhimang:c2f01ffc7b02 smiley:d92f934d82ff
  ✓   7 ... (14.1s)
  ✓   8 ... (2.1s)

[METRICS-MAIN] firstLoadBytes=456397 initialFonts=noto-serif-sc.woff2 openDurationMs=1222 nonEmptyRatio=47.89% luminousRatio=37.35% posterBytes=2509154 posterDims=1080x1920 consoleErrors=0
  ✓   9 ... (2.7s)
[METRICS-HASH] base1=8daa329b9e0ba7ed base2=8daa329b9e0ba7ed poster1=4c6b34d3a192efef poster2=4c6b34d3a192efef diffName=12a747041bb881b6 diffColor=449a52455767b855 diffBlessing=78bf5766fcb4acd6
  ✓  10 ... (9.8s)
[METRICS-FONTS] unique=6/6 serif:947525cafc8c sans:ac2bb1cdad03 wenkai:72ca0bf69fed kuaile:7a9f4c9ef5a7 zhimang:c2f01ffc7b02 smiley:d92f934d82ff
  ✓  11 ... (14.1s)
  ✓  12 ... (2.1s)

  12 passed (1.5m)
```

## 4. 边界核对

- 未改动 `douyin/` 下任何文件。
- 未改动 `docs/SPEC.md` 已定死设定。
- 未执行任何服务器部署操作。
- 已提交至分支 `feat/fonts` 并推送 `origin feat/fonts`。
