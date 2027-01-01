import re

from flask import Blueprint, jsonify, request

from ..auth import generate_token, hash_password, login_required, verify_password
from ..db import get_db, row_to_dict, utc_now

auth_bp = Blueprint("auth", __name__)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USER_PUBLIC_COLUMNS = "id, name, email, role, bio, profile_picture, qr_number, qr_image, created_at"
USER_PUBLIC_COLUMNS_FALLBACK = "id, name, email, role, created_at"


def _public_user(row):
    user = row_to_dict(row)
    if not user:
        return None
    for k in ("bio", "profile_picture", "qr_number", "qr_image"):
        user.setdefault(k, "")
    return user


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


def _select_user_public(conn, user_id: int):
    try:
        return conn.execute(
            f"SELECT {USER_PUBLIC_COLUMNS} FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    except Exception:
        return conn.execute(
            f"SELECT {USER_PUBLIC_COLUMNS_FALLBACK} FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()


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
        try:
            cur = conn.execute(
                """
                INSERT INTO users (name, email, password_hash, role, bio, profile_picture, qr_number, qr_image, created_at)
                VALUES (?, ?, ?, 'student', '', '', '', '', ?)
                """,
                (name, email, hash_password(password), now),
            )
        except Exception:
            cur = conn.execute(
                """
                INSERT INTO users (name, email, password_hash, role, created_at)
                VALUES (?, ?, ?, 'student', ?)
                """,
                (name, email, hash_password(password), now),
            )
        conn.commit()
        user_id = cur.lastrowid

        # Ensure student_profiles row exists if table is present
        try:
            conn.execute(
                """
                INSERT OR IGNORE INTO student_profiles (user_id, bio, qr_number, profile_image_path, qr_image_path, updated_at)
                VALUES (?, '', '', '', '', ?)
                """,
                (user_id, now),
            )
            conn.commit()
        except Exception:
            pass

        row = _select_user_public(conn, user_id)
    finally:
        conn.close()

    user = _public_user(row)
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
        try:
            row = conn.execute(
                f"SELECT {USER_PUBLIC_COLUMNS}, password_hash FROM users WHERE email = ?",
                (email,),
            ).fetchone()
        except Exception:
            row = conn.execute(
                f"SELECT {USER_PUBLIC_COLUMNS_FALLBACK}, password_hash FROM users WHERE email = ?",
                (email,),
            ).fetchone()
    finally:
        conn.close()

    if not row or not verify_password(row["password_hash"], password):
        return jsonify({"error": "Invalid email or password"}), 401

    user = _public_user(row)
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
