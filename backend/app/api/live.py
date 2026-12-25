from datetime import datetime
from typing import Optional, Dict, Any
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from ..database import get_db, SessionLocal
from ..models import Truck
from ..services.live_tracker import live_tracker

router = APIRouter(tags=["Live Tracking"])


class LiveControlRequest(BaseModel):
    is_running: Optional[bool] = None
    speed_multiplier: Optional[float] = Field(default=None, ge=0.5, le=10.0)


class TruckLocationUpdate(BaseModel):
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)
    speed_kmph: Optional[float] = Field(default=None, ge=0.0, le=200.0)
    heading: Optional[float] = Field(default=None, ge=0.0, le=360.0)


@router.get("/api/live/state", response_model=Dict[str, Any])
def get_live_state(db: Session = Depends(get_db)):
    live_tracker.sync_from_db(db, reset_positions=False)
    return live_tracker.get_snapshot()


@router.get("/api/live/geometries", response_model=Dict[str, Any])
def get_live_geometries():
    """Returns real road-snapped highway polylines (cached from OSRM)."""
    return live_tracker.get_all_geometries()


@router.post("/api/live/control", response_model=Dict[str, Any])
async def control_live_tracker(payload: LiveControlRequest):
    if payload.is_running is not None:
        live_tracker.is_running = payload.is_running
    if payload.speed_multiplier is not None:
        live_tracker.speed_multiplier = payload.speed_multiplier
    snapshot = live_tracker.get_snapshot()
    await live_tracker.broadcast(snapshot)
    return snapshot


@router.post("/api/trucks/{truck_id}/location", response_model=Dict[str, Any])
async def ingest_truck_location(
    truck_id: str,
    payload: TruckLocationUpdate,
    db: Session = Depends(get_db),
):
    """Ingests real phone GPS coordinates from the Driver Portal (or future AIS-140 trackers)."""
    truck = db.query(Truck).filter(Truck.id == truck_id).first()
    if not truck:
        raise HTTPException(status_code=404, detail=f"Truck '{truck_id}' not found.")

    truck.current_lat = payload.lat
    truck.current_lng = payload.lng
    truck.updated_at = datetime.utcnow()
    db.commit()

    updated = live_tracker.update_real_gps(
        truck_id=truck_id,
        lat=payload.lat,
        lng=payload.lng,
        speed_kmph=payload.speed_kmph,
        heading=payload.heading,
    )
    await live_tracker.broadcast(live_tracker.get_snapshot())
    return {"success": True, "truck_id": truck_id, "telemetry": updated}


@router.websocket("/ws/fleet")
async def fleet_websocket(websocket: WebSocket):
    await websocket.accept()
    live_tracker.clients.add(websocket)
    try:
        db = SessionLocal()
        try:
            live_tracker.sync_from_db(db, reset_positions=False)
        finally:
            db.close()
        await websocket.send_json(live_tracker.get_snapshot())
        while True:
            # Keep connection alive; ignore client pings
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        live_tracker.clients.discard(websocket)
