"""
Static smoke test for DARSLY (GitHub Pages compatible).

Run:
  python3 tests/smoke_static.py
"""

from __future__ import annotations

import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND = os.path.join(ROOT, "frontend")

REQUIRED = [
    "frontend/index.html",
    "frontend/styles.css",
    "frontend/app.js",
    "frontend/config.js",
    "frontend/manifest.json",
    "frontend/sw.js",
    "frontend/assets/icon.svg",
]

FORBIDDEN = [
    "trycloudflare.com",
    "DARSLY_API_BASE",
    "/api/auth",
    "/api/enrollments",
    "/api/notifications",
    "/api/timetable",
    "fetch('/api",
    'fetch("/api',
]

FAKE_NAMES = [
    "Amina Benali",
    "Yacine Haddad",
    "Sara Mansouri",
    "Demo Student",
    "smoke.student",
    "Ahmed Benali",
]


def readp(path: str) -> str:
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def main() -> int:
    failures = []
    passed = 0

    def ok(name: str) -> None:
        nonlocal passed
        passed += 1
        print(f"[PASS] {name}")

    def bad(name: str, msg: str) -> None:
        failures.append((name, msg))
        print(f"[FAIL] {name}: {msg}")

    for rel in REQUIRED:
        p = os.path.join(ROOT, rel)
        if os.path.isfile(p):
            ok(f"exists: {rel}")
        else:
            bad(f"exists: {rel}", "missing")

    html = readp(os.path.join(FRONTEND, "index.html"))
    for needle, label in [
        ("Teachers and working time", "public heading"),
        ('id="publicTeachersBody"', "public table body"),
        ('id="adminLoginForm"', "admin login form"),
        ('id="teacherForm"', "teacher form"),
        ('id="adminTeachersBody"', "admin table body"),
        ('./config.js', "config.js reference"),
        ('./app.js', "app.js reference"),
    ]:
        if needle in html:
            ok(f"index.html has {label}")
        else:
            bad(f"index.html has {label}", f"missing: {needle}")

    for needle in ["Create student account", "My timetable", "My enrollments", "Notifications", "/api/"]:
        if needle.lower() in html.lower():
            bad("index.html no old flow", f"found '{needle}'")
        else:
            ok(f"index.html no old flow: {needle}")

    cfg = readp(os.path.join(FRONTEND, "config.js"))
    if "trycloudflare" in cfg.lower() or "api_base" in cfg.lower():
        bad("config.js static", "contains tunnel/api base reference")
    else:
        ok("config.js static (no tunnel/api base)")
    if "adminPassword" in cfg and "storageKey" in cfg:
        ok("config.js has adminPassword/storageKey")
    else:
        bad("config.js keys", "missing adminPassword or storageKey")

    for name in ["index.html", "app.js", "config.js", "sw.js"]:
        p = os.path.join(FRONTEND, name)
        if not os.path.isfile(p):
            continue
        content = readp(p)
        found = [n for n in FORBIDDEN if n in content]
        if found:
            bad(f"{name} no tunnel/API references", f"contains {found}")
        else:
            ok(f"{name} has no tunnel/API references")
        bads = [n for n in FAKE_NAMES if n.lower() in content.lower()]
        if bads:
            bad(f"{name} no fake names", f"found {bads}")
        else:
            ok(f"{name} no fake names")

    p = os.path.join(FRONTEND, "app.js")
    r = subprocess.run(["node", "--check", p], capture_output=True, text=True)
    if r.returncode == 0:
        ok("node --check app.js")
    else:
        bad("node --check app.js", (r.stderr or r.stdout).strip())

    print("\n== Static smoke summary ==")
    print(f"Passed: {passed}  Failed: {len(failures)}")
    if failures:
        for n, m in failures:
            print(f" - {n}: {m}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
