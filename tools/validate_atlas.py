#!/usr/bin/env python3
"""Validate the planned Asmoday Chibi RGBA sprite atlas.

Install dependency:
    python -m pip install Pillow

Run from the repository root:
    python tools/validate_atlas.py
    python tools/validate_atlas.py --atlas path/to/Asmoday_Chibi_Atlas.png
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SPEC = ROOT / "animation_manifest.json"


def load_spec(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)
    if not isinstance(data, dict) or "atlas" not in data:
        raise ValueError("The manifest must be a JSON object containing an 'atlas' section.")
    return data


def collect_frame_indices(spec: dict[str, Any]) -> list[tuple[str, int]]:
    entries: list[tuple[str, int]] = []

    for sequence in spec.get("sequences", []):
        name = str(sequence.get("name", "unnamed sequence"))
        indices = sequence.get("frame_indices", [])
        expected = sequence.get("frames")
        if expected is not None and expected != len(indices):
            raise ValueError(
                f"Sequence '{name}' declares {expected} frames but lists {len(indices)} indices."
            )
        entries.extend((name, int(index)) for index in indices)

    for anchor in spec.get("anchors", []):
        entries.append((str(anchor.get("name", "unnamed anchor")), int(anchor["frame_index"])))

    for turn in spec.get("turns", []):
        name = str(turn.get("name", "unnamed turn"))
        indices = turn.get("frame_indices", [])
        directions = turn.get("directions", [])
        if directions and len(directions) != len(indices):
            raise ValueError(
                f"Turn '{name}' has {len(indices)} frames but {len(directions)} direction labels."
            )
        entries.extend((name, int(index)) for index in indices)

    return entries


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spec", type=Path, default=DEFAULT_SPEC, help="Path to animation_manifest.json")
    parser.add_argument("--atlas", type=Path, help="Override the atlas image path")
    args = parser.parse_args()

    try:
        spec = load_spec(args.spec)
        atlas_spec = spec["atlas"]

        atlas_path = args.atlas or (ROOT / str(atlas_spec["file"]))
        if not atlas_path.is_absolute():
            atlas_path = (Path.cwd() / atlas_path).resolve()

        frame_width = int(atlas_spec["frame_width"])
        frame_height = int(atlas_spec["frame_height"])
        columns = int(atlas_spec["columns"])
        rows = int(atlas_spec["rows"])
        expected_size = (int(atlas_spec["width"]), int(atlas_spec["height"]))
        calculated_size = (frame_width * columns, frame_height * rows)

        errors: list[str] = []
        warnings: list[str] = []

        if calculated_size != expected_size:
            errors.append(
                f"Manifest dimensions disagree: grid calculates {calculated_size}, "
                f"but atlas declares {expected_size}."
            )

        if not atlas_path.is_file():
            print(f"ERROR: Atlas file not found: {atlas_path}")
            print("The manifest is a plan; the finished atlas has not been generated yet.")
            return 2

        with Image.open(atlas_path) as source:
            original_mode = source.mode
            has_alpha = "A" in source.getbands() or "transparency" in source.info
            image = source.convert("RGBA")

        if image.size != expected_size:
            errors.append(f"Atlas is {image.width}x{image.height}; expected {expected_size[0]}x{expected_size[1]}.")

        if not has_alpha:
            errors.append(f"Atlas mode '{original_mode}' has no transparency channel.")

        if frame_width <= 0 or frame_height <= 0 or columns <= 0 or rows <= 0:
            errors.append("Frame dimensions and grid counts must all be positive.")

        entries = collect_frame_indices(spec)
        indices = [index for _, index in entries]
        capacity = columns * rows

        if len(indices) != len(set(indices)):
            errors.append("Two or more sequences/anchors use the same frame index.")

        out_of_range = [index for index in indices if index < 0 or index >= capacity]
        if out_of_range:
            errors.append(f"Frame indices outside atlas capacity ({capacity}): {out_of_range}")

        used = set(indices)
        alpha = image.getchannel("A")
        empty_frames: list[str] = []
        edge_frames: list[str] = []

        for name, index in entries:
            if index < 0 or index >= capacity:
                continue
            x = (index % columns) * frame_width
            y = (index // columns) * frame_height
            cell_alpha = alpha.crop((x, y, x + frame_width, y + frame_height))
            bounds = cell_alpha.getbbox()

            if bounds is None:
                empty_frames.append(f"{name}[cell {index}]")
                continue

            left, top, right, bottom = bounds
            if left < 2 or top < 2 or right > frame_width - 2 or bottom > frame_height - 2:
                edge_frames.append(f"{name}[cell {index}]")

        if empty_frames:
            errors.append("Expected frames contain no visible pixels: " + ", ".join(empty_frames))

        if edge_frames:
            warnings.append(
                "Visible pixels touch the 2 px safety margin in: " + ", ".join(edge_frames)
            )

        empty_cells = sorted(set(range(capacity)) - used)
        occupied_reserved = []
        for index in empty_cells:
            x = (index % columns) * frame_width
            y = (index // columns) * frame_height
            if alpha.crop((x, y, x + frame_width, y + frame_height)).getbbox() is not None:
                occupied_reserved.append(index)

        if occupied_reserved:
            warnings.append(f"Reserved/unassigned cells contain artwork: {occupied_reserved}")

        print(f"Atlas: {atlas_path}")
        print(f"Image: {image.width}x{image.height}, original mode: {original_mode}")
        print(f"Grid: {columns} columns x {rows} rows, cells: {frame_width}x{frame_height}")
        print(f"Assigned frames: {len(used)} / {capacity}")
        print(f"Unassigned cells: {len(empty_cells)}")

        for warning in warnings:
            print("WARNING:", warning)

        if errors:
            for error in errors:
                print("ERROR:", error)
            return 1

        print("PASS: atlas dimensions, transparency, frame occupancy, and indices are valid.")
        return 0

    except (OSError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
