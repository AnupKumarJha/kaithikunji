"""
Helper invoked by scripts/import-data.mjs to crop, deskew, convert to alpha-mask WebP,
and pack sprite sheets from the prepared plate scans. Never run by `npm run verify`.
"""
import json
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image


def to_alpha_ink(gray_arr: np.ndarray, low: float = 95.0, high: float = 205.0) -> Image.Image:
    """Turn a greyscale scan crop into black ink with alpha transparency so CSS can tint it."""
    alpha = np.clip((high - gray_arr.astype(np.float32)) / (high - low) * 255.0, 0, 255).astype(np.uint8)
    alpha[alpha < 22] = 0
    rgba = np.zeros((gray_arr.shape[0], gray_arr.shape[1], 4), dtype=np.uint8)
    rgba[..., 3] = alpha
    return Image.fromarray(rgba, mode="RGBA")


def warp_quad(im: Image.Image, poly: list[list[float]], pad: int = 6) -> Image.Image:
    """Extract an oriented 4-point polygon [TL, TR, BR, BL] upright using an affine transform."""
    tl, tr, br, bl = [np.array(p, dtype=np.float64) for p in poly]
    w = max(8, int(round(max(np.linalg.norm(tr - tl), np.linalg.norm(br - bl)))))
    h = max(8, int(round(max(np.linalg.norm(bl - tl), np.linalg.norm(br - tr)))))
    ux = (tr - tl) / max(np.linalg.norm(tr - tl), 1e-6)
    uy = (bl - tl) / max(np.linalg.norm(bl - tl), 1e-6)
    origin = tl - ux * pad - uy * pad
    out_w = w + 2 * pad
    out_h = h + 2 * pad
    # PIL AFFINE maps destination (x, y) -> source (a*x + b*y + c, d*x + e*y + f)
    coeffs = (float(ux[0]), float(uy[0]), float(origin[0]), float(ux[1]), float(uy[1]), float(origin[1]))
    return im.transform((out_w, out_h), Image.Transform.AFFINE, coeffs, resample=Image.Resampling.BICUBIC, fillcolor=255)


def rotate_point_90cw(x: float, y: float, orig_h: int) -> tuple[float, float]:
    return (orig_h - 1 - y, x)


def main() -> None:
    src_dir = Path(sys.argv[1])
    repo_dir = Path(sys.argv[2])
    data_dir = repo_dir / "data"
    pub_dir = repo_dir / "public" / "media"

    for d in [
        data_dir / "ink" / "hands",
        data_dir / "letters",
        data_dir / "numbers",
        data_dir / "testset" / "lines",
        pub_dir / "ink",
        pub_dir / "hands",
        pub_dir / "letters",
        pub_dir / "numbers",
        pub_dir / "practice",
    ]:
        d.mkdir(parents=True, exist_ok=True)

    pages_cache: dict[str, Image.Image] = {}

    def get_page(page_id: str) -> Image.Image:
        if page_id not in pages_cache:
            pages_cache[page_id] = Image.open(src_dir / "pages" / f"{page_id}.jpg").convert("L")
        return pages_cache[page_id]

    # 1. Plate XIII ink masks (exact spec crop: x 0.155..0.935, y 0.262..0.685 of i40)
    i40 = get_page("i40")
    W40, H40 = i40.size
    x0, y0, x1, y1 = int(round(0.155 * W40)), int(round(0.262 * H40)), int(round(0.935 * W40)), int(round(0.685 * H40))
    crop40 = i40.crop((x0, y0, x1, y1))
    # Ensure exact 2336 x 1703 dimensions
    if crop40.size != (2336, 1703):
        crop40 = crop40.resize((2336, 1703), Image.Resampling.LANCZOS)
    ink2336 = to_alpha_ink(np.asarray(crop40), low=95.0, high=198.0)
    ink2336.save(data_dir / "ink" / "XIII-2336.webp", "WEBP", quality=78, method=5)
    ink2336.save(pub_dir / "ink" / "XIII-2336.webp", "WEBP", quality=78, method=5)
    ink1200 = ink2336.resize((1200, int(round(1200 * 1703 / 2336))), Image.Resampling.LANCZOS)
    ink1200.save(data_dir / "ink" / "XIII-1200.webp", "WEBP", quality=75, method=5)
    ink1200.save(pub_dir / "ink" / "XIII-1200.webp", "WEBP", quality=75, method=5)

    # 2. Plate VIII sample grey image for /bench initial demo (cropped neatly around the text block)
    i30 = get_page("i30")
    viii_json = json.loads((src_dir / "final" / "VIII.json").read_text("utf8"))
    pts8 = np.array([pt for line in viii_json["lines"] for pt in line["polygon"]], dtype=np.float64)
    bx0 = max(0, int(pts8[:, 0].min()) - 70)
    by0 = max(0, int(pts8[:, 1].min()) - 70)
    bx1 = min(i30.width, int(pts8[:, 0].max()) + 70)
    by1 = min(i30.height, int(pts8[:, 1].max()) + 70)
    viii_crop = i30.crop((bx0, by0, bx1, by1))
    scale8 = 1100.0 / viii_crop.width
    viii_small = viii_crop.resize((1100, int(round(viii_crop.height * scale8))), Image.Resampling.LANCZOS)
    viii_small.save(data_dir / "ink" / "VIII-sample.webp", "WEBP", quality=74, method=5)
    viii_small.save(pub_dir / "ink" / "VIII-sample.webp", "WEBP", quality=74, method=5)

    # 3. Five-hands upright alpha-mask sheets (V, VIa, VIb, VIIa, VIIb) + coordinate transforms
    hand_meta: dict[str, dict] = {}
    for hand in ["V", "VIa", "VIb", "VIIa", "VIIb"]:
        hj = json.loads((src_dir / "final" / f"{hand}.json").read_text("utf8"))
        wj = json.loads((src_dir / "words" / f"{hand}.json").read_text("utf8"))
        page_id = hj["page"]
        im = get_page(page_id)
        rot = 90 if hand != "V" else 0
        if rot == 90:
            upright = im.transpose(Image.Transpose.ROTATE_270)
            orig_h = im.height
            def xf(p: list[float]) -> tuple[float, float]:
                return rotate_point_90cw(p[0], p[1], orig_h)
        else:
            upright = im
            def xf(p: list[float]) -> tuple[float, float]:
                return (float(p[0]), float(p[1]))

        # Bounding box over all words in this hand
        all_pts = [xf(p) for w in wj["words"] for p in w["polygon"]]
        for ln in hj["lines"]:
            if ln.get("rotate", rot) == rot:
                all_pts.extend(xf(p) for p in ln["polygon"])
        xs = [p[0] for p in all_pts]
        ys = [p[1] for p in all_pts]
        hx0 = max(0, int(math.floor(min(xs))) - 30)
        hy0 = max(0, int(math.floor(min(ys))) - 30)
        hx1 = min(upright.width, int(math.ceil(max(xs))) + 30)
        hy1 = min(upright.height, int(math.ceil(max(ys))) + 30)
        crop = upright.crop((hx0, hy0, hx1, hy1))
        target_w = 1280
        sc = target_w / crop.width
        target_h = int(round(crop.height * sc))
        small = crop.resize((target_w, target_h), Image.Resampling.LANCZOS)
        ink = to_alpha_ink(np.asarray(small), low=95.0, high=200.0)
        ink.save(data_dir / "ink" / "hands" / f"{hand}.webp", "WEBP", quality=72, method=5)
        ink.save(pub_dir / "hands" / f"{hand}.webp", "WEBP", quality=72, method=5)
        hand_meta[hand] = {
            "page": page_id,
            "rotate": rot,
            "origW": im.width,
            "origH": im.height,
            "cropX": hx0,
            "cropY": hy0,
            "scale": sc,
            "width": target_w,
            "height": target_h,
        }

    # 4. All 377 testset line crops + 120px-tall practice line crops for XIII, V, VIII, X
    practice_hands = {"XIII", "V", "VIII", "X"}
    practice_info: dict[str, dict] = {}
    for fp in sorted((src_dir / "final").glob("*.json")):
        hj = json.loads(fp.read_text("utf8"))
        hand = hj["hand"]
        for ln in hj["lines"]:
            im = get_page(ln["page"])
            crop = warp_quad(im, ln["polygon"], pad=8)
            lid = ln["id"]
            crop.save(data_dir / "testset" / "lines" / f"{lid}.webp", "WEBP", quality=80, method=4)
            if hand in practice_hands:
                ph = 110
                pw = max(40, int(round(crop.width * ph / crop.height)))
                pcrop = crop.resize((pw, ph), Image.Resampling.LANCZOS)
                pink = to_alpha_ink(np.asarray(pcrop), low=95.0, high=202.0)
                pink.save(pub_dir / "practice" / f"{lid}.webp", "WEBP", quality=74, method=5)
                practice_info[lid] = {"width": pw, "height": ph}

    # 5. Numbers cut-outs from Plate IV -> WebP alpha ink
    num_index = json.loads((src_dir / "numbers" / "index.json").read_text("utf8"))
    num_sizes: dict[str, list[int]] = {}
    for item in num_index:
        p = src_dir / "numbers" / item["file"]
        im = Image.open(p).convert("RGBA")
        # Keep alpha if PNG already has alpha; else make alpha ink
        arr = np.asarray(im)
        if arr[..., 3].min() < 250:
            # Normalize RGB to black, keeping alpha
            out_arr = np.zeros_like(arr)
            out_arr[..., 3] = arr[..., 3]
            out_im = Image.fromarray(out_arr, mode="RGBA")
        else:
            out_im = to_alpha_ink(np.asarray(im.convert("L")), low=95.0, high=200.0)
        stem = Path(item["file"]).stem
        out_im.save(data_dir / "numbers" / f"{stem}.webp", "WEBP", quality=78, method=5)
        out_im.save(pub_dir / "numbers" / f"{stem}.webp", "WEBP", quality=78, method=5)
        num_sizes[stem] = [out_im.width, out_im.height]

    # 6. Letter sprite sheets per style (excluding mahajani) + extract binary masks for TS template builder
    letters_index = json.loads((src_dir / "letters" / "index.json").read_text("utf8"))
    by_style: dict[str, list[dict]] = {}
    for item in letters_index:
        st = item["style"]
        if st == "mahajani":
            continue
        by_style.setdefault(st, []).append(item)

    sprite_map: dict[str, dict] = {}
    template_inputs: list[dict] = []
    CELL_W, CELL_H, COLS = 72, 72, 16

    for st, items in sorted(by_style.items()):
        rows = math.ceil(len(items) / COLS)
        sheet = Image.new("RGBA", (COLS * CELL_W, rows * CELL_H), (0, 0, 0, 0))
        for idx, item in enumerate(items):
            p = src_dir / "letters" / item["file"]
            im = Image.open(p).convert("RGBA")
            arr = np.asarray(im)
            # Extract alpha mask for thinning (matching prototype match.mjs: alpha > 110)
            alpha = arr[..., 3] if arr[..., 3].min() < 250 else (255 - np.asarray(im.convert("L")))
            # Fit into 64x64 inside 72x72 cell preserving aspect ratio
            scale = min(62.0 / max(im.width, 1), 62.0 / max(im.height, 1))
            nw = max(1, int(round(im.width * scale)))
            nh = max(1, int(round(im.height * scale)))
            black = np.zeros((im.height, im.width, 4), dtype=np.uint8)
            black[..., 3] = alpha
            glyph = Image.fromarray(black, mode="RGBA").resize((nw, nh), Image.Resampling.LANCZOS)
            cx = (idx % COLS) * CELL_W + (CELL_W - nw) // 2
            cy = (idx // COLS) * CELL_H + (CELL_H - nh) // 2
            sheet.paste(glyph, (cx, cy))
            sprite_map[item["file"]] = {
                "sheet": f"sheet-{st}.webp",
                "x": (idx % COLS) * CELL_W,
                "y": (idx // COLS) * CELL_H,
                "w": CELL_W,
                "h": CELL_H,
            }

            # Single independent letter (U+0905..U+0939) -> export compact RLE bitmap for TS thin+makeShape
            dev = item["devanagari"]
            if len(dev) == 1 and "\u0905" <= dev <= "\u0939":
                bw = (alpha > 110).astype(np.uint8)
                template_inputs.append({
                    "sign": dev,
                    "style": st,
                    "file": item["file"],
                    "w": int(bw.shape[1]),
                    "h": int(bw.shape[0]),
                    "bits": bw.ravel().tolist(),
                })

        sheet.save(data_dir / "letters" / f"sheet-{st}.webp", "WEBP", quality=76, method=5)
        sheet.save(pub_dir / "letters" / f"sheet-{st}.webp", "WEBP", quality=76, method=5)

    meta = {
        "xiiiCrop": {"x0": x0, "y0": y0, "x1": x1, "y1": y1, "width": 2336, "height": 1703},
        "viiiSample": {"x0": bx0, "y0": by0, "scale": scale8, "width": viii_small.width, "height": viii_small.height},
        "hands": hand_meta,
        "practice": practice_info,
        "numbers": num_sizes,
        "sprites": sprite_map,
    }
    (data_dir / ".import-meta.json").write_text(json.dumps(meta), "utf8")
    (data_dir / ".template-inputs.json").write_text(json.dumps(template_inputs), "utf8")
    print(f"Images imported: XIII, VIII, 5 hands, {len(practice_info)} practice lines, {len(num_sizes)} numbers, {len(sprite_map)} letters, {len(template_inputs)} templates.")


if __name__ == "__main__":
    main()
