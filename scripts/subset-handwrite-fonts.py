#!/usr/bin/env python3
"""
Subset the 3 new open-source (SIL OFL 1.1) Chinese handwritten fonts + their 3 paired
English handwritten partner fonts into compact WOFF2 files in web/assets/fonts/.

Design guarantees:
  - Does NOT touch or delete the existing 6 WOFF2 fonts in web/assets/fonts/.
  - Each Chinese font + its English handwritten partner COMBINED stays strictly <= 350 KB
    (Chinese <= 322,000 B, English partner ~10-24 KB).
  - English partner fonts are subsetted strictly to ASCII printable (0x20-0x7E) + middle dot
    (U+00B7) so CJK glyphs and Chinese punctuation always render in the paired Chinese font.
  - Preserves vertical layout features (`vert`, `vrt2`) when present in source fonts.

Usage:
  uv run --with fonttools --with brotli python scripts/subset-handwrite-fonts.py <raw_fonts_dir>
"""

import io
import json
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "web" / "assets" / "fonts"
FREQ_FILE = REPO_ROOT / "scripts" / "freq-chars-3500.txt"

# Keep each Chinese subset <= 322,000 B so (Chinese + English partner) <= 345,000 B (< 350 KB)
TARGET_ZH_MAX_BYTES = 322_000

EN_SPECS = [
    {
        "id": "caveat",
        "src": "Caveat-Regular.ttf",
        "out": "caveat-latin.woff2",
        "name": "Caveat",
        "family": "XmasCaveat",
        "varAxis": {"wght": 500},
    },
    {
        "id": "kalam",
        "src": "Kalam-Regular.ttf",
        "out": "kalam-latin.woff2",
        "name": "Kalam",
        "family": "XmasKalam",
        "varAxis": None,
    },
    {
        "id": "sacramento",
        "src": "Sacramento-Regular.ttf",
        "out": "sacramento-latin.woff2",
        "name": "Sacramento",
        "family": "XmasSacramento",
        "varAxis": None,
    },
]

ZH_SPECS = [
    {
        "id": "longcang",
        "src": "LongCang-Regular.ttf",
        "out": "long-cang.woff2",
        "name": "龙藏手写",
        "enName": "Long Cang",
        "family": "XmasLongCang",
        "partner": "caveat",
    },
    {
        "id": "yozai",
        "src": "Yozai-Regular.ttf",
        "out": "yozai.woff2",
        "name": "悠哉手写",
        "enName": "Yozai",
        "family": "XmasYozai",
        "partner": "kalam",
    },
    {
        "id": "mashanzheng",
        "src": "MaShanZheng-Regular.ttf",
        "out": "ma-shan-zheng.woff2",
        "name": "马善政楷书",
        "enName": "Ma Shan Zheng",
        "family": "XmasMaShanZheng",
        "partner": "sacramento",
    },
]

# Always-pinned characters for Chinese handwritten fonts
PINNED_ZH_CHARS = (
    "".join(chr(c) for c in range(0x20, 0x7F))
    + "、。〃々〈〉《》「」『』【】〔〕〖〗—…·‧‘’“”〝〞～！？，．：；（）［］｛｝＋－×÷＝％￥°′″℃"
    + "︐︑︒︓︔︕︖︵︶︽︾︿﹀﹁﹂﹃﹄︱"
    + "✦✧★☆♡♥❄☃♪♫→←↑↓•"
    # Sample text, reference text, UI labels, font/palette names, default blessings
    + "林晚圣诞快乐愿你万事胜意岁岁常安"
    + "我见众生皆草木唯有见你是青山行走人间温柔星河平安喜乐"
    + "龙藏手写悠哉手写马善政楷书思源宋体思源黑体霞鹜文楷站酷快乐体钟齐志莽行书得意黑随机字体"
    + "粉晶星尘极光翡翠冰川蓝雾香槟鎏金紫罗兰梦"
    + "愿这棵发光的圣诞树把一整年的好运与温柔都点亮给你被冬日星光拥抱所有心愿都悄然今夜最亮星屑折进信封新岁喜乐常伴叮咚每一颗光点都是我对你的平安偏爱漫天雪花霓虹灯火落成明年惊喜晴朗不止每一天都有照亮瞬间"
    # Stress-test 40-char blessing & 16-char name characters
    + "星夜长明愿你在漫长冬夜里始终被温暖与爱意温柔围绕所念皆如愿所行皆坦途圣诞快乐岁岁无忧"
    + "慕容星晚欧阳清浅冬日星光使者"
    # Top 120 Chinese surnames
    + "王李张刘陈杨黄赵周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤"
    # Popular given-name & holiday poetic characters
    + "熠宸曦祺梓萱涵熙汐沐柠柚玥瑜瑾瑶琳琪琦璇璐皓昊昱晟睿逸泽轩宇航铭锦诺沫洛柒栀杳棠筝澜潇澈澄凛烬溪满雾羽晴诗韵嘉欣怡雅婷妍馨蕊宁宇晨阳子涵梓轩亦凡嘉豪思琪雨桐若曦知意阿星小满晚风挚友璀璨祝福礼盒温暖冬雪星河浪漫闪耀暴富如愿欢喜重逢恒久自由无畏甜美顺意安康吉祥如意"
)

# English partner subset: pure ASCII printable (0x20-0x7E) + middle dot (U+00B7)
# Deliberately excludes curly quotes/dashes/CJK so Chinese punctuation stays in the Chinese font.
PINNED_EN_CHARS = "".join(chr(c) for c in range(0x20, 0x7F)) + "·"


def build_zh_subset_bytes(src_path: Path, chars: list[str]) -> tuple[bytes, int]:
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
    opts.layout_features = ["kern", "vert", "vrt2"]
    opts.drop_tables += ["DSIG", "FFTM"]

    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=cps)
    sub.subset(font)
    font.flavor = "woff2"

    buf = io.BytesIO()
    font.save(buf)
    font.close()
    return buf.getvalue(), len(cps)


def build_en_subset_bytes(src_path: Path, var_axis: dict | None) -> tuple[bytes, int]:
    font = TTFont(str(src_path))
    if var_axis and "fvar" in font:
        font = instancer.instantiateVariableFont(font, var_axis, inplace=True)

    cmap = font.getBestCmap() or {}
    cps = sorted({ord(c) for c in PINNED_EN_CHARS if ord(c) in cmap})

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    opts.recommended_glyphs = True
    opts.name_IDs = [1, 2, 4, 6]
    opts.name_legacy = True
    opts.layout_features = ["kern", "liga", "calt"]
    opts.drop_tables += ["DSIG", "FFTM"]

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
        print("Usage: subset-handwrite-fonts.py <raw_fonts_dir>", file=sys.stderr)
        sys.exit(1)

    raw_dir = Path(sys.argv[1])
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Build English handwritten partner fonts
    en_summary = {}
    for spec in EN_SPECS:
        src = raw_dir / spec["src"]
        if not src.exists():
            print(f"[MISSING EN] {src}", file=sys.stderr)
            sys.exit(1)
        data, gcnt = build_en_subset_bytes(src, spec["varAxis"])
        out_path = OUT_DIR / spec["out"]
        out_path.write_bytes(data)

        # Verify basic Latin coverage
        vf = TTFont(str(out_path))
        vcmap = vf.getBestCmap() or {}
        miss = [c for c in "ToAliceMerryChristmas2026" if ord(c) not in vcmap]
        vf.close()
        assert not miss, f"{spec['id']} missing Latin chars: {miss}"

        en_summary[spec["id"]] = {
            "id": spec["id"],
            "name": spec["name"],
            "family": spec["family"],
            "file": spec["out"],
            "bytes": len(data),
            "kb": round(len(data) / 1024, 1),
            "totalGlyphs": gcnt,
        }
        print(
            f"[OK EN] {spec['id']:12s} | {spec['out']:22s} | "
            f"{len(data):7d} B ({len(data)/1024:5.1f} KB) | glyphs={gcnt}"
        )

    # 2. Build Chinese handwritten fonts with binary search under budget
    freq_chars = list(FREQ_FILE.read_text(encoding="utf-8").strip())
    pinned_unique = list(dict.fromkeys(PINNED_ZH_CHARS))
    pinned_set = set(pinned_unique)
    freq_extra = [c for c in freq_chars if c not in pinned_set]

    sample_check = "林晚圣诞快乐，愿你万事胜意，岁岁常安我见众生皆草木唯有你是青山"
    zh_summary = []

    for spec in ZH_SPECS:
        src = raw_dir / spec["src"]
        if not src.exists():
            print(f"[MISSING ZH] {src}", file=sys.stderr)
            sys.exit(1)

        partner_bytes = en_summary[spec["partner"]]["bytes"]
        # Ensure BOTH single file <= 322,000 B AND (zh + partner) <= 345,000 B (< 350 KB)
        zh_budget = min(TARGET_ZH_MAX_BYTES, 345_000 - partner_bytes)

        lo, hi = 0, len(freq_extra)
        best_bytes = None
        best_glyphs = 0

        full_bytes, full_glyphs = build_zh_subset_bytes(src, pinned_unique + freq_extra)
        if len(full_bytes) <= zh_budget:
            best_bytes, best_glyphs = full_bytes, full_glyphs
        else:
            while lo <= hi:
                mid = (lo + hi) // 2
                data, gcnt = build_zh_subset_bytes(src, pinned_unique + freq_extra[:mid])
                if len(data) <= zh_budget:
                    best_bytes, best_glyphs = data, gcnt
                    lo = mid + 1
                else:
                    hi = mid - 1

        out_path = OUT_DIR / spec["out"]
        out_path.write_bytes(best_bytes)

        vf = TTFont(str(out_path))
        vcmap = vf.getBestCmap() or {}
        missing_sample = [c for c in sample_check if ord(c) not in vcmap]
        cjk_count = sum(1 for cp in vcmap if 0x4E00 <= cp <= 0x9FFF)
        vf.close()

        assert len(best_bytes) <= 350 * 1024, f"{spec['id']} exceeded 350KB!"
        assert len(best_bytes) + partner_bytes <= 350 * 1024, f"{spec['id']} pair exceeded 350KB!"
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
            "partner": en_summary[spec["partner"]],
            "pairBytes": len(best_bytes) + partner_bytes,
            "pairKb": round((len(best_bytes) + partner_bytes) / 1024, 1),
        }
        zh_summary.append(row)
        print(
            f"[OK ZH] {spec['id']:12s} | {spec['out']:22s} | "
            f"{len(best_bytes):7d} B ({len(best_bytes)/1024:5.1f} KB) + "
            f"{spec['partner']}({partner_bytes} B) = {row['pairBytes']} B ({row['pairKb']} KB) | "
            f"total={best_glyphs:4d} (CJK={cjk_count:4d})"
        )

    print("\nJSON_SUMMARY=" + json.dumps({"zh": zh_summary, "en": en_summary}, ensure_ascii=False))


if __name__ == "__main__":
    main()
