import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Dict, Any, List
from ..database import get_db
from ..models import Route
from ..seed_data import reset_and_seed_database, trigger_demo_disruption
from ..services.live_tracker import live_tracker

router = APIRouter(prefix="/api", tags=["Demo & System"])


@router.post("/demo/trigger", response_model=Dict[str, Any])
async def api_trigger_demo(db: Session = Depends(get_db)):
    disruption = trigger_demo_disruption(db)
    if not disruption:
        return {"success": False, "message": "Failed to trigger demo disruption."}

    live_tracker.sync_from_db(db, reset_positions=False)
    live_tracker.set_truck_standstill(disruption.truck_id, disruption.lat, disruption.lng)
    await live_tracker.broadcast(live_tracker.get_snapshot())

    return {
        "success": True,
        "message": "Chennai–Bengaluru 180-min Disruption Triggered on TN-07",
        "disruption": {
            "id": disruption.id,
            "truck_id": disruption.truck_id,
            "shipment_id": disruption.shipment_id,
            "delay_minutes": disruption.delay_minutes,
            "location_name": disruption.location_name,
            "disruption_type": disruption.disruption_type,
            "severity": disruption.severity,
        },
    }


@router.post("/demo/reset", response_model=Dict[str, Any])
async def api_reset_demo(db: Session = Depends(get_db)):
    reset_and_seed_database(db)
    live_tracker.sync_from_db(db, reset_positions=True)
    await live_tracker.broadcast(live_tracker.get_snapshot())
    return {
        "success": True,
        "message": "Demo fleet database has been reset to default clean operational state.",
    }


@router.get("/routes", response_model=List[Dict[str, Any]])
def list_routes(db: Session = Depends(get_db)):
    routes = db.query(Route).all()
    results = []
    for r in routes:
        try:
            waypoints = json.loads(r.waypoints_json)
        except Exception:
            waypoints = []
        results.append({
            "id": r.id,
            "name": r.name,
            "origin": r.origin,
            "destination": r.destination,
            "total_distance_km": r.total_distance_km,
            "standard_duration_mins": r.standard_duration_mins,
            "estimated_toll_cost": r.estimated_toll_cost,
            "is_alternative": r.is_alternative,
            "waypoints": waypoints,
        })
    return results
