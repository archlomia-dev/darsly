import os
from flask import Flask, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException

from .db import init_db, UPLOADS_DIR

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")


def create_app() -> Flask:
    app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
    app.config["JSON_SORT_KEYS"] = False
    app.config["SECRET_KEY"] = os.environ.get("DARSLY_SECRET_KEY", "dev-darsly-secret-change-me")
    # 8 MB max upload (profile/QR images). APIs should still validate type/size.
    app.config["MAX_CONTENT_LENGTH"] = int(os.environ.get("DARSLY_MAX_UPLOAD_BYTES", str(8 * 1024 * 1024)))
    app.config["UPLOADS_DIR"] = UPLOADS_DIR

    init_db()
    _register_blueprints(app)
    _register_error_handlers(app)
    _register_upload_routes(app)
    _register_frontend_routes(app)
    _register_cors(app)

    @app.get("/api/health")
    def health():
        return jsonify({"ok": True, "service": "darsly"})

    return app


def _register_blueprints(app: Flask) -> None:
    # Core auth (owned by backend core)
    from .routes.auth import auth_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")

    # Optional blueprints added by other agents. Register if present.
    for module_name, attr_name, prefix in [
        ("catalog", "catalog_bp", "/api"),
        ("enrollments", "enrollments_bp", "/api"),
        ("timetable", "timetable_bp", "/api"),
        ("announcements", "announcements_bp", "/api"),
        ("students", "students_bp", "/api"),
        ("schedule", "schedule_bp", "/api"),
        ("presence", "presence_bp", "/api"),
        ("admin", "admin_bp", "/api/admin"),
    ]:
        try:
            module = __import__(f"backend.routes.{module_name}", fromlist=[attr_name])
            bp = getattr(module, attr_name)
            app.register_blueprint(bp, url_prefix=prefix)
        except Exception:
            # Module not ready yet; core app should still run.
            continue


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        # Preserve meaningful HTTP errors, but always return JSON {"error": "..."}.
        message = err.description or err.name or "Error"
        if err.code == 404:
            message = "Not found"
        return jsonify({"error": message}), err.code

    @app.errorhandler(Exception)
    def handle_unexpected_exception(err: Exception):
        # Avoid leaking internals; log to console for dev.
        app.logger.exception("Unhandled error: %s", err)
        return jsonify({"error": "Internal server error"}), 500


def _register_upload_routes(app: Flask) -> None:
    @app.get("/uploads/<path:filename>")
    def uploaded_file(filename: str):
        # Serve uploaded images/files (profile pics, QR images).
        safe_root = app.config["UPLOADS_DIR"]
        full = os.path.normpath(os.path.join(safe_root, filename))
        if not full.startswith(os.path.normpath(safe_root)):
            return jsonify({"error": "Not found"}), 404
        if not os.path.isfile(full):
            return jsonify({"error": "Not found"}), 404
        rel_dir = os.path.dirname(filename)
        directory = os.path.join(safe_root, rel_dir) if rel_dir else safe_root
        return send_from_directory(directory, os.path.basename(filename))


def _register_frontend_routes(app: Flask) -> None:
    @app.get("/")
    def index():
        index_path = os.path.join(app.static_folder, "index.html")
        if os.path.exists(index_path):
            return send_from_directory(app.static_folder, "index.html")
        return jsonify({"error": "Frontend not built yet"}), 404

    @app.get("/<path:path>")
    def static_or_spa(path: str):
        # Don't intercept API or upload paths (they should have been handled above).
        if path.startswith("api/") or path.startswith("uploads/"):
            return jsonify({"error": "Not found"}), 404

        full = os.path.join(app.static_folder, path)
        if os.path.isfile(full):
            return send_from_directory(app.static_folder, path)

        # SPA fallback for non-API routes when index exists.
        index_path = os.path.join(app.static_folder, "index.html")
        if os.path.exists(index_path):
            return send_from_directory(app.static_folder, "index.html")
        return jsonify({"error": "Not found"}), 404


def _cors_allowed_origin(origin: str) -> bool:
    if origin.startswith(("http://127.0.0.1", "http://localhost")):
        return True
    configured = os.environ.get("DARSLY_CORS_ORIGINS", "")
    allowed = [o.strip() for o in configured.split(",") if o.strip()]
    if origin in allowed:
        return True
    # Convenience for prototype split deploys (GitHub Pages + hosted API).
    if origin.endswith(".github.io") or origin == "https://archlomia-dev.github.io":
        return True
    return False


def _register_cors(app: Flask) -> None:
    @app.after_request
    def add_cors_headers(response):
        # Same-origin is the default; this allows local dev and split-deploy flexibility.
        origin = request.headers.get("Origin")
        if origin and _cors_allowed_origin(origin):
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
            response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        return response

    @app.route("/api/<path:_path>", methods=["OPTIONS"])
    def api_options(_path):
        return ("", 204)


app = create_app()


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    debug = os.environ.get("FLASK_DEBUG", "1") == "1"
    app.run(host=host, port=port, debug=debug)
