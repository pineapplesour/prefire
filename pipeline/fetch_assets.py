"""Download map metadata, agent metadata and minimap images from valorant-api.com.

Writes research/valapi/{maps.json, agents.json, <map>.png} (read by aggregate.py)
and copies the minimaps to web/public/maps/ (served by the web app). Stdlib only.
"""
import json
import os
import shutil
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VALAPI = Path(os.environ.get("VALAPI_DIR", ROOT.parent / "research" / "valapi"))
PUBLIC = ROOT / "web" / "public" / "maps"
UA = {"User-Agent": "prefire-pipeline/1.0"}


def get(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def main() -> None:
    VALAPI.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    for name in ("maps", "agents"):
        (VALAPI / f"{name}.json").write_bytes(get(f"https://valorant-api.com/v1/{name}"))
    for m in json.loads((VALAPI / "maps.json").read_text())["data"]:
        if not m.get("displayIcon") or not m.get("xMultiplier"):
            continue
        out = VALAPI / f"{m['displayName'].lower()}.png"
        if not out.exists():
            out.write_bytes(get(m["displayIcon"]))
        shutil.copyfile(out, PUBLIC / out.name)
        print("map", m["displayName"])


if __name__ == "__main__":
    main()
