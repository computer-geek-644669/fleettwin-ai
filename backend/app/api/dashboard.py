from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Truck, Shipment, Disruption, OperationalEvent, SimulationRun, ApprovedDecision
from ..schemas import DashboardStats, OperationalEventResponse
from typing import List, Dict, Any

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("", response_model=Dict[str, Any])
def get_dashboard_data(db: Session = Depends(get_db)):
    trucks = db.query(Truck).all()
    shipments = db.query(Shipment).all()
    disruptions = db.query(Disruption).filter(Disruption.status == "Active").all()
    recent_events = (
        db.query(OperationalEvent)
        .order_by(OperationalEvent.created_at.desc())
        .limit(10)
        .all()
    )

    total_trucks = len(trucks)
    delayed_trucks = sum(1 for t in trucks if t.status in ["Delayed", "Disrupted"])
    available_trucks = sum(1 for t in trucks if t.status in ["Available", "Idle"])
    active_trucks = sum(1 for t in trucks if t.status in ["On Time", "Delayed", "In Transit"])

    active_shipments = [s for s in shipments if s.status in ["In Transit", "Delayed"]]
    at_risk_deliveries = sum(1 for s in active_shipments if s.is_at_risk or s.current_eta > s.delivery_deadline)

    # Calculate on-time delivery rate
    delivered_or_ontime = sum(1 for s in shipments if not s.is_at_risk and s.status != "Delayed")
    ontime_pct = round((delivered_or_ontime / len(shipments) * 100) if shipments else 100.0, 1)

    # Operating cost estimate based on active routes
    est_operating_cost = sum(
        (340.0 / max(t.fuel_efficiency_kmpl, 1.0)) * t.fuel_price_per_l
        for t in trucks if t.status in ["On Time", "Delayed"]
    )

    stats = {
        "total_trucks": total_trucks,
        "active_trucks": active_trucks,
        "available_trucks": available_trucks,
        "delayed_trucks": delayed_trucks,
        "active_shipments": len(active_shipments),
        "at_risk_deliveries": at_risk_deliveries,
        "estimated_daily_operating_cost": round(est_operating_cost, 2),
        "on_time_delivery_percentage": ontime_pct,
    }

    return {
        "stats": stats,
        "active_disruptions_count": len(disruptions),
        "recent_events": [
            {
                "id": e.id,
                "truck_id": e.truck_id,
                "event_type": e.event_type,
                "summary": e.summary,
                "details": e.details,
                "severity": e.severity,
                "created_at": e.created_at.isoformat(),
            }
            for e in recent_events
        ],
    }
