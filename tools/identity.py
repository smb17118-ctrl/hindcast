"""Build an outlined Fraunces lockup from the locally installed OFL font."""

from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

BRAND = Path("brand")
FONTS = Path("web/node_modules/@fontsource-variable")


def outlines():
    f = TTFont(FONTS / "fraunces/files/fraunces-latin-wght-normal.woff2")
    f = instantiateVariableFont(f, {"wght": 600})
    glyphs = f.getGlyphSet()
    scale = 46 / f["OS/2"].sCapHeight
    x = 0.0
    shapes = []
    for char in "Hindcast":
        glyph = glyphs[f.getBestCmap()[ord(char)]]
        pen = SVGPathPen(glyphs)
        glyph.draw(pen)
        shapes.append(f'<path transform="translate({x:.2f} 0)" d="{pen.getCommands()}"/>')
        x += glyph.width - 0.02 * f["head"].unitsPerEm
    width = round(67 + x * scale + 8)
    mark = (BRAND / "hindcast-mark.svg").read_text(encoding="utf8").strip()
    mark = mark.replace("<svg ", '<svg width="64" height="64" ', 1)
    logo = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 64" role="img" aria-label="Hindcast">
{mark}
<g fill="#0E1B2A" transform="translate(65 55) scale({scale:.9f} {-scale:.9f})">
{"".join(shapes)}
</g>
</svg>
"""
    (BRAND / "lockup.svg").write_text(logo, encoding="utf8", newline="\n")


if __name__ == "__main__":
    outlines()
