#!/usr/bin/env python3
"""Generate or verify public/data/sync-manifest.json for offline-first content syncing.

Scans:
  - public/data/*.json (excluding sync-manifest.json)
  - public/data/prep/*.json
  - public/data/map/*.json
  - public/images/**

Usage:
  python scripts/generate_sync_manifest.py
  python scripts/generate_sync_manifest.py --check
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCHEMA_VERSION = 1
IMAGE_EXTENSIONS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".svg",
    ".avif",
    ".bmp",
}


def sha256_file(path: Path) -> tuple[str, int]:
    h = hashlib.sha256()
    size = 0
    with path.open("rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
            size += len(chunk)
    return h.hexdigest(), size


def collect_target_files(public_dir: Path) -> list[tuple[str, Path, str]]:
    """Return sorted list of (rel_posix_path, abs_path, file_type)."""
    entries: list[tuple[str, Path, str]] = []

    data_dir = public_dir / "data"
    if data_dir.is_dir():
        for p in sorted(data_dir.iterdir()):
            if p.is_file() and p.suffix.lower() == ".json" and p.name != "sync-manifest.json":
                rel = p.relative_to(public_dir).as_posix()
                entries.append((rel, p, "json"))

    prep_dir = data_dir / "prep"
    if prep_dir.is_dir():
        for p in sorted(prep_dir.iterdir()):
            if p.is_file() and p.suffix.lower() == ".json":
                rel = p.relative_to(public_dir).as_posix()
                entries.append((rel, p, "json"))

    map_dir = data_dir / "map"
    if map_dir.is_dir():
        for p in sorted(map_dir.iterdir()):
            if p.is_file() and p.suffix.lower() == ".json":
                rel = p.relative_to(public_dir).as_posix()
                entries.append((rel, p, "json"))

    images_dir = public_dir / "images"
    if images_dir.is_dir():
        for p in sorted(images_dir.rglob("*")):
            if p.is_file() and (
                p.suffix.lower() in IMAGE_EXTENSIONS or not p.name.startswith(".")
            ):
                if p.name.startswith("."):
                    continue
                rel = p.relative_to(public_dir).as_posix()
                entries.append((rel, p, "image"))

    entries.sort(key=lambda item: item[0])
    return entries


def build_manifest(public_dir: Path, generated_at: str | None = None) -> dict[str, Any]:
    targets = collect_target_files(public_dir)
    files_map: dict[str, dict[str, Any]] = {}
    version_hasher = hashlib.sha256()

    for rel_path, abs_path, file_type in targets:
        digest, size = sha256_file(abs_path)
        files_map[rel_path] = {
            "sha256": digest,
            "size": size,
            "type": file_type,
        }
        version_hasher.update(f"{rel_path}:{digest}:{size}:{file_type}\n".encode("utf-8"))

    content_version = version_hasher.hexdigest()
    ts = generated_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    return {
        "schemaVersion": SCHEMA_VERSION,
        "contentVersion": content_version,
        "generatedAt": ts,
        "files": files_map,
    }


def load_existing_manifest(manifest_path: Path) -> dict[str, Any] | None:
    if not manifest_path.is_file():
        return None
    try:
        raw = manifest_path.read_text(encoding="utf-8")
        data = json.loads(raw)
        if not isinstance(data, dict):
            return None
        return data
    except Exception:
        return None


def manifests_match(existing: dict[str, Any], expected: dict[str, Any]) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    if existing.get("schemaVersion") != expected.get("schemaVersion"):
        reasons.append(
            f"schemaVersion mismatch: existing={existing.get('schemaVersion')} expected={expected.get('schemaVersion')}"
        )
    if existing.get("contentVersion") != expected.get("contentVersion"):
        reasons.append(
            f"contentVersion mismatch: existing={existing.get('contentVersion')} expected={expected.get('contentVersion')}"
        )
    if not isinstance(existing.get("generatedAt"), str) or not existing.get("generatedAt"):
        reasons.append("generatedAt is missing or invalid")

    existing_files = existing.get("files")
    expected_files = expected.get("files")
    if not isinstance(existing_files, dict):
        reasons.append("files map is missing or not an object")
        return False, reasons

    existing_keys = set(existing_files.keys())
    expected_keys = set(expected_files.keys())

    missing_keys = sorted(expected_keys - existing_keys)
    extra_keys = sorted(existing_keys - expected_keys)
    if missing_keys:
        reasons.append(f"missing {len(missing_keys)} file(s): {', '.join(missing_keys[:5])}")
    if extra_keys:
        reasons.append(f"extra {len(extra_keys)} file(s): {', '.join(extra_keys[:5])}")

    changed = []
    for key in sorted(existing_keys & expected_keys):
        if existing_files[key] != expected_files[key]:
            changed.append(key)
    if changed:
        reasons.append(f"changed {len(changed)} file(s): {', '.join(changed[:5])}")

    return len(reasons) == 0, reasons


def main(argv: list[str] | None = None) -> int:
    repo_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(
        description="Generate or verify public/data/sync-manifest.json"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify sync-manifest.json exists and matches current files (exits non-zero if out of date).",
    )
    parser.add_argument(
        "--public-dir",
        type=Path,
        default=repo_root / "public",
        help="Path to public directory (default: <repo>/public)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Path to output manifest file (default: <public-dir>/data/sync-manifest.json)",
    )
    args = parser.parse_args(argv)

    public_dir: Path = args.public_dir.resolve()
    manifest_path: Path = (
        args.output.resolve() if args.output else public_dir / "data" / "sync-manifest.json"
    )

    if not public_dir.is_dir():
        print(f"ERROR: public directory not found: {public_dir}", file=sys.stderr)
        return 1

    expected = build_manifest(public_dir)
    existing = load_existing_manifest(manifest_path)

    if args.check:
        if existing is None:
            print(
                f"ERROR: sync manifest missing or unreadable: {manifest_path}",
                file=sys.stderr,
            )
            return 1
        ok, reasons = manifests_match(existing, expected)
        if not ok:
            print("ERROR: sync-manifest.json is out of date:", file=sys.stderr)
            for reason in reasons:
                print(f"  - {reason}", file=sys.stderr)
            return 1
        json_count = sum(1 for v in expected["files"].values() if v["type"] == "json")
        img_count = sum(1 for v in expected["files"].values() if v["type"] == "image")
        print(
            f"OK: sync-manifest.json is up to date "
            f"({json_count} JSON files, {img_count} images, contentVersion={expected['contentVersion'][:12]})."
        )
        return 0

    # Preserve generatedAt if content is identical to avoid noisy diffs
    if existing is not None:
        ok, _ = manifests_match(existing, expected)
        if ok and isinstance(existing.get("generatedAt"), str):
            expected["generatedAt"] = existing["generatedAt"]

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(expected, ensure_ascii=False, separators=(",", ":"))
    manifest_path.write_text(serialized, encoding="utf-8")

    json_count = sum(1 for v in expected["files"].values() if v["type"] == "json")
    img_count = sum(1 for v in expected["files"].values() if v["type"] == "image")
    print(
        f"Generated {manifest_path} "
        f"({json_count} JSON files, {img_count} images, {len(serialized.encode('utf-8'))} bytes, "
        f"contentVersion={expected['contentVersion'][:12]})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
