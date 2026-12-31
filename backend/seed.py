"""
DARSLY seed data (idempotent).

Creates:
- admin user
- demo student
- sample teachers, subjects, classes
- one pending enrollment for the demo student
- one sample announcement

Run:
  cd /home/arch/darsly
  .venv/bin/python -m backend.seed
"""

from __future__ import annotations

from typing import Optional

from .auth import hash_password
from .db import get_db, init_db, utc_now


ADMIN_EMAIL = "admin@darsly.local"
ADMIN_PASSWORD = "admin123"
ADMIN_NAME = "DARSLY Admin"

STUDENT_EMAIL = "student@darsly.local"
STUDENT_PASSWORD = "student123"
STUDENT_NAME = "Demo Student"


def _get_user_id_by_email(conn, email: str) -> Optional[int]:
    row = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    return int(row["id"]) if row else None


def ensure_user(conn, *, name: str, email: str, password: str, role: str) -> int:
    existing = _get_user_id_by_email(conn, email)
    if existing:
        return existing
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO users (name, email, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (name, email, hash_password(password), role, now),
    )
    return int(cur.lastrowid)


def ensure_teacher(conn, *, name: str, bio: str = "") -> int:
    row = conn.execute("SELECT id FROM teachers WHERE name = ?", (name,)).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO teachers (name, bio, created_at) VALUES (?, ?, ?)",
        (name, bio, utc_now()),
    )
    return int(cur.lastrowid)


def ensure_subject(conn, *, name: str, description: str = "") -> int:
    row = conn.execute("SELECT id FROM subjects WHERE name = ?", (name,)).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        "INSERT INTO subjects (name, description, created_at) VALUES (?, ?, ?)",
        (name, description, utc_now()),
    )
    return int(cur.lastrowid)


def ensure_class(conn, *, subject_id: int, teacher_id: int, title: str, room: str,
                 day_of_week: str, start_time: str, end_time: str, capacity: int = 30,
                 status: str = "active", notes: str = "") -> int:
    row = conn.execute(
        """
        SELECT id FROM classes
        WHERE subject_id = ? AND teacher_id = ? AND title = ? AND day_of_week = ?
          AND start_time = ? AND end_time = ?
        """,
        (subject_id, teacher_id, title, day_of_week, start_time, end_time),
    ).fetchone()
    if row:
        return int(row["id"])
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO classes
          (subject_id, teacher_id, title, room, day_of_week, start_time, end_time, capacity, status, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (subject_id, teacher_id, title, room, day_of_week, start_time, end_time, capacity, status, notes, now, now),
    )
    return int(cur.lastrowid)


def ensure_enrollment(conn, *, student_id: int, class_id: int, status: str = "pending") -> int:
    row = conn.execute(
        "SELECT id, status FROM enrollments WHERE student_id = ? AND class_id = ?",
        (student_id, class_id),
    ).fetchone()
    now = utc_now()
    if row:
        # Don't override an existing non-pending status (e.g. approved/rejected) to avoid clobbering test state.
        return int(row["id"])
    cur = conn.execute(
        """
        INSERT INTO enrollments (student_id, class_id, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (student_id, class_id, status, now, now),
    )
    return int(cur.lastrowid)


def ensure_announcement(conn, *, title: str, body: str, created_by: Optional[int]) -> int:
    row = conn.execute("SELECT id FROM announcements WHERE title = ? AND body = ?", (title, body)).fetchone()
    if row:
        return int(row["id"])
    cur = conn.execute(
        """
        INSERT INTO announcements (title, body, created_by, created_at)
        VALUES (?, ?, ?, ?)
        """,
        (title, body, created_by, utc_now()),
    )
    return int(cur.lastrowid)


def seed() -> dict:
    init_db()
    conn = get_db()
    try:
        admin_id = ensure_user(conn, name=ADMIN_NAME, email=ADMIN_EMAIL, password=ADMIN_PASSWORD, role="admin")
        student_id = ensure_user(conn, name=STUDENT_NAME, email=STUDENT_EMAIL, password=STUDENT_PASSWORD, role="student")

        # Subjects
        math_id = ensure_subject(conn, name="Mathematics", description="Algebra, calculus, and exam preparation.")
        physics_id = ensure_subject(conn, name="Physics", description="Mechanics, electricity, and problem solving.")
        english_id = ensure_subject(conn, name="English", description="Grammar, writing, and communication skills.")

        # Teachers
        t1 = ensure_teacher(conn, name="Amina Benali", bio="Mathematics teacher with 8 years of tutoring experience.")
        t2 = ensure_teacher(conn, name="Yacine Haddad", bio="Physics instructor focused on exam prep.")
        t3 = ensure_teacher(conn, name="Sara Mansouri", bio="English language coach.")

        # Classes
        c1 = ensure_class(conn, subject_id=math_id, teacher_id=t1, title="Math - Algebra Basics",
                          room="Room A1", day_of_week="Mon", start_time="09:00", end_time="10:30",
                          capacity=25, status="active", notes="Bring notebook.")
        c2 = ensure_class(conn, subject_id=math_id, teacher_id=t1, title="Math - Exam Prep",
                          room="Room A2", day_of_week="Wed", start_time="14:00", end_time="15:30",
                          capacity=30, status="active", notes="Past papers practice.")
        c3 = ensure_class(conn, subject_id=physics_id, teacher_id=t2, title="Physics - Mechanics",
                          room="Lab 1", day_of_week="Tue", start_time="10:00", end_time="11:30",
                          capacity=20, status="active", notes="")
        c4 = ensure_class(conn, subject_id=english_id, teacher_id=t3, title="English - Communication",
                          room="Room B1", day_of_week="Thu", start_time="16:00", end_time="17:30",
                          capacity=20, status="active", notes="Conversation-focused session.")

        # Sample pending enrollment for demo student
        e1 = ensure_enrollment(conn, student_id=student_id, class_id=c1, status="pending")

        # Sample announcement
        a1 = ensure_announcement(
            conn,
            title="Welcome to DARSLY",
            body="Welcome to the new term. Check your timetable regularly for schedule updates.",
            created_by=admin_id,
        )

        conn.commit()

        return {
            "admin": {"id": admin_id, "email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
            "student": {"id": student_id, "email": STUDENT_EMAIL, "password": STUDENT_PASSWORD},
            "teachers": [t1, t2, t3],
            "subjects": [math_id, physics_id, english_id],
            "classes": [c1, c2, c3, c4],
            "enrollments": [e1],
            "announcements": [a1],
        }
    finally:
        conn.close()


def main() -> None:
    result = seed()
    print("DARSLY seed complete.")
    print(f"Admin:   {result['admin']['email']} / {result['admin']['password']}")
    print(f"Student: {result['student']['email']} / {result['student']['password']}")
    print(f"Seeded: {len(result['subjects'])} subjects, {len(result['teachers'])} teachers, {len(result['classes'])} classes, {len(result['enrollments'])} enrollments, {len(result['announcements'])} announcements.")


if __name__ == "__main__":
    main()
