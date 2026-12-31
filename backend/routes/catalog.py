from flask import Blueprint, jsonify

from ..db import get_db, row_to_dict

catalog_bp = Blueprint("catalog", __name__)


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
    conn = get_db()
    try:
        rows = conn.execute(
            """
            SELECT id, name, bio, created_at
            FROM teachers
            ORDER BY name COLLATE NOCASE ASC, id ASC
            """
        ).fetchall()
    finally:
        conn.close()
    return jsonify({"teachers": [row_to_dict(r) for r in rows]})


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
