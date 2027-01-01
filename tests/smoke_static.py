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
DOCS_SITE = os.path.join(ROOT, "docs_site")

REQUIRED = [
    "frontend/index.html",
    "frontend/styles.css",
    "frontend/app.js",
    "frontend/student.css",
    "frontend/student.js",
    "frontend/config.js",
    "frontend/manifest.json",
    "frontend/sw.js",
    "frontend/assets/icon.svg",
    "docs_site/index.html",
    "docs_site/styles.css",
    "docs_site/app.js",
    "docs_site/student.css",
    "docs_site/student.js",
    "docs_site/config.js",
    "docs_site/manifest.json",
    "docs_site/sw.js",
    "docs_site/assets/icon.svg",
]

# Tunnel leftovers are forbidden. API paths are now allowed because the project
# moved to a Flask+SQLite backend for student accounts/profiles/selection.
FORBIDDEN = [
    "trycloudflare.com",
    "DARSLY_API_BASE",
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
    for needles, label in [
        (["Teacher weekly schedule", "Classes Schedule", "Classes & teacher schedule", "All classes"], "public heading"),
        (['id="publicTeachersBody"', 'id="publicClassesBody"'], "public table body"),
        (['id="adminLoginForm"'], "admin login form"),
        (['id="teacherForm"', 'id="classForm"', 'id="scheduleForm"'], "teacher/class form"),
        (['id="adminTeachersBody"', 'id="adminClassesBody"', 'id="adminClassesList"'], "admin table/list body"),
        (['./config.js'], "config.js reference"),
        (['./app.js'], "app.js reference"),
        (["Sunday"], "day column Sunday"),
        (["Monday"], "day column Monday"),
        (['type="time"'], "time input"),
        (["Day off", "Add class", "Class name", "Classes / Times"], "day/class control"),
    ]:
        if any(n in html for n in needles):
            ok(f"index.html has {label}")
        else:
            bad(f"index.html has {label}", f"missing one of: {needles}")

    # New requirements: student login/profile/selection/timetable are required.
    for needles, label in [
        (["Student sign in"], "student login view"),
        (["Create student account"], "student register view"),
        (["My personal timetable", "My timetable", "personal timetable"], "student personal timetable"),
        (["Choose your teachers", "Choose your classes", "Choose classes"], "student teacher selection"),
        (["My profile"], "student profile"),
        (["student qr number", "qr number"], "student QR number field"),
        (["qr_image", "qr image", "qr code"], "student QR image upload"),
        (["profile picture"], "student profile picture upload"),
        (['id="studentLoginForm"'], "student login form"),
        (['id="studentProfileForm"'], "student profile form"),
        (['id="studentTeacherList"', 'id="studentClassList"', 'id="studentClassesList"', 'id="studentSelectionBody"', 'id="studentClassSelect"', 'id="studentChoose"'], "student teacher/class selection list"),
        (['id="studentTimetableBody"'], "student timetable body"),
        (['./student.js'], "student.js reference"),
        (['./student.css'], "student.css reference"),
    ]:
        if any(n.lower() in html.lower() for n in needles):
            ok(f"index.html has {label}")
        else:
            bad(f"index.html has {label}", f"missing one of: {needles}")

    for needle in ["My enrollments", "Notifications"]:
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

    for base_name, base in [("frontend", FRONTEND), ("docs_site", DOCS_SITE)]:
        for name in ["index.html", "app.js", "student.js", "config.js", "sw.js"]:
            p = os.path.join(base, name)
            if not os.path.isfile(p):
                continue
            content = readp(p)
            found = [n for n in FORBIDDEN if n in content]
            if found:
                bad(f"{base_name}/{name} no tunnel leftovers", f"contains {found}")
            else:
                ok(f"{base_name}/{name} no tunnel leftovers")
            bads = [n for n in FAKE_NAMES if n.lower() in content.lower()]
            if bads:
                bad(f"{base_name}/{name} no fake names", f"found {bads}")
            else:
                ok(f"{base_name}/{name} no fake names")

    for base_name, base in [("frontend", FRONTEND), ("docs_site", DOCS_SITE)]:
        for js in ["app.js", "student.js"]:
            p = os.path.join(base, js)
            if not os.path.isfile(p):
                bad(f"node --check {base_name}/{js}", "missing")
                continue
            r = subprocess.run(["node", "--check", p], capture_output=True, text=True)
            if r.returncode == 0:
                ok(f"node --check {base_name}/{js}")
            else:
                bad(f"node --check {base_name}/{js}", (r.stderr or r.stdout).strip())

    # docs_site must stay in sync with frontend (deploy copy)
    for name in ["index.html","styles.css","app.js","student.css","student.js","config.js","manifest.json","sw.js"]:
        a = os.path.join(FRONTEND, name)
        b = os.path.join(DOCS_SITE, name)
        if not (os.path.isfile(a) and os.path.isfile(b)):
            bad(f"sync {name}", "missing")
            continue
        if readp(a) == readp(b):
            ok(f"docs_site synced: {name}")
        else:
            bad(f"docs_site synced: {name}", "frontend/docs_site differ")

    if os.path.exists(os.path.join(DOCS_SITE, "store.js")):
        bad("docs_site no orphan store.js", "store.js exists (unused)")
    else:
        ok("docs_site no orphan store.js")

    print("\n== Static smoke summary ==")
    print(f"Passed: {passed}  Failed: {len(failures)}")
    if failures:
        for n, m in failures:
            print(f" - {n}: {m}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
