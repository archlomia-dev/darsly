"""
DARSLY API smoke tests (stdlib only).

Usage:
  cd /home/arch/darsly
  .venv/bin/python -m backend.seed   # ensures admin exists
  .venv/bin/python tests/smoke_api.py

Env:
  DARSLY_BASE_URL  (default: http://127.0.0.1:5000)

Notes:
- Uses only Python stdlib (urllib) so no extra deps are required.
- Creates a unique test student each run.
- Expects admin credentials from seed: admin@darsly.local / admin123.
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional, Tuple

BASE = os.environ.get("DARSLY_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
ADMIN_EMAIL = os.environ.get("DARSLY_ADMIN_EMAIL", "admin@darsly.local")
ADMIN_PASSWORD = os.environ.get("DARSLY_ADMIN_PASSWORD", "admin123")


class SmokeFailure(AssertionError):
    pass


def http(method: str, path: str, payload: Optional[dict] = None, token: Optional[str] = None) -> Tuple[int, Any, str]:
    url = BASE + path
    data = None
    headers = {"Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            ct = resp.headers.get("Content-Type", "")
            if "application/json" in ct:
                try:
                    return resp.status, json.loads(raw), raw
                except Exception:
                    return resp.status, raw, raw
            # try json anyway
            try:
                return resp.status, json.loads(raw), raw
            except Exception:
                return resp.status, raw, raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = raw
        return e.code, parsed, raw
    except Exception as e:
        raise SmokeFailure(f"Request failed {method} {path}: {e}") from e


def expect(cond: bool, msg: str) -> None:
    if not cond:
        raise SmokeFailure(msg)


def expect_status(status: int, expected: int, method: str, path: str, body: Any) -> None:
    expect(status == expected, f"{method} {path} expected {expected} got {status}: {body}")


def login(email: str, password: str) -> Dict[str, Any]:
    status, body, _ = http("POST", "/api/auth/login", {"email": email, "password": password})
    expect_status(status, 200, "POST", "/api/auth/login", body)
    expect(isinstance(body, dict) and "token" in body and "user" in body, f"login response missing token/user: {body}")
    return body


def main() -> int:
    results = []
    created = {"class_id": None, "subject_id": None, "teacher_id": None, "enrollment_id": None}

    def ok(name: str):
        results.append((name, True, ""))
        print(f"[PASS] {name}")

    def bad(name: str, err: Exception):
        results.append((name, False, str(err)))
        print(f"[FAIL] {name}: {err}")

    # 0) server reachable
    name = "server reachable (GET /)"
    try:
        status, body, _ = http("GET", "/")
        expect(status in (200, 404), f"unexpected status {status}: {body}")
        ok(name)
    except Exception as e:
        bad(name, e)
        print("\nServer not reachable. Start it with: cd /home/arch/darsly && ./run.sh")
        return 1

    # 1) register student
    student_email = f"smoke.student.{int(time.time())}@example.com"
    student_password = "smoke123"
    student_name = "Smoke Student"
    student_token = None
    student_id = None
    name = "student register"
    try:
        status, body, _ = http("POST", "/api/auth/register", {
            "name": student_name,
            "email": student_email,
            "password": student_password,
        })
        expect_status(status, 201, "POST", "/api/auth/register", body)
        expect(body.get("user", {}).get("role") == "student", f"expected student role: {body}")
        expect("token" in body, f"missing token: {body}")
        student_token = body["token"]
        student_id = body["user"]["id"]
        ok(name)
    except Exception as e:
        bad(name, e)

    # 2) duplicate register rejected
    name = "duplicate register rejected"
    try:
        status, body, _ = http("POST", "/api/auth/register", {
            "name": student_name,
            "email": student_email,
            "password": student_password,
        })
        expect_status(status, 409, "POST", "/api/auth/register(dup)", body)
        ok(name)
    except Exception as e:
        bad(name, e)

    # 3) login student
    name = "student login"
    try:
        body = login(student_email, student_password)
        student_token = body["token"]
        student_id = body["user"]["id"]
        ok(name)
    except Exception as e:
        bad(name, e)

    # 4) /me
    name = "auth/me with token"
    try:
        status, body, _ = http("GET", "/api/auth/me", token=student_token)
        expect_status(status, 200, "GET", "/api/auth/me", body)
        expect(body.get("user", {}).get("email") == student_email, f"me mismatch: {body}")
        ok(name)
    except Exception as e:
        bad(name, e)

    # 5) admin login (seeded)
    admin_token = None
    name = "admin login (seeded)"
    try:
        body = login(ADMIN_EMAIL, ADMIN_PASSWORD)
        expect(body.get("user", {}).get("role") == "admin", f"expected admin role: {body}")
        admin_token = body["token"]
        ok(name)
    except Exception as e:
        bad(name, e)
        print("       Hint: run `.venv/bin/python -m backend.seed`")

    # 6) student cannot access admin endpoint
    name = "student blocked from admin endpoint"
    try:
        # Use a representative admin endpoint; if it doesn't exist yet we treat as FAIL with clear message.
        status, body, _ = http("GET", "/api/admin/enrollments", token=student_token)
        expect(status in (401, 403), f"expected 401/403, got {status}: {body}")
        ok(name)
    except Exception as e:
        bad(name, e)

    # 7) admin creates subject
    subject_id = None
    name = "admin create subject"
    try:
        status, body, _ = http("POST", "/api/admin/subjects", {
            "name": f"Smoke Subject {int(time.time())}",
            "description": "Smoke test subject",
        }, token=admin_token)
        expect_status(status, 201, "POST", "/api/admin/subjects", body)
        subject_id = body.get("subject", {}).get("id") or body.get("id")
        expect(subject_id, f"missing subject id: {body}")
        created["subject_id"] = subject_id
        ok(name)
    except Exception as e:
        bad(name, e)

    # 8) admin creates teacher
    teacher_id = None
    name = "admin create teacher"
    try:
        status, body, _ = http("POST", "/api/admin/teachers", {
            "name": f"Smoke Teacher {int(time.time())}",
            "bio": "Smoke bio",
        }, token=admin_token)
        expect_status(status, 201, "POST", "/api/admin/teachers", body)
        teacher_id = body.get("teacher", {}).get("id") or body.get("id")
        expect(teacher_id, f"missing teacher id: {body}")
        created["teacher_id"] = teacher_id
        ok(name)
    except Exception as e:
        bad(name, e)

    # 9) admin creates class
    class_id = None
    name = "admin create class"
    try:
        payload = {
            "subject_id": subject_id,
            "teacher_id": teacher_id,
            "title": "Smoke Class",
            "room": "Room S1",
            "day_of_week": "Mon",
            "start_time": "10:00",
            "end_time": "11:00",
            "capacity": 20,
            "status": "active",
            "notes": "smoke",
        }
        status, body, _ = http("POST", "/api/admin/classes", payload, token=admin_token)
        expect_status(status, 201, "POST", "/api/admin/classes", body)
        class_id = body.get("class", {}).get("id") or body.get("id")
        expect(class_id, f"missing class id: {body}")
        created["class_id"] = class_id
        ok(name)
    except Exception as e:
        bad(name, e)

    # 10) public/student list classes includes created class
    name = "list classes includes created class"
    try:
        status, body, _ = http("GET", "/api/classes", token=student_token)
        expect_status(status, 200, "GET", "/api/classes", body)
        classes = body.get("classes") if isinstance(body, dict) else body
        expect(isinstance(classes, list), f"classes not a list: {body}")
        ids = {c.get("id") for c in classes if isinstance(c, dict)}
        expect(class_id in ids, f"class {class_id} not found in /api/classes")
        ok(name)
    except Exception as e:
        bad(name, e)

    # 11) student enrolls
    enrollment_id = None
    name = "student enrolls in class"
    try:
        status, body, _ = http("POST", "/api/enrollments", {"class_id": class_id}, token=student_token)
        expect_status(status, 201, "POST", "/api/enrollments", body)
        enrollment = body.get("enrollment") if isinstance(body, dict) else None
        enrollment_id = (enrollment or {}).get("id") or body.get("id")
        expect(enrollment_id, f"missing enrollment id: {body}")
        expect((enrollment or {}).get("status") == "pending", f"expected pending: {body}")
        created["enrollment_id"] = enrollment_id
        ok(name)
    except Exception as e:
        bad(name, e)

    # 12) duplicate enrollment handled cleanly
    name = "duplicate enrollment handled cleanly"
    try:
        status, body, _ = http("POST", "/api/enrollments", {"class_id": class_id}, token=student_token)
        expect(status in (200, 409), f"expected 200/409, got {status}: {body}")
        ok(name)
    except Exception as e:
        bad(name, e)

    # 13) admin sees enrollment and approves
    name = "admin approves enrollment"
    try:
        status, body, _ = http("GET", "/api/admin/enrollments", token=admin_token)
        expect_status(status, 200, "GET", "/api/admin/enrollments", body)
        enrollments = body.get("enrollments") if isinstance(body, dict) else body
        expect(isinstance(enrollments, list), f"enrollments not list: {body}")
        status2, body2, _ = http("POST", f"/api/admin/enrollments/{enrollment_id}/approve", {}, token=admin_token)
        expect_status(status2, 200, "POST", f"/api/admin/enrollments/{enrollment_id}/approve", body2)
        ok(name)
    except Exception as e:
        bad(name, e)

    # 14) student timetable shows approved class
    name = "student timetable shows approved class"
    try:
        status, body, _ = http("GET", "/api/timetable", token=student_token)
        expect_status(status, 200, "GET", "/api/timetable", body)
        items = body.get("timetable") if isinstance(body, dict) else body
        expect(isinstance(items, list), f"timetable not list: {body}")
        ids = {it.get("class_id") or it.get("id") for it in items if isinstance(it, dict)}
        expect(class_id in ids, f"class {class_id} not found in timetable: {body}")
        ok(name)
    except Exception as e:
        bad(name, e)

    # 15) admin updates class schedule -> notification + timetable reflects
    name = "schedule change creates notification and updates timetable"
    try:
        status, body, _ = http("PUT", f"/api/admin/classes/{class_id}", {
            "subject_id": subject_id,
            "teacher_id": teacher_id,
            "title": "Smoke Class (updated)",
            "room": "Room S2",
            "day_of_week": "Tue",
            "start_time": "11:00",
            "end_time": "12:00",
            "capacity": 20,
            "status": "active",
            "notes": "updated by smoke",
        }, token=admin_token)
        expect_status(status, 200, "PUT", f"/api/admin/classes/{class_id}", body)

        # timetable reflects new time
        status2, body2, _ = http("GET", "/api/timetable", token=student_token)
        expect_status(status2, 200, "GET", "/api/timetable", body2)
        items = body2.get("timetable") if isinstance(body2, dict) else body2
        match = None
        for it in items if isinstance(items, list) else []:
            if (it.get("class_id") or it.get("id")) == class_id:
                match = it
                break
        expect(match is not None, f"updated class not found in timetable: {body2}")
        expect(match.get("day_of_week") == "Tue", f"timetable day not updated: {match}")
        expect(match.get("start_time") == "11:00", f"timetable start not updated: {match}")
        expect(match.get("room") == "Room S2", f"timetable room not updated: {match}")

        # notification exists
        status3, body3, _ = http("GET", "/api/notifications", token=student_token)
        expect_status(status3, 200, "GET", "/api/notifications", body3)
        notifs = body3.get("notifications") if isinstance(body3, dict) else body3
        expect(isinstance(notifs, list), f"notifications not list: {body3}")
        found = False
        for n in notifs:
            if not isinstance(n, dict):
                continue
            if n.get("related_class_id") == class_id and n.get("type") in ("schedule_change", "class_cancelled", "class_updated"):
                found = True
                break
        expect(found, f"no schedule-change notification for class {class_id}: {body3}")
        ok(name)
    except Exception as e:
        bad(name, e)

    # 16) announcements
    name = "admin posts announcement and student sees it"
    try:
        title = f"Smoke Announcement {int(time.time())}"
        status, body, _ = http("POST", "/api/admin/announcements", {
            "title": title,
            "body": "Smoke announcement body",
        }, token=admin_token)
        expect_status(status, 201, "POST", "/api/admin/announcements", body)

        status2, body2, _ = http("GET", "/api/announcements", token=student_token)
        expect_status(status2, 200, "GET", "/api/announcements", body2)
        anns = body2.get("announcements") if isinstance(body2, dict) else body2
        expect(isinstance(anns, list), f"announcements not list: {body2}")
        titles = {a.get("title") for a in anns if isinstance(a, dict)}
        expect(title in titles, f"announcement not found in list: {title}")
        ok(name)
    except Exception as e:
        bad(name, e)

    passed = sum(1 for _, p, _ in results if p)
    total = len(results)
    print("\n== Smoke summary ==")
    print(f"Passed: {passed}/{total}")
    if passed != total:
        print("Failures:")
        for n, p, err in results:
            if not p:
                print(f" - {n}: {err}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
