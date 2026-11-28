"""Build the static web app into dist/ (SDD section 12).

dist/ = web/ files + pyodide/ (vendored from node_modules, no CDN) +
engine.zip (the Python engine) + content.json (the content bundle) + build.json
(versions and a build id). sw.js gets the build id and the list of files to keep
offline. The result is a static folder for any web server or GitHub Pages.
Run `npm install` once before building. Nothing in dist/ calls the network.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sys
import zipfile
from pathlib import Path

import engine
from tools.content_io import load_bundle
from tools.validate_content import validate

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PYODIDE_SOURCE = ROOT / "node_modules" / "pyodide"
PYODIDE_FILES = ("pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip",
                 "pyodide-lock.json")
ZIP_DATE = (2020, 1, 1, 0, 0, 0)  # fixed timestamp so the build is reproducible


def _dist_files() -> list[str]:
    """Every file in dist/ except the service worker, as sorted relative URLs."""
    return sorted(path.relative_to(DIST).as_posix() for path in DIST.rglob("*")
                  if path.is_file() and path.name != "sw.js")


def _build_id() -> str:
    """Short hash of everything that will be cached; changes whenever any file changes."""
    digest = hashlib.sha256()
    for name in _dist_files():
        if name != "build.json":
            digest.update(name.encode("utf-8") + b"\0" + (DIST / name).read_bytes())
    return digest.hexdigest()[:12]


def _write_service_worker(build_id: str) -> None:
    """Fill the build id and the precache list into dist/sw.js."""
    path = DIST / "sw.js"
    text = path.read_text(encoding="utf-8")
    if "__BUILD_ID__" not in text or "__PRECACHE__" not in text:
        raise ValueError("web/sw.js lost its placeholders")
    text = text.replace("__BUILD_ID__", build_id)
    text = text.replace("__PRECACHE__", json.dumps(_dist_files()))
    path.write_text(text, encoding="utf-8")


def build() -> int:
    """Create dist/. Returns a process exit code."""
    bundle = load_bundle()
    problems = validate(bundle)
    if problems:
        print("refusing to build: content is invalid (run python -m tools.validate_content)")
        return 1
    if not PYODIDE_SOURCE.exists():
        print("node_modules/pyodide not found: run `npm install` first")
        return 1
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "web", DIST)
    (DIST / "pyodide").mkdir()
    for name in PYODIDE_FILES:
        shutil.copy(PYODIDE_SOURCE / name, DIST / "pyodide" / name)
    with zipfile.ZipFile(DIST / "engine.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted((ROOT / "engine").rglob("*.py")):
            info = zipfile.ZipInfo(str(path.relative_to(ROOT)), ZIP_DATE)
            archive.writestr(info, path.read_bytes(), zipfile.ZIP_DEFLATED)
    (DIST / "content.json").write_text(json.dumps(bundle, sort_keys=True), encoding="utf-8")
    build_id = _build_id()
    versions = {"engine_version": engine.__version__, "content_version": bundle["version"],
                "build_id": build_id}
    (DIST / "build.json").write_text(json.dumps(versions), encoding="utf-8")
    _write_service_worker(build_id)
    size = sum(path.stat().st_size for path in DIST.rglob("*") if path.is_file())
    print(f"built {DIST} ({size / 1e6:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(build())
