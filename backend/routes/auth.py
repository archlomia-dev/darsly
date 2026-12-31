import re

from flask import Blueprint, jsonify, request

from ..auth import generate_token, hash_password, login_required, verify_password
from ..db import get_db, row_to_dict, utc_now

auth_bp = Blueprint("auth", __name__)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _validate_register_payload(data):
    if not isinstance(data, dict):
        return "Invalid JSON body"
    name = (data.get("name") or "").strip()
    email = _normalize_email(data.get("email") or "")
    password = data.get("password") or ""

    if not name:
        return "Name is required"
    if len(name) > 100:
        return "Name is too long"
    if not email:
        return "Email is required"
    if not EMAIL_RE.match(email) or len(email) > 200:
        return "Invalid email format"
    if not isinstance(password, str) or len(password) < 6:
        return "Password must be at least 6 characters"
    if len(password) > 200:
        return "Password is too long"
    return None


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True)
    err = _validate_register_payload(data)
    if err:
        return jsonify({"error": err}), 400

    name = data["name"].strip()
    email = _normalize_email(data["email"])
    password = data["password"]

    conn = get_db()
    try:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            return jsonify({"error": "Email already registered"}), 409

        now = utc_now()
        cur = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, created_at)
            VALUES (?, ?, ?, 'student', ?)
            """,
            (name, email, hash_password(password), now),
        )
        conn.commit()
        user_id = cur.lastrowid
        row = conn.execute(
            "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    finally:
        conn.close()

    user = row_to_dict(row)
    token = generate_token(user["id"])
    return jsonify({"token": token, "user": user}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON body"}), 400

    email = _normalize_email(data.get("email") or "")
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    conn = get_db()
    try:
        row = conn.execute(
            "SELECT id, name, email, role, created_at, password_hash FROM users WHERE email = ?",
            (email,),
        ).fetchone()
    finally:
        conn.close()

    if not row or not verify_password(row["password_hash"], password):
        return jsonify({"error": "Invalid email or password"}), 401

    user = {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "created_at": row["created_at"],
    }
    token = generate_token(user["id"])
    return jsonify({"token": token, "user": user})


@auth_bp.get("/me")
@login_required
def me():
    # login_required guarantees g.current_user is set
    from flask import g

    return jsonify({"user": g.current_user})


@auth_bp.post("/logout")
@login_required
def logout():
    # Stateless tokens: client discards token. Endpoint exists for API completeness.
    return jsonify({"ok": True})
