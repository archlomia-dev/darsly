import os
import sqlite3
from datetime import datetime, timezone

from werkzeug.security import generate_password_hash

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_DIR = os.path.join(ROOT_DIR, "database")
DB_PATH = os.path.join(DB_DIR, "darsly.db")
SCHEMA_PATH = os.path.join(DB_DIR, "schema.sql")
UPLOADS_DIR = os.path.join(ROOT_DIR, "database", "uploads")
PROFILE_UPLOADS_DIR = os.path.join(UPLOADS_DIR, "profiles")
QR_UPLOADS_DIR = os.path.join(UPLOADS_DIR, "qr")


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def ensure_dirs() -> None:
    os.makedirs(DB_DIR, exist_ok=True)
    os.makedirs(UPLOADS_DIR, exist_ok=True)
    os.makedirs(PROFILE_UPLOADS_DIR, exist_ok=True)
    os.makedirs(QR_UPLOADS_DIR, exist_ok=True)


def get_db() -> sqlite3.Connection:
    ensure_dirs()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {r["name"] for r in rows}


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, ddl: str) -> None:
    cols = _table_columns(conn, table)
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")


def run_migrations(conn: sqlite3.Connection) -> None:
    """Safe, additive migrations for existing DBs."""
    # users table may pre-exist; ensure expected columns exist (additive only).
    user_cols = _table_columns(conn, "users") if conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
    ).fetchone() else set()
    if user_cols:
        # Profile fields used by student auth/profile APIs (additive migration).
        _ensure_column(conn, "users", "bio", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "users", "profile_picture", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "users", "qr_number", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "users", "qr_image", "TEXT NOT NULL DEFAULT ''")

    # teachers table legacy compatibility (bio already exists)
    teacher_cols = _table_columns(conn, "teachers") if conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='teachers'"
    ).fetchone() else set()
    if teacher_cols:
        # New UI uses "notes"; keep "bio" for legacy compatibility.
        _ensure_column(conn, "teachers", "notes", "TEXT NOT NULL DEFAULT ''")

    # student_profiles: if table existed without some columns (unlikely), add safely
    if conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='student_profiles'").fetchone():
        _ensure_column(conn, "student_profiles", "bio", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "student_profiles", "qr_number", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "student_profiles", "profile_image_path", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "student_profiles", "qr_image_path", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "student_profiles", "updated_at", "TEXT NOT NULL DEFAULT ''")

    # Reconcile schedule table/view naming (teacher_schedules canonical).
    ts = conn.execute("SELECT type FROM sqlite_master WHERE name='teacher_schedules'").fetchone()
    tss = conn.execute("SELECT type FROM sqlite_master WHERE name='teacher_schedule_slots'").fetchone()
    if ts and ts["type"] == "view":
        # Old compatibility view blocks writes; convert to real table.
        conn.execute("DROP VIEW IF EXISTS teacher_schedules")
        ts = None
    if not ts:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS teacher_schedules (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
              day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Sun','Mon','Tue','Wed','Thu','Fri','Sat')),
              start_time TEXT NOT NULL DEFAULT '',
              end_time TEXT NOT NULL DEFAULT '',
              is_off INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT '',
              updated_at TEXT NOT NULL DEFAULT '',
              UNIQUE(teacher_id, day_of_week)
            )
            """
        )
        # Copy from legacy/alternate table if present
        if tss and tss["type"] == "table":
            cols = {r["name"] for r in conn.execute("PRAGMA table_info(teacher_schedule_slots)").fetchall()}
            common = [c for c in ["id", "teacher_id", "day_of_week", "start_time", "end_time", "is_off", "created_at", "updated_at"] if c in cols]
            if common:
                cols_sql = ",".join(common)
                conn.execute(f"INSERT OR IGNORE INTO teacher_schedules ({cols_sql}) SELECT {cols_sql} FROM teacher_schedule_slots")
    # Ensure columns on canonical table
    if conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='teacher_schedules'").fetchone():
        _ensure_column(conn, "teacher_schedules", "is_off", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "teacher_schedules", "start_time", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "teacher_schedules", "end_time", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "teacher_schedules", "created_at", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "teacher_schedules", "updated_at", "TEXT NOT NULL DEFAULT ''")
    # If alternate name is a real table (leftover), convert to view
    tss = conn.execute("SELECT type FROM sqlite_master WHERE name='teacher_schedule_slots'").fetchone()
    if tss and tss["type"] == "table":
        # migrate rows then drop
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(teacher_schedule_slots)").fetchall()}
        common = [c for c in ["id", "teacher_id", "day_of_week", "start_time", "end_time", "is_off", "created_at", "updated_at"] if c in cols]
        if common:
            cols_sql = ",".join(common)
            conn.execute(f"INSERT OR IGNORE INTO teacher_schedules ({cols_sql}) SELECT {cols_sql} FROM teacher_schedule_slots")
        conn.execute("DROP TABLE IF EXISTS teacher_schedule_slots")
        conn.execute(
            """
            CREATE VIEW IF NOT EXISTS teacher_schedule_slots AS
              SELECT id, teacher_id, day_of_week, start_time, end_time, is_off, created_at, updated_at
              FROM teacher_schedules
            """
        )
    if not conn.execute("SELECT name FROM sqlite_master WHERE name='teacher_schedule_slots'").fetchone():
        conn.execute(
            """
            CREATE VIEW IF NOT EXISTS teacher_schedule_slots AS
              SELECT id, teacher_id, day_of_week, start_time, end_time, is_off, created_at, updated_at
              FROM teacher_schedules
            """
        )


def ensure_default_admin(conn: sqlite3.Connection) -> None:
    """Seed a default admin so the backend is usable after reset."""
    admin_email = (os.environ.get("DARSLY_ADMIN_EMAIL") or "admin@darsly.local").strip().lower()
    admin_password = os.environ.get("DARSLY_ADMIN_PASSWORD") or "admin123"
    admin_name = os.environ.get("DARSLY_ADMIN_NAME") or "Admin"

    existing = conn.execute("SELECT id, role FROM users WHERE email = ?", (admin_email,)).fetchone()
    if existing:
        # Ensure role is admin
        if existing["role"] != "admin":
            conn.execute("UPDATE users SET role = 'admin' WHERE id = ?", (existing["id"],))
        return

    conn.execute(
        """
        INSERT INTO users (name, email, password_hash, role, created_at)
        VALUES (?, ?, ?, 'admin', ?)
        """,
        (admin_name, admin_email, generate_password_hash(admin_password), utc_now()),
    )


def init_db() -> None:
    ensure_dirs()
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        schema = f.read()
    conn = get_db()
    try:
        conn.executescript(schema)
        run_migrations(conn)
        ensure_default_admin(conn)
        conn.commit()
    finally:
        conn.close()


def row_to_dict(row):
    if row is None:
        return None
    return {k: row[k] for k in row.keys()}
