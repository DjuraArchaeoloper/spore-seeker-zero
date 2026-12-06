"""Builds the Scan demo sheet: one PNG per code plus a printable A4 PDF (docs/demo-qr/).

The mints are the canonical Solana mints, checked against CoinGecko /coins/{id} platforms.solana on 2026-12-06:
  USDC usd-coin, BONK bonk, JUP jupiter-exchange-solana, WIF dogwifcoin.

The USDC code is a Solana Pay transfer request (that is what most token QR codes in the wild are). WILD only reads
its spl-token and never pays. So that nobody loses money if they scan it with a real wallet by mistake, the amount is
0.01, the message says "Demo only. Do not pay.", and the recipient is the USDC mint itself (wallets warn about that).

Run from apps/wild-mobile:  python scripts/make-demo-qr.py   (needs: pip install segno pillow)
"""
from io import BytesIO
from pathlib import Path

import segno
from PIL import Image, ImageDraw, ImageFont

OUT = Path("docs/demo-qr")
FONTS = Path("assets/fonts")
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"

CODES = [
    ("1-usdc-solana-pay", "USDC", "Solana Pay request (spl-token = USDC)",
     f"solana:{USDC}?amount=0.01&spl-token={USDC}&label=SPOR%20WILD%20demo&message=Demo%20only.%20Do%20not%20pay.",
     "Opens a USDC encounter (Fossil Reef)", "#3DD6A0"),
    ("2-bonk", "BONK", "Mint address", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "Opens a BONK encounter", "#FF5FA2"),
    ("3-jup", "JUP", "Mint address", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", "Opens a JUP encounter", "#FF5FA2"),
    ("4-wif", "WIF", "Mint address", "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", "Opens a WIF encounter", "#FF5FA2"),
    ("5-spor-spore", "SPØR spore", "SPØR reproduction-style payload (fake secret)",
     "spore://claim?v=1&p=11111111111111111111111111111111&s=demo-not-a-real-spore",
     "Refused: open it in the SPØR app, not WILD", "#E9E3D7"),
    ("6-web-link", "Web link", "A random http(s) URL", "https://example.com/claim-free-tokens",
     "Refused: WILD never opens links", "#E9E3D7"),
]

INK = "#3A2410"
PAPER = "#FFF4DC"


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def card(slug, title, kind, payload, expect, colour, width=900):
    buffer = BytesIO()
    segno.make(payload, error="m").save(buffer, kind="png", scale=12, border=2, dark=INK, light="#FFFFFF")
    qr = Image.open(buffer).convert("RGB")
    qr = qr.resize((620, 620), Image.NEAREST)
    height = 1130
    image = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((20, 20, width - 20, height - 20), radius=44, fill="#FFFFFF", outline=INK, width=6)
    draw.rounded_rectangle((20, 20, width - 20, 150), radius=44, fill=colour, outline=INK, width=6)
    draw.rectangle((26, 110, width - 26, 150), fill=colour)
    draw.line((20, 150, width - 20, 150), fill=INK, width=6)
    draw.text((width / 2, 86), title, font=font("Baloo2_800ExtraBold.ttf", 64), fill=INK, anchor="mm")
    image.paste(qr, ((width - 620) // 2, 180))
    draw.text((width / 2, 840), kind, font=font("Nunito_800ExtraBold.ttf", 34), fill=INK, anchor="mm")
    draw.text((width / 2, 900), expect, font=font("Nunito_700Bold.ttf", 30), fill="#8A6E55", anchor="mm")
    shown = payload if len(payload) <= 58 else payload[:55] + "…"
    draw.text((width / 2, 960), shown, font=font("Nunito_600SemiBold.ttf", 22), fill="#8A6E55", anchor="mm")
    draw.text((width / 2, 1040), "SPØR WILD · Scan demo · never pay or sign from this sheet",
              font=font("Nunito_700Bold.ttf", 24), fill=INK, anchor="mm")
    image.save(OUT / f"{slug}.png")
    return image


OUT.mkdir(parents=True, exist_ok=True)
cards = [card(*code) for code in CODES]

# Printable A4 at 150 dpi (1240 x 1754): a title band and a 2 x 3 grid.
page = Image.new("RGB", (1240, 1754), "#FFFFFF")
draw = ImageDraw.Draw(page)
draw.text((620, 60), "SPØR WILD · Scan to Discover demo sheet", font=font("Baloo2_800ExtraBold.ttf", 46), fill=INK, anchor="mm")
draw.text((620, 112), "Scan each code from WILD's Scan tab. Codes 5 and 6 must be refused. Demo only: never pay or sign.",
          font=font("Nunito_700Bold.ttf", 22), fill="#8A6E55", anchor="mm")
cell_w, cell_h = 560, 703
for index, image in enumerate(cards):
    x = 50 + (index % 2) * (cell_w + 30)
    y = 150 + (index // 2) * (cell_h + 18)
    page.paste(image.resize((cell_w, cell_h), Image.LANCZOS), (x, y))
page.save(OUT / "spor-wild-scan-demo.pdf", "PDF", resolution=150)
print(f"{len(cards)} codes + PDF in {OUT}")
