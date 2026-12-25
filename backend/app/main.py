import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from .database import engine, Base, SessionLocal
from .models import Truck
from .seed_data import reset_and_seed_database

from .api.dashboard import router as dashboard_router
from .api.trucks import router as trucks_router
from .api.shipments import router as shipments_router
from .api.disruptions import router as disruptions_router
from .api.simulations import router as simulations_router
from .api.drivers import router as drivers_router
from .api.analytics import router as analytics_router
from .api.demo import router as demo_router
from .api.prioritization import router as prioritization_router
from .api.live import router as live_router
from .services.live_tracker import live_tracker, live_tracker_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database tables
    Base.metadata.create_all(bind=engine)
    # Check if database has trucks, if not seed
    db = SessionLocal()
    try:
        truck_count = db.query(Truck).count()
        if truck_count == 0:
            reset_and_seed_database(db)
        live_tracker.sync_from_db(db, reset_positions=True)
    finally:
        db.close()

    tracker_task = asyncio.create_task(live_tracker_loop())
    try:
        yield
    finally:
        tracker_task.cancel()
        try:
            await tracker_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="FleetTwin AI — API",
    description="AI-assisted Logistics Digital Twin and Decision-Support Platform",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(dashboard_router)
app.include_router(trucks_router)
app.include_router(shipments_router)
app.include_router(disruptions_router)
app.include_router(simulations_router)
app.include_router(drivers_router)
app.include_router(analytics_router)
app.include_router(demo_router)
app.include_router(prioritization_router)
app.include_router(live_router)



@app.get("/api/health")
def health():
    return {"status": "ok", "app": "FleetTwin AI", "version": "1.0.0"}


# Serve built React frontend from frontend/dist (for single-server / Render / Docker deployment)
FRONTEND_DIST = (Path(__file__).resolve().parents[2] / "frontend" / "dist").resolve()

if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path.startswith("api/") or full_path == "api" or full_path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")

    if FRONTEND_DIST.is_dir():
        if full_path:
            candidate = (FRONTEND_DIST / full_path).resolve()
            if str(candidate).startswith(str(FRONTEND_DIST)) and candidate.is_file():
                return FileResponse(str(candidate))
        index_file = FRONTEND_DIST / "index.html"
        if index_file.is_file():
            return FileResponse(str(index_file))

    return {"status": "ok", "app": "FleetTwin AI API", "docs": "/docs"}


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)
