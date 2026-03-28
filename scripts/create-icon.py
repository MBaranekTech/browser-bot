from PIL import Image, ImageDraw, ImageFont
import math

def create_icon(size):
    scale = size / 128
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    cx, cy = size // 2, size // 2

    # --- Chrome-inspired outer ring with 4 color segments ---
    ring_outer = int(62 * scale)
    ring_inner = int(44 * scale)

    # Draw colored arc segments (red, green, yellow, blue)
    colors = [
        ((234, 67, 53), -45, 45),      # Red (top-right)
        ((66, 133, 244), 45, 135),      # Blue (bottom-right)
        ((52, 168, 83), 135, 225),      # Green (bottom-left)
        ((251, 188, 4), 225, 315),      # Yellow (top-left)
    ]

    for color, start, end in colors:
        bbox = [cx - ring_outer, cy - ring_outer, cx + ring_outer, cy + ring_outer]
        draw.pieslice(bbox, start, end, fill=color)

    # Cut out inner circle to make it a ring
    inner_circle_r = ring_inner
    draw.ellipse(
        [cx - inner_circle_r, cy - inner_circle_r, cx + inner_circle_r, cy + inner_circle_r],
        fill=(0, 0, 0, 0)
    )

    # --- Robot head (center) ---
    head_w = int(70 * scale)
    head_h = int(58 * scale)
    head_r = int(12 * scale)
    head_x = cx - head_w // 2
    head_y = cy - head_h // 2 + int(2 * scale)

    # Head background - rounded rectangle
    draw.rounded_rectangle(
        [head_x, head_y, head_x + head_w, head_y + head_h],
        radius=head_r,
        fill=(55, 71, 133)
    )

    # Visor / face plate - darker area
    visor_margin_x = int(6 * scale)
    visor_margin_top = int(14 * scale)
    visor_margin_bottom = int(10 * scale)
    visor_r = int(8 * scale)
    draw.rounded_rectangle(
        [head_x + visor_margin_x, head_y + visor_margin_top,
         head_x + head_w - visor_margin_x, head_y + head_h - visor_margin_bottom],
        radius=visor_r,
        fill=(35, 47, 95)
    )

    # Eyes - glowing cyan circles
    eye_r = int(8 * scale)
    eye_y_pos = cy + int(2 * scale)
    eye_spacing = int(16 * scale)

    # Left eye glow
    glow_r = int(11 * scale)
    for i in range(3):
        r = glow_r - i * int(2 * scale)
        alpha = 60 + i * 40
        draw.ellipse(
            [cx - eye_spacing - r, eye_y_pos - r, cx - eye_spacing + r, eye_y_pos + r],
            fill=(0, 220, 255, alpha)
        )
    # Left eye core
    draw.ellipse(
        [cx - eye_spacing - eye_r, eye_y_pos - eye_r,
         cx - eye_spacing + eye_r, eye_y_pos + eye_r],
        fill=(0, 230, 255)
    )
    # Left eye highlight
    hl_r = int(3 * scale)
    hl_offset = int(-3 * scale)
    draw.ellipse(
        [cx - eye_spacing + hl_offset - hl_r, eye_y_pos + hl_offset - hl_r,
         cx - eye_spacing + hl_offset + hl_r, eye_y_pos + hl_offset + hl_r],
        fill=(255, 255, 255, 200)
    )

    # Right eye glow
    for i in range(3):
        r = glow_r - i * int(2 * scale)
        alpha = 60 + i * 40
        draw.ellipse(
            [cx + eye_spacing - r, eye_y_pos - r, cx + eye_spacing + r, eye_y_pos + r],
            fill=(0, 220, 255, alpha)
        )
    # Right eye core
    draw.ellipse(
        [cx + eye_spacing - eye_r, eye_y_pos - eye_r,
         cx + eye_spacing + eye_r, eye_y_pos + eye_r],
        fill=(0, 230, 255)
    )
    # Right eye highlight
    draw.ellipse(
        [cx + eye_spacing + hl_offset - hl_r, eye_y_pos + hl_offset - hl_r,
         cx + eye_spacing + hl_offset + hl_r, eye_y_pos + hl_offset + hl_r],
        fill=(255, 255, 255, 200)
    )

    # --- Antenna ---
    antenna_base_y = head_y
    antenna_top_y = head_y - int(14 * scale)
    antenna_w = int(2 * scale)
    draw.rectangle(
        [cx - antenna_w, antenna_top_y + int(6 * scale), cx + antenna_w, antenna_base_y],
        fill=(100, 120, 180)
    )
    # Antenna tip - small glowing circle
    tip_r = int(4 * scale)
    draw.ellipse(
        [cx - tip_r, antenna_top_y - tip_r + int(4 * scale),
         cx + tip_r, antenna_top_y + tip_r + int(4 * scale)],
        fill=(0, 230, 255)
    )
    # Antenna tip glow
    tip_glow_r = int(6 * scale)
    draw.ellipse(
        [cx - tip_glow_r, antenna_top_y - tip_glow_r + int(4 * scale),
         cx + tip_glow_r, antenna_top_y + tip_glow_r + int(4 * scale)],
        fill=(0, 200, 255, 60)
    )

    # --- Ears (small rectangles on sides) ---
    ear_w = int(6 * scale)
    ear_h = int(14 * scale)
    ear_r = int(3 * scale)
    ear_y = cy - ear_h // 2 + int(2 * scale)

    # Left ear
    draw.rounded_rectangle(
        [head_x - ear_w - int(1 * scale), ear_y,
         head_x + int(1 * scale), ear_y + ear_h],
        radius=ear_r,
        fill=(80, 100, 170)
    )
    # Right ear
    draw.rounded_rectangle(
        [head_x + head_w - int(1 * scale), ear_y,
         head_x + head_w + ear_w + int(1 * scale), ear_y + ear_h],
        radius=ear_r,
        fill=(80, 100, 170)
    )

    # --- Mouth - small horizontal line/bar ---
    mouth_w = int(18 * scale)
    mouth_h = int(3 * scale)
    mouth_y = eye_y_pos + int(14 * scale)
    mouth_r = int(2 * scale)
    draw.rounded_rectangle(
        [cx - mouth_w // 2, mouth_y, cx + mouth_w // 2, mouth_y + mouth_h],
        radius=mouth_r,
        fill=(0, 200, 230, 180)
    )

    return img


# Generate all sizes
for s in [16, 48, 128]:
    icon = create_icon(s)
    path = f"icons/icon{s}.png"
    icon.save(path)
    print(f"Created {path} ({s}x{s})")

print("Done!")
