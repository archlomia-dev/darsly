from flask import Blueprint, jsonify

from ..db import get_db, row_to_dict

catalog_bp = Blueprint("catalog", __name__)

DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]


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


def _serialize_schedule_rows(rows):
    schedule = {d: {"start": "", "end": "", "off": False} for d in DAYS}
    for r in rows:
        day = r["day_of_week"]
        if day in schedule:
            schedule[day] = {
                "start": r["start_time"] or "",
                "end": r["end_time"] or "",
                "off": bool(r["is_off"]),
            }
    return schedule


def _fetch_schedule_for_teacher(conn, teacher_id):
    rows = conn.execute(
        """
        SELECT day_of_week, start_time, end_time, is_off
        FROM teacher_schedules WHERE teacher_id = ?
        """,
        (teacher_id,),
    ).fetchall()
    return _serialize_schedule_rows(rows)


@catalog_bp.get("/subjects")
def list_subjects():
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT id, name, description, created_at
            FROM subjects
            ORDER BY name COLLATE NOCASE ASC, id ASC
            """
        ).fetchall()
    finally:
        conn.close()
    return jsonify({"subjects": [row_to_dict(r) for r in rows]})


@catalog_bp.get("/teachers")
def list_teachers():
    """Public/student-visible teacher list with weekly schedule."""
    conn = get_db()
    try:
        _ensure_schedule_tables(conn)
        rows = conn.execute(
            """
            SELECT id, name, COALESCE(notes, bio, '') AS notes, bio, created_at
            FROM teachers
            ORDER BY name COLLATE NOCASE ASC, id ASC
            """
        ).fetchall()
        teachers = []
        for r in rows:
            schedule = _fetch_schedule_for_teacher(conn, r["id"])
            teachers.append({
                "id": r["id"],
                "name": r["name"],
                "notes": (r["notes"] or ""),
                "bio": (r["bio"] or ""),
                "schedule": schedule,
                "created_at": r["created_at"],
            })
    finally:
        conn.close()
    return jsonify({"teachers": teachers})


@catalog_bp.get("/teachers/<int:teacher_id>")
def get_teacher(teacher_id: int):
    conn = get_db()
    try:
        _ensure_schedule_tables(conn)
        r = conn.execute(
            """
            SELECT id, name, COALESCE(notes, bio, '') AS notes, bio, created_at
            FROM teachers WHERE id = ?
            """,
            (teacher_id,),
        ).fetchone()
        if not r:
            return jsonify({"error": "Teacher not found"}), 404
        teacher = {
            "id": r["id"],
            "name": r["name"],
            "notes": (r["notes"] or ""),
            "bio": (r["bio"] or ""),
            "schedule": _fetch_schedule_for_teacher(conn, r["id"]),
            "created_at": r["created_at"],
        }
    finally:
        conn.close()
    return jsonify({"teacher": teacher})


@catalog_bp.get("/classes")
def list_classes():
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT
                c.id,
                c.subject_id,
                s.name AS subject_name,
                c.teacher_id,
                t.name AS teacher_name,
                c.title,
                c.room,
                c.day_of_week,
                c.start_time,
                c.end_time,
                c.capacity,
                c.status,
                c.notes,
                c.created_at,
                c.updated_at
            FROM classes c
            JOIN subjects s ON s.id = c.subject_id
            JOIN teachers t ON t.id = c.teacher_id
            ORDER BY
                CASE c.day_of_week
                    WHEN 'Mon' THEN 1
                    WHEN 'Tue' THEN 2
                    WHEN 'Wed' THEN 3
                    WHEN 'Thu' THEN 4
                    WHEN 'Fri' THEN 5
                    WHEN 'Sat' THEN 6
                    WHEN 'Sun' THEN 7
                    ELSE 8
                END,
                c.start_time ASC,
                c.id ASC
            """
        ).fetchall()
    finally:
        conn.close()
    return jsonify({"classes": [row_to_dict(r) for r in rows]})
