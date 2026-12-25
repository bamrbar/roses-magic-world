"""Build the Roblox icon (512x512) and thumbnails (1920x1080) from the game's painted art."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ART = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
FONT = "C:/Windows/Fonts/seguibl.ttf"


def art(name, h):
    im = Image.open(ART / name).convert("RGBA")
    im = im.crop(im.getbbox())
    w = round(im.width * h / im.height)
    return im.resize((w, h), Image.LANCZOS)


def cover(name, w, h, focus_y=0.5):
    im = Image.open(ART / name).convert("RGBA")
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = (im.width - w) // 2
    y = int((im.height - h) * focus_y)
    return im.crop((x, y, x + w, y + h))


def glow(canvas, sprite, xy, color=(255, 220, 140), radius=18, strength=170):
    a = sprite.split()[3]
    halo = Image.new("RGBA", sprite.size, color + (0,))
    halo.putalpha(a.point(lambda v: v * strength // 255))
    pad = radius * 3
    big = Image.new("RGBA", (sprite.width + pad * 2, sprite.height + pad * 2), (0, 0, 0, 0))
    big.paste(halo, (pad, pad), halo)
    big = big.filter(ImageFilter.GaussianBlur(radius))
    canvas.alpha_composite(big, (max(0, xy[0] - pad), max(0, xy[1] - pad)), (max(0, pad - xy[0]), max(0, pad - xy[1])))
    canvas.alpha_composite(sprite, (max(0, xy[0]), max(0, xy[1])), (max(0, -xy[0]), max(0, -xy[1])))


def shadow_text(d, xy, text, size, fill, anchor="mm"):
    f = ImageFont.truetype(FONT, size)
    sw = max(3, size // 12)
    d.text((xy[0] + sw // 2, xy[1] + sw), text, font=f, fill=(40, 10, 60), anchor=anchor, stroke_width=sw, stroke_fill=(40, 10, 60))
    d.text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=sw, stroke_fill=(70, 20, 90))


def sparkles(d, pts, col=(255, 245, 200)):
    for x, y, r in pts:
        q = r * 0.25
        d.polygon([(x, y - r), (x + q, y - q), (x + r, y), (x + q, y + q), (x, y + r), (x - q, y + q), (x - r, y), (x - q, y - q)], fill=col)


# ---------- icon ----------
S = 1024
icon = cover("backdrop-castle.png", S, S, 0.3)
icon.alpha_composite(Image.new("RGBA", (S, S), (60, 20, 90, 70)))
dragon = art("fly-dragon.png", 430)
icon.alpha_composite(dragon, (S - dragon.width - 10, 300))
teal = art("mage-teal-idle.png", 430)
icon.alpha_composite(teal, (30, S - teal.height - 60))
rose = art("mage-rose-cast.png", 620)
glow(icon, rose, ((S - rose.width) // 2 + 60, S - rose.height - 20), radius=22)
d = ImageDraw.Draw(icon)
sparkles(d, [(110, 330, 26), (930, 120, 18), (520, 380, 16), (880, 640, 18), (90, 560, 16)])
shadow_text(d, (S // 2, 120), "Rose's", 150, (255, 214, 102))
shadow_text(d, (S // 2, 255), "Magic World", 120, (255, 255, 255))
icon.convert("RGB").resize((512, 512), Image.LANCZOS).save(OUT / "roblox-icon-512.png")

# ---------- thumbnails ----------
W, H = 1920, 1080


def thumb(bg, focus, title, sub, mages, extra, fname, beam=None):
    im = cover(bg, W, H, focus)
    im.alpha_composite(Image.new("RGBA", (W, H), (40, 10, 70, 60)))
    for name, h, x, y in extra:
        im.alpha_composite(art(name, h), (x, y))
    n = len(mages)
    for i, m in enumerate(mages):
        name, h = m[0], m[1]
        sp = art(name, h)
        if len(m) > 2 and m[2]:
            sp = sp.transpose(Image.FLIP_LEFT_RIGHT)
        x = int(W * (0.2 + 0.6 * i / max(1, n - 1))) - sp.width // 2
        glow(im, sp, (x, H - sp.height - 30), radius=16, strength=120)
    if beam:
        bl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        bd = ImageDraw.Draw(bl)
        (x1, y1), (x2, y2) = beam
        mx, my = (x1 + x2) // 2, (y1 + y2) // 2 - 10
        bd.line([(x1, y1), (mx, my)], fill=(90, 230, 255, 255), width=26)
        bd.line([(mx, my), (x2, y2)], fill=(255, 120, 200, 255), width=26)
        bd.ellipse([mx - 70, my - 70, mx + 70, my + 70], fill=(255, 255, 255, 255))
        glowl = bl.filter(ImageFilter.GaussianBlur(22))
        im.alpha_composite(glowl)
        im.alpha_composite(glowl); im.alpha_composite(glowl)
        core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        cd = ImageDraw.Draw(core)
        cd.line([(x1, y1), (mx, my)], fill=(90, 230, 255, 255), width=22)
        cd.line([(mx, my), (x2, y2)], fill=(255, 110, 200, 255), width=22)
        cd.line([(x1, y1), (x2, y2)], fill=(255, 255, 255, 240), width=7)
        cd.ellipse([mx - 62, my - 62, mx + 62, my + 62], fill=(255, 240, 255, 200))
        cd.ellipse([mx - 40, my - 40, mx + 40, my + 40], fill=(255, 255, 255, 255))
        im.alpha_composite(core.filter(ImageFilter.GaussianBlur(2)))
    d = ImageDraw.Draw(im)
    shadow_text(d, (W // 2, 120), title, 120, (255, 214, 102))
    if sub:
        shadow_text(d, (W // 2, 245), sub, 62, (255, 255, 255))
    sparkles(d, [(240, 90, 30), (1700, 110, 26), (1500, 330, 16), (380, 340, 18)])
    im.convert("RGB").save(OUT / fname, quality=92)


thumb("backdrop-village.png", 0.5, "Rose's Magic World", "Race 4 wizards to the castle!",
      [("mage-rose-hop.png", 520), ("mage-teal-cast.png", 500), ("mage-sunny-idle.png", 500), ("mage-violet-cast.png", 500)],
      [("fly-dragon.png", 360, 1500, 300), ("fly-lantern-whale.png", 260, 60, 300)], "roblox-thumb-1-race.jpg")
thumb("backdrop-marsh.png", 0.5, "Wizard Duels!", "Tap fast to power up your spell",
      [("mage-teal-cast.png", 620, True), ("mage-rose-cast.png", 620)], [], "roblox-thumb-2-duel.jpg", beam=((565, 515), (1378, 525)))
thumb("backdrop-castle.png", 0.4, "Magic Items & Creatures", "Potions, wings, traps and a dragon",
      [("mage-violet-idle.png", 480), ("mage-sunny-cast.png", 480)],
      [("item-potion-sleep.png", 200, 740, 470), ("item-wings.png", 200, 980, 470), ("item-trap.png", 170, 860, 700),
       ("fly-dragon.png", 340, 1500, 320)], "roblox-thumb-3-items.jpg")
print("ok")
