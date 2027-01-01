import re

from flask import Blueprint, jsonify, request, g

from ..auth import login_required
from ..db import get_db, row_to_dict, utc_now

timetable_bp = Blueprint("timetable", __name__)

DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def _ensure_tables(conn):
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
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_student_teacher_sel_student ON student_teacher_selections(student_id)"
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_student_teacher_sel_teacher ON student_teacher_selections(teacher_id)"
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_teacher_schedules_teacher ON teacher_schedules(teacher_id)"
    )
    # Add notes column to teachers if missing (legacy schema has bio only)
    cols = [r["name"] for r in conn.execute("PRAGMA table_info(teachers)").fetchall()]
    if "notes" not in cols:
        try:
            conn.execute("ALTER TABLE teachers ADD COLUMN notes TEXT NOT NULL DEFAULT ''")
        except Exception:
            pass
    conn.commit()


def _get_user_or_401():
    # login_required already ensures auth, but be explicit
    user = getattr(g, "current_user", None)
    return user


def _is_admin(user):
    return user and user.get("role") == "admin"


def _bad_request(message: str):
    return jsonify({"error": message}), 400


def _serialize_schedule_rows(rows):
    schedule = {}
    for day in DAYS:
        schedule[day] = {"start": "", "end": "", "off": False}
    for r in rows:
        day = r["day_of_week"]
        if day in schedule:
            schedule[day] = {
                "start": r["start_time"] or "",
                "end": r["end_time"] or "",
                "off": bool(r["is_off"]),
            }
    return schedule


def _fetch_teacher_schedule(conn, teacher_id: int):
    rows = conn.execute(
        """
        SELECT day_of_week, start_time, end_time, is_off
        FROM teacher_schedules
        WHERE teacher_id = ?
        """,
        (teacher_id,),
    ).fetchall()
    return _serialize_schedule_rows(rows)


def _fetch_teachers_with_schedules(conn, teacher_ids=None):
    if teacher_ids is not None:
        if len(teacher_ids) == 0:
            return []
        placeholders = ",".join(["?"] * len(teacher_ids))
        params = list(teacher_ids)
        teacher_rows = conn.execute(
            f"""
            SELECT id, name, COALESCE(notes, bio, '') AS notes, bio, created_at
            FROM teachers
            WHERE id IN ({placeholders})
            ORDER BY name COLLATE NOCASE ASC, id ASC
            """,
            params,
        ).fetchall()
    else:
        teacher_rows = conn.execute(
            """
            SELECT id, name, COALESCE(notes, bio, '') AS notes, bio, created_at
            FROM teachers
            ORDER BY name COLLATE NOCASE ASC, id ASC
            """
        ).fetchall()

    result = []
    for t in teacher_rows:
        tid = t["id"]
        schedule = _fetch_teacher_schedule(conn, tid)
        result.append({
            "id": tid,
            "name": t["name"],
            "notes": t["notes"] or "",
            "bio": t["bio"] or "",
            "schedule": schedule,
            "created_at": t["created_at"],
        })
    return result


def _validate_teacher_ids(conn, teacher_ids):
    if not isinstance(teacher_ids, list):
        return None, "teacher_ids must be a list"
    cleaned = []
    seen = set()
    for v in teacher_ids:
        try:
            tid = int(v)
        except (TypeError, ValueError):
            return None, "teacher_ids must contain integers"
        if tid <= 0:
            return None, "teacher_ids must contain positive integers"
        if tid not in seen:
            seen.add(tid)
            cleaned.append(tid)
    if not cleaned:
        # allow empty selection (clears selection)
        return [], None
    placeholders = ",".join(["?"] * len(cleaned))
    rows = conn.execute(
        f"SELECT id FROM teachers WHERE id IN ({placeholders})",
        cleaned,
    ).fetchall()
    existing = {r["id"] for r in rows}
    missing = [tid for tid in cleaned if tid not in existing]
    if missing:
        return None, f"Unknown teacher_id(s): {', '.join(map(str, missing))}"
    return cleaned, None


def _set_student_selection(conn, student_id: int, teacher_ids: list[int]):
    now = utc_now()
    conn.execute("DELETE FROM student_teacher_selections WHERE student_id = ?", (student_id,))
    if teacher_ids:
        conn.executemany(
            """
            INSERT OR IGNORE INTO student_teacher_selections (student_id, teacher_id, created_at)
            VALUES (?, ?, ?)
            """,
            [(student_id, tid, now) for tid in teacher_ids],
        )
    conn.commit()


def _get_student_selection_ids(conn, student_id: int):
    rows = conn.execute(
        """
        SELECT teacher_id
        FROM student_teacher_selections
        WHERE student_id = ?
        ORDER BY teacher_id ASC
        """,
        (student_id,),
    ).fetchall()
    return [r["teacher_id"] for r in rows]


# -----------------------------
# Student teacher selection
# -----------------------------

@timetable_bp.get("/student/teachers")
@login_required
def get_selected_teachers():
    user = _get_user_or_401()
    if _is_admin(user):
        # Admins don't have a personal selection; return empty but valid.
        return jsonify({"teacher_ids": [], "teachers": [], "note": "Selection is for student accounts."})
    conn = get_db()
    try:
        _ensure_tables(conn)
        teacher_ids = _get_student_selection_ids(conn, user["id"])
        teachers = _fetch_teachers_with_schedules(conn, teacher_ids)
    finally:
        conn.close()
    return jsonify({"teacher_ids": teacher_ids, "teachers": teachers})


@timetable_bp.put("/student/teachers")
@login_required
def put_selected_teachers():
    user = _get_user_or_401()
    if _is_admin(user):
        return jsonify({"error": "Only students can select teachers"}), 403
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _bad_request("Invalid JSON body")
    raw_ids = data.get("teacher_ids")
    if raw_ids is None and isinstance(data.get("teachers"), list):
        # accept {teachers:[{id:...}, ...]} or {teachers:[1,2]}
        raw_ids = []
        for item in data.get("teachers"):
            if isinstance(item, dict) and "id" in item:
                raw_ids.append(item["id"])
            else:
                raw_ids.append(item)
    if raw_ids is None:
        return _bad_request("teacher_ids is required")
    conn = get_db()
    try:
        _ensure_tables(conn)
        teacher_ids, err = _validate_teacher_ids(conn, raw_ids)
        if err:
            return _bad_request(err)
        _set_student_selection(conn, user["id"], teacher_ids)
        teachers = _fetch_teachers_with_schedules(conn, teacher_ids)
    finally:
        conn.close()
    return jsonify({"ok": True, "teacher_ids": teacher_ids, "teachers": teachers})


# Aliases (for frontend contract flexibility)
@timetable_bp.get("/student/teachers/selected")
@login_required
def get_selected_teachers_alias():
    return get_selected_teachers()


@timetable_bp.put("/student/teachers/selected")
@login_required
def put_selected_teachers_alias():
    return put_selected_teachers()


# -----------------------------
# Student timetable (filtered)
# -----------------------------

@timetable_bp.get("/student/timetable")
@login_required
def student_timetable():
    user = _get_user_or_401()
    if _is_admin(user):
        # Admin can see full timetable via this endpoint if desired; keep safe.
        conn = get_db()
        try:
            _ensure_tables(conn)
            teachers = _fetch_teachers_with_schedules(conn, None)
        finally:
            conn.close()
        return jsonify({
            "teacher_ids": [t["id"] for t in teachers],
            "teachers": teachers,
            "days": DAYS,
            "note": "Admin view: all teachers."
        })

    conn = get_db()
    try:
        _ensure_tables(conn)
        teacher_ids = _get_student_selection_ids(conn, user["id"])
        teachers = _fetch_teachers_with_schedules(conn, teacher_ids)
    finally:
        conn.close()

    # Build a simple day->entries view (clean timetable) for convenience
    by_day = {d: [] for d in DAYS}
    for t in teachers:
        sched = t.get("schedule") or {}
        for d in DAYS:
            slot = sched.get(d) or {}
            start = (slot.get("start") or "").strip()
            end = (slot.get("end") or "").strip()
            off = bool(slot.get("off"))
            if off or not (start and end):
                continue
            by_day[d].append({
                "teacher_id": t["id"],
                "teacher_name": t["name"],
                "notes": t.get("notes") or "",
                "day": d,
                "start_time": start,
                "end_time": end,
            })
    for d in DAYS:
        by_day[d].sort(key=lambda x: (x["start_time"], x["teacher_name"].lower(), x["teacher_id"]))

    return jsonify({
        "teacher_ids": teacher_ids,
        "teachers": teachers,   # each has schedule map (Sun..Sat)
        "days": DAYS,
        "by_day": by_day,       # convenience for UI
        "empty": len(teacher_ids) == 0,
    })


# -----------------------------
# Public timetable view (read-only)
# -----------------------------

@timetable_bp.get("/timetable")
def public_timetable():
    """Public/student-visible timetable of all teachers (read-only)."""
    conn = get_db()
    try:
        _ensure_tables(conn)
        teachers = _fetch_teachers_with_schedules(conn, None)
    finally:
        conn.close()

    by_day = {d: [] for d in DAYS}
    for t in teachers:
        sched = t.get("schedule") or {}
        for d in DAYS:
            slot = sched.get(d) or {}
            start = (slot.get("start") or "").strip()
            end = (slot.get("end") or "").strip()
            off = bool(slot.get("off"))
            if off or not (start and end):
                continue
            by_day[d].append({
                "teacher_id": t["id"],
                "teacher_name": t["name"],
                "notes": t.get("notes") or "",
                "day": d,
                "start_time": start,
                "end_time": end,
            })
    for d in DAYS:
        by_day[d].sort(key=lambda x: (x["start_time"], x["teacher_name"].lower(), x["teacher_id"]))

    return jsonify({"teachers": teachers, "days": DAYS, "by_day": by_day})
