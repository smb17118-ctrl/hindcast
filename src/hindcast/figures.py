"""Small deterministic vector charts built directly from the claims ledger."""

from html import escape
from pathlib import Path

INK = "#0E1B2A"
MUTED = "#4A5868"
BLUE = "#1D4ED8"
PAPER = "#F7F5F0"
LINE = "#D9D4C7"
ORANGE = "#B93C0A"


class Figure:
    def __init__(self, w, h, title, desc):
        self.parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-labelledby="name description">',
            f'<title id="name">{escape(title)}</title>',
            f'<desc id="description">{escape(desc)}</desc>',
            f'<rect width="{w}" height="{h}" rx="12" fill="{PAPER}"/>',
        ]

    def text(self, x, y, label, size=17, color=INK, font="Inter", align="start", weight=400):
        self.parts.append(
            f'<text x="{x:.2f}" y="{y:.2f}" font-family="{font}" text-anchor="{align}" fill="{color}" font-size="{size}" font-weight="{weight}">{escape(str(label))}</text>'
        )

    def line(self, x, y, a, b, color=LINE, width=1.5, dash=False):
        pattern = ' stroke-dasharray="6 5"' if dash else ""
        self.parts.append(
            f'<path d="M{x:.2f} {y:.2f}L{a:.2f} {b:.2f}" stroke="{color}" stroke-width="{width}"{pattern}/>'
        )

    def rect(self, x, y, w, h, fill, opacity=1.0):
        self.parts.append(
            f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}" fill="{fill}" fill-opacity="{opacity:.3f}"/>'
        )

    def render(self, data):
        return ("\n".join(self.parts + [f"<!-- results {data['hash']} -->", "</svg>", ""])).encode()


def reliability(c):
    h = c["high"]["h"]
    table = c["detail"]["bands"]
    f = Figure(
        1080,
        335,
        "The diagonal marks agreement between forecasts and observed outcomes.",
        "Each dot is one supported probability band. Whiskers show the range across origin groups. Horizontal axis is mean forecast and vertical axis is observed success.",
    )
    for j, (method, label) in enumerate(
        [("TMC", "Domestic Monte Carlo"), ("WB", "World bootstrap"), ("HINDCAST", "Hindcast")]
    ):
        left = 64 + 356 * j
        f.text(left - 34, 34, label, 23, INK, "Fraunces", weight=600)
        bottom, width, height = 280, 252, 220
        for k in (0, 0.5, 1):
            x, y = left + width * k, bottom - height * k
            f.line(left, y, left + width, y)
            f.text(left - 8, y + 6, f"{k:.0%}", 16, MUTED, "JetBrains Mono", "end")
            f.text(x, bottom + 28, f"{k:.0%}", 16, MUTED, "JetBrains Mono", "middle")
        f.line(left, bottom, left + width, bottom - height, MUTED, 1.7, True)
        for r in table:
            if r["h"] != h or r["method"] != method or not r["supported"]:
                continue
            x, y = left + width * r["forecast"], bottom - height * r["observed"]
            ends = [bottom - height * v for v in r["range"]]
            f.line(x, ends[0], x, ends[1], BLUE, 2.5)
            for point in ends:
                f.line(x - 4, point, x + 4, point, BLUE, 2.3)
            f.parts.append(
                f'<circle cx="{x:.2f}" cy="{y:.2f}" r="6" fill="{BLUE}" stroke="#ffffff" stroke-width="1.5"/>'
            )
    return f.render(c)


def geography(c):
    h = c["high"]["h"]
    records = {(v["country"], v["group"]): v for v in c["detail"]["errors"] if v["h"] == h}
    countries = sorted({country for country, _ in records})
    origins = c["comparisons"][f"C1-{h}"]["origins"]
    f = Figure(
        560,
        582,
        "Domestic probability errors vary across countries and eras.",
        "Cell values are Brier losses. Darker warm tones indicate larger error. Dashes mark missing records.",
    )
    f.text(17, 30, "Domestic Brier loss by forecast year", 23, INK, "Fraunces", weight=600)
    labels = list(reversed(list(enumerate(origins))))
    for i, (_, bounds) in enumerate(labels):
        f.text(136 + i * 117, 66, f"{bounds[0]}-{bounds[1]}", 16, MUTED, "JetBrains Mono", "middle")
    for j, code in enumerate(countries):
        y = 77 + 31 * j
        f.text(19, y + 20, code, 17, INK, "JetBrains Mono")
        for i, (group, _) in enumerate(labels):
            v = records.get((code, group))
            x = 80 + i * 117
            if v:
                b = v["brier"]["TMC"]
                f.rect(x, y, 112, 28, "#FB923C", b)
                f.text(x + 56, y + 20, f"{b:.3f}", 17, INK, "JetBrains Mono", "middle")
            else:
                f.rect(x, y, 112, 28, "#E7E2D6")
                f.text(x + 56, y + 20, "-", 17, MUTED, "Inter", "middle")
    return f.render(c)


def coefficients(c):
    start, last = c["pre"]["audit"]["eligible"]["10"]["first"], c["pre"]["audit"]["last"]
    f = Figure(
        540,
        582,
        "A fitted correction is often left off.",
        "Paths show the four starting-condition coefficients by calendar year. Solid approval bars below mark years when the gate opened.",
    )
    f.text(20, 30, "Learned slopes over time", 23, INK, "Fraunces", weight=600)

    def x(t):
        return 46 + 460 * (t - start) / (last - start)

    records = c["detail"]["coefficients"]
    for j, (kind, heading) in enumerate([("spend", "Spending"), ("save", "Saving")]):
        sample = [row for row in records if row["kind"] == kind and row["fitted"]]
        y = 63 + j * 257
        f.text(20, y + 9, heading, 20, INK, "Inter", weight=600)
        f.text(510, y + 9, "Slopes from -1 to +1", 16, MUTED, "Inter", "end")
        for col, label in enumerate(["Dividend yield", "Real yield", "Inflation", "Past returns"]):
            a = x(start) + col * 114
            baseline = y + 91
            f.text(a + 49, y + 42, label, 15, INK, "Inter", "middle")
            f.line(a, baseline, a + 99, baseline, MUTED, 1)
            path = []
            for row in sample:
                px = a + 99 * (row["year"] - start) / (last - start)
                py = baseline - 47 * row["gamma"][col]
                path.append(f"{px:.2f} {py:.2f}")
            f.parts.append(
                f'<path d="M{" L".join(path)}" stroke="{BLUE}" stroke-width="2.5" fill="none"/>'
            )
        n = sum(r["gate"] for r in sample)
        f.text(20, y + 157, f"Gate open in {n} of {len(sample)} fitted years", 17, INK)
        f.rect(x(start), y + 170, 460, 15, "#D9D4C7")
        for row in sample:
            if row["gate"]:
                f.rect(x(row["year"]), y + 170, 460 / (last - start) + 0.12, 15, BLUE)
        for t in (start, 1950, last):
            f.text(x(t), y + 209, t, 16, MUTED, "JetBrains Mono", "middle")
    return f.render(c)


def figures(c):
    for key, render in (
        ("reliability", reliability),
        ("geography", geography),
        ("coefficients", coefficients),
    ):
        yield Path("paper/figures") / (key + ".svg"), render(c)
