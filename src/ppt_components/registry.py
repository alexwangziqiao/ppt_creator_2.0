"""Stable component registry fingerprints, visual hashes, and merge policy."""

from __future__ import annotations

from collections import Counter
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import struct
from typing import Any, Iterable, Mapping
import zlib

try:  # Pillow is bundled with the presentation runtime; stdlib remains the portable fallback.
    from PIL import Image
except ImportError:  # pragma: no cover - exercised by the dependency-free test environment
    Image = None


PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def structural_fingerprint(
    layout: Mapping[str, Any],
    *,
    slide_width: float | None = None,
    slide_height: float | None = None,
) -> str:
    """Return a deterministic fingerprint of object kinds and relative bounds.

    Object order, names, visible text, and absolute canvas size are deliberately
    excluded so content substitutions and proportional canvas changes retain the
    same structural identity.
    """

    elements = layout.get("elements")
    if not isinstance(elements, list) or not elements:
        raise ValueError("layout.elements must be a non-empty list")
    width = float(slide_width or layout.get("width") or layout.get("slideWidth") or 1280)
    height = float(slide_height or layout.get("height") or layout.get("slideHeight") or 720)
    if width <= 0 or height <= 0:
        raise ValueError("slide dimensions must be positive")

    normalized: list[tuple[str, float, float, float, float]] = []
    counts: Counter[str] = Counter()
    for index, element in enumerate(elements):
        if not isinstance(element, Mapping):
            raise ValueError(f"elements[{index}] must be an object")
        kind = str(element.get("kind") or element.get("type") or "unknown").strip().lower()
        bbox = element.get("bbox")
        if not isinstance(bbox, (list, tuple)) or len(bbox) != 4:
            raise ValueError(f"elements[{index}].bbox must contain four numbers")
        try:
            left, top, object_width, object_height = (float(value) for value in bbox)
        except (TypeError, ValueError) as error:
            raise ValueError(f"elements[{index}].bbox must contain four numbers") from error
        if object_width < 0 or object_height < 0:
            raise ValueError(f"elements[{index}].bbox dimensions must be non-negative")
        relative = (
            kind,
            round(left / width, 6),
            round(top / height, 6),
            round(object_width / width, 6),
            round(object_height / height, 6),
        )
        normalized.append(relative)
        counts[kind] += 1

    normalized.sort()
    count_label = ",".join(f"{kind}:{counts[kind]}" for kind in sorted(counts))
    canonical = json.dumps(normalized, ensure_ascii=False, separators=(",", ":"))
    digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    return f"v1|{count_label}|sha256:{digest}"


def _paeth(left: int, above: int, upper_left: int) -> int:
    estimate = left + above - upper_left
    left_distance = abs(estimate - left)
    above_distance = abs(estimate - above)
    upper_left_distance = abs(estimate - upper_left)
    if left_distance <= above_distance and left_distance <= upper_left_distance:
        return left
    if above_distance <= upper_left_distance:
        return above
    return upper_left


def _decode_png(path: Path) -> tuple[int, int, list[int]]:
    try:
        payload = path.read_bytes()
    except OSError as error:
        raise ValueError(f"cannot read PNG: {path}") from error
    if not payload.startswith(PNG_SIGNATURE):
        raise ValueError("invalid PNG signature")

    position = len(PNG_SIGNATURE)
    header: tuple[int, int, int, int, int, int, int] | None = None
    compressed = bytearray()
    palette: list[tuple[int, int, int]] = []
    transparency = b""
    while position + 12 <= len(payload):
        length = struct.unpack(">I", payload[position : position + 4])[0]
        kind = payload[position + 4 : position + 8]
        start = position + 8
        end = start + length
        if end + 4 > len(payload):
            raise ValueError("truncated PNG chunk")
        chunk = payload[start:end]
        position = end + 4
        if kind == b"IHDR":
            if len(chunk) != 13:
                raise ValueError("invalid PNG header")
            header = struct.unpack(">IIBBBBB", chunk)
        elif kind == b"PLTE":
            if len(chunk) % 3:
                raise ValueError("invalid PNG palette")
            palette = [tuple(chunk[offset : offset + 3]) for offset in range(0, len(chunk), 3)]
        elif kind == b"tRNS":
            transparency = chunk
        elif kind == b"IDAT":
            compressed.extend(chunk)
        elif kind == b"IEND":
            break
    if header is None or not compressed:
        raise ValueError("PNG is missing IHDR or IDAT data")

    width, height, bit_depth, color_type, compression, filtering, interlace = header
    if not width or not height:
        raise ValueError("PNG dimensions must be positive")
    if bit_depth != 8:
        raise ValueError(f"unsupported PNG bit depth: {bit_depth}")
    if compression != 0 or filtering != 0 or interlace != 0:
        raise ValueError("unsupported PNG compression, filter, or interlace mode")
    channels_by_type = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
    if color_type not in channels_by_type:
        raise ValueError(f"unsupported PNG color type: {color_type}")
    if color_type == 3 and not palette:
        raise ValueError("indexed PNG is missing its palette")
    channels = channels_by_type[color_type]
    row_bytes = width * channels
    try:
        raw = zlib.decompress(bytes(compressed))
    except zlib.error as error:
        raise ValueError("invalid compressed PNG data") from error
    if len(raw) != height * (row_bytes + 1):
        raise ValueError("PNG scanline data has an unexpected length")

    rows: list[bytearray] = []
    cursor = 0
    for row_index in range(height):
        filter_type = raw[cursor]
        cursor += 1
        encoded = raw[cursor : cursor + row_bytes]
        cursor += row_bytes
        reconstructed = bytearray(row_bytes)
        previous = rows[row_index - 1] if row_index else bytearray(row_bytes)
        for byte_index, value in enumerate(encoded):
            left = reconstructed[byte_index - channels] if byte_index >= channels else 0
            above = previous[byte_index]
            upper_left = previous[byte_index - channels] if byte_index >= channels else 0
            if filter_type == 0:
                predictor = 0
            elif filter_type == 1:
                predictor = left
            elif filter_type == 2:
                predictor = above
            elif filter_type == 3:
                predictor = (left + above) // 2
            elif filter_type == 4:
                predictor = _paeth(left, above, upper_left)
            else:
                raise ValueError(f"unsupported PNG row filter: {filter_type}")
            reconstructed[byte_index] = (value + predictor) & 0xFF
        rows.append(reconstructed)

    luminance: list[int] = []
    for row in rows:
        for offset in range(0, len(row), channels):
            pixel = row[offset : offset + channels]
            if color_type == 0:
                red = green = blue = pixel[0]
                alpha = 255
            elif color_type == 2:
                red, green, blue = pixel
                alpha = 255
            elif color_type == 3:
                index = pixel[0]
                if index >= len(palette):
                    raise ValueError("PNG palette index is out of range")
                red, green, blue = palette[index]
                alpha = transparency[index] if index < len(transparency) else 255
            elif color_type == 4:
                red = green = blue = pixel[0]
                alpha = pixel[1]
            else:
                red, green, blue, alpha = pixel
            red = (red * alpha + 255 * (255 - alpha)) // 255
            green = (green * alpha + 255 * (255 - alpha)) // 255
            blue = (blue * alpha + 255 * (255 - alpha)) // 255
            luminance.append((299 * red + 587 * green + 114 * blue) // 1000)
    return width, height, luminance


def _box_sample(
    pixels: list[int], width: int, height: int, target_width: int, target_height: int
) -> list[list[int]]:
    result: list[list[int]] = []
    for target_y in range(target_height):
        y0 = target_y * height // target_height
        y1 = max(y0 + 1, (target_y + 1) * height // target_height)
        row: list[int] = []
        for target_x in range(target_width):
            x0 = target_x * width // target_width
            x1 = max(x0 + 1, (target_x + 1) * width // target_width)
            values = [pixels[y * width + x] for y in range(y0, min(y1, height)) for x in range(x0, min(x1, width))]
            row.append(sum(values) // len(values))
        result.append(row)
    return result


def difference_hash(path: str | Path) -> str:
    """Compute a true 64-bit difference hash from PNG pixels."""

    image_path = Path(path)
    if Image is not None:
        try:
            with Image.open(image_path) as image:
                if image.format != "PNG":
                    raise ValueError("visual fingerprint input must be a PNG")
                sampled_image = image.convert("RGB").resize((9, 8), Image.Resampling.BOX)
                sampled_pixels = list(sampled_image.getdata())
                sampled = [
                    [
                        (299 * red + 587 * green + 114 * blue) // 1000
                        for red, green, blue in sampled_pixels[row * 9 : (row + 1) * 9]
                    ]
                    for row in range(8)
                ]
        except (OSError, SyntaxError) as error:
            raise ValueError(f"invalid PNG: {image_path}") from error
    else:
        width, height, pixels = _decode_png(image_path)
        sampled = _box_sample(pixels, width, height, 9, 8)
    value = 0
    for row in sampled:
        for left, right in zip(row, row[1:]):
            value = (value << 1) | int(right > left)
    return f"{value:016x}"


def hamming_distance(hash_a: str, hash_b: str) -> int:
    try:
        if len(hash_a) != 16 or len(hash_b) != 16:
            raise ValueError
        left = int(hash_a, 16)
        right = int(hash_b, 16)
    except (TypeError, ValueError) as error:
        raise ValueError("visual hashes must be 16-character hexadecimal strings") from error
    return (left ^ right).bit_count()


def dedupe_decision(structure_a: str, structure_b: str, hamming_distance: int) -> str:
    if not isinstance(hamming_distance, int) or not 0 <= hamming_distance <= 64:
        raise ValueError("hamming_distance must be an integer in 0..64")
    if structure_a == structure_b and hamming_distance <= 6:
        return "merge-variant"
    if 7 <= hamming_distance <= 12:
        return "review"
    return "new"


def _record_map(records: Iterable[Mapping[str, Any]], label: str) -> tuple[list[str], dict[str, dict[str, Any]]]:
    order: list[str] = []
    result: dict[str, dict[str, Any]] = {}
    for index, record in enumerate(records):
        component_id = record.get("component_id") if isinstance(record, Mapping) else None
        if not isinstance(component_id, str) or not component_id.strip():
            raise ValueError(f"{label}[{index}].component_id must be a non-empty string")
        if component_id in result:
            raise ValueError(f"duplicate component_id in {label}: {component_id}")
        order.append(component_id)
        result[component_id] = deepcopy(dict(record))
    return order, result


def _merge_history(existing: Any, incoming: Any) -> list[Any]:
    result: list[Any] = []
    seen: set[str] = set()
    for value in [*(existing or []), *(incoming or [])]:
        marker = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        if marker in seen:
            continue
        seen.add(marker)
        result.append(deepcopy(value))
    return result


def merge_records(
    existing: Iterable[Mapping[str, Any]], incoming: Iterable[Mapping[str, Any]]
) -> list[dict[str, Any]]:
    """Merge registry records without ever resurrecting a retired ID."""

    existing_order, existing_by_id = _record_map(existing, "existing")
    incoming_order, incoming_by_id = _record_map(incoming, "incoming")
    output: list[dict[str, Any]] = []
    for component_id in existing_order:
        current = existing_by_id[component_id]
        update = incoming_by_id.pop(component_id, None)
        if update is None:
            output.append(current)
            continue
        if current.get("status") == "retired":
            raise ValueError(f"retired component ID cannot be reused: {component_id}")
        merged = {**current, **update, "component_id": component_id}
        if current.get("introduced_in"):
            merged["introduced_in"] = current["introduced_in"]
        if current.get("provenance_history") or update.get("provenance_history"):
            merged["provenance_history"] = _merge_history(
                current.get("provenance_history"), update.get("provenance_history")
            )
        output.append(merged)
    output.extend(incoming_by_id[component_id] for component_id in incoming_order if component_id in incoming_by_id)
    return output
