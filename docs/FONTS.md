# 圣诞树贺卡 · 6 款开源可商用中文字体清单

全部 6 款字体均已使用 `fontTools`（`pyftsubset` 引擎 + Brotli WOFF2 压缩）在本地完成子集化并打包至 `web/assets/fonts/`，**零外链请求**，单款体积均严格控制在 **≤ 350 KB**，均采用 **SIL Open Font License 1.1（OFL-1.1）** 开源可商用许可证。

![6 款中文字体样张](./font-samples.png)

> 样张由 [`scripts/make-font-samples.mjs`](../scripts/make-font-samples.mjs) 通过 Playwright 加载实际打包的本地 WOFF2 子集渲染生成（宽 `1080px`，6 款字体均经 `document.fonts.check` 校验为真，绝无系统字体冒充）。

## 字体总览表

| 序号 | URL 参数 `f` | 中文名 | 字体族名（原名 / CSS 注册族名） | 来源链接 | 许可证 | 子集文件 | 子集后字节数 | 收录字形数（含汉字） | 加载策略 | 一句话风格描述 |
| :---: | :---: | --- | --- | --- | :---: | --- | ---: | ---: | :---: | --- |
| 1 | `serif` | 思源宋体 | Noto Serif CJK SC / `XmasNotoSerif` | https://github.com/notofonts/noto-cjk | SIL OFL 1.1 | `web/assets/fonts/noto-serif-sc.woff2` | **344,440 B**（336.4 KB） | 1,940（1,781 汉字） | 默认随首屏加载 | 经典出版级衬线宋体，横细竖粗、端庄典雅，兼具冬夜信笺的仪式感。 |
| 2 | `sans` | 思源黑体 | Noto Sans CJK SC / `XmasNotoSans` | https://github.com/notofonts/noto-cjk | SIL OFL 1.1 | `web/assets/fonts/noto-sans-sc.woff2` | **344,944 B**（336.9 KB） | 2,410（2,251 汉字） | 切到时按需懒加载 | 利落克制的现代无衬线黑体，深色夜空背景下通透清晰、极简高级。 |
| 3 | `wenkai` | 霞鹜文楷 | LXGW WenKai Medium / `XmasLXGWWenKai` | https://github.com/lxgw/LxgwWenKai | SIL OFL 1.1 | `web/assets/fonts/lxgw-wenkai.woff2` | **344,816 B**（336.7 KB） | 1,656（1,497 汉字） | 切到时按需懒加载 | 兼具楷书风骨与手写温情，笔触柔和亲切，宛如冬夜亲笔写就的问候。 |
| 4 | `kuaile` | 站酷快乐体 | ZCOOL KuaiLe / `XmasZCOOLKuaiLe` | https://github.com/google/fonts/tree/main/ofl/zcoolkuaile | SIL OFL 1.1 | `web/assets/fonts/zcool-kuaile.woff2` | **344,924 B**（336.8 KB） | 3,082（2,942 汉字） | 切到时按需懒加载 | 圆润饱满带手绘弧度的俏皮圆体，轻松明快、节日喜悦感十足。 |
| 5 | `zhimang` | 钟齐志莽行书 | Zhi Mang Xing / `XmasZhiMangXing` | https://github.com/google/fonts/tree/main/ofl/zhimangxing | SIL OFL 1.1 | `web/assets/fonts/zhi-mang-xing.woff2` | **344,844 B**（336.8 KB） | 1,244（1,105 汉字） | 切到时按需懒加载 | 奔放飘逸的中国毛笔行书，墨韵洒脱、古朴浪漫，赋予圣诞祝福东方诗意。 |
| 6 | `smiley` | 得意黑 | Smiley Sans Oblique / `XmasSmileySans` | https://github.com/atelier-anchor/smiley-sans | SIL OFL 1.1 | `web/assets/fonts/smiley-sans.woff2` | **344,836 B**（336.8 KB） | 2,748（2,599 汉字） | 切到时按需懒加载 | 修长微斜的现代人文几何无衬线体，摩登轻快、海报视觉辨识度极强。 |

## 选型与子集化说明

1. **风格差异最大化**：6 款字体完整覆盖了「优雅衬线宋 → 干净现代黑体 → 温润手写楷 → 圆润俏皮圆体 → 复古毛笔行书 → 现代几何斜体」六大视觉象限，并额外在填写页提供「随机字体」选项（生成时由确定性种子解析为 6 款之一并写入分享链接 `?f=...`）。
2. **高频优先子集化（单款 ≤ 350 KB）**：
   - 使用 [`scripts/subset-fonts.py`](../scripts/subset-fonts.py) 与基于 25 亿字语料字频统计排序的 3,500 常用汉字表 [`scripts/freq-chars-3500.txt`](../scripts/freq-chars-3500.txt)。
   - 每款字体均固定优先收录：完整 ASCII 可打印字符（含数字 `0–9`、大小写英文字母与常用符号）、中英文标点与星形装饰符、全套贺卡 UI 与默认祝福语用字、前 120 大常见中文姓氏与高频起名/节日祝福用字；随后二分填充最高频常用汉字直至体积逼近 `345,000 B`（严格 `< 350 KB`），在 `≤ 350 KB` 预算下最大化日常人名与祝福语命中率（按字频加权覆盖 90%–99% 以上常见现代汉语文本），极少数生僻字平滑回退至同风格系统字体，不出现方框缺字。
3. **懒加载与首屏预算**：
   - 全部字体通过 `web/assets/fonts.js` 中的 `FontFace` API 按需加载，不在 CSS 中提前声明未使用字体的 `@font-face`。
   - 首屏仅加载默认字体 `noto-serif-sc.woff2`（336.4 KB），未选中的其余 5 款字体绝不预加载；切换到某款字体后先 `await face.load()` 再切换 `--font-card` 与 Canvas 绘制，避免布局跳动（CLS）或错字闪烁。
4. **复跑样张脚本**：
   ```bash
   node scripts/make-font-samples.mjs
   ```
