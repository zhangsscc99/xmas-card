#!/usr/bin/env python3
"""
Subset the 6 open-source (SIL OFL 1.1) Chinese fonts into compact WOFF2 files
(strictly <= 350 KB each) for web/assets/fonts/.

Strategy:
  1. Always pin full ASCII printable (0x20-0x7E), digits, CJK & fullwidth
     punctuation, UI strings, default blessings, holiday vocabulary, and top
     Chinese surnames & poetic given-name characters.
  2. Fill the remaining budget up to <= 345,000 bytes (< 350 KB in both decimal
     and binary KiB) using binary search over the 2.5B-character-corpus
     frequency-ranked 3,500 common Simplified Chinese character table
     (scripts/freq-chars-3500.txt).

Usage:
  uv run --with fonttools --with brotli python scripts/subset-fonts.py <raw_fonts_dir>
"""

import io
import json
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "web" / "assets" / "fonts"
FREQ_FILE = REPO_ROOT / "scripts" / "freq-chars-3500.txt"
TARGET_MAX_BYTES = 345_000  # Strictly <= 345 KB (< 350,000 B and < 350 KiB = 358,400 B)

FONT_SPECS = [
    {
        "id": "serif",
        "src": "NotoSerifCJKsc-Medium.otf",
        "out": "noto-serif-sc.woff2",
        "name": "思源宋体",
        "enName": "Noto Serif SC",
        "family": "XmasNotoSerif",
    },
    {
        "id": "sans",
        "src": "NotoSansCJKsc-Medium.otf",
        "out": "noto-sans-sc.woff2",
        "name": "思源黑体",
        "enName": "Noto Sans SC",
        "family": "XmasNotoSans",
    },
    {
        "id": "wenkai",
        "src": "LXGWWenKai-Medium.ttf",
        "out": "lxgw-wenkai.woff2",
        "name": "霞鹜文楷",
        "enName": "LXGW WenKai",
        "family": "XmasLXGWWenKai",
    },
    {
        "id": "kuaile",
        "src": "ZCOOLKuaiLe-Regular.ttf",
        "out": "zcool-kuaile.woff2",
        "name": "站酷快乐体",
        "enName": "ZCOOL KuaiLe",
        "family": "XmasZCOOLKuaiLe",
    },
    {
        "id": "zhimang",
        "src": "ZhiMangXing-Regular.ttf",
        "out": "zhi-mang-xing.woff2",
        "name": "钟齐志莽行书",
        "enName": "Zhi Mang Xing",
        "family": "XmasZhiMangXing",
    },
    {
        "id": "smiley",
        "src": "smiley/SmileySans-Oblique.ttf",
        "out": "smiley-sans.woff2",
        "name": "得意黑",
        "enName": "Smiley Sans",
        "family": "XmasSmileySans",
    },
]

# Always-pinned characters: ASCII, punctuation, UI, holiday blessings, top surnames & given names
PINNED_CHARS = (
    "".join(chr(c) for c in range(0x20, 0x7F))
    + "、。〃々〈〉《》「」『』【】〔〕〖〗—…·‧‘’“”〝〞～！？，．：；（）［］｛｝＋－×÷＝％￥°′″℃"
    + "✦✧★☆♡♥❄☃♪♫→←↑↓•"
    # Sample text, UI font names, palette names, default blessings
    + "林晚圣诞快乐愿你万事胜意岁岁常安"
    + "思源宋体思源黑体霞鹜文楷站酷快乐体钟齐志莽行书得意黑随机字体"
    + "粉晶星尘极光翡翠冰川蓝雾香槟鎏金紫罗兰梦"
    + "愿这棵发光的圣诞树把一整年的好运与温柔都点亮给你被冬日星光拥抱所有心愿都悄然今夜最亮星屑折进信封新岁喜乐常伴叮咚每一颗光点都是我对你的平安偏爱漫天雪花霓虹灯火落成明年惊喜晴朗不止每一天都有照亮瞬间"
    # Top 120 Chinese surnames
    + "王李张刘陈杨黄赵周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤"
    # Popular given-name & holiday poetic characters
    + "熠宸曦祺梓萱涵熙汐沐柠柚玥瑜瑾瑶琳琪琦璇璐皓昊昱晟睿逸泽轩宇航铭锦诺沫洛柒栀杳棠筝澜潇澈澄凛烬溪满雾羽晴诗韵嘉欣怡雅婷妍馨蕊宁宇晨阳子涵梓轩亦凡嘉豪思琪雨桐若曦知意阿星小满晚风挚友璀璨祝福礼盒温暖冬雪星河浪漫闪耀暴富如愿欢喜重逢恒久自由无畏甜美顺意安康吉祥如意"
)


def build_subset_bytes(src_path: Path, chars: list[str]) -> tuple[bytes, int]:
    font = TTFont(str(src_path))
    cmap = font.getBestCmap() or {}
    cps = sorted({ord(c) for c in chars if ord(c) in cmap})

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    opts.recommended_glyphs = True
    opts.name_IDs = [1, 2, 4, 6]
    opts.name_legacy = True
    opts.layout_features = ["kern"]
    opts.drop_tables += ["DSIG", "FFTM", "vhea", "vmtx", "VORG"]

    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=cps)
    sub.subset(font)
    font.flavor = "woff2"

    buf = io.BytesIO()
    font.save(buf)
    font.close()
    return buf.getvalue(), len(cps)


def main():
    if len(sys.argv) < 2:
        print("Usage: subset-fonts.py <raw_fonts_dir>", file=sys.stderr)
        sys.exit(1)

    raw_dir = Path(sys.argv[1])
    freq_chars = list(FREQ_FILE.read_text(encoding="utf-8").strip())
    pinned_unique = list(dict.fromkeys(PINNED_CHARS))
    pinned_set = set(pinned_unique)
    freq_extra = [c for c in freq_chars if c not in pinned_set]

    # Clean output directory before regenerating
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("*.woff2"):
        old.unlink()

    sample_check = "林晚圣诞快乐，愿你万事胜意，岁岁常安To0123456789"
    summary = []

    for spec in FONT_SPECS:
        src = raw_dir / spec["src"]
        if not src.exists():
            print(f"[MISSING] {src}", file=sys.stderr)
            sys.exit(1)

        # Binary search max count of freq_extra that fits <= TARGET_MAX_BYTES
        lo, hi = 0, len(freq_extra)
        best_bytes = None
        best_glyphs = 0
        best_n = 0

        # Check full 3500 first
        full_bytes, full_glyphs = build_subset_bytes(src, pinned_unique + freq_extra)
        if len(full_bytes) <= TARGET_MAX_BYTES:
            best_bytes, best_glyphs, best_n = full_bytes, full_glyphs, len(freq_extra)
        else:
            while lo <= hi:
                mid = (lo + hi) // 2
                data, gcnt = build_subset_bytes(src, pinned_unique + freq_extra[:mid])
                if len(data) <= TARGET_MAX_BYTES:
                    best_bytes, best_glyphs, best_n = data, gcnt, mid
                    lo = mid + 1
                else:
                    hi = mid - 1

        out_path = OUT_DIR / spec["out"]
        out_path.write_bytes(best_bytes)

        # Verify every sample character exists in the final subset WOFF2
        vf = TTFont(str(out_path))
        vcmap = vf.getBestCmap() or {}
        missing_sample = [c for c in sample_check if ord(c) not in vcmap]
        cjk_count = sum(1 for cp in vcmap if 0x4E00 <= cp <= 0x9FFF)
        vf.close()

        assert len(best_bytes) <= 350 * 1024, f"{spec['id']} exceeded 350KB!"
        assert not missing_sample, f"{spec['id']} missing sample chars: {missing_sample}"

        row = {
            "id": spec["id"],
            "name": spec["name"],
            "enName": spec["enName"],
            "family": spec["family"],
            "file": spec["out"],
            "bytes": len(best_bytes),
            "kb": round(len(best_bytes) / 1024, 1),
            "totalGlyphs": best_glyphs,
            "cjkChars": cjk_count,
        }
        summary.append(row)
        print(
            f"[OK] {spec['id']:8s} | {spec['name']:6s} | {spec['out']:20s} | "
            f"{len(best_bytes):7d} B ({len(best_bytes)/1024:5.1f} KB) | "
            f"total={best_glyphs:4d} (CJK={cjk_count:4d}) | missingSample={missing_sample}"
        )

    print("\nJSON_SUMMARY=" + json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
