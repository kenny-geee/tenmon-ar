#!/usr/bin/env python3
"""天文AR 試作マーカー生成スクリプト。

芝浦工大天文同好会の星型キャラクター＋文字＋天文装飾の一枚絵。
画像トラッキング（MindAR）の認識率を上げるため、特徴点を画面全体に
偏りなく散らし、対称・繰り返しパターンを避けている。

使い方:
  python3 make_marker.py [フォントパス] [出力パス]
フォントは丸みのある日本語フォントを想定（既定: M PLUS Rounded 1c ExtraBold）。
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

S = 2  # supersampling
W = 1600 * S
FONT_PATH = sys.argv[1] if len(sys.argv) > 1 else "/tmp/tenmon-build/fonts/MPLUSRounded1c-ExtraBold.ttf"
OUT = sys.argv[2] if len(sys.argv) > 2 else "assets/marker-sample.png"

random.seed(20261213)

NAVY_TOP = (13, 22, 64)
NAVY_BOTTOM = (35, 16, 74)
YELLOW = (255, 196, 0)
YELLOW_DARK = (232, 145, 0)
INK = (30, 24, 40)
WHITE = (255, 255, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def background():
    img = Image.new("RGB", (W, W), NAVY_TOP)
    d = ImageDraw.Draw(img)
    for y in range(W):
        d.line([(0, y), (W, y)], fill=lerp(NAVY_TOP, NAVY_BOTTOM, y / W))
    # 星雲のにじみ
    neb = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    nd = ImageDraw.Draw(neb)
    blobs = [
        (300, 320, 520, (70, 60, 200, 90)),
        (1320, 260, 460, (0, 140, 190, 80)),
        (1250, 1250, 560, (170, 50, 160, 70)),
        (240, 1320, 480, (30, 90, 200, 80)),
        (820, 760, 700, (90, 40, 170, 55)),
    ]
    for x, y, r, c in blobs:
        nd.ellipse([x * S - r * S, y * S - r * S, x * S + r * S, y * S + r * S], fill=c)
    neb = neb.filter(ImageFilter.GaussianBlur(90 * S))
    img.paste(Image.alpha_composite(img.convert("RGBA"), neb).convert("RGB"), (0, 0))
    return img


def sparkle(d, x, y, r, color, width=None):
    """4方向に尖ったキラキラ星。"""
    pts = []
    for i in range(8):
        ang = math.pi / 4 * i - math.pi / 2
        rad = r if i % 2 == 0 else r * 0.22
        pts.append((x + rad * math.cos(ang), y + rad * math.sin(ang)))
    d.polygon(pts, fill=color)


def stars(d):
    for _ in range(340):
        x = random.uniform(30, 1570) * S
        y = random.uniform(30, 1570) * S
        r = random.choice([2, 2, 3, 3, 4, 5, 7]) * S
        c = random.choice([WHITE, (255, 240, 190), (190, 220, 255), (255, 205, 225)])
        a = random.randint(120, 255)
        d.ellipse([x - r, y - r, x + r, y + r], fill=c + (a,))
    for _ in range(46):
        x = random.uniform(60, 1540) * S
        y = random.uniform(60, 1540) * S
        r = random.uniform(10, 26) * S
        c = random.choice([WHITE, (255, 226, 130), (170, 225, 255)])
        sparkle(d, x, y, r, c + (235,))


def constellation(d, pts, color=(170, 215, 255)):
    pts = [(x * S, y * S) for x, y in pts]
    d.line(pts, fill=color + (150,), width=3 * S)
    for x, y in pts:
        r = 9 * S
        d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE + (255,))
        sparkle(d, x, y, 20 * S, (255, 240, 200, 200))


def chaikin(pts, iterations=3, ratio=0.22):
    for _ in range(iterations):
        new = []
        n = len(pts)
        for i in range(n):
            p = pts[i]
            q = pts[(i + 1) % n]
            new.append((p[0] + (q[0] - p[0]) * ratio, p[1] + (q[1] - p[1]) * ratio))
            new.append((p[0] + (q[0] - p[0]) * (1 - ratio), p[1] + (q[1] - p[1]) * (1 - ratio)))
        pts = new
    return pts


def star_character(img):
    """角の丸い星型キャラクター。手足のようにグニッと曲がった非対称ポーズ。"""
    cx, cy = 800 * S, 600 * S
    # 外側10頂点（外・内交互）。右腕は上げ、左腕は下げ、脚は開き気味に。
    outer = [  # (角度deg, 半径)
        (-90, 425),   # 頭のてっぺん
        (-32, 460),   # 右腕（上げ気味・長め）
        (40, 400),    # 右脚
        (114, 415),   # 左脚
        (186, 405),   # キャラの右腕（画面左・真横〜やや上）
    ]
    # 最後の内側頂点（右腕と頭の間）を深くして、頭から腕への線に角度をつける
    inner_r = [215, 205, 225, 200, 165]
    pts = []
    for i, (ang, r) in enumerate(outer):
        a = math.radians(ang)
        pts.append((cx + r * S * math.cos(a), cy + r * S * math.sin(a)))
        ang2 = ang + 36
        a2 = math.radians(ang2)
        pts.append((cx + inner_r[i] * S * math.cos(a2), cy + inner_r[i] * S * math.sin(a2)))
    pts = chaikin(pts, iterations=3, ratio=0.20)

    layer = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # 影
    shadow = [(x + 16 * S, y + 22 * S) for x, y in pts]
    d.polygon(shadow, fill=(5, 8, 35, 130))
    # 本体
    d.polygon(pts, fill=YELLOW + (255,))
    d.line(pts + [pts[0]], fill=YELLOW_DARK + (255,), width=13 * S, joint="curve")
    # ハイライト（左上のにじみ）
    hl = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.ellipse([cx - 330 * S, cy - 360 * S, cx + 60 * S, cy + 40 * S], fill=(255, 240, 170, 110))
    hl = hl.filter(ImageFilter.GaussianBlur(60 * S))
    mask = Image.new("L", (W, W), 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    layer.paste(Image.alpha_composite(layer, hl), (0, 0), mask)
    d = ImageDraw.Draw(layer)
    # ほっぺ
    for sx in (-1, 1):
        ex = cx + sx * 215 * S
        ey = cy + 95 * S
        d.ellipse([ex - 62 * S, ey - 36 * S, ex + 62 * S, ey + 36 * S], fill=(255, 138, 128, 215))
    # 目：間隔の狭い横三本線（恍惚の表情）。縦線は細く、「王」に寄せすぎない
    for sx in (-1, 1):
        ex = cx + sx * 138 * S
        ey = cy - 55 * S
        tilt = sx * 4  # 少しだけ傾ける
        for j, (dy, half) in enumerate([(-31, 60), (0, 47), (31, 64)]):
            y = ey + dy * S
            d.line([(ex - half * S, y + tilt * S), (ex + half * S, y - tilt * S)],
                   fill=INK + (255,), width=21 * S)
            for exx, eyy in [(ex - half * S, y + tilt * S), (ex + half * S, y - tilt * S)]:
                r = 10 * S
                d.ellipse([exx - r, eyy - r, exx + r, eyy + r], fill=INK + (255,))
        d.line([(ex, ey - 31 * S), (ex, ey + 31 * S)], fill=INK + (255,), width=7 * S)
    # 口：「3」の反転（Ɛ型）
    mx, my = cx + 6 * S, cy + 86 * S
    path = []
    for t in [i / 40 for i in range(41)]:
        # 上のふくらみ→くびれ→下のふくらみ
        ang = math.pi * (0.5 + t)  # 90°→270°を2回ぶん
        bulge = 54 * S
        x = mx + 34 * S - bulge * abs(math.sin(2 * math.pi * t)) ** 0.75
        y = my - 40 * S + 80 * S * t
        path.append((x, y))
    d.line(path, fill=INK + (255,), width=23 * S, joint="curve")
    for x, y in (path[0], path[-1]):
        r = 11 * S
        d.ellipse([x - r, y - r, x + r, y + r], fill=INK + (255,))
    # 身体の小さな星模様
    for x, y, r in [(cx - 300 * S, cy - 210 * S, 20 * S), (cx + 315 * S, cy + 150 * S, 16 * S),
                    (cx - 120 * S, cy + 285 * S, 15 * S)]:
        sparkle(d, x, y, r, (255, 255, 255, 190))
    img.paste(Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB"), (0, 0))
    return img


def planet_saturn(d, x, y, r):
    x, y, r = x * S, y * S, r * S
    # 環（後ろ半分→本体→前半分の順で描く簡易版：全体を先に描いて本体で隠す）
    ring = [x - r * 1.9, y - r * 0.55, x + r * 1.9, y + r * 0.55]
    d.arc(ring, start=180, end=360, fill=(255, 214, 150, 255), width=int(r * 0.34))
    d.ellipse([x - r, y - r, x + r, y + r], fill=(245, 190, 110, 255))
    for dy, c in [(-0.45, (230, 165, 90)), (-0.1, (252, 214, 150)), (0.3, (235, 175, 100))]:
        d.chord([x - r, y - r, x + r, y + r], start=0, end=180, fill=c + (255,))
        break
    d.arc(ring, start=0, end=180, fill=(255, 226, 170, 255), width=int(r * 0.30))


def planet_earth(d, x, y, r):
    x, y, r = x * S, y * S, r * S
    d.ellipse([x - r, y - r, x + r, y + r], fill=(70, 150, 235, 255))
    for dx, dy, rr in [(-0.35, -0.3, 0.42), (0.3, 0.15, 0.5), (-0.1, 0.55, 0.34), (0.55, -0.5, 0.3)]:
        d.ellipse([x + (dx - rr) * r, y + (dy - rr) * r, x + (dx + rr) * r, y + (dy + rr) * r],
                  fill=(90, 205, 140, 255))
    d.ellipse([x - r, y - r, x + r, y + r], outline=(200, 230, 255, 255), width=4 * S)


def moon(d, x, y, r):
    x, y, r = x * S, y * S, r * S
    d.ellipse([x - r, y - r, x + r, y + r], fill=(245, 240, 215, 255))
    d.ellipse([x - r * 0.15, y - r * 1.02, x + r * 1.35, y + r * 1.02], fill=(24, 26, 70, 255))


def comet(d, x, y):
    x, y = x * S, y * S
    for i in range(26):
        t = i / 26
        tx = x - t * 330 * S
        ty = y - t * 150 * S
        r = (26 * (1 - t) + 3) * S
        d.ellipse([tx - r, ty - r, tx + r, ty + r], fill=(150, 220, 255, int(190 * (1 - t) + 30)))
    d.ellipse([x - 30 * S, y - 30 * S, x + 30 * S, y + 30 * S], fill=(225, 248, 255, 255))
    sparkle(d, x, y, 52 * S, WHITE + (255,))


def rocket(d, x, y):
    """H3ロケット（H3-22形態）の簡略イラスト。

    白いフェアリング＋黒い矢印形アクセント＋「H3」「JAXA」ロゴ、
    第1段の日の丸と「JAPAN」、SRB-3を2本、LE-9を2基。
    """
    x, y = x * S, y * S
    u = S  # 1単位
    body = (248, 250, 252, 255)
    shade = (205, 216, 230, 255)
    line = (70, 90, 120, 255)
    dark = (35, 42, 58, 255)

    def rect(x0, y0, x1, y1, **kw):
        d.rectangle([x + x0 * u, y + y0 * u, x + x1 * u, y + y1 * u], **kw)

    def poly(pts, **kw):
        d.polygon([(x + px * u, y + py * u) for px, py in pts], **kw)

    # 煙
    for dx, dy, r in [(-95, 168, 34), (-55, 182, 40), (0, 190, 44), (58, 182, 40), (98, 166, 32)]:
        d.ellipse([x + (dx - r) * u, y + (dy - r * 0.62) * u,
                   x + (dx + r) * u, y + (dy + r * 0.62) * u], fill=(215, 222, 235, 200))
    # SRB-3の炎（オレンジ）
    for sx in (-62, 62):
        poly([(sx - 17, 118), (sx + 17, 118), (sx + 6, 188), (sx, 205), (sx - 6, 188)],
             fill=(255, 140, 45, 255))
        poly([(sx - 9, 118), (sx + 9, 118), (sx, 172)], fill=(255, 214, 90, 255))
    # LE-9の炎（水素燃焼の淡い青）
    poly([(-20, 122), (20, 122), (7, 182), (0, 196), (-7, 182)], fill=(150, 205, 255, 215))
    poly([(-10, 122), (10, 122), (0, 168)], fill=(225, 245, 255, 235))

    # SRB-3（固体ロケットブースター）×2
    for sx in (-62, 62):
        poly([(sx - 20, -18), (sx + 20, -18), (sx + 7, -62), (sx - 7, -62)], fill=body, outline=line)
        rect(sx - 20, -18, sx + 20, 104, fill=body, outline=line, width=3 * u)
        rect(sx + 8, -18, sx + 20, 104, fill=shade)
        rect(sx - 20, -18, sx + 20, -6, fill=(52, 64, 84, 255))  # 上部の帯
        for yy in (28, 62):  # セグメント継ぎ目
            d.line([(x + (sx - 20) * u, y + yy * u), (x + (sx + 20) * u, y + yy * u)],
                   fill=line, width=3 * u)
        poly([(sx - 13, 104), (sx + 13, 104), (sx + 19, 124), (sx - 19, 124)], fill=dark)  # ノズル

    # 第1段（コア機体）
    rect(-30, -6, 30, 108, fill=body, outline=line, width=3 * u)
    rect(14, -6, 30, 108, fill=shade)
    # 段間部（縦ストリンガー）
    rect(-30, -38, 30, -6, fill=(228, 234, 242, 255), outline=line, width=3 * u)
    for dx in range(-24, 25, 8):
        d.line([(x + dx * u, y - 38 * u), (x + dx * u, y - 6 * u)], fill=(160, 175, 195, 255), width=2 * u)
    # フェアリング（オジーブ形状）
    fair = []
    for i in range(21):
        t = i / 20
        fx = 30 * math.cos(math.pi / 2 * t ** 1.55)
        fair.append((-fx, -38 - 158 * t))
    for i in range(20, -1, -1):
        t = i / 20
        fx = 30 * math.cos(math.pi / 2 * t ** 1.55)
        fair.append((fx, -38 - 158 * t))
    poly(fair, fill=body, outline=line)
    # フェアリング右側の陰
    shade_pts = [(px, py) for px, py in fair if px > 12]
    if shade_pts:
        poly(shade_pts + [(12, -38), (12, -150)], fill=shade)
    # 黒い矢印形アクセント
    poly([(-22, -96), (0, -126), (22, -96), (9, -96), (9, -76), (-9, -76), (-9, -96)], fill=dark)

    # ロゴ・文字
    f_h3 = ImageFont.truetype(FONT_PATH, 34 * u)
    f_small = ImageFont.truetype(FONT_PATH, 17 * u)
    d.text((x, y - 56 * u), "H3", font=f_h3, fill=(20, 45, 110, 255), anchor="mm")
    d.text((x, y - 146 * u), "JAXA", font=f_small, fill=(20, 45, 110, 255), anchor="mm")
    # 日の丸＋JAPAN（縦書き）
    rect(-21, 8, 3, 24, fill=WHITE + (255,), outline=line, width=2 * u)
    d.ellipse([x - 15 * u, y + 11 * u, x - 3 * u, y + 21 * u], fill=(205, 30, 45, 255))
    for i, ch in enumerate("JAPAN"):
        d.text((x - 9 * u, y + (38 + i * 15) * u), ch, font=f_small,
               fill=(35, 45, 70, 255), anchor="mm")
    # LE-9エンジンベル×2
    for sx in (-15, 15):
        poly([(sx - 8, 108), (sx + 8, 108), (sx + 12, 126), (sx - 12, 126)], fill=dark)


def frame(d):
    # 外枠（丸角）＋ドット装飾。角ごとに違うモチーフで向きの手がかりに。
    d.rounded_rectangle([36 * S, 36 * S, W - 36 * S, W - 36 * S], radius=70 * S,
                        outline=(255, 214, 90, 255), width=10 * S)
    d.rounded_rectangle([64 * S, 64 * S, W - 64 * S, W - 64 * S], radius=52 * S,
                        outline=(150, 200, 255, 170), width=4 * S)
    # 辺のドット（間隔を不均一にして繰り返しを避ける）
    pos = 150
    while pos < 1450:
        for x, y in [(pos, 50), (1600 - pos, 1550)]:
            r = 7 * S
            d.ellipse([x * S - r, y * S - r, x * S + r, y * S + r], fill=(255, 255, 255, 220))
        pos += random.choice([95, 130, 165, 110])
    pos = 180
    while pos < 1420:
        for x, y in [(50, pos), (1550, 1600 - pos)]:
            r = 7 * S
            d.ellipse([x * S - r, y * S - r, x * S + r, y * S + r], fill=(190, 225, 255, 220))
        pos += random.choice([120, 90, 150, 105])


def title_text(img):
    d = ImageDraw.Draw(img, "RGBA")
    lines = [("芝浦工大", 1052), ("天文同好会", 1252)]
    for text, y in lines:
        size = 188
        font = ImageFont.truetype(FONT_PATH, size * S)
        # 字間を空けて1文字ずつ描く
        spacing = 26 * S
        widths = [d.textlength(ch, font=font) for ch in text]
        total = sum(widths) + spacing * (len(text) - 1)
        x = (W - total) / 2
        for ch, wch in zip(text, widths):
            d.text((x + 7 * S, y * S + 8 * S), ch, font=font, fill=(8, 10, 45, 200),
                   stroke_width=16 * S, stroke_fill=(8, 10, 45, 200))
            d.text((x, y * S), ch, font=font, fill=WHITE,
                   stroke_width=13 * S, stroke_fill=(24, 34, 96))
            x += wch + spacing
    # 文字の両脇のキラキラ
    sparkle(d, 150 * S, 1180 * S, 42 * S, (255, 226, 130, 255))
    sparkle(d, 1455 * S, 1405 * S, 36 * S, (170, 225, 255, 255))
    sparkle(d, 210 * S, 1420 * S, 26 * S, WHITE + (255,))
    return img


def main():
    img = background()
    overlay = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    stars(d)
    constellation(d, [(150, 210), (265, 150), (385, 225), (470, 140)])
    constellation(d, [(1180, 430), (1305, 520), (1425, 455), (1490, 575)])
    constellation(d, [(130, 760), (225, 860), (165, 985)])
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"), (0, 0))

    img = star_character(img)

    overlay = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    planet_saturn(d, 1335, 215, 78)
    planet_earth(d, 215, 480, 62)
    moon(d, 1400, 760, 56)
    comet(d, 1245, 1010)
    rocket(d, 232, 975)
    # 小惑星たち
    for x, y, r, c in [(1180, 150, 30, (240, 130, 160)), (420, 130, 24, (130, 220, 200)),
                       (1470, 330, 22, (255, 190, 110)), (120, 640, 20, (190, 160, 255))]:
        d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=c + (255,))
        d.ellipse([(x - r * 0.35) * S, (y - r * 0.45) * S, (x + r * 0.15) * S, (y + r * 0.05) * S],
                  fill=(255, 255, 255, 120))
    frame(d)
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"), (0, 0))

    img = title_text(img)
    img = img.resize((1600, 1600), Image.LANCZOS)
    os.makedirs(os.path.dirname(OUT) or ".", exist_ok=True)
    img.save(OUT)
    print("saved", OUT, img.size)


if __name__ == "__main__":
    main()
