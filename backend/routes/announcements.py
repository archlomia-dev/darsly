from flask import Blueprint, jsonify, request, g

from ..auth import login_required, admin_required
from ..db import get_db, row_to_dict, utc_now

announcements_bp = Blueprint("announcements", __name__)


@announcements_bp.get("/announcements")
@login_required
def list_announcements():
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT a.id, a.title, a.body, a.created_by, a.created_at,
                   u.name AS created_by_name
            FROM announcements a
            LEFT JOIN users u ON u.id = a.created_by
            ORDER BY a.created_at DESC, a.id DESC
            """
        ).fetchall()
        return jsonify({"announcements": [row_to_dict(r) for r in rows]})
    finally:
        conn.close()


@announcements_bp.post("/admin/announcements")
@admin_required
def create_announcement():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON body"}), 400

    title = (data.get("title") or "").strip()
    body = (data.get("body") or "").strip()

    if not title:
        return jsonify({"error": "Title is required"}), 400
    if len(title) > 200:
        return jsonify({"error": "Title is too long"}), 400
    if not body:
        return jsonify({"error": "Body is required"}), 400
    if len(body) > 5000:
        return jsonify({"error": "Body is too long"}), 400

    conn = get_db()
    try:
        now = utc_now()
        cur = conn.execute(
            """
            INSERT INTO announcements (title, body, created_by, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (title, body, g.current_user["id"], now),
        )
        conn.commit()
        ann_id = cur.lastrowid
        row = conn.execute(
            """
            SELECT a.id, a.title, a.body, a.created_by, a.created_at,
                   u.name AS created_by_name
            FROM announcements a
            LEFT JOIN users u ON u.id = a.created_by
            WHERE a.id = ?
            """,
            (ann_id,),
        ).fetchone()
        return jsonify({"announcement": row_to_dict(row)}), 201
    finally:
        conn.close()


@announcements_bp.delete("/admin/announcements/<int:announcement_id>")
@admin_required
def delete_announcement(announcement_id):
    conn = get_db()
    try:
        row = conn.execute("SELECT id FROM announcements WHERE id = ?", (announcement_id,)).fetchone()
        if row is None:
            return jsonify({"error": "Announcement not found"}), 404
        conn.execute("DELETE FROM announcements WHERE id = ?", (announcement_id,))
        conn.commit()
        return jsonify({"ok": True})
    finally:
        conn.close()
