from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

try:
    import edge_tts
except ImportError:
    edge_tts = None

try:
    import httpx
except ImportError:
    httpx = None

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
except ImportError:
    Image = None
    ImageDraw = None
    ImageFilter = None
    ImageFont = None

DEFAULT_CHARACTERS = [
    {
        "char": "一",
        "pinyin": "yī",
        "meaning": "表示数字1的一条横线",
        "association": "像一根平平的小木棍",
        "image_prompt": "为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字一，联想是一根平平的小木棍，无文字，无水印，简洁背景。",
    },
    {
        "char": "二",
        "pinyin": "èr",
        "meaning": "表示数字2的两条横线",
        "association": "像上下排好的两根小木棍",
        "image_prompt": "为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字二，联想是两根上下排列的小木棍，无文字，无水印，简洁背景。",
    },
    {
        "char": "三",
        "pinyin": "sān",
        "meaning": "表示数字3的三条横线",
        "association": "像整齐排队的三根小木棍",
        "image_prompt": "为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字三，联想是三根整齐排队的小木棍，无文字，无水印，简洁背景。",
    },
    {
        "char": "水",
        "pinyin": "shuǐ",
        "meaning": "会流动的水",
        "association": "中间像水流，两边像溅起的小水花",
        "image_prompt": "为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字水，联想是流动的小河和飞溅的小水花，无文字，无水印，简洁背景。",
    },
    {
        "char": "火",
        "pinyin": "huǒ",
        "meaning": "会发光发热的火焰",
        "association": "像左右摇摆、向上跳动的火苗",
        "image_prompt": "为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字火，联想是向上跳动的火苗，无文字，无水印，简洁背景。",
    },
    {
        "char": "山",
        "pinyin": "shān",
        "meaning": "高高的山峰",
        "association": "像连在一起的三座小山峰",
        "image_prompt": "为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字山，联想是三座连在一起的小山峰，无文字，无水印，简洁背景。",
    },
]

VOICE_PRESETS = {
    "gentle_female": "zh-CN-XiaoxiaoNeural",
    "warm_female": "zh-CN-XiaoyiNeural",
    "story_male": "zh-CN-YunxiNeural",
}

REGULAR_FONT_CANDIDATES = [
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/simhei.ttf",
    "C:/Windows/Fonts/simsun.ttc",
    "C:/Windows/Fonts/STZHONGS.TTF",
    "C:/Windows/Fonts/SourceHanSansCN-Regular.otf",
    "C:/Windows/Fonts/NotoSansCJK-Regular.ttc",
]

BOLD_FONT_CANDIDATES = [
    "C:/Windows/Fonts/msyhbd.ttc",
    "C:/Windows/Fonts/simhei.ttf",
    "C:/Windows/Fonts/SourceHanSansCN-Bold.otf",
    "C:/Windows/Fonts/NotoSansCJK-Bold.ttc",
]

PALETTES = [
    ((255, 245, 214), (255, 228, 232)),
    ((230, 244, 255), (219, 255, 236)),
    ((255, 236, 216), (255, 246, 189)),
    ((239, 233, 255), (255, 237, 244)),
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="为汉字学习微信小程序批量生成音频、图片和资源清单")
    parser.add_argument("--input", default="data/characters.shared.json")
    parser.add_argument("--audio-dir", default="assets/audio/characters")
    parser.add_argument("--card-audio-dir", default="assets/audio/cards")
    parser.add_argument("--card-dir", default="assets/images/cards")
    parser.add_argument("--illustration-dir", default="assets/images/illustrations")
    parser.add_argument("--manifest", default="data/characters.generated.json")
    parser.add_argument("--image-mode", choices=["card", "ai", "both"], default="card")
    parser.add_argument("--voice-preset", choices=sorted(VOICE_PRESETS.keys()), default="gentle_female")
    parser.add_argument("--voice", default="")
    parser.add_argument("--rate", default="-15%")
    parser.add_argument("--pitch", default="+0Hz")
    parser.add_argument("--size", type=int, default=1024)
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--api-key", default=os.getenv("OPENAI_API_KEY", ""))
    parser.add_argument("--api-base-url", default=os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"))
    parser.add_argument("--image-model", default=os.getenv("OPENAI_IMAGE_MODEL", ""))
    parser.add_argument("--stroke-dir", default="assets/stroke-data")
    parser.add_argument("--download-strokes", action="store_true", help="从 CDN 下载笔顺 JSON 到本地")
    parser.add_argument("--sync-shared", action="store_true", help="把生成结果同步写回 characters.shared.json")
    return parser.parse_args()



def fail(message: str) -> int:
    print(message, file=sys.stderr)
    return 1



def resolve_project_path(root: Path, raw_path: str) -> Path:
    candidate = Path(raw_path)
    if candidate.is_absolute():
        return candidate
    return root / candidate



def project_relative(path: Path, root: Path) -> str:
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.as_posix()



def slugify_text(text: str) -> str:
    return "-".join(f"u{ord(ch):04x}" for ch in text)



def text_size(draw: Any, text: str, font: Any) -> tuple[int, int]:
    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    return right - left, bottom - top



def draw_centered(draw: Any, text: str, font: Any, center_x: float, top_y: int, fill: tuple[int, int, int]) -> int:
    width, height = text_size(draw, text, font)
    draw.text((center_x - width / 2, top_y), text, font=font, fill=fill)
    return top_y + height



def wrap_text(text: str, max_chars: int) -> list[str]:
    clean_text = text.strip()
    if not clean_text:
        return []
    lines: list[str] = []
    current = ""
    for ch in clean_text:
        current += ch
        if len(current) >= max_chars:
            lines.append(current)
            current = ""
    if current:
        lines.append(current)
    return lines



def choose_palette(seed_text: str) -> tuple[tuple[int, int, int], tuple[int, int, int]]:
    total = sum(ord(ch) for ch in seed_text)
    return PALETTES[total % len(PALETTES)]



def build_gradient(size: int, start: tuple[int, int, int], end: tuple[int, int, int]):
    if Image is None:
        raise RuntimeError("缺少 Pillow 依赖")
    gradient_strip = Image.new("RGB", (1, size), start)
    for y in range(size):
        ratio = y / max(size - 1, 1)
        color = tuple(int(start[index] + (end[index] - start[index]) * ratio) for index in range(3))
        gradient_strip.putpixel((0, y), color)
    return gradient_strip.resize((size, size))



def load_font(size: int, bold: bool = False):
    if ImageFont is None:
        raise RuntimeError("缺少 Pillow 依赖")
    candidates = BOLD_FONT_CANDIDATES if bold else REGULAR_FONT_CANDIDATES
    for candidate in candidates:
        font_path = Path(candidate)
        if font_path.exists():
            return ImageFont.truetype(str(font_path), size=size)
    raise RuntimeError("未找到可用的中文字体，请安装微软雅黑、思源黑体或 Noto Sans CJK。")



def normalize_entry(raw_entry: dict[str, Any]) -> dict[str, str]:
    char = str(raw_entry.get("char") or raw_entry.get("word") or "").strip()
    if not char:
        return {}
    pinyin = str(raw_entry.get("pinyin") or "").strip()
    meaning = str(raw_entry.get("meaning") or raw_entry.get("definition") or "").strip()
    association = str(raw_entry.get("association") or raw_entry.get("story") or raw_entry.get("hint") or raw_entry.get("desc") or "").strip()
    oracle_form = str(raw_entry.get("oracle_form") or "").strip()
    bronze_form = str(raw_entry.get("bronze_form") or "").strip()
    seal_form = str(raw_entry.get("seal_form") or "").strip()
    audio_text = str(raw_entry.get("audio_text") or char).strip() or char
    image_prompt = str(raw_entry.get("image_prompt") or "").strip()
    if not image_prompt:
        prompt_hint = association or meaning or char
        image_prompt = f"为学龄前儿童创作一张明亮温暖的2D卡通插图，主题是汉字{char}，联想是{prompt_hint}，无文字，无水印，简洁背景。"
    return {
        "char": char,
        "pinyin": pinyin,
        "meaning": meaning,
        "association": association,
        "oracle_form": oracle_form,
        "bronze_form": bronze_form,
        "seal_form": seal_form,
        "audio_text": audio_text,
        "image_prompt": image_prompt,
    }



def load_entries(input_path: Path) -> list[dict[str, str]]:
    if not input_path.exists():
        print(f"[info] 未找到 {input_path.as_posix()}，将使用内置示例字库。")
        return [normalize_entry(item) for item in DEFAULT_CHARACTERS]
    raw_data = json.loads(input_path.read_text(encoding="utf-8"))
    if isinstance(raw_data, dict):
        raw_items = raw_data.get("characters") or raw_data.get("items") or []
    elif isinstance(raw_data, list):
        raw_items = raw_data
    else:
        raise ValueError("输入 JSON 必须是数组，或者包含 characters 数组的对象。")
    entries = [normalize_entry(item) for item in raw_items if isinstance(item, dict)]
    entries = [item for item in entries if item]
    if not entries:
        raise ValueError("输入 JSON 中没有可用的汉字条目。")
    return entries



def draw_token(draw: Any, x: int, y: int, text: str, font: Any, fill: tuple[int, int, int], text_fill: tuple[int, int, int]) -> int:
    width, height = text_size(draw, text, font)
    box = (x, y, x + width + 34, y + height + 18)
    draw.rounded_rectangle(box, radius=24, fill=fill)
    draw.text((x + 17, y + 9), text, font=font, fill=text_fill)
    return box[2]



def generate_card(entry: dict[str, str], output_path: Path, size: int, overwrite: bool) -> None:
    if output_path.exists() and not overwrite:
        return
    if Image is None or ImageDraw is None or ImageFont is None or ImageFilter is None:
        raise RuntimeError("缺少 Pillow 依赖")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    start_color, end_color = choose_palette(entry["char"])
    background = build_gradient(size, start_color, end_color).convert("RGBA")
    shadow_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow_layer)
    panel_box = (72, 72, size - 72, size - 72)
    shadow_draw.rounded_rectangle((panel_box[0] + 10, panel_box[1] + 16, panel_box[2] + 10, panel_box[3] + 16), radius=56, fill=(80, 70, 70, 36))
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(16))
    image = Image.alpha_composite(background, shadow_layer)
    panel_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    panel_draw = ImageDraw.Draw(panel_layer)
    panel_draw.rounded_rectangle(panel_box, radius=56, fill=(255, 255, 255, 244))
    circle_box = (int(size * 0.23), int(size * 0.24), int(size * 0.77), int(size * 0.72))
    panel_draw.ellipse(circle_box, fill=(255, 238, 214, 180))
    image = Image.alpha_composite(image, panel_layer)
    draw = ImageDraw.Draw(image)
    title_font = load_font(42, bold=True)
    token_font = load_font(28, bold=True)
    char_font_size = int(size * (0.32 if len(entry["char"]) == 1 else 0.2))
    char_font = load_font(char_font_size, bold=True)
    pinyin_font = load_font(68, bold=True)
    meaning_font = load_font(38, bold=True)
    body_font = load_font(34, bold=False)
    title_bottom = draw_centered(draw, "汉字学习卡", title_font, size / 2, 118, (103, 76, 76))
    token_x = 120
    token_y = title_bottom + 34
    tokens: list[str] = []
    if entry["oracle_form"]:
        tokens.append(f"甲骨 {entry['oracle_form']}")
    if entry["bronze_form"]:
        tokens.append(f"金文 {entry['bronze_form']}")
    if entry["seal_form"]:
        tokens.append(f"小篆 {entry['seal_form']}")
    if not tokens and entry["association"]:
        tokens.append("图像联想")
    for token in tokens[:3]:
        token_x = draw_token(draw, token_x, token_y, token, token_font, (255, 243, 220), (126, 90, 90)) + 12
    char_bottom = draw_centered(draw, entry["char"], char_font, size / 2, int(size * 0.28), (111, 72, 55))
    pinyin_top = max(char_bottom - 10, int(size * 0.6))
    pinyin_bottom = draw_centered(draw, entry["pinyin"], pinyin_font, size / 2, pinyin_top, (123, 103, 143))
    meaning_text = entry["meaning"] or f"认识汉字 {entry['char']}"
    meaning_bottom = draw_centered(draw, meaning_text, meaning_font, size / 2, pinyin_bottom + 18, (92, 92, 92))
    hint_text = entry["association"] or entry["meaning"] or entry["char"]
    body_lines = wrap_text(f"联想：{hint_text}", 13)[:3]
    current_y = meaning_bottom + 36
    for line in body_lines:
        current_y = draw_centered(draw, line, body_font, size / 2, current_y, (108, 99, 94)) + 10
    image.convert("RGB").save(output_path, format="PNG")



async def download_stroke_data(char: str, stroke_dir: Path, overwrite: bool) -> Path | None:
    """从 CDN 下载单个汉字的笔顺 JSON，返回本地路径或 None。"""
    if httpx is None:
        return None
    slug = slugify_text(char)
    local_path = stroke_dir / f"{slug}.json"
    if local_path.exists() and not overwrite:
        return local_path
    encoded = quote(char, safe="")
    cdn_urls = [
        f"https://cdn.jsdelivr.net/npm/hanzi-writer-data@latest/{encoded}.json",
        f"https://unpkg.com/hanzi-writer-data@latest/{encoded}.json",
    ]
    stroke_dir.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=30.0) as client:
        for url in cdn_urls:
            try:
                resp = await client.get(url)
                resp.raise_for_status()
                local_path.write_bytes(resp.content)
                return local_path
            except Exception:
                continue
    return None


async def generate_audio(entry: dict[str, str], output_path: Path, voice: str, rate: str, pitch: str, overwrite: bool) -> None:
    if output_path.exists() and not overwrite:
        return
    if edge_tts is None:
        raise RuntimeError("缺少 edge-tts 依赖")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    communicator = edge_tts.Communicate(text=entry["audio_text"], voice=voice, rate=rate, pitch=pitch)
    await communicator.save(str(output_path))



async def generate_ai_image(entry: dict[str, str], output_path: Path, api_key: str, api_base_url: str, image_model: str, overwrite: bool) -> None:
    if output_path.exists() and not overwrite:
        return
    if httpx is None:
        raise RuntimeError("缺少 httpx 依赖")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "model": image_model,
        "prompt": entry["image_prompt"],
        "size": "1024x1024",
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=180.0) as client:
        response = await client.post(f"{api_base_url.rstrip('/')}/images/generations", headers=headers, json=payload)
        response.raise_for_status()
        body = response.json()
        items = body.get("data") or body.get("images") or []
        if not items:
            raise RuntimeError("AI 图片接口未返回可用结果。")
        first_item = items[0]
        if first_item.get("b64_json"):
            output_path.write_bytes(base64.b64decode(first_item["b64_json"]))
            return
        image_url = first_item.get("url") or first_item.get("image_url")
        if not image_url:
            raise RuntimeError("AI 图片接口未返回 b64_json 或 url。")
        image_response = await client.get(image_url)
        image_response.raise_for_status()
        output_path.write_bytes(image_response.content)



async def process_entry(
    entry: dict[str, str],
    root: Path,
    audio_dir: Path,
    card_dir: Path,
    illustration_dir: Path,
    stroke_dir: Path,
    voice: str,
    rate: str,
    pitch: str,
    size: int,
    image_mode: str,
    ai_enabled: bool,
    api_key: str,
    api_base_url: str,
    image_model: str,
    download_strokes: bool,
    overwrite: bool,
) -> dict[str, str]:
    slug = slugify_text(entry["char"])
    audio_path = audio_dir / f"{slug}.mp3"
    card_path = card_dir / f"{slug}.png"
    illustration_path = illustration_dir / f"{slug}.png"
    await generate_audio(entry, audio_path, voice, rate, pitch, overwrite)
    card_audio_path = audio_dir.parent / "cards" / f"{slug}.mp3"
    card_reading_text = f"{entry['char']}，{entry['pinyin']}，{entry['association'] or entry['meaning'] or entry['char']}"
    card_audio_entry = {**entry, "audio_text": card_reading_text}
    await generate_audio(card_audio_entry, card_audio_path, voice, rate, pitch, overwrite)
    card_audio_relative = project_relative(card_audio_path, root)
    stroke_local_relative = ""
    if download_strokes:
        stroke_local = await download_stroke_data(entry["char"], stroke_dir, overwrite)
        if stroke_local:
            stroke_local_relative = project_relative(stroke_local, root)
        else:
            print(f"[warn] {entry['char']} 的笔顺数据下载失败")
    card_relative = ""
    illustration_relative = ""
    if image_mode in {"card", "both"}:
        generate_card(entry, card_path, size, overwrite)
        card_relative = project_relative(card_path, root)
    if image_mode in {"ai", "both"} and ai_enabled:
        try:
            await generate_ai_image(entry, illustration_path, api_key, api_base_url, image_model, overwrite)
            illustration_relative = project_relative(illustration_path, root)
        except Exception as exc:
            print(f"[warn] {entry['char']} 的 AI 插图生成失败：{exc}")
    primary_image = ""
    if image_mode == "ai":
        primary_image = illustration_relative
    elif image_mode == "both":
        primary_image = illustration_relative or card_relative
    else:
        primary_image = card_relative
    cdn_stroke_url = f"https://cdn.jsdelivr.net/npm/hanzi-writer-data@latest/{quote(entry['char'], safe='')}.json"
    return {
        "char": entry["char"],
        "pinyin": entry["pinyin"],
        "meaning": entry["meaning"],
        "association": entry["association"],
        "audio": project_relative(audio_path, root),
        "cardAudio": card_audio_relative,
        "image": primary_image,
        "cardImage": card_relative,
        "illustrationImage": illustration_relative,
        "strokeDataUrl": cdn_stroke_url,
        "strokeLocalPath": stroke_local_relative,
    }



async def main() -> int:
    args = parse_args()
    root = Path.cwd()
    input_path = resolve_project_path(root, args.input)
    audio_dir = resolve_project_path(root, args.audio_dir)
    card_dir = resolve_project_path(root, args.card_dir)
    illustration_dir = resolve_project_path(root, args.illustration_dir)
    stroke_dir = resolve_project_path(root, args.stroke_dir)
    manifest_path = resolve_project_path(root, args.manifest)
    if edge_tts is None:
        return fail("缺少 edge-tts 依赖，请先执行：pip install -r requirements-assets.txt")
    if args.image_mode in {"card", "both"} and (Image is None or ImageDraw is None or ImageFont is None or ImageFilter is None):
        return fail("缺少 Pillow 依赖，请先执行：pip install -r requirements-assets.txt")
    ai_enabled = bool(args.api_key and args.image_model)
    if args.image_mode == "ai" and not ai_enabled:
        return fail("AI 插图模式需要同时提供 --api-key 与 --image-model，或配置 OPENAI_API_KEY / OPENAI_IMAGE_MODEL。")
    if args.image_mode == "both" and not ai_enabled:
        print("[warn] 未提供 AI 接口配置，将仅生成基础卡片与音频。")
    if args.image_mode in {"ai", "both"} and ai_enabled and httpx is None:
        return fail("缺少 httpx 依赖，请先执行：pip install -r requirements-assets.txt")
    try:
        entries = load_entries(input_path)
    except Exception as exc:
        return fail(f"读取字库失败：{exc}")
    voice = args.voice or VOICE_PRESETS[args.voice_preset]
    manifest_items: list[dict[str, str]] = []
    for entry in entries:
        try:
            manifest_item = await process_entry(
                entry=entry,
                root=root,
                audio_dir=audio_dir,
                card_dir=card_dir,
                illustration_dir=illustration_dir,
                stroke_dir=stroke_dir,
                voice=voice,
                rate=args.rate,
                pitch=args.pitch,
                size=args.size,
                image_mode=args.image_mode,
                ai_enabled=ai_enabled,
                api_key=args.api_key,
                api_base_url=args.api_base_url,
                image_model=args.image_model,
                download_strokes=args.download_strokes,
                overwrite=args.overwrite,
            )
            manifest_items.append(manifest_item)
            print(f"[ok] 已处理 {entry['char']}")
        except Exception as exc:
            return fail(f"生成 {entry['char']} 资源失败：{exc}")
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "voice": voice,
        "rate": args.rate,
        "pitch": args.pitch,
        "imageMode": args.image_mode,
        "characters": manifest_items,
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[done] 资源清单已写入 {manifest_path.as_posix()}")
    if args.sync_shared:
        shared_path = resolve_project_path(root, "data/characters.shared.json")
        if shared_path.exists():
            try:
                shared_data = json.loads(shared_path.read_text(encoding="utf-8"))
                if isinstance(shared_data, list):
                    lookup = {item["char"]: item for item in manifest_items}
                    for entry in shared_data:
                        word = entry.get("word", "")
                        if word in lookup:
                            gen = lookup[word]
                            if gen.get("audio"):
                                entry.setdefault("paths", {})["audio"] = gen["audio"]
                            if gen.get("cardAudio"):
                                entry.setdefault("paths", {})["cardAudio"] = gen["cardAudio"]
                            if gen.get("image"):
                                entry.setdefault("paths", {})["image"] = gen["image"]
                            if gen.get("strokeLocalPath"):
                                entry.setdefault("writer", {})["strokeLocalPath"] = gen["strokeLocalPath"]
                            entry.setdefault("writer", {})["strokeDataUrl"] = gen.get("strokeDataUrl", entry.get("writer", {}).get("strokeDataUrl", ""))
                    shared_path.write_text(json.dumps(shared_data, ensure_ascii=False, indent=2), encoding="utf-8")
                    print(f"[done] 已同步写回 {shared_path.as_posix()}")
                else:
                    print("[warn] characters.shared.json 不是数组，跳过同步")
            except Exception as exc:
                print(f"[warn] 同步 characters.shared.json 失败：{exc}")
        else:
            print("[warn] 未找到 data/characters.shared.json，跳过同步")
    return 0



if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
