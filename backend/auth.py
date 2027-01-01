import os
from functools import wraps

from flask import g, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

from .db import get_db, row_to_dict

SECRET_KEY = os.environ.get("DARSLY_SECRET_KEY", "dev-darsly-secret-change-me")
TOKEN_SALT = "darsly-auth-token"
# Default token max age: 7 days
DEFAULT_TOKEN_MAX_AGE = 7 * 24 * 60 * 60


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(SECRET_KEY, salt=TOKEN_SALT)


def hash_password(password: str) -> str:
    return generate_password_hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    return check_password_hash(password_hash, password)


def generate_token(user_id: int) -> str:
    return _serializer().dumps({"uid": user_id})


def verify_token(token: str, max_age: int = DEFAULT_TOKEN_MAX_AGE):
    try:
        data = _serializer().loads(token, max_age=max_age)
    except (BadSignature, SignatureExpired):
        return None
    if not isinstance(data, dict):
        return None
    return data.get("uid")


def _bearer_token() -> str | None:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        return None
    token = auth[len("Bearer "):].strip()
    return token or None


USER_PUBLIC_COLUMNS = "id, name, email, role, bio, profile_picture, qr_number, qr_image, created_at"
USER_PUBLIC_COLUMNS_FALLBACK = "id, name, email, role, created_at"


def _user_row_to_public(row):
    user = row_to_dict(row)
    if not user:
        return None
    # Ensure profile fields exist even for older rows/missing columns
    for k in ("bio", "profile_picture", "qr_number", "qr_image"):
        user.setdefault(k, "")
    return user


def get_current_user():
    """Return current user dict or None. Caches on flask.g for the request."""
    if hasattr(g, "current_user"):
        return g.current_user

    token = _bearer_token()
    if not token:
        g.current_user = None
        return None

    uid = verify_token(token)
    if not uid:
        g.current_user = None
        return None

    conn = get_db()
    try:
        try:
            row = conn.execute(
                f"SELECT {USER_PUBLIC_COLUMNS} FROM users WHERE id = ?",
                (uid,),
            ).fetchone()
        except Exception:
            row = conn.execute(
                f"SELECT {USER_PUBLIC_COLUMNS_FALLBACK} FROM users WHERE id = ?",
                (uid,),
            ).fetchone()
    finally:
        conn.close()

    g.current_user = _user_row_to_public(row)
    return g.current_user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        if user.get("role") != "admin":
            return jsonify({"error": "Admin access required"}), 403
        return fn(*args, **kwargs)

    return wrapper
