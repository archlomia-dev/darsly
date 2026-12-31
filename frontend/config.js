/**
 * DARSLY frontend runtime config.
 *
 * When serving the frontend separately from the Flask backend (e.g. GitHub Pages),
 * set API_BASE to your backend origin, for example:
 *   window.DARSLY_API_BASE = "https://your-darsly-backend.example.com";
 *
 * Leave empty for same-origin local Flask serving (default).
 */
window.DARSLY_API_BASE = window.DARSLY_API_BASE || "";
