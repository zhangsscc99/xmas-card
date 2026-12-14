"""uv run --with fonttools --with brotli scripts/douyin-fonts.py NotoSansCJKsc-Regular.otf

Rebuild the offline TrueType faces. The web sans subset lacks UI characters,
so pass its upstream OTF from notofonts/noto-cjk (Sans/OTF/SimplifiedChinese).
"""
import json
import re
import subprocess
import sys
from pathlib import Path
from fontTools import subset
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
project = root / "douyin"
catalog = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", """
import { FONTS } from './douyin/shared/fonts.js';
import { NAME_CHARS, NAMES, GREETINGS, CARD_FONTS, PALETTES } from './douyin/card-data.js';
console.log(JSON.stringify({
  faces: FONTS.map((f,i)=>({...f, path:CARD_FONTS[i].path})),
  card: NAME_CHARS.join('')+NAMES.map(n=>n.label).join('')+GREETINGS.map(g=>g.full).join(''),
  ui: PALETTES.map(p=>p.name).join('')+FONTS.map(f=>f.tag+f.name).join(''),
}));
"""], cwd=root))
card = catalog["card"] + "，。、；：！？·圣诞快乐" + "".join(map(chr, range(32, 127)))
ui = card + catalog["ui"]
for path in [*project.glob("*.js"), *project.glob("scenes/*.js"), *project.glob("detail/assets/*.json")]:
    if "sdk" not in path.name:
        ui += "".join(re.findall(r"""["']([^"'\n]*)["']""", path.read_text()))


def truetype(font, label):
    # Convert the two CFF faces to quadratic outlines and subset the other
    # seven directly. Give each modified font its own internal family name.
    if "CFF " in font:
        upm = font["head"].unitsPerEm
        builder = FontBuilder(upm, isTTF=True)
        builder.setupGlyphOrder(font.getGlyphOrder())
        builder.setupCharacterMap(font.getBestCmap())
        shapes = {}
        for name, glyph in font.getGlyphSet().items():
            pen = TTGlyphPen(None)
            glyph.draw(Cu2QuPen(pen, upm / 1000, reverse_direction=True))
            shapes[name] = pen.glyph()
        builder.setupGlyf(shapes)
        builder.setupHorizontalMetrics(font["hmtx"].metrics)
        builder.setupHorizontalHeader(ascent=font["hhea"].ascent, descent=font["hhea"].descent)
        builder.font["OS/2"] = font["OS/2"]
        builder.setupPost()
        builder.setupMaxp()
    else:
        builder = FontBuilder(font=font)
    builder.setupNameTable({"familyName": label, "styleName": "Regular",
                            "fullName": label, "psName": label, "uniqueFontIdentifier": label})
    font = builder.font
    font.flavor = None
    # Some Chinese faces omit the middle dot. Supply the separator explicitly.
    if 183 not in font.getBestCmap():
        u = font["head"].unitsPerEm
        pen = TTGlyphPen(None)
        pen.moveTo((.18*u, .38*u))
        for x,y in [(.25,.45),(.32,.38),(.25,.31)]:
            pen.lineTo((x*u, y*u))
        pen.closePath()
        font["glyf"]["dotmid"] = pen.glyph()
        font["hmtx"]["dotmid"] = (round(u/2), round(.18*u))
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[183] = "dotmid"
    return font


RAW_FILES = {
    "sans": "NotoSansCJKsc-Regular.otf",
    "serif": "NotoSerifCJKsc-Medium.otf",
    "wenkai": "LXGWWenKai-Medium.ttf",
    "kuaile": "ZCOOLKuaiLe-Regular.ttf",
    "zhimang": "ZhiMangXing-Regular.ttf",
    "smiley": "SmileySans-Oblique.ttf",
    "longcang": "LongCang-Regular.ttf",
    "yozai": "Yozai-Regular.ttf",
    "mashanzheng": "MaShanZheng-Regular.ttf",
}

arg_path = Path(sys.argv[1])
for face in catalog["faces"]:
    key = face["id"]
    if arg_path.is_dir():
        cand = arg_path / RAW_FILES.get(key, "")
        src = cand if cand.exists() else root / "web/assets/fonts" / face["file"]
    else:
        src = arg_path if key == "sans" else root / "web/assets/fonts" / face["file"]
    chars = ui if key == "sans" else card
    if face["isHandwrite"]:
        chars += "龙藏手写悠哉马善政楷书"
    if key == "serif":
        chars += "把一棵发光的圣诞树藏进信封送给你收到一封藏着圣诞树的星光来信"
    font = TTFont(src, recalcTimestamp=False)
    opts = subset.Options()
    opts.hinting = False
    opts.layout_features = ["kern"]
    sub = subset.Subsetter(options=opts)
    sub.populate(text=chars)
    sub.subset(font)
    result = truetype(font, "Starlight" + key.title())
    out = project / face["path"]
    result.recalcTimestamp = False
    result["head"].modified = font["head"].modified
    result.save(out)
    print(out.name, out.stat().st_size, "".join(sorted(set(c for c in chars if ord(c)>127 and ord(c) not in result.getBestCmap()))))
