import re

from flask import Blueprint, jsonify, request

from ..auth import admin_required
from ..db import get_db, row_to_dict, utc_now

admin_bp = Blueprint("admin", __name__)

ALLOWED_DAYS = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"}
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def _bad_request(message: str):
    return jsonify({"error": message}), 400


def _not_found(message: str = "Not found"):
    return jsonify({"error": message}), 404


def _parse_time(value, field_name: str):
    if not isinstance(value, str) or not TIME_RE.match(value.strip()):
        return None, f"{field_name} must be in HH:MM 24h format"
    return value.strip(), None


def _time_to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def _get_subject(conn, subject_id: int):
    return conn.execute(
        "SELECT id, name, description, created_at FROM subjects WHERE id = ?",
        (subject_id,),
    ).fetchone()


def _get_teacher(conn, teacher_id: int):
    return conn.execute(
        "SELECT id, name, bio, created_at FROM teachers WHERE id = ?",
        (teacher_id,),
    ).fetchone()


def _get_class(conn, class_id: int):
    return conn.execute(
        """
        SELECT
            c.id, c.subject_id, s.name AS subject_name,
            c.teacher_id, t.name AS teacher_name,
            c.title, c.room, c.day_of_week, c.start_time, c.end_time,
            c.capacity, c.status, c.notes, c.created_at, c.updated_at
        FROM classes c
        JOIN subjects s ON s.id = c.subject_id
        JOIN teachers t ON t.id = c.teacher_id
        WHERE c.id = ?
        """,
        (class_id,),
    ).fetchone()


def _affected_student_ids(conn, class_id: int):
    rows = conn.execute(
        """
        SELECT DISTINCT student_id
        FROM enrollments
        WHERE class_id = ? AND status IN ('pending', 'approved')
        """,
        (class_id,),
    ).fetchall()
    return [r["student_id"] for r in rows]


def _notify_students(conn, class_row, notif_type: str, message: str):
    """Create notifications for students affected by a class change/cancel."""
    student_ids = _affected_student_ids(conn, class_row["id"])
    if not student_ids:
        return 0
    now = utc_now()
    conn.executemany(
        """
        INSERT INTO notifications (user_id, type, message, related_class_id, is_read, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
        """,
        [(sid, notif_type, message, class_row["id"], now) for sid in student_ids],
    )
    return len(student_ids)


def _class_change_message(before: dict, after: dict) -> str:
    changes = []
    labels = [
        ("title", "title"),
        ("subject_name", "subject"),
        ("teacher_name", "teacher"),
        ("room", "room"),
        ("day_of_week", "day"),
        ("start_time", "start time"),
        ("end_time", "end time"),
        ("status", "status"),
    ]
    for key, label in labels:
        b = before.get(key)
        a = after.get(key)
        if b != a:
            changes.append(f"{label}: {b} -> {a}")
    base = f"Schedule update for '{after.get('title') or before.get('title')}'"
    if changes:
        return base + " (" + "; ".join(changes) + ")"
    return base + "."


# -----------------------
# Subjects
# -----------------------

@admin_bp.post("/subjects")
@admin_required
def create_subject():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")

    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()
    if not name:
        return _bad_request("Name is required")
    if len(name) > 120:
        return _bad_request("Name is too long")
    if len(description) > 1000:
        return _bad_request("Description is too long")

    conn = get_db()
    try:
        exists = conn.execute("SELECT id FROM subjects WHERE name = ?", (name,)).fetchone()
        if exists:
            return jsonify({"error": "Subject name already exists"}), 409
        now = utc_now()
        cur = conn.execute(
            "INSERT INTO subjects (name, description, created_at) VALUES (?, ?, ?)",
            (name, description, now),
        )
        conn.commit()
        row = _get_subject(conn, cur.lastrowid)
    finally:
        conn.close()
    return jsonify({"subject": row_to_dict(row)}), 201


@admin_bp.put("/subjects/<int:subject_id>")
@admin_required
def update_subject(subject_id: int):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")

    conn = get_db()
    try:
        existing = _get_subject(conn, subject_id)
        if not existing:
            return _not_found("Subject not found")

        name = existing["name"] if "name" not in data else (data.get("name") or "").strip()
        description = (
            existing["description"]
            if "description" not in data
            else (data.get("description") or "").strip()
        )

        if not name:
            return _bad_request("Name is required")
        if len(name) > 120:
            return _bad_request("Name is too long")
        if len(description) > 1000:
            return _bad_request("Description is too long")

        dup = conn.execute(
            "SELECT id FROM subjects WHERE name = ? AND id != ?",
            (name, subject_id),
        ).fetchone()
        if dup:
            return jsonify({"error": "Subject name already exists"}), 409

        conn.execute(
            "UPDATE subjects SET name = ?, description = ? WHERE id = ?",
            (name, description, subject_id),
        )
        conn.commit()
        row = _get_subject(conn, subject_id)
    finally:
        conn.close()
    return jsonify({"subject": row_to_dict(row)})


@admin_bp.delete("/subjects/<int:subject_id>")
@admin_required
def delete_subject(subject_id: int):
    conn = get_db()
    try:
        existing = _get_subject(conn, subject_id)
        if not existing:
            return _not_found("Subject not found")
        conn.execute("DELETE FROM subjects WHERE id = ?", (subject_id,))
        conn.commit()
    finally:
        conn.close()
    return jsonify({"ok": True})


# -----------------------
# Teachers (+ weekly schedule)
# -----------------------

DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
DAY_ALIASES = {
    "sun": "Sun", "sunday": "Sun",
    "mon": "Mon", "monday": "Mon",
    "tue": "Tue", "tuesday": "Tue",
    "wed": "Wed", "wednesday": "Wed",
    "thu": "Thu", "thursday": "Thu",
    "fri": "Fri", "friday": "Fri",
    "sat": "Sat", "saturday": "Sat",
}


def _ensure_schedule_tables(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS teacher_schedules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
          day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Sun','Mon','Tue','Wed','Thu','Fri','Sat')),
          start_time TEXT NOT NULL DEFAULT '',
          end_time TEXT NOT NULL DEFAULT '',
          is_off INTEGER NOT NULL DEFAULT 0,
          UNIQUE(teacher_id, day_of_week)
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS student_teacher_selections (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          UNIQUE(student_id, teacher_id)
        )
        """
    )
    cols = [r["name"] for r in conn.execute("PRAGMA table_info(teachers)").fetchall()]
    if "notes" not in cols:
        try:
            conn.execute("ALTER TABLE teachers ADD COLUMN notes TEXT NOT NULL DEFAULT ''")
        except Exception:
            pass
    conn.commit()


def _normalize_day(raw):
    if not isinstance(raw, str):
        return None
    key = raw.strip().lower()
    if key in DAY_ALIASES:
        return DAY_ALIASES[key]
    key3 = key[:3]
    return DAY_ALIASES.get(key3)


def _empty_schedule():
    return {d: {"start": "", "end": "", "off": False} for d in DAYS}


def _parse_schedule_payload(raw):
    """Accepts {Sun:{start,end,off},...} or [{day,start,end,off}]. Returns (schedule_dict, error)."""
    if raw is None:
        return None, None
    sched = _empty_schedule()

    items = []
    if isinstance(raw, dict):
        for k, v in raw.items():
            day = _normalize_day(k)
            if not day or not isinstance(v, dict):
                continue
            items.append((day, v))
    elif isinstance(raw, list):
        for v in raw:
            if not isinstance(v, dict):
                continue
            day = _normalize_day(v.get("day") or v.get("day_of_week") or "")
            if not day:
                continue
            items.append((day, v))
    else:
        return None, "schedule must be an object or array"

    for day, v in items:
        off = bool(v.get("off") or v.get("day_off") or v.get("closed"))
        start = (v.get("start") or v.get("start_time") or v.get("from") or "").strip()
        end = (v.get("end") or v.get("end_time") or v.get("to") or "").strip()

        if start:
            if not TIME_RE.match(start):
                return None, f"Invalid start time for {day} (use HH:MM)"
        if end:
            if not TIME_RE.match(end):
                return None, f"Invalid end time for {day} (use HH:MM)"

        # If both times provided, treat as working day even if off flag was sent.
        if start and end:
            if _time_to_minutes(end) <= _time_to_minutes(start):
                return None, f"End time must be after start time for {day}"
            off = False
        elif start or end:
            # one side missing
            return None, f"Both start and end time are required for {day} (or mark day off)"
        else:
            # no times: keep off as provided (default False means day off/unscheduled; we normalize to off False but empty)
            # For clarity in UI we store off flag; empty+off means not working.
            if off:
                start, end = "", ""
            else:
                # empty with no off -> treat as off (no working hours)
                off = True
                start, end = "", ""

        sched[day] = {"start": start, "end": end, "off": bool(off)}

    return sched, None


def _upsert_teacher_schedule(conn, teacher_id: int, schedule: dict):
    for day in DAYS:
        slot = schedule.get(day) or {"start": "", "end": "", "off": True}
        start = (slot.get("start") or "").strip()
        end = (slot.get("end") or "").strip()
        off = 1 if slot.get("off") else 0
        if not start or not end:
            start, end, off = "", "", 1
        conn.execute(
            """
            INSERT INTO teacher_schedules (teacher_id, day_of_week, start_time, end_time, is_off)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(teacher_id, day_of_week) DO UPDATE SET
              start_time=excluded.start_time,
              end_time=excluded.end_time,
              is_off=excluded.is_off
            """,
            (teacher_id, day, start, end, off),
        )


def _fetch_schedule(conn, teacher_id: int):
    rows = conn.execute(
        "SELECT day_of_week, start_time, end_time, is_off FROM teacher_schedules WHERE teacher_id = ?",
        (teacher_id,),
    ).fetchall()
    sched = _empty_schedule()
    for r in rows:
        d = r["day_of_week"]
        if d in sched:
            sched[d] = {"start": r["start_time"] or "", "end": r["end_time"] or "", "off": bool(r["is_off"])}
    return sched


def _serialize_teacher(conn, row):
    d = row_to_dict(row)
    # normalize notes/bio
    notes = d.get("notes") if d.get("notes") is not None else d.get("bio", "")
    d["notes"] = notes or ""
    d["bio"] = d.get("bio") or notes or ""
    d["schedule"] = _fetch_schedule(conn, d["id"])
    return d


def _get_teacher_full(conn, teacher_id: int):
    return conn.execute(
        "SELECT id, name, bio, COALESCE(notes, bio, '') AS notes, created_at FROM teachers WHERE id = ?",
        (teacher_id,),
    ).fetchone()


@admin_bp.post("/teachers")
@admin_required
def create_teacher():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")

    name = (data.get("name") or "").strip()
    # accept notes (new) or bio (legacy)
    notes = (data.get("notes") if "notes" in data else data.get("bio"))
    notes = (notes or "").strip()
    bio = (data.get("bio") or notes).strip()

    if not name:
        return _bad_request("Name is required")
    if len(name) > 120:
        return _bad_request("Name is too long")
    if len(notes) > 2000:
        return _bad_request("Notes are too long")

    schedule, sched_err = _parse_schedule_payload(data.get("schedule"))
    if sched_err:
        return _bad_request(sched_err)

    conn = get_db()
    try:
        _ensure_schedule_tables(conn)
        now = utc_now()
        cur = conn.execute(
            "INSERT INTO teachers (name, bio, notes, created_at) VALUES (?, ?, ?, ?)",
            (name, bio, notes, now),
        )
        teacher_id = cur.lastrowid
        if schedule is not None:
            _upsert_teacher_schedule(conn, teacher_id, schedule)
        else:
            # default: all days off/unscheduled
            _upsert_teacher_schedule(conn, teacher_id, _empty_schedule())
        conn.commit()
        row = _get_teacher_full(conn, teacher_id)
        teacher = _serialize_teacher(conn, row)
    finally:
        conn.close()
    return jsonify({"teacher": teacher}), 201


@admin_bp.get("/teachers")
@admin_required
def admin_list_teachers():
    conn = get_db()
    try:
        _ensure_schedule_tables(conn)
        rows = conn.execute(
            "SELECT id, name, bio, COALESCE(notes, bio, '') AS notes, created_at FROM teachers ORDER BY name COLLATE NOCASE ASC, id ASC"
        ).fetchall()
        teachers = [_serialize_teacher(conn, r) for r in rows]
    finally:
        conn.close()
    return jsonify({"teachers": teachers})


@admin_bp.put("/teachers/<int:teacher_id>")
@admin_required
def update_teacher(teacher_id: int):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")

    conn = get_db()
    try:
        _ensure_schedule_tables(conn)
        existing = _get_teacher_full(conn, teacher_id)
        if not existing:
            return _not_found("Teacher not found")

        name = existing["name"] if "name" not in data else (data.get("name") or "").strip()
        if "notes" in data:
            notes = (data.get("notes") or "").strip()
        elif "bio" in data:
            notes = (data.get("bio") or "").strip()
        else:
            notes = (existing["notes"] or existing["bio"] or "").strip()
        bio = (data.get("bio") or notes).strip() if ("bio" in data or "notes" in data) else (existing["bio"] or notes)

        if not name:
            return _bad_request("Name is required")
        if len(name) > 120:
            return _bad_request("Name is too long")
        if len(notes) > 2000:
            return _bad_request("Notes are too long")

        schedule, sched_err = _parse_schedule_payload(data.get("schedule")) if "schedule" in data else (None, None)
        if sched_err:
            return _bad_request(sched_err)

        conn.execute(
            "UPDATE teachers SET name = ?, bio = ?, notes = ? WHERE id = ?",
            (name, bio, notes, teacher_id),
        )
        if schedule is not None:
            _upsert_teacher_schedule(conn, teacher_id, schedule)
        conn.commit()
        row = _get_teacher_full(conn, teacher_id)
        teacher = _serialize_teacher(conn, row)
    finally:
        conn.close()
    return jsonify({"teacher": teacher})


@admin_bp.delete("/teachers/<int:teacher_id>")
@admin_required
def delete_teacher(teacher_id: int):
    conn = get_db()
    try:
        _ensure_schedule_tables(conn)
        existing = _get_teacher_full(conn, teacher_id)
        if not existing:
            return _not_found("Teacher not found")
        conn.execute("DELETE FROM teacher_schedules WHERE teacher_id = ?", (teacher_id,))
        conn.execute("DELETE FROM student_teacher_selections WHERE teacher_id = ?", (teacher_id,))
        conn.execute("DELETE FROM teachers WHERE id = ?", (teacher_id,))
        conn.commit()
    finally:
        conn.close()
    return jsonify({"ok": True})


# -----------------------
# Classes
# -----------------------

def _validate_class_payload(data: dict, *, partial: bool, existing: dict | None = None):
    """Return (cleaned_fields, error_message)."""
    cleaned = {}

    def has(field):
        return field in data

    # Required on create; optional on partial update
    required = ["subject_id", "teacher_id", "title", "day_of_week", "start_time", "end_time"]
    if not partial:
        for field in required:
            if not has(field):
                return None, f"{field} is required"

    if has("subject_id"):
        try:
            subject_id = int(data.get("subject_id"))
        except (TypeError, ValueError):
            return None, "subject_id must be an integer"
        if subject_id <= 0:
            return None, "subject_id must be positive"
        cleaned["subject_id"] = subject_id

    if has("teacher_id"):
        try:
            teacher_id = int(data.get("teacher_id"))
        except (TypeError, ValueError):
            return None, "teacher_id must be an integer"
        if teacher_id <= 0:
            return None, "teacher_id must be positive"
        cleaned["teacher_id"] = teacher_id

    if has("title"):
        title = (data.get("title") or "").strip()
        if not title:
            return None, "title is required"
        if len(title) > 200:
            return None, "title is too long"
        cleaned["title"] = title

    if has("room"):
        room = (data.get("room") or "").strip()
        if len(room) > 100:
            return None, "room is too long"
        cleaned["room"] = room

    if has("day_of_week"):
        day = (data.get("day_of_week") or "").strip()
        if day not in ALLOWED_DAYS:
            return None, "day_of_week must be one of Mon,Tue,Wed,Thu,Fri,Sat,Sun"
        cleaned["day_of_week"] = day

    start_time = None
    end_time = None
    if has("start_time"):
        start_time, err = _parse_time(data.get("start_time"), "start_time")
        if err:
            return None, err
        cleaned["start_time"] = start_time
    if has("end_time"):
        end_time, err = _parse_time(data.get("end_time"), "end_time")
        if err:
            return None, err
        cleaned["end_time"] = end_time

    # Validate time ordering when we have both (or can infer from existing)
    effective_start = cleaned.get("start_time") or (existing["start_time"] if existing else None)
    effective_end = cleaned.get("end_time") or (existing["end_time"] if existing else None)
    if effective_start and effective_end:
        if _time_to_minutes(effective_end) <= _time_to_minutes(effective_start):
            return None, "end_time must be after start_time"

    if has("capacity"):
        try:
            capacity = int(data.get("capacity"))
        except (TypeError, ValueError):
            return None, "capacity must be an integer"
        if capacity < 1 or capacity > 500:
            return None, "capacity must be between 1 and 500"
        cleaned["capacity"] = capacity

    if has("status"):
        status = (data.get("status") or "").strip()
        if status not in ("active", "cancelled"):
            return None, "status must be 'active' or 'cancelled'"
        cleaned["status"] = status

    if has("notes"):
        notes = (data.get("notes") or "").strip()
        if len(notes) > 2000:
            return None, "notes is too long"
        cleaned["notes"] = notes

    # For create, ensure all required present (already checked) and set defaults
    if not partial:
        cleaned.setdefault("room", "")
        cleaned.setdefault("capacity", 30)
        cleaned.setdefault("status", "active")
        cleaned.setdefault("notes", "")

    return cleaned, None


@admin_bp.post("/classes")
@admin_required
def create_class():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")

    cleaned, err = _validate_class_payload(data, partial=False)
    if err:
        return _bad_request(err)

    conn = get_db()
    try:
        subject = _get_subject(conn, cleaned["subject_id"])
        if not subject:
            return _bad_request("subject_id does not reference an existing subject")
        teacher = _get_teacher(conn, cleaned["teacher_id"])
        if not teacher:
            return _bad_request("teacher_id does not reference an existing teacher")

        now = utc_now()
        cur = conn.execute(
            """
            INSERT INTO classes (
                subject_id, teacher_id, title, room, day_of_week,
                start_time, end_time, capacity, status, notes,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cleaned["subject_id"],
                cleaned["teacher_id"],
                cleaned["title"],
                cleaned["room"],
                cleaned["day_of_week"],
                cleaned["start_time"],
                cleaned["end_time"],
                cleaned["capacity"],
                cleaned["status"],
                cleaned["notes"],
                now,
                now,
            ),
        )
        conn.commit()
        row = _get_class(conn, cur.lastrowid)
    finally:
        conn.close()
    return jsonify({"class": row_to_dict(row)}), 201


@admin_bp.put("/classes/<int:class_id>")
@admin_required
def update_class(class_id: int):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")

    conn = get_db()
    try:
        existing = _get_class(conn, class_id)
        if not existing:
            return _not_found("Class not found")
        before = row_to_dict(existing)

        cleaned, err = _validate_class_payload(data, partial=True, existing=existing)
        if err:
            return _bad_request(err)
        if not cleaned:
            return _bad_request("No valid fields to update")

        # Resolve subject/teacher if changed
        new_subject_id = cleaned.get("subject_id", existing["subject_id"])
        new_teacher_id = cleaned.get("teacher_id", existing["teacher_id"])
        if "subject_id" in cleaned:
            subject = _get_subject(conn, new_subject_id)
            if not subject:
                return _bad_request("subject_id does not reference an existing subject")
        if "teacher_id" in cleaned:
            teacher = _get_teacher(conn, new_teacher_id)
            if not teacher:
                return _bad_request("teacher_id does not reference an existing teacher")

        new_values = {
            "subject_id": new_subject_id,
            "teacher_id": new_teacher_id,
            "title": cleaned.get("title", existing["title"]),
            "room": cleaned.get("room", existing["room"]),
            "day_of_week": cleaned.get("day_of_week", existing["day_of_week"]),
            "start_time": cleaned.get("start_time", existing["start_time"]),
            "end_time": cleaned.get("end_time", existing["end_time"]),
            "capacity": cleaned.get("capacity", existing["capacity"]),
            "status": cleaned.get("status", existing["status"]),
            "notes": cleaned.get("notes", existing["notes"]),
        }

        now = utc_now()
        conn.execute(
            """
            UPDATE classes
            SET subject_id = ?, teacher_id = ?, title = ?, room = ?, day_of_week = ?,
                start_time = ?, end_time = ?, capacity = ?, status = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                new_values["subject_id"],
                new_values["teacher_id"],
                new_values["title"],
                new_values["room"],
                new_values["day_of_week"],
                new_values["start_time"],
                new_values["end_time"],
                new_values["capacity"],
                new_values["status"],
                new_values["notes"],
                now,
                class_id,
            ),
        )

        after_row = _get_class(conn, class_id)
        after = row_to_dict(after_row)

        # Notify affected students when schedule-relevant data changed or class cancelled.
        schedule_keys = [
            "subject_id", "teacher_id", "title", "room", "day_of_week",
            "start_time", "end_time", "status",
        ]
        changed = any(before.get(k) != after.get(k) for k in schedule_keys)
        if changed:
            if before.get("status") != "cancelled" and after.get("status") == "cancelled":
                msg = f"Class cancelled: '{after['title']}' ({after['subject_name']}) was cancelled by admin."
                _notify_students(conn, after_row, "class_cancelled", msg)
            else:
                msg = _class_change_message(before, after)
                _notify_students(conn, after_row, "schedule_change", msg)

        conn.commit()
        # Re-read after commit for consistency
        final_row = _get_class(conn, class_id)
    finally:
        conn.close()
    return jsonify({"class": row_to_dict(final_row)})


@admin_bp.delete("/classes/<int:class_id>")
@admin_required
def delete_class(class_id: int):
    conn = get_db()
    try:
        existing = _get_class(conn, class_id)
        if not existing:
            return _not_found("Class not found")
        before = row_to_dict(existing)

        # Notify affected students BEFORE deleting the class row (enrollments cascade on delete).
        msg = (
            f"Class cancelled: '{before['title']}' ({before['subject_name']}) "
            f"on {before['day_of_week']} {before['start_time']}-{before['end_time']} was removed by admin."
        )
        # Insert notifications with related_class_id; FK is ON DELETE SET NULL so message survives.
        _notify_students(conn, existing, "class_cancelled", msg)

        conn.execute("DELETE FROM classes WHERE id = ?", (class_id,))
        conn.commit()
    finally:
        conn.close()
    return jsonify({"ok": True})


@admin_bp.get("/classes/<int:class_id>/students")
@admin_required
def class_students(class_id: int):
    conn = get_db()
    try:
        cls = _get_class(conn, class_id)
        if not cls:
            return _not_found("Class not found")
        rows = conn.execute(
            """
            SELECT
                e.id AS enrollment_id,
                e.status AS enrollment_status,
                e.created_at AS enrolled_at,
                e.updated_at AS enrollment_updated_at,
                u.id AS student_id,
                u.name AS student_name,
                u.email AS student_email
            FROM enrollments e
            JOIN users u ON u.id = e.student_id
            WHERE e.class_id = ?
            ORDER BY
                CASE e.status
                    WHEN 'approved' THEN 1
                    WHEN 'pending' THEN 2
                    WHEN 'rejected' THEN 3
                    WHEN 'cancelled' THEN 4
                    ELSE 5
                END,
                u.name COLLATE NOCASE ASC,
                e.id ASC
            """,
            (class_id,),
        ).fetchall()
    finally:
        conn.close()
    return jsonify({
        "class": row_to_dict(cls),
        "students": [row_to_dict(r) for r in rows],
    })
