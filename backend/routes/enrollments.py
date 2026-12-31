from flask import Blueprint, jsonify, request, g

from ..auth import login_required, admin_required
from ..db import get_db, row_to_dict, utc_now

enrollments_bp = Blueprint("enrollments", __name__)


def _parse_positive_int(value, field_name):
    try:
        n = int(value)
    except (TypeError, ValueError):
        return None, f"{field_name} must be an integer"
    if n <= 0:
        return None, f"{field_name} must be a positive integer"
    return n, None


def create_class_change_notifications(conn, class_id, change_type="schedule_change", class_title=None):
    """Create notifications for students affected by a class change/cancellation.

    Intended to be called by admin class update/delete handlers.
    Expects an open DB connection; does NOT commit.
    Returns number of notifications created.
    """
    row = conn.execute("SELECT id, title, status FROM classes WHERE id = ?", (class_id,)).fetchone()
    if row is None:
        return 0
    title = class_title or row["title"]
    if change_type == "class_cancelled" or row["status"] == "cancelled":
        ntype = "class_cancelled"
        message = f"Class '{title}' was cancelled."
    else:
        ntype = "schedule_change"
        message = f"Class '{title}' schedule/details were updated. Check your timetable."

    # Notify students with approved or pending enrollments (they are affected).
    students = conn.execute(
        """
        SELECT DISTINCT student_id
        FROM enrollments
        WHERE class_id = ? AND status IN ('approved', 'pending')
        """,
        (class_id,),
    ).fetchall()

    now = utc_now()
    count = 0
    for s in students:
        conn.execute(
            """
            INSERT INTO notifications (user_id, type, message, related_class_id, is_read, created_at)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (s["student_id"], ntype, message, class_id, now),
        )
        count += 1
    return count


@enrollments_bp.post("/enrollments")
@login_required
def create_enrollment():
    user = g.current_user
    if user.get("role") != "student":
        return jsonify({"error": "Only students can request enrollment"}), 403

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON body"}), 400

    class_id, err = _parse_positive_int(data.get("class_id"), "class_id")
    if err:
        return jsonify({"error": err}), 400

    conn = get_db()
    try:
        cls = conn.execute(
            "SELECT id, title, status, capacity FROM classes WHERE id = ?",
            (class_id,),
        ).fetchone()
        if cls is None:
            return jsonify({"error": "Class not found"}), 404
        if cls["status"] != "active":
            return jsonify({"error": "Class is not available for enrollment"}), 400

        existing = conn.execute(
            "SELECT id, status FROM enrollments WHERE student_id = ? AND class_id = ?",
            (user["id"], class_id),
        ).fetchone()

        now = utc_now()
        if existing:
            # If previously rejected/cancelled, allow re-request by resetting to pending.
            if existing["status"] in ("rejected", "cancelled"):
                conn.execute(
                    "UPDATE enrollments SET status = 'pending', updated_at = ? WHERE id = ?",
                    (now, existing["id"]),
                )
                conn.commit()
                row = conn.execute(
                    """
                    SELECT e.id, e.student_id, e.class_id, e.status, e.created_at, e.updated_at,
                           c.title AS class_title
                    FROM enrollments e
                    JOIN classes c ON c.id = e.class_id
                    WHERE e.id = ?
                    """,
                    (existing["id"],),
                ).fetchone()
                return jsonify({"enrollment": row_to_dict(row), "message": "Enrollment request resubmitted"}), 200
            # pending or approved -> conflict
            return jsonify({"error": f"Enrollment already exists (status: {existing['status']})"}), 409

        cur = conn.execute(
            """
            INSERT INTO enrollments (student_id, class_id, status, created_at, updated_at)
            VALUES (?, ?, 'pending', ?, ?)
            """,
            (user["id"], class_id, now, now),
        )
        conn.commit()
        enrollment_id = cur.lastrowid
        row = conn.execute(
            """
            SELECT e.id, e.student_id, e.class_id, e.status, e.created_at, e.updated_at,
                   c.title AS class_title
            FROM enrollments e
            JOIN classes c ON c.id = e.class_id
            WHERE e.id = ?
            """,
            (enrollment_id,),
        ).fetchone()
        return jsonify({"enrollment": row_to_dict(row)}), 201
    finally:
        conn.close()


@enrollments_bp.get("/enrollments/mine")
@login_required
def my_enrollments():
    user = g.current_user
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT e.id, e.student_id, e.class_id, e.status, e.created_at, e.updated_at,
                   c.title AS class_title, c.day_of_week, c.start_time, c.end_time, c.room,
                   c.status AS class_status,
                   s.name AS subject_name, t.name AS teacher_name
            FROM enrollments e
            JOIN classes c ON c.id = e.class_id
            JOIN subjects s ON s.id = c.subject_id
            JOIN teachers t ON t.id = c.teacher_id
            WHERE e.student_id = ?
            ORDER BY e.created_at DESC, e.id DESC
            """,
            (user["id"],),
        ).fetchall()
        return jsonify({"enrollments": [row_to_dict(r) for r in rows]})
    finally:
        conn.close()


@enrollments_bp.get("/admin/enrollments")
@admin_required
def admin_list_enrollments():
    status = (request.args.get("status") or "").strip().lower()
    allowed = {"pending", "approved", "rejected", "cancelled"}
    if status and status not in allowed:
        return jsonify({"error": "Invalid status filter"}), 400

    conn = get_db()
    try:
        base = """
            SELECT e.id, e.student_id, e.class_id, e.status, e.created_at, e.updated_at,
                   u.name AS student_name, u.email AS student_email,
                   c.title AS class_title, c.day_of_week, c.start_time, c.end_time, c.room,
                   c.status AS class_status,
                   s.name AS subject_name, t.name AS teacher_name
            FROM enrollments e
            JOIN users u ON u.id = e.student_id
            JOIN classes c ON c.id = e.class_id
            JOIN subjects s ON s.id = c.subject_id
            JOIN teachers t ON t.id = c.teacher_id
        """
        params = []
        if status:
            base += " WHERE e.status = ?"
            params.append(status)
        base += " ORDER BY e.created_at DESC, e.id DESC"
        rows = conn.execute(base, params).fetchall()
        return jsonify({"enrollments": [row_to_dict(r) for r in rows]})
    finally:
        conn.close()


def _set_enrollment_status(enrollment_id, new_status):
    conn = get_db()
    try:
        row = conn.execute(
            """
            SELECT e.id, e.student_id, e.class_id, e.status, c.title AS class_title
            FROM enrollments e
            JOIN classes c ON c.id = e.class_id
            WHERE e.id = ?
            """,
            (enrollment_id,),
        ).fetchone()
        if row is None:
            return None, (jsonify({"error": "Enrollment not found"}), 404)

        if row["status"] == new_status:
            # Idempotent: return current record
            full = conn.execute(
                """
                SELECT e.id, e.student_id, e.class_id, e.status, e.created_at, e.updated_at,
                       c.title AS class_title
                FROM enrollments e JOIN classes c ON c.id = e.class_id
                WHERE e.id = ?
                """,
                (enrollment_id,),
            ).fetchone()
            return row_to_dict(full), None

        now = utc_now()
        conn.execute(
            "UPDATE enrollments SET status = ?, updated_at = ? WHERE id = ?",
            (new_status, now, enrollment_id),
        )

        # Notify the student about the decision.
        if new_status == "approved":
            msg = f"Your enrollment request for '{row['class_title']}' was approved."
            ntype = "enrollment_status"
        else:
            msg = f"Your enrollment request for '{row['class_title']}' was rejected."
            ntype = "enrollment_status"

        conn.execute(
            """
            INSERT INTO notifications (user_id, type, message, related_class_id, is_read, created_at)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (row["student_id"], ntype, msg, row["class_id"], now),
        )
        conn.commit()

        full = conn.execute(
            """
            SELECT e.id, e.student_id, e.class_id, e.status, e.created_at, e.updated_at,
                   c.title AS class_title
            FROM enrollments e JOIN classes c ON c.id = e.class_id
            WHERE e.id = ?
            """,
            (enrollment_id,),
        ).fetchone()
        return row_to_dict(full), None
    finally:
        conn.close()


@enrollments_bp.post("/admin/enrollments/<int:enrollment_id>/approve")
@admin_required
def approve_enrollment(enrollment_id):
    enrollment, err = _set_enrollment_status(enrollment_id, "approved")
    if err:
        return err
    return jsonify({"enrollment": enrollment})


@enrollments_bp.post("/admin/enrollments/<int:enrollment_id>/reject")
@admin_required
def reject_enrollment(enrollment_id):
    enrollment, err = _set_enrollment_status(enrollment_id, "rejected")
    if err:
        return err
    return jsonify({"enrollment": enrollment})
