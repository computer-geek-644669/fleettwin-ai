from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any
from ..database import get_db
from ..models import Shipment, Truck

router = APIRouter(prefix="/api/shipments", tags=["Shipments"])


@router.get("", response_model=List[Dict[str, Any]])
def list_shipments(db: Session = Depends(get_db)):
    shipments = db.query(Shipment).all()
    results = []
    for s in shipments:
        truck = db.query(Truck).filter(Truck.id == s.assigned_truck_id).first() if s.assigned_truck_id else None
        results.append({
            "id": s.id,
            "tracking_number": s.tracking_number,
            "customer_name": s.customer_name,
            "origin": s.origin,
            "destination": s.destination,
            "cargo_weight_kg": s.cargo_weight_kg,
            "cargo_type": s.cargo_type,
            "assigned_truck_id": s.assigned_truck_id,
            "truck_model": truck.model if truck else None,
            "status": s.status,
            "scheduled_departure": s.scheduled_departure.isoformat(),
            "original_eta": s.original_eta.isoformat(),
            "current_eta": s.current_eta.isoformat(),
            "delivery_deadline": s.delivery_deadline.isoformat(),
            "delay_impact_rate_per_min": s.delay_impact_rate_per_min,
            "is_at_risk": s.is_at_risk or (s.current_eta > s.delivery_deadline),
            "last_update_note": s.last_update_note,
        })
    return results
