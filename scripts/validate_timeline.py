#!/usr/bin/env python3
"""Validate ChronoAtlas timeline data files, duplicate IDs, HTML references, and Grok integration."""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import build_nlm_and_standalone as builder


def main() -> int:
    errors: list[str] = []
    index_path = ROOT / "index.html"
    if not index_path.exists():
        print("[FAIL] index.html missing")
        return 1

    html = index_path.read_text(encoding="utf-8")
    refs = re.findall(r'(?:src|href)=["\'](\.?/?[^"\'#?]+)["\']', html)
    checked_refs = 0
    for ref in refs:
        if ref.startswith(("http://", "https://", "data:")):
            continue
        target = (ROOT / ref.lstrip("./")).resolve()
        checked_refs += 1
        if not target.exists():
            errors.append(f"Missing HTML asset reference: {ref}")

    data_files = [
        ROOT / "js" / "data" / "events-china.js",
        ROOT / "js" / "data" / "events-world.js",
        ROOT / "js" / "data" / "events-elective-darkhorse.js",
    ]
    seen_ids: set[str] = set()
    total_events = 0
    for df in data_files:
        try:
            events = builder.js_literal_to_python(df.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"Failed parsing {df.name}: {exc}")
            continue
        if not isinstance(events, list):
            errors.append(f"{df.name} did not parse to a list")
            continue
        for ev in events:
            eid = ev.get("id")
            if not eid:
                errors.append(f"Event missing id in {df.name}: {ev.get('title')}")
            elif eid in seen_ids:
                errors.append(f"Duplicate event id: {eid}")
            else:
                seen_ids.add(eid)
            if ev.get("year") is None or not ev.get("title"):
                errors.append(f"Event {eid} missing year or title")
            total_events += 1

    nlm_view = (ROOT / "js" / "views" / "nlm-hub-view.js").read_text(encoding="utf-8")
    if "https://api.x.ai/v1/chat/completions" not in nlm_view:
        errors.append("xAI Grok API integration missing in js/views/nlm-hub-view.js")

    if errors:
        for e in errors:
            print(f"[FAIL] {e}")
        return 1

    print(
        f"[OK] ChronoAtlas validated: {checked_refs} HTML asset refs, "
        f"{total_events} unique timeline events, Grok API integration present."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
