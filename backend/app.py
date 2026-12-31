import os
from flask import Flask, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException

from .db import init_db

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")


def create_app() -> Flask:
    app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
    app.config["JSON_SORT_KEYS"] = False
    app.config["SECRET_KEY"] = os.environ.get("DARSLY_SECRET_KEY", "dev-darsly-secret-change-me")

    init_db()
    _register_blueprints(app)
    _register_error_handlers(app)
    _register_frontend_routes(app)
    _register_cors(app)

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
        return jsonify({"error": message}), err.code

    @app.errorhandler(Exception)
    def handle_unexpected_exception(err: Exception):
        # Avoid leaking internals; log to console for dev.
        app.logger.exception("Unhandled error: %s", err)
        return jsonify({"error": "Internal server error"}), 500


def _register_frontend_routes(app: Flask) -> None:
    @app.get("/")
    def index():
        index_path = os.path.join(app.static_folder, "index.html")
        if os.path.exists(index_path):
            return send_from_directory(app.static_folder, "index.html")
        return jsonify({"error": "Frontend not built yet"}), 404

    @app.get("/<path:path>")
    def static_or_spa(path: str):
        # Don't intercept API paths (they should have been handled above).
        if path.startswith("api/"):
            return jsonify({"error": "Not found"}), 404

        full = os.path.join(app.static_folder, path)
        if os.path.isfile(full):
            return send_from_directory(app.static_folder, path)

        # SPA fallback for non-API routes when index exists.
        index_path = os.path.join(app.static_folder, "index.html")
        if os.path.exists(index_path):
            return send_from_directory(app.static_folder, "index.html")
        return jsonify({"error": "Not found"}), 404


def _register_cors(app: Flask) -> None:
    @app.after_request
    def add_cors_headers(response):
        # Same-origin is the default; this allows local dev flexibility.
        origin = request.headers.get("Origin")
        if origin and origin.startswith(("http://127.0.0.1", "http://localhost")):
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
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=True)
