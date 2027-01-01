from datetime import date

from flask import Blueprint, jsonify, request, g

from ..auth import admin_required, login_required
from ..db import get_db, row_to_dict, utc_now

presence_bp = Blueprint("presence", __name__)


def _ensure_presence_table(conn) -> None:
    """Ensure presence table exists (canonical: presence_logs)."""
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS presence_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
            qr_number TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'present' CHECK(status IN ('present','late','absent','excused')),
            note TEXT NOT NULL DEFAULT '',
            source TEXT NOT NULL DEFAULT 'qr',
            recorded_at TEXT NOT NULL,
            recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL
        )
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_presence_student ON presence_logs(student_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_presence_recorded_at ON presence_logs(recorded_at)")


def _find_student_by_qr(conn, qr_number: str):
    """Resolve a student by QR number across plausible schema layouts."""
    qr = (qr_number or "").strip()
    if not qr:
        return None

    # Preferred: student_profiles table (user_id, qr_number, ...)
    try:
        row = conn.execute(
            """
            SELECT u.id AS student_id, u.name, u.email,
                   COALESCE(sp.qr_number, u.qr_number, '') AS qr_number,
                   COALESCE(sp.bio, u.bio, '') AS bio,
                   COALESCE(u.profile_picture, sp.profile_image_path, '') AS profile_image_path,
                   COALESCE(u.qr_image, sp.qr_image_path, '') AS qr_image_path
            FROM users u
            LEFT JOIN student_profiles sp ON sp.user_id = u.id
            WHERE u.role = 'student' AND (sp.qr_number = ? OR u.qr_number = ?)
            LIMIT 1
            """,
            (qr, qr),
        ).fetchone()
        if row:
            d = row_to_dict(row)
            # normalize keys for frontend
            d["qr_image_path"] = d.get("qr_image_path") or ""
            d["profile_image_path"] = d.get("profile_image_path") or ""
            return d
    except Exception:
        pass

    # Fallback: users table only
    try:
        row = conn.execute(
            """
            SELECT id AS student_id, name, email, qr_number, bio,
                   profile_picture AS profile_image_path, qr_image AS qr_image_path
            FROM users
            WHERE qr_number = ? AND role = 'student'
            LIMIT 1
            """,
            (qr,),
        ).fetchone()
        if row:
            return row_to_dict(row)
    except Exception:
        pass

    return None


@presence_bp.get("/presence/by-qr/<path:qr_number>")
@admin_required
def get_student_by_qr(qr_number):
    conn = get_db()
    try:
        _ensure_presence_table(conn)
        student = _find_student_by_qr(conn, qr_number)
        if not student:
            return jsonify({"error": "No student found for this QR number"}), 404
        return jsonify({"student": student})
    finally:
        conn.close()


@presence_bp.post("/presence/mark")
@admin_required
def mark_presence():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON body"}), 400

    qr_number = (data.get("qr_number") or "").strip()
    note = (data.get("note") or "").strip()
    status = (data.get("status") or "present").strip().lower() or "present"
    teacher_id = data.get("teacher_id")
    if not qr_number:
        return jsonify({"error": "qr_number is required"}), 400
    if len(qr_number) > 200:
        return jsonify({"error": "qr_number is too long"}), 400
    if status not in {"present", "late", "absent", "excused"}:
        return jsonify({"error": "status must be present, late, absent, or excused"}), 400
    if len(note) > 500:
        return jsonify({"error": "note is too long"}), 400
    if teacher_id is not None and teacher_id != "":
        try:
            teacher_id = int(teacher_id)
        except Exception:
            return jsonify({"error": "teacher_id must be an integer"}), 400
    else:
        teacher_id = None

    conn = get_db()
    try:
        _ensure_presence_table(conn)
        student = _find_student_by_qr(conn, qr_number)
        if not student:
            return jsonify({"error": "No student found for this QR number"}), 404

        now = utc_now()
        today = date.today().isoformat()
        student_id = student.get("student_id") or student.get("id")
        marked_by = (g.current_user or {}).get("id")

        # Avoid duplicate for same student/qr/day/status (real-life re-scan protection).
        existing = conn.execute(
            """
            SELECT id, student_id, teacher_id, qr_number, status, note, source, recorded_at, recorded_by
            FROM presence_logs
            WHERE qr_number = ? AND status = ? AND substr(recorded_at, 1, 10) = ?
            LIMIT 1
            """,
            (qr_number, status, today),
        ).fetchone()
        if existing:
            return jsonify({
                "ok": True,
                "already_marked": True,
                "presence": row_to_dict(existing),
                "student": student,
            })

        cur = conn.execute(
            """
            INSERT INTO presence_logs (student_id, teacher_id, qr_number, status, note, source, recorded_at, recorded_by)
            VALUES (?, ?, ?, ?, ?, 'qr', ?, ?)
            """,
            (student_id, teacher_id, qr_number, status, note, now, marked_by),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT id, student_id, teacher_id, qr_number, status, note, source, recorded_at, recorded_by
            FROM presence_logs WHERE id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        return jsonify({"ok": True, "presence": row_to_dict(row), "student": student}), 201
    finally:
        conn.close()


@presence_bp.get("/presence/recent")
@admin_required
def recent_presence():
    limit_raw = request.args.get("limit", "50")
    try:
        limit = max(1, min(200, int(limit_raw)))
    except Exception:
        limit = 50

    conn = get_db()
    try:
        _ensure_presence_table(conn)
        rows = conn.execute(
            """
            SELECT p.id, p.student_id, p.teacher_id, p.qr_number, p.status, p.note, p.source,
                   p.recorded_at, p.recorded_by,
                   u.name AS student_name, u.email AS student_email
            FROM presence_logs p
            LEFT JOIN users u ON u.id = p.student_id
            ORDER BY p.recorded_at DESC, p.id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return jsonify({"presence": [row_to_dict(r) for r in rows]})
    finally:
        conn.close()


@presence_bp.get("/presence/mine")
@login_required
def my_presence():
    conn = get_db()
    try:
        _ensure_presence_table(conn)
        user = g.current_user
        rows = conn.execute(
            """
            SELECT id, student_id, teacher_id, qr_number, status, note, source, recorded_at, recorded_by
            FROM presence_logs
            WHERE student_id = ?
            ORDER BY recorded_at DESC, id DESC
            LIMIT 100
            """,
            (user["id"],),
        ).fetchall()
        return jsonify({"presence": [row_to_dict(r) for r in rows]})
    finally:
        conn.close()
