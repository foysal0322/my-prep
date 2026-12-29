#!/usr/bin/env python3
"""Package dist/ (excluding data/ and images/) into web-bundle.zip and ota-manifest.json."""

from __future__ import annotations

import argparse
import hashlib
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"


def main() -> None:
    parser = argparse.ArgumentParser(description="Build OTA web-bundle.zip and ota-manifest.json")
    parser.add_argument("--version", default="", help="Optional bundle version tag")
    parser.add_argument("--min-native-version", type=int, default=1, help="Minimum Android versionCode")
    parser.add_argument(
        "--download-url",
        default="https://github.com/foysal0322/my-prep/releases/download/latest-apk/web-bundle.zip",
        help="Public download URL for web-bundle.zip",
    )
    parser.add_argument("--out-zip", default="web-bundle.zip", help="Output zip path")
    parser.add_argument("--out-manifest", default="ota-manifest.json", help="Output manifest path")
    args = parser.parse_args()

    if not (DIST_DIR / "index.html").exists():
        raise SystemExit("dist/index.html not found. Run `npm run build` first.")

    out_zip = Path(args.out_zip)
    files = sorted(
        p
        for p in DIST_DIR.rglob("*")
        if p.is_file()
        and p.relative_to(DIST_DIR).parts[0] not in ("data", "images")
    )

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in files:
            arcname = file_path.relative_to(DIST_DIR).as_posix()
            zi = zipfile.ZipInfo(arcname, date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(zi, file_path.read_bytes())

    zip_bytes = out_zip.read_bytes()
    sha256 = hashlib.sha256(zip_bytes).hexdigest()
    bundle_version = args.version.strip() or sha256[:12]

    manifest = {
        "schemaVersion": 1,
        "bundleVersion": bundle_version,
        "minNativeVersion": args.min_native_version,
        "sha256": sha256,
        "size": len(zip_bytes),
        "downloadUrl": args.download_url,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }

    out_manifest = Path(args.out_manifest)
    out_manifest.write_text(json.dumps(manifest, separators=(",", ":")), encoding="utf-8")
    print(f"Created {out_zip} ({len(files)} files, {len(zip_bytes)} bytes, sha256={sha256[:12]})")
    print(f"Created {out_manifest} (bundleVersion={bundle_version})")


if __name__ == "__main__":
    main()
