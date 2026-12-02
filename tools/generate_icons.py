from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
FONT_PATH = Path(r"C:\Windows\Fonts\msyhbd.ttc")


def make_icon(size: int, maskable: bool) -> Image.Image:
    scale = 4
    canvas_size = size * scale
    image = Image.new("RGBA", (canvas_size, canvas_size), "#a43a30")
    draw = ImageDraw.Draw(image)

    padding = int(canvas_size * (0.16 if maskable else 0.08))
    radius = int(canvas_size * 0.22)
    draw.rounded_rectangle(
        (padding, padding, canvas_size - padding, canvas_size - padding),
        radius=radius,
        fill="#9f342c",
        outline="#f3dfc5",
        width=max(4, int(canvas_size * 0.009)),
    )

    ring_padding = int(canvas_size * (0.25 if maskable else 0.14))
    ring_width = max(4, int(canvas_size * 0.008))
    draw.ellipse(
        (ring_padding, ring_padding, canvas_size - ring_padding, canvas_size - ring_padding),
        outline="#f3dfc5",
        width=ring_width,
    )

    font_size = int(canvas_size * (0.38 if maskable else 0.43))
    font = ImageFont.truetype(str(FONT_PATH), font_size)
    bbox = draw.textbbox((0, 0), "刑", font=font)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]
    x = (canvas_size - text_width) / 2
    y = (canvas_size - text_height) / 2 - bbox[1]
    draw.text((x, y), "刑", font=font, fill="#fff8ed")

    return image.resize((size, size), Image.Resampling.LANCZOS)


for output_size, suffix, is_maskable in [
    (192, "icon-192.png", False),
    (512, "icon-512.png", False),
    (512, "icon-maskable-512.png", True),
]:
    icon = make_icon(output_size, is_maskable)
    icon.save(ROOT / suffix, optimize=True)

assets_dir = ROOT / "assets"
assets_dir.mkdir(exist_ok=True)
make_icon(1024, False).save(assets_dir / "icon-only.png", optimize=True)

splash = Image.new("RGBA", (2732, 2732), "#f3eee5")
mark = make_icon(1024, False)
splash.alpha_composite(mark, ((2732 - 1024) // 2, (2732 - 1024) // 2))
splash.convert("RGB").save(assets_dir / "splash.png", optimize=True)
