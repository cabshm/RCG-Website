#!/usr/bin/env python3
"""Build and atomically publish RCG's static GitHub applications on a VPS.

The only commands run from an app repository are Git's read operations. Nothing
from an app repository is executed on the server; only web assets are copied.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

SITE_ROOT = Path(__file__).resolve().parent.parent
WEB_EXTENSIONS = {
    ".html", ".htm", ".css", ".js", ".mjs", ".json", ".svg", ".png",
    ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2",
    ".ttf", ".txt", ".pdf", ".wasm", ".webmanifest", ".csv",
}
SKIP_DIRS = {".git", ".github", "node_modules", "__pycache__", "venv", ".venv"}
MAX_ASSET_BYTES = 90 * 1024 * 1024


def run_git(*args: str, timeout: int = 120) -> str:
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_CONFIG_NOSYSTEM="1")
    result = subprocess.run(["git", *args], check=True, capture_output=True,
                            text=True, timeout=timeout, env=env)
    return result.stdout.strip()


def valid_apps(manifest: Path) -> list[dict[str, str]]:
    value = json.loads(manifest.read_text(encoding="utf-8"))
    apps = value["apps"]
    if not isinstance(apps, list) or not apps:
        raise ValueError("App manifest must contain a nonempty apps list")
    slugs: set[str] = set()
    for app in apps:
        slug, repository, branch = app["slug"], app["repository"], app["branch"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or slug in slugs:
            raise ValueError(f"Invalid or duplicate slug: {slug}")
        if not re.fullmatch(r"cabshm/[A-Za-z0-9_.-]+", repository):
            raise ValueError(f"Repository not in the RCG GitHub account: {repository}")
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]*", branch) or ".." in branch:
            raise ValueError(f"Invalid branch: {branch}")
        subdir = PurePosixPath(app["source_subdir"])
        if subdir.is_absolute() or ".." in subdir.parts:
            raise ValueError(f"Invalid source_subdir: {subdir}")
        slugs.add(slug)
    return apps


def update_cache(app: dict[str, str], cache: Path, no_fetch: bool) -> str:
    target = cache / app["slug"]
    if no_fetch:
        if not (target / ".git").is_dir():
            raise RuntimeError(f"Missing cached repository for --no-fetch: {target}")
    elif (target / ".git").is_dir():
        run_git("-C", str(target), "fetch", "--quiet", "--depth", "1", "origin", app["branch"])
        run_git("-C", str(target), "reset", "--hard", "FETCH_HEAD")
    else:
        if target.exists():
            raise RuntimeError(f"Cache path exists but is not a Git checkout: {target}")
        url = "https://github.com/" + app["repository"] + ".git"
        run_git("clone", "--quiet", "--depth", "1", "--single-branch", "--branch",
                app["branch"], url, str(target))
    return run_git("-C", str(target), "rev-parse", "HEAD")


def copy_web_files(source: Path, destination: Path) -> None:
    if not source.is_dir() or source.is_symlink():
        raise ValueError(f"Invalid web source: {source}")
    destination.mkdir(parents=True, exist_ok=True)
    for directory, dirs, files in os.walk(source, followlinks=False):
        parent = Path(directory)
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS and not d.startswith(".")]
        for name in dirs:
            if (parent / name).is_symlink():
                raise ValueError(f"Refusing directory symlink: {parent / name}")
        for name in files:
            if name.startswith(".") or Path(name).suffix.lower() not in WEB_EXTENSIONS:
                continue
            item = parent / name
            if item.is_symlink() or not item.is_file():
                raise ValueError(f"Refusing non-file asset: {item}")
            if item.stat().st_size > MAX_ASSET_BYTES:
                raise ValueError(f"Oversized web asset: {item}")
            relative = item.relative_to(source)
            output = destination / relative
            output.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(item, output)
    if not (destination / "index.html").is_file():
        raise ValueError(f"No index.html found in {source}")


def atomic_json(path: Path, value: dict) -> None:
    temp = path.with_name(path.name + ".new")
    temp.write_text(json.dumps(value, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    temp.replace(path)


def publish(base: Path, manifest: Path, no_fetch: bool) -> None:
    if not base.is_absolute() or str(base.resolve()) in ("/", "/srv"):
        raise ValueError("--deploy-root must be an absolute, dedicated directory")
    base.mkdir(parents=True, exist_ok=True)
    cache, releases = base / "cache", base / "releases"
    cache.mkdir(exist_ok=True)
    releases.mkdir(exist_ok=True)
    apps = valid_apps(manifest)
    versions = {
        "website": run_git("-C", str(SITE_ROOT), "rev-parse", "HEAD"),
        "apps": {app["slug"]: update_cache(app, cache, no_fetch) for app in apps},
    }
    state_path = base / "deployed-versions.json"
    if state_path.is_file() and json.loads(state_path.read_text()) == versions:
        print("Already current: website and all application commits match.")
        return

    staging = Path(tempfile.mkdtemp(prefix=".rcg-stage-", dir=str(releases)))
    try:
        # mkdtemp creates a 0700 directory. Nginx runs as www-data and must
        # traverse the published release through the current symlink.
        staging.chmod(0o755)
        copy_web_files(SITE_ROOT / "site", staging)
        for app in apps:
            origin = cache / app["slug"] / app["source_subdir"]
            copy_web_files(origin, staging / "apps" / app["slug"])
        # Include a short source receipt outside the public web root.
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        final = releases / f"{stamp}-{versions['website'][:8]}"
        if final.exists():
            final = releases / f"{stamp}-{versions['website'][:8]}-{os.getpid()}"
        staging.replace(final)
        pending = base / "current.new"
        pending.unlink(missing_ok=True)
        pending.symlink_to(final)
        pending.replace(base / "current")
        atomic_json(state_path, versions)
        print(f"Published {final} with {len(apps) + 1} browser tools.")
    finally:
        if staging.exists():
            shutil.rmtree(staging)


def preview(directory: Path) -> None:
    if directory.exists():
        raise ValueError("--preview-dir must be a new directory")
    copy_web_files(SITE_ROOT / "site", directory)
    print(f"Preview prepared in {directory}; GitHub apps are added during server deployment.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--deploy-root", type=Path)
    group.add_argument("--preview-dir", type=Path)
    parser.add_argument("--manifest", type=Path, default=SITE_ROOT / "deploy" / "apps.json")
    parser.add_argument("--no-fetch", action="store_true", help="Use preloaded cache for offline verification")
    arguments = parser.parse_args()
    try:
        if arguments.deploy_root:
            publish(arguments.deploy_root, arguments.manifest, arguments.no_fetch)
        else:
            preview(arguments.preview_dir)
    except (ValueError, RuntimeError, OSError, subprocess.CalledProcessError,
            subprocess.TimeoutExpired) as error:
        print(f"RCG deployment stopped: {error}", file=sys.stderr)
        sys.exit(1)
