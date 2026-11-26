from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

import config
from db import init_db
from routers import auth, reports, notifications, pings, claims

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(title="GLA Lost & Found", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API routers
app.include_router(auth.router)
app.include_router(reports.router)
app.include_router(notifications.router)
app.include_router(pings.router)
app.include_router(claims.router)
app.include_router(claims.completed_router)

# Static assets
has_react_dist = config.FRONTEND_DIST_DIR.exists() and (config.FRONTEND_DIST_DIR / "index.html").exists()

if has_react_dist:
    react_assets = config.FRONTEND_DIST_DIR / "assets"
    if react_assets.exists():
        app.mount("/assets", StaticFiles(directory=str(react_assets)), name="assets")

app.mount("/static", StaticFiles(directory=str(config.STATIC_DIR)), name="static")
static_assets = config.STATIC_DIR / "assets"
if static_assets.exists() and not has_react_dist:
    app.mount("/assets", StaticFiles(directory=str(static_assets)), name="assets")

# Dedicated endpoint for standalone classic HTML view
@app.get("/classic")
def get_classic_view():
    classic_file = config.STATIC_DIR / "index.html"
    if classic_file.exists():
        return FileResponse(str(classic_file))
    return {"message": "Classic static HTML not found."}

# SPA fallback — serves React production app (or static fallback)
@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if has_react_dist:
        potential_file = config.FRONTEND_DIST_DIR / full_path
        if potential_file.is_file():
            return FileResponse(str(potential_file))
        dist_index = config.FRONTEND_DIST_DIR / "index.html"
        if dist_index.exists():
            return FileResponse(str(dist_index))
            
    index_file = config.STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"message": "GLA Lost & Found API running. Frontend static index.html not yet built."}
