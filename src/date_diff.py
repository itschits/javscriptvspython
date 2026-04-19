#!/usr/bin/env python3
"""
date_diff.py

A tiny command-line script the Node.js process can shell out to.
Reads a JSON payload from argv[1] (or stdin) with two ISO-8601 timestamps
and prints a JSON result with the difference in several units.

Usage:
    python3 date_diff.py '{"a": "2026-01-01T00:00:00Z", "b": "2026-01-02T12:00:00Z"}'
    echo '{"a": "...", "b": "..."}' | python3 date_diff.py
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone


def _parse(value: str) -> datetime:
    # Python's fromisoformat accepts "...+00:00" but not trailing "Z" until 3.11.
    # Normalize "Z" so the same code works on 3.10.
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def diff(a: str, b: str) -> dict:
    da = _parse(a)
    db = _parse(b)
    delta = db - da  # b - a, matches the JS contract
    total_seconds = delta.total_seconds()
    millis = int(total_seconds * 1000)
    return {
        "millis": millis,
        "seconds": int(total_seconds),
        "minutes": int(total_seconds // 60),
        "hours": int(total_seconds // 3600),
        "days": int(total_seconds // 86400),
        "sign": (1 if millis > 0 else (-1 if millis < 0 else 0)),
        "absMillis": abs(millis),
    }


def main() -> int:
    if len(sys.argv) > 1:
        raw = sys.argv[1]
    else:
        raw = sys.stdin.read()

    try:
        payload = json.loads(raw)
        result = diff(payload["a"], payload["b"])
    except Exception as exc:  # surface errors as JSON so Node can parse them
        json.dump({"error": str(exc)}, sys.stdout)
        return 1

    json.dump(result, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
