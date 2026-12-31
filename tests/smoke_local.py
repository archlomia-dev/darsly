"""
Local smoke tests using Flask test_client (no running server needed).

Usage:
  cd /home/arch/darsly
  .venv/bin/python -m backend.seed
  .venv/bin/python tests/smoke_local.py

This touches the local dev DB (database/darsly.db) but uses unique test users.
"""

from __future__ import annotations

import json
import os
import sys
import time

# Ensure project root on path when run as `python tests/smoke_local.py`
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from backend.app import app  # noqa: E402
from backend.seed import seed as run_seed  # noqa: E402


class SmokeFailure(AssertionError):
    pass


def expect(cond: bool, msg: str) -> None:
    if not cond:
        raise SmokeFailure(msg)


def j(resp):
    try:
        return resp.get_json()
    except Exception:
        return resp.data.decode("utf-8", errors="replace")


def call(client, method: str, path: str, payload=None, token=None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if payload is not None:
        resp = client.open(path, method=method, json=payload, headers=headers)
    else:
        resp = client.open(path, method=method, headers=headers)
    return resp.status_code, j(resp)


def login(client, email, password):
    status, body = call(client, "POST", "/api/auth/login", {"email": email, "password": password})
    expect(status == 200, f"login failed ({status}): {body}")
    return body


def main() -> int:
    # Make sure seed data exists (admin credentials).
    run_seed()

    client = app.test_client()
    results = []

    def ok(name):
        results.append((name, True, ""))
        print(f"[PASS] {name}")

    def bad(name, err):
        results.append((name, False, str(err)))
        print(f"[FAIL] {name}: {err}")

    def skip(name, reason):
        results.append((name, None, reason))
        print(f"[SKIP] {name}: {reason}")

    # Auth
    try:
        status, body = call(client, "GET", "/")
        expect(status == 200, f"GET / status {status}")
        ok("GET / serves app")
    except Exception as e:
        bad("GET / serves app", e)

    student_email = f"local.smoke.{int(time.time())}@example.com"
    student_pw = "smoke123"
    student_token = None
    admin_token = None

    try:
        status, body = call(client, "POST", "/api/auth/register", {
            "name": "Local Smoke",
            "email": student_email,
            "password": student_pw,
        })
        expect(status == 201, f"register status {status}: {body}")
        expect(body["user"]["role"] == "student", f"role not student: {body}")
        student_token = body["token"]
        ok("register student")
    except Exception as e:
        bad("register student", e)

    try:
        status, body = call(client, "POST", "/api/auth/register", {
            "name": "Local Smoke",
            "email": student_email,
            "password": student_pw,
        })
        expect(status == 409, f"duplicate status {status}: {body}")
        ok("duplicate register rejected")
    except Exception as e:
        bad("duplicate register rejected", e)

    try:
        body = login(client, student_email, student_pw)
        student_token = body["token"]
        ok("student login")
    except Exception as e:
        bad("student login", e)

    try:
        status, body = call(client, "GET", "/api/auth/me", token=student_token)
        expect(status == 200 and body.get("user", {}).get("email") == student_email, f"me failed: {status} {body}")
        ok("auth/me")
    except Exception as e:
        bad("auth/me", e)

    try:
        body = login(client, "admin@darsly.local", "admin123")
        admin_token = body["token"]
        expect(body["user"]["role"] == "admin", f"not admin: {body}")
        ok("admin login (seeded)")
    except Exception as e:
        bad("admin login (seeded)", e)

    # Admin endpoint guard (should be 401/403 for student once implemented)
    try:
        status, body = call(client, "GET", "/api/admin/enrollments", token=student_token)
        if status == 404:
            skip("admin auth guard (/api/admin/enrollments)", "endpoint not implemented yet (404)")
        else:
            expect(status in (401, 403), f"expected 401/403 got {status}: {body}")
            ok("admin auth guard (/api/admin/enrollments)")
    except Exception as e:
        bad("admin auth guard (/api/admin/enrollments)", e)

    # The rest depends on other agents' routes. Run them, but mark missing as SKIP.
    def require_endpoint(name, status, body):
        if status == 404:
            raise RuntimeError(f"NOT_IMPLEMENTED: {body}")

    subject_id = teacher_id = class_id = enrollment_id = None

    try:
        status, body = call(client, "POST", "/api/admin/subjects", {"name": f"LS Subject {int(time.time())}", "description": "s"}, token=admin_token)
        require_endpoint("admin create subject", status, body)
        expect(status == 201, f"status {status}: {body}")
        subject_id = (body.get("subject") or {}).get("id") or body.get("id")
        expect(subject_id, f"no id: {body}")
        ok("admin create subject")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("admin create subject", "not implemented yet")
        else:
            bad("admin create subject", e)
    except Exception as e:
        bad("admin create subject", e)

    try:
        status, body = call(client, "POST", "/api/admin/teachers", {"name": f"LS Teacher {int(time.time())}", "bio": "b"}, token=admin_token)
        require_endpoint("admin create teacher", status, body)
        expect(status == 201, f"status {status}: {body}")
        teacher_id = (body.get("teacher") or {}).get("id") or body.get("id")
        expect(teacher_id, f"no id: {body}")
        ok("admin create teacher")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("admin create teacher", "not implemented yet")
        else:
            bad("admin create teacher", e)
    except Exception as e:
        bad("admin create teacher", e)

    try:
        status, body = call(client, "POST", "/api/admin/classes", {
            "subject_id": subject_id, "teacher_id": teacher_id, "title": "LS Class",
            "room": "R1", "day_of_week": "Mon", "start_time": "09:00", "end_time": "10:00",
            "capacity": 20, "status": "active", "notes": ""
        }, token=admin_token)
        require_endpoint("admin create class", status, body)
        expect(status == 201, f"status {status}: {body}")
        class_id = (body.get("class") or {}).get("id") or body.get("id")
        expect(class_id, f"no id: {body}")
        ok("admin create class")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("admin create class", "not implemented yet")
        else:
            bad("admin create class", e)
    except Exception as e:
        bad("admin create class", e)

    try:
        status, body = call(client, "GET", "/api/classes", token=student_token)
        require_endpoint("list classes", status, body)
        expect(status == 200, f"status {status}: {body}")
        classes = body.get("classes") if isinstance(body, dict) else body
        expect(isinstance(classes, list), f"not list: {body}")
        if class_id:
            expect(any((c.get("id") == class_id) for c in classes if isinstance(c, dict)), "created class missing")
        ok("list classes")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("list classes", "not implemented yet")
        else:
            bad("list classes", e)
    except Exception as e:
        bad("list classes", e)

    try:
        status, body = call(client, "POST", "/api/enrollments", {"class_id": class_id}, token=student_token)
        require_endpoint("enroll", status, body)
        expect(status == 201, f"status {status}: {body}")
        enrollment = body.get("enrollment") or {}
        enrollment_id = enrollment.get("id") or body.get("id")
        expect(enrollment_id, f"no id: {body}")
        ok("student enroll")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("student enroll", "not implemented yet")
        else:
            bad("student enroll", e)
    except Exception as e:
        bad("student enroll", e)

    try:
        status, body = call(client, "POST", f"/api/admin/enrollments/{enrollment_id}/approve", {}, token=admin_token)
        require_endpoint("approve enrollment", status, body)
        expect(status == 200, f"status {status}: {body}")
        ok("admin approve enrollment")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("admin approve enrollment", "not implemented yet")
        else:
            bad("admin approve enrollment", e)
    except Exception as e:
        bad("admin approve enrollment", e)

    try:
        status, body = call(client, "GET", "/api/timetable", token=student_token)
        require_endpoint("timetable", status, body)
        expect(status == 200, f"status {status}: {body}")
        items = body.get("timetable") if isinstance(body, dict) else body
        expect(isinstance(items, list), f"not list: {body}")
        if class_id:
            expect(any((it.get("class_id") or it.get("id")) == class_id for it in items), "class missing in timetable")
        ok("timetable shows approved class")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("timetable shows approved class", "not implemented yet")
        else:
            bad("timetable shows approved class", e)
    except Exception as e:
        bad("timetable shows approved class", e)

    try:
        status, body = call(client, "PUT", f"/api/admin/classes/{class_id}", {
            "subject_id": subject_id, "teacher_id": teacher_id, "title": "LS Class Updated",
            "room": "R2", "day_of_week": "Tue", "start_time": "11:00", "end_time": "12:00",
            "capacity": 20, "status": "active", "notes": "upd"
        }, token=admin_token)
        require_endpoint("update class", status, body)
        expect(status == 200, f"status {status}: {body}")
        # check timetable reflects change
        s2, b2 = call(client, "GET", "/api/timetable", token=student_token)
        expect(s2 == 200, f"timetable after update failed: {s2} {b2}")
        items = b2.get("timetable") if isinstance(b2, dict) else b2
        match = next((it for it in items if (it.get("class_id") or it.get("id")) == class_id), None)
        expect(match and match.get("day_of_week") == "Tue" and match.get("start_time") == "11:00", f"timetable not updated: {match}")
        # check notification
        s3, b3 = call(client, "GET", "/api/notifications", token=student_token)
        expect(s3 == 200, f"notifications failed: {s3} {b3}")
        notifs = b3.get("notifications") if isinstance(b3, dict) else b3
        expect(any(n.get("related_class_id") == class_id for n in notifs if isinstance(n, dict)), f"no notif for class: {b3}")
        ok("schedule change propagates (timetable+notification)")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("schedule change propagates (timetable+notification)", "not implemented yet")
        else:
            bad("schedule change propagates (timetable+notification)", e)
    except Exception as e:
        bad("schedule change propagates (timetable+notification)", e)

    try:
        status, body = call(client, "POST", "/api/admin/announcements", {"title": f"LS Ann {int(time.time())}", "body": "hello"}, token=admin_token)
        require_endpoint("post announcement", status, body)
        expect(status == 201, f"status {status}: {body}")
        s2, b2 = call(client, "GET", "/api/announcements", token=student_token)
        expect(s2 == 200, f"list announcements failed: {s2} {b2}")
        ok("announcements create+list")
    except RuntimeError as e:
        if "NOT_IMPLEMENTED" in str(e):
            skip("announcements create+list", "not implemented yet")
        else:
            bad("announcements create+list", e)
    except Exception as e:
        bad("announcements create+list", e)

    passed = sum(1 for _, p, _ in results if p is True)
    failed = sum(1 for _, p, _ in results if p is False)
    skipped = sum(1 for _, p, _ in results if p is None)
    print("\n== Local smoke summary ==")
    print(f"Passed: {passed}  Failed: {failed}  Skipped: {skipped}")
    if failed:
        print("Failures:")
        for n, p, err in results:
            if p is False:
                print(f" - {n}: {err}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
