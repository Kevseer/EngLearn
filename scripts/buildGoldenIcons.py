# -*- coding: utf-8 -*-
"""
buildGoldenIcons.py
assets/image.png (2048x2048 sarı/altın temalı yeni ikon) görselinden:
  1. Çift çerçeve ("box-in-box") oluşmayan tam taşmalı (full-bleed) 1024x1024 icon.png ve favicon.png
  2. %68 Android Adaptive Safe-Zone uyumlu android-icon-foreground.png, android-icon-background.png ve monochrome/notification ikonları
  3. Siyah arka planda (#000) kusursuz görünen 3D yuvarlatılmış şeffaf köşeli assets/bee.png ve splash-icon.png
  4. android/app/src/main/res/ altındaki tüm mipmap-{mdpi..xxxhdpi} ve drawable-{mdpi..xxxhdpi}/splashscreen_logo.png dosyaları
üretir.
"""

import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC_PATH = os.path.join(ROOT, 'assets', 'image.png')


def make_supersampled_round_mask(size: int, box: tuple, radius: int, blur: float = 0.0) -> Image.Image:
    scale = 4
    big = Image.new('L', (size * scale, size * scale), 0)
    draw = ImageDraw.Draw(big)
    bx0, by0, bx1, by1 = [int(v * scale) for v in box]
    draw.rounded_rectangle([(bx0, by0), (bx1, by1)], radius=int(radius * scale), fill=255)
    mask = big.resize((size, size), Image.Resampling.LANCZOS)
    if blur > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(radius=blur))
    return mask


def build_clean_gold_background(src_arr: np.ndarray, out_size: int = 1024) -> Image.Image:
    """
    İç rozetin 4 iç köşe bölgesinden (karakter ve dış çerçeveden uzak) gerçek altın gradyan
    renklerini örnekleyerek pürüzsüz, dikişsiz 2D altın arka plan yüzeyi üretir.
    """
    tl = src_arr[290:350, 290:350].mean(axis=(0, 1))
    tr = src_arr[290:350, 1690:1750].mean(axis=(0, 1))
    bl = src_arr[1580:1640, 240:300].mean(axis=(0, 1))
    br = src_arr[1580:1640, 1740:1800].mean(axis=(0, 1))

    y = np.linspace(0.0, 1.0, out_size, dtype=np.float32)[:, None, None]
    x = np.linspace(0.0, 1.0, out_size, dtype=np.float32)[None, :, None]

    top = tl * (1.0 - x) + tr * x
    bot = bl * (1.0 - x) + br * x
    grad = top * (1.0 - y) + bot * y

    # Hafif merkez aydınlatması (orijinal 3D sahne ışığıyla uyum için)
    cy, cx = np.ogrid[:out_size, :out_size]
    dist = np.sqrt(((cx - out_size * 0.58) / out_size) ** 2 + ((cy - out_size * 0.36) / out_size) ** 2)
    glow = np.clip(1.0 - dist * 0.45, 0.88, 1.04)[:, :, None]
    grad = np.clip(grad * glow, 0, 255).astype(np.uint8)
    return Image.fromarray(grad, mode='RGB')


def main():
    src = Image.open(SRC_PATH).convert('RGB')
    w, h = src.size
    src_arr = np.array(src, dtype=np.float32)

    # İç 3D squircle sınırları: [119..1927, 111..1894] -> merkez (1023, 1002), boyut ~1804x1783
    # 1) ŞEFFAF KÖŞELİ 3D ROZET (Ana Ekran bee.png & Splash için):
    # Tam rozet karesini (1808x1808) merkeze hizalayarak kes ve köşe dışındaki gölgeyi şeffaf yap
    cx, cy = 1023, 1003
    half = 892  # 1784x1784 tam iç rozet
    badge_crop = src.crop((cx - half, cy - half, cx + half, cy + half)).resize(
        (1024, 1024), Image.Resampling.LANCZOS
    )
    # Orijinal squircle köşe yarıçapı ~ %22.5
    badge_mask = make_supersampled_round_mask(1024, (4, 4, 1020, 1020), radius=228, blur=0.6)
    badge_rgba = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    badge_rgba.paste(badge_crop.convert('RGBA'), (0, 0), mask=badge_mask)

    # 2) TAM TAŞMALI (FULL-BLEED) BAŞLATICI İKONU (icon.png & favicon.png — Çift çerçeve YOK!):
    # Temiz altın gradyan zemin üzerine, dış çerçeve bevel'ı hariç tutan yumuşak geçişli iç sanat katmanını oturt
    gold_bg = build_clean_gold_background(src_arr, out_size=1024)

    # İç çizimi hafif büyüterek (dış çerçeveyi tamamen dışarıda bırakıp karakteri dengeli tutarak) al
    inner_half = 835
    inner_crop = src.crop((cx - inner_half, cy - inner_half, cx + inner_half, cy + inner_half)).resize(
        (1024, 1024), Image.Resampling.LANCZOS
    )
    # Yumuşak kenarlı (feathered) squircle maskesiyle keskin kenar izi olmadan altın zemine kaynaştır
    feather_mask = make_supersampled_round_mask(1024, (52, 52, 972, 972), radius=220, blur=26.0)
    full_bleed_icon = Image.composite(inner_crop, gold_bg, feather_mask)

    # 3) ANDROID ADAPTIVE FOREGROUND (%68 Safe-Zone: 108dp içinde 72dp güvenli daire):
    # Karakteri safe-zone içine ölçekleyip şeffaf kenarlı yumuşak maskeyle hazırla;
    # Android kendi altın background katmanı üzerine bindirdiğinde sıfır kırpılma ve sıfır dikiş izi!
    fg_size = 1024
    fg_art_sz = int(fg_size * 0.72)  # 737px -> karakter %66 güvenli dairenin tam içinde kalır
    fg_resized = inner_crop.resize((fg_art_sz, fg_art_sz), Image.Resampling.LANCZOS).convert('RGBA')
    fg_mask = make_supersampled_round_mask(
        fg_art_sz, (28, 28, fg_art_sz - 28, fg_art_sz - 28), radius=int(fg_art_sz * 0.24), blur=20.0
    )
    fg_canvas = Image.new('RGBA', (fg_size, fg_size), (0, 0, 0, 0))
    fg_offset = ((fg_size - fg_art_sz) // 2, (fg_size - fg_art_sz) // 2)
    fg_canvas.paste(fg_resized, fg_offset, mask=fg_mask)

    # 4) MONOCHROME & NOTIFICATION ICON (Android 13+ Themed Icon ve Bildirim İkonu için gerçek silüet):
    # Karakterin parlak sarı/beyaz sayfalarını ve göz/ağız kontrastını arka plandan ayırarak temiz beyaz silüet üret
    fg_np = np.array(fg_canvas, dtype=np.float32)
    lum = 0.299 * fg_np[:, :, 0] + 0.587 * fg_np[:, :, 1] + 0.114 * fg_np[:, :, 2]
    alpha_orig = fg_np[:, :, 3] / 255.0
    # Arka plan altın tonu lum ~ 155..175; parlak E ve kitap sayfaları lum > 182, koyu göz/ağız lum < 95 -> gözleri oyuk bırak!
    char_body = np.clip((lum - 174.0) / 32.0, 0.0, 1.0) * alpha_orig
    eyes_cutout = np.clip((105.0 - lum) / 35.0, 0.0, 1.0) * alpha_orig
    mono_alpha = np.clip(char_body * (1.0 - eyes_cutout * 0.92), 0.0, 1.0)
    mono_rgba = np.zeros((fg_size, fg_size, 4), dtype=np.uint8)
    mono_rgba[:, :, 0:3] = 255
    mono_rgba[:, :, 3] = (mono_alpha * 255).astype(np.uint8)
    mono_img = Image.fromarray(mono_rgba, mode='RGBA')

    # Kayıt klasörü
    images_dir = os.path.join(ROOT, 'assets', 'images')
    os.makedirs(images_dir, exist_ok=True)

    full_bleed_icon.save(os.path.join(images_dir, 'icon.png'), format='PNG')
    full_bleed_icon.save(os.path.join(images_dir, 'favicon.png'), format='PNG')
    gold_bg.save(os.path.join(images_dir, 'android-icon-background.png'), format='PNG')
    fg_canvas.save(os.path.join(images_dir, 'android-icon-foreground.png'), format='PNG')
    mono_img.save(os.path.join(images_dir, 'android-icon-monochrome.png'), format='PNG')
    mono_img.save(os.path.join(images_dir, 'notification-icon.png'), format='PNG')
    badge_rgba.save(os.path.join(images_dir, 'splash-icon.png'), format='PNG')
    badge_rgba.save(os.path.join(ROOT, 'assets', 'bee.png'), format='PNG')

    # 5) ANDROID NATIVE MIPMAP & DRAWABLE GÜNCELLEMESİ
    densities = {
        'mdpi': (48, 108),
        'hdpi': (72, 162),
        'xhdpi': (96, 216),
        'xxhdpi': (144, 324),
        'xxxhdpi': (192, 432),
    }

    for density, (legacy_sz, adaptive_sz) in densities.items():
        folder = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', f'mipmap-{density}')
        if os.path.exists(folder):
            # ic_launcher.webp (Kare — hafif yuvarlatılmış modern Android legacy ikonu)
            sq = full_bleed_icon.resize((legacy_sz, legacy_sz), Image.Resampling.LANCZOS)
            sq.save(os.path.join(folder, 'ic_launcher.webp'), format='PNG')

            # ic_launcher_round.webp (Dairesel maskeli, 4x supersampled kenar)
            rmask = make_supersampled_round_mask(
                legacy_sz, (0, 0, legacy_sz, legacy_sz), radius=legacy_sz // 2
            )
            rimg = Image.new('RGBA', (legacy_sz, legacy_sz), (0, 0, 0, 0))
            rimg.paste(sq.convert('RGBA'), (0, 0), mask=rmask)
            rimg.save(os.path.join(folder, 'ic_launcher_round.webp'), format='PNG')

            # Adaptive katmanlar
            fg_canvas.resize((adaptive_sz, adaptive_sz), Image.Resampling.LANCZOS).save(
                os.path.join(folder, 'ic_launcher_foreground.webp'), format='PNG'
            )
            gold_bg.resize((adaptive_sz, adaptive_sz), Image.Resampling.LANCZOS).save(
                os.path.join(folder, 'ic_launcher_background.webp'), format='PNG'
            )
            mono_img.resize((adaptive_sz, adaptive_sz), Image.Resampling.LANCZOS).save(
                os.path.join(folder, 'ic_launcher_monochrome.webp'), format='PNG'
            )

    splash_sizes = {
        'mdpi': 288,
        'hdpi': 432,
        'xhdpi': 576,
        'xxhdpi': 864,
        'xxxhdpi': 1152,
    }
    for density, sz in splash_sizes.items():
        dfolder = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', f'drawable-{density}')
        if os.path.exists(dfolder):
            badge_rgba.resize((sz, sz), Image.Resampling.LANCZOS).save(
                os.path.join(dfolder, 'splashscreen_logo.png'), format='PNG'
            )

    print('Golden icon suite generated successfully!')


if __name__ == '__main__':
    main()
