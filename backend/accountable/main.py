"""The FastAPI app: the API under /api and, once built, the frontend (spec §1, §9).

Before it answers anything, startup checks the settings, then migrates the database and fills a
new one with sample data (R102).
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import config, db
from .auth import CurrentPerson
from .routers import activities, contacts, dashboard, deals, me, meta, organizations, search

DIST = config.ROOT / "frontend" / "dist"

# Built assets have their content's hash in their names, so they never change under a name.
ASSET_CACHE = "public, max-age=31536000, immutable"
API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"]


def database_url() -> str:
    """Postgres when DATABASE_URL is set (and ACCOUNTABLE_DB isn't), else the SQLite file."""
    return config.database_url() or db.sqlite_url(config.sqlite_path())


def create_app(dist: Path | None = DIST) -> FastAPI:
    """The app; `dist` is the built frontend to serve, if it exists."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # A missing or wrong setting stops startup here, with its name.
        config.supabase_url()
        config.timezone()
        engine = db.make_engine(database_url())
        db.startup(engine)
        app.state.engine = engine
        yield
        engine.dispose()

    # No /docs, /redoc or /openapi.json: the API's description isn't published (R82).
    app = FastAPI(title="Accountable", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    # Only requests addressed to this computer, or on Render to the service's own host name: a web
    # page can't reach the API by pointing its own domain here (DNS rebinding).
    # "testserver" is the test client's host.
    hosts = ["127.0.0.1", "localhost", "testserver"]
    if render_host := config.render_hostname():
        hosts.append(render_host)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)

    for module in (meta, me, organizations, contacts, deals, activities, dashboard, search):
        app.include_router(module.router, prefix="/api")

    @app.api_route("/api/{rest:path}", methods=API_METHODS, include_in_schema=False, name="api_not_found")
    def api_not_found(rest: str, me: CurrentPerson) -> None:
        """An unknown address under /api: 401 without a valid token, else 404, never the page."""
        raise HTTPException(status_code=404, detail="Not found")

    if dist is not None and (dist / "index.html").is_file():
        _serve_frontend(app, dist.resolve())
    return app


class _Assets(StaticFiles):
    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = ASSET_CACHE
        return response


def _serve_frontend(app: FastAPI, dist: Path) -> None:
    """The built frontend (§9): assets cached for a year; any other address gets index.html."""
    index = dist / "index.html"
    if (dist / "assets").is_dir():
        app.mount("/assets", _Assets(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def page(path: str) -> FileResponse:
        if path == "api" or path.startswith(("api/", "assets/")):
            raise HTTPException(status_code=404, detail="Not found")
        file = (dist / path).resolve()
        # A built file at the top level, such as the favicon; anything else is a page of the app.
        if path and file.is_file() and file.is_relative_to(dist):
            return FileResponse(file, headers={"Cache-Control": "no-cache"})
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


app = create_app()


def serve() -> None:
    """`npm start`: the built app the way Render runs it (R103), on the address config.listen_address() gives."""
    import sys

    import uvicorn

    if not (DIST / "index.html").is_file():
        sys.exit("The frontend isn't built yet: run npm run build first.")
    host, port = config.listen_address()
    uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    serve()
