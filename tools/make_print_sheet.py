#!/usr/bin/env python3
"""A4印刷用マーカーシートを生成する（PDF + PNG）。

使い方:
  python3 tools/make_print_sheet.py [フォント] [マーカー画像] [QR画像] [URL]
既定のフォントは M PLUS Rounded 1c を想定。無ければ Noto Sans CJK にフォールバック。
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/tenmon-build/fonts/MPLUSRounded1c-ExtraBold.ttf"
MARKER = sys.argv[2] if len(sys.argv) > 2 else "assets/marker-sample.png"
QR = sys.argv[3] if len(sys.argv) > 3 else "assets/qr.png"
URL = sys.argv[4] if len(sys.argv) > 4 else "https://kenny-geee.github.io/tenmon-ar/"

if not os.path.exists(FONT):
    for cand in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
                 "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc"]:
        if os.path.exists(cand):
            FONT = cand
            break

DPI = 300
W, H = int(210 / 25.4 * DPI), int(297 / 25.4 * DPI)  # A4
NAVY = (18, 26, 80)
INK = (35, 40, 60)

img = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(img)


def font(size):
    return ImageFont.truetype(FONT, int(size * DPI / 72))


def centered(text, y_mm, size, color=NAVY):
    f = font(size)
    w = d.textlength(text, font=f)
    d.text(((W - w) / 2, y_mm / 25.4 * DPI), text, font=f, fill=color)


centered("天文AR", 12, 30)
centered("スマホをかざすと、天体が浮かんでまわります", 27, 14, INK)

# マーカー（190mm四方）
marker_mm = 190
marker_px = int(marker_mm / 25.4 * DPI)
marker = Image.open(MARKER).convert("RGB").resize((marker_px, marker_px), Image.LANCZOS)
mx = (W - marker_px) // 2
my = int(40 / 25.4 * DPI)
img.paste(marker, (mx, my))
d.rectangle([mx - 3, my - 3, mx + marker_px + 3, my + marker_px + 3],
            outline=(180, 190, 210), width=3)

# 下部: QR + 手順
bottom_y = my + marker_px + int(10 / 25.4 * DPI)
qr_px = int(34 / 25.4 * DPI)
text_x = int(28 / 25.4 * DPI)
if os.path.exists(QR):
    qr = Image.open(QR).convert("RGB").resize((qr_px, qr_px), Image.NEAREST)
    img.paste(qr, (int(150 / 25.4 * DPI), bottom_y))
    d.text((int(150 / 25.4 * DPI), bottom_y + qr_px + 8), "アクセス用QR",
           font=font(10), fill=INK)
steps = [
    "① QRコードからサイトを開く（アプリ不要）",
    "② 「ARをはじめる」を押してカメラを許可",
    "③ 上の絵全体が入るようにスマホをかざす",
    "④ 天体をタップすると説明が出ます",
]
for i, s in enumerate(steps):
    d.text((text_x, bottom_y + i * int(9.5 / 25.4 * DPI)), s, font=font(13), fill=INK)
d.text((text_x, bottom_y + int(42 / 25.4 * DPI)), URL, font=font(11), fill=NAVY)
centered("印刷は「実際のサイズ（100%）」で。光沢紙よりマット紙・普通紙が認識しやすいです。",
         285, 10.5, (110, 115, 130))

os.makedirs("assets", exist_ok=True)
# スタート画面用サムネイル（原寸マーカーは重いので縮小版を使う）
thumb = Image.open(MARKER).convert("RGB")
thumb.thumbnail((480, 480), Image.LANCZOS)
thumb.save("assets/marker-thumb.png", optimize=True)
img.save("assets/marker-a4.png", dpi=(DPI, DPI))
img.save("assets/marker-a4.pdf", resolution=DPI)
print("saved assets/marker-a4.pdf / .png", img.size)
