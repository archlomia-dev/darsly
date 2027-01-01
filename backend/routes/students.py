import os
import uuid
from pathlib import Path

from flask import Blueprint, jsonify, request, g
from werkzeug.utils import secure_filename

from ..auth import login_required, get_current_user
from ..db import get_db, row_to_dict, utc_now, UPLOADS_DIR

students_bp = Blueprint("students", __name__)

ALLOWED_IMAGE_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

PROFILE_UPLOADS_DIR = os.path.join(UPLOADS_DIR, "profiles")
QR_UPLOADS_DIR = os.path.join(UPLOADS_DIR, "qr")


def _ensure_upload_dirs():
    os.makedirs(PROFILE_UPLOADS_DIR, exist_ok=True)
    os.makedirs(QR_UPLOADS_DIR, exist_ok=True)


def _allowed_file(filename: str) -> bool:
    if not filename or "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in ALLOWED_IMAGE_EXTENSIONS


def _extension(filename: str) -> str:
    return filename.rsplit(".", 1)[1].lower()


def _save_upload(file_storage, dest_dir: str, prefix: str) -> str:
    _ensure_upload_dirs()
    filename = secure_filename(file_storage.filename or "")
    if not filename or not _allowed_file(filename):
        raise ValueError("Invalid image type. Allowed: png, jpg, jpeg, webp, gif")

    # size guard
    stream = file_storage.stream
    try:
        pos = stream.tell()
        stream.seek(0, os.SEEK_END)
        size = stream.tell()
        stream.seek(pos)
    except Exception:
        # If stream isn't seekable, read into memory limit via content_length fallback
        size = request.content_length or 0
    if size and size > MAX_UPLOAD_BYTES:
        raise ValueError("Image too large (max 5MB)")

    ext = _extension(filename)
    new_name = f"{prefix}_{uuid.uuid4().hex}.{ext}"
    abs_dir = Path(dest_dir)
    abs_dir.mkdir(parents=True, exist_ok=True)
    dest_path = abs_dir / new_name
    file_storage.save(str(dest_path))

    # URL path served by backend /uploads/<path:filename>
    uploads_root = Path(UPLOADS_DIR).resolve()
    rel = dest_path.resolve().relative_to(uploads_root).as_posix()
    return f"/uploads/{rel}"


def _delete_upload_file(url_path: str):
    """Delete an old uploaded file if it lives under UPLOADS_DIR."""
    if not url_path or not isinstance(url_path, str):
        return
    clean = url_path.strip()
    if not clean.startswith("/uploads/"):
        return
    rel = clean[len("/uploads/"):]
    if not rel:
        return
    full = (Path(UPLOADS_DIR).resolve() / rel).resolve()
    root = Path(UPLOADS_DIR).resolve()
    if root not in full.parents and full != root:
        return
    try:
        if full.is_file():
            full.unlink()
    except Exception:
        pass


def _row_get(row, key, default=""):
    if row is None:
        return default
    try:
        val = row[key]
    except Exception:
        return default
    return default if val is None else val


def _ensure_profile_row(conn, user_id: int):
    now = utc_now()
    conn.execute(
        """
        INSERT OR IGNORE INTO student_profiles (user_id, bio, qr_number, profile_image_path, qr_image_path, updated_at)
        VALUES (?, '', '', '', '', ?)
        """,
        (user_id, now),
    )


def _get_profile(conn, user_id: int):
    # Join users + student_profiles for a full view
    row = conn.execute(
        """
        SELECT
            u.id, u.name, u.email, u.role, u.created_at,
            COALESCE(sp.bio, '') AS bio,
            COALESCE(sp.qr_number, '') AS qr_number,
            COALESCE(sp.profile_image_path, '') AS profile_image_path,
            COALESCE(sp.qr_image_path, '') AS qr_image_path,
            COALESCE(sp.updated_at, '') AS profile_updated_at
        FROM users u
        LEFT JOIN student_profiles sp ON sp.user_id = u.id
        WHERE u.id = ?
        """,
        (user_id,),
    ).fetchone()
    if not row:
        return None

    # Also support legacy columns on users table if present
    user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    user_cols = set(user_row.keys()) if user_row else set()

    bio = row["bio"] or (_row_get(user_row, "bio", "") if "bio" in user_cols else "")
    qr_number = row["qr_number"] or (_row_get(user_row, "qr_number", "") if "qr_number" in user_cols else "")
    profile_image_path = row["profile_image_path"] or (_row_get(user_row, "profile_picture", "") if "profile_picture" in user_cols else "")
    qr_image_path = row["qr_image_path"] or (_row_get(user_row, "qr_image", "") if "qr_image" in user_cols else "")

    profile = {
        "id": row["id"],
        "user_id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "bio": bio,
        "qr_number": qr_number,
        # canonical field names
        "profile_image_path": profile_image_path,
        "qr_image_path": qr_image_path,
        # compatibility aliases (frontend / older code)
        "profile_picture": profile_image_path,
        "qr_image": qr_image_path,
        "profile_picture_url": profile_image_path,
        "qr_image_url": qr_image_path,
        "avatar_url": profile_image_path,
        "qr_url": qr_image_path,
        "created_at": row["created_at"],
        "updated_at": row["profile_updated_at"] or "",
    }
    return profile


def _sync_user_columns(conn, user_id: int, *, name=None, bio=None, qr_number=None, profile_picture=None, qr_image=None):
    """Best-effort sync to legacy users columns if they exist."""
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
    sets = []
    vals = []
    mapping = {
        "name": name,
        "bio": bio,
        "qr_number": qr_number,
        "profile_picture": profile_picture,
        "qr_image": qr_image,
    }
    for col, val in mapping.items():
        if val is not None and col in cols:
            sets.append(f"{col} = ?")
            vals.append(val)
    if sets:
        vals.append(user_id)
        conn.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", vals)


def _profile_response(profile: dict):
    # Return both shapes for frontend compatibility
    return jsonify({"ok": True, "user": profile, "profile": profile, "student": profile})


def _require_self_student(user):
    # Students can edit their own profile only. Admins may view their own profile but
    # this endpoint is primarily for students.
    if not user:
        return jsonify({"error": "Authentication required"}), 401
    return None


@students_bp.get("/student/profile")
@login_required
def get_profile():
    err = _require_self_student(g.current_user)
    if err:
        return err
    conn = get_db()
    try:
        _ensure_profile_row(conn, g.current_user["id"])
        conn.commit()
        profile = _get_profile(conn, g.current_user["id"])
    finally:
        conn.close()
    if not profile:
        return jsonify({"error": "User not found"}), 404
    return _profile_response(profile)


@students_bp.put("/student/profile")
@login_required
def update_profile():
    err = _require_self_student(g.current_user)
    if err:
        return err
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON body"}), 400

    user = g.current_user
    name = user.get("name") or ""
    if "name" in data:
        name = (data.get("name") or "").strip()
        if not name:
            return jsonify({"error": "Name is required"}), 400
        if len(name) > 100:
            return jsonify({"error": "Name is too long"}), 400

    bio = data.get("bio", None)
    qr_number = data.get("qr_number", None)
    if bio is None:
        # keep existing
        bio = None
    else:
        if not isinstance(bio, str):
            return jsonify({"error": "Bio must be a string"}), 400
        bio = bio.strip()
        if len(bio) > 1000:
            return jsonify({"error": "Bio is too long (max 1000 chars)"}), 400

    if qr_number is None:
        qr_number = None
    else:
        if not isinstance(qr_number, str):
            return jsonify({"error": "QR number must be a string"}), 400
        qr_number = qr_number.strip()
        if len(qr_number) > 120:
            return jsonify({"error": "QR number is too long (max 120 chars)"}), 400

    conn = get_db()
    try:
        _ensure_profile_row(conn, user["id"])
        existing = _get_profile(conn, user["id"])
        new_bio = existing.get("bio", "") if bio is None else bio
        new_qr = existing.get("qr_number", "") if qr_number is None else qr_number

        conn.execute("UPDATE users SET name = ? WHERE id = ?", (name, user["id"]))
        conn.execute(
            """
            UPDATE student_profiles
            SET bio = ?, qr_number = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (new_bio, new_qr, utc_now(), user["id"]),
        )
        _sync_user_columns(conn, user["id"], name=name, bio=new_bio, qr_number=new_qr)
        conn.commit()
        profile = _get_profile(conn, user["id"])
    finally:
        conn.close()

    g.current_user = {**user, "name": profile["name"], "email": profile["email"], "role": profile["role"]}
    return _profile_response(profile)


def _handle_image_upload(field_names, dest_dir: str, column_name: str):
    user = g.current_user
    file_storage = None
    used_field = None
    for fname in field_names:
        if fname in request.files and request.files[fname].filename:
            file_storage = request.files[fname]
            used_field = fname
            break
    if not file_storage:
        return jsonify({"error": f"Missing image file. Expected one of: {', '.join(field_names)}"}), 400

    try:
        new_url = _save_upload(file_storage, dest_dir, f"user{user['id']}")
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Failed to save uploaded image"}), 500

    conn = get_db()
    try:
        _ensure_profile_row(conn, user["id"])
        old = conn.execute(
            f"SELECT {column_name} FROM student_profiles WHERE user_id = ?",
            (user["id"],),
        ).fetchone()
        old_url = _row_get(old, column_name, "")

        conn.execute(
            f"UPDATE student_profiles SET {column_name} = ?, updated_at = ? WHERE user_id = ?",
            (new_url, utc_now(), user["id"]),
        )

        # Sync legacy users columns
        if column_name == "profile_image_path":
            _sync_user_columns(conn, user["id"], profile_picture=new_url)
        elif column_name == "qr_image_path":
            _sync_user_columns(conn, user["id"], qr_image=new_url)

        conn.commit()
        profile = _get_profile(conn, user["id"])
    finally:
        conn.close()

    if old_url and old_url != new_url:
        _delete_upload_file(old_url)

    resp = {"ok": True, "user": profile, "profile": profile, "student": profile, "uploaded_url": new_url, "field": used_field}
    # convenience keys
    if column_name == "profile_image_path":
        resp["profile_picture_url"] = new_url
    if column_name == "qr_image_path":
        resp["qr_image_url"] = new_url
    return jsonify(resp)


@students_bp.post("/student/profile/picture")
@login_required
def upload_profile_picture():
    return _handle_image_upload(["picture", "file", "profile_picture", "avatar"], PROFILE_UPLOADS_DIR, "profile_image_path")


@students_bp.post("/student/profile/avatar")
@login_required
def upload_profile_picture_alias():
    return _handle_image_upload(["picture", "file", "profile_picture", "avatar"], PROFILE_UPLOADS_DIR, "profile_image_path")


@students_bp.post("/student/profile/qr-image")
@login_required
def upload_qr_image():
    # Student uploads QR picture manually; gets access to it via returned URL.
    return _handle_image_upload(["qr_image", "qr", "file", "image"], QR_UPLOADS_DIR, "qr_image_path")


@students_bp.post("/student/profile/qr")
@login_required
def upload_qr_image_alias():
    return _handle_image_upload(["qr_image", "qr", "file", "image"], QR_UPLOADS_DIR, "qr_image_path")


# ---- Compatibility aliases (plural / other shapes) ----

@students_bp.get("/students/me")
@login_required
def get_me_alias():
    return get_profile()


@students_bp.put("/students/me")
@login_required
def put_me_alias():
    return update_profile()


@students_bp.post("/students/me/profile-picture")
@login_required
def upload_profile_picture_alias2():
    return _handle_image_upload(["profile_picture", "picture", "file", "avatar"], PROFILE_UPLOADS_DIR, "profile_image_path")


@students_bp.post("/students/me/qr-image")
@login_required
def upload_qr_image_alias2():
    return _handle_image_upload(["qr_image", "qr", "file", "image"], QR_UPLOADS_DIR, "qr_image_path")


# Admin-safe helper: no student can add/edit/delete teachers here (no such routes).
