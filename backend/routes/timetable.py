from flask import Blueprint, jsonify, g

from ..auth import login_required
from ..db import get_db, row_to_dict, utc_now

timetable_bp = Blueprint("timetable", __name__)


@timetable_bp.get("/timetable")
@login_required
def my_timetable():
    """Return the current student's personal timetable.

    Only approved enrollments for active classes are included.
    """
    user = g.current_user
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT
                c.id AS class_id,
                c.title AS class_title,
                c.room,
                c.day_of_week,
                c.start_time,
                c.end_time,
                c.status AS class_status,
                c.notes,
                c.subject_id,
                s.name AS subject_name,
                c.teacher_id,
                t.name AS teacher_name,
                e.id AS enrollment_id,
                e.status AS enrollment_status
            FROM enrollments e
            JOIN classes c ON c.id = e.class_id
            JOIN subjects s ON s.id = c.subject_id
            JOIN teachers t ON t.id = c.teacher_id
            WHERE e.student_id = ?
              AND e.status = 'approved'
              AND c.status = 'active'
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
                c.start_time,
                c.id
            """,
            (user["id"],),
        ).fetchall()
        return jsonify({"timetable": [row_to_dict(r) for r in rows]})
    finally:
        conn.close()


@timetable_bp.get("/notifications")
@login_required
def list_notifications():
    user = g.current_user
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT n.id, n.user_id, n.type, n.message, n.related_class_id, n.is_read, n.created_at,
                   c.title AS class_title
            FROM notifications n
            LEFT JOIN classes c ON c.id = n.related_class_id
            WHERE n.user_id = ?
            ORDER BY n.created_at DESC, n.id DESC
            """,
            (user["id"],),
        ).fetchall()
        notifications = []
        for r in rows:
            item = row_to_dict(r)
            item["is_read"] = bool(item.get("is_read"))
            notifications.append(item)
        return jsonify({"notifications": notifications})
    finally:
        conn.close()


@timetable_bp.post("/notifications/<int:notification_id>/read")
@login_required
def mark_notification_read(notification_id):
    user = g.current_user
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT id, user_id, is_read FROM notifications WHERE id = ?",
            (notification_id,),
        ).fetchone()
        if row is None:
            return jsonify({"error": "Notification not found"}), 404
        if row["user_id"] != user["id"]:
            # Do not leak existence of other users' notifications.
            return jsonify({"error": "Notification not found"}), 404

        if not row["is_read"]:
            conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notification_id,))
            conn.commit()

        updated = conn.execute(
            """
            SELECT n.id, n.user_id, n.type, n.message, n.related_class_id, n.is_read, n.created_at,
                   c.title AS class_title
            FROM notifications n
            LEFT JOIN classes c ON c.id = n.related_class_id
            WHERE n.id = ?
            """,
            (notification_id,),
        ).fetchone()
        item = row_to_dict(updated)
        item["is_read"] = bool(item.get("is_read"))
        return jsonify({"notification": item})
    finally:
        conn.close()
