import uuid
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any
from ..database import get_db
from ..models import Disruption, Truck, Shipment, OperationalEvent
from ..schemas import DisruptionCreate

router = APIRouter(prefix="/api/disruptions", tags=["Disruptions"])



@router.get("", response_model=List[Dict[str, Any]])
def list_disruptions(db: Session = Depends(get_db)):
    disruptions = db.query(Disruption).order_by(Disruption.created_at.desc()).all()
    results = []
    for d in disruptions:
        truck = db.query(Truck).filter(Truck.id == d.truck_id).first()
        shipment = db.query(Shipment).filter(Shipment.id == d.shipment_id).first() if d.shipment_id else None
        results.append({
            "id": d.id,
            "truck_id": d.truck_id,
            "truck_model": truck.model if truck else None,
            "shipment_id": d.shipment_id,
            "customer_name": shipment.customer_name if shipment else None,
            "disruption_type": d.disruption_type,
            "location_name": d.location_name,
            "lat": d.lat,
            "lng": d.lng,
            "delay_minutes": d.delay_minutes,
            "severity": d.severity,
            "description": d.description,
            "status": d.status,
            "reported_by": d.reported_by,
            "created_at": d.created_at.isoformat(),
        })
    return results


@router.post("", response_model=Dict[str, Any])
def create_disruption(payload: DisruptionCreate, db: Session = Depends(get_db)):
    truck = db.query(Truck).filter(Truck.id == payload.truck_id).first()
    if not truck:
        raise HTTPException(status_code=404, detail=f"Truck '{payload.truck_id}' not found.")

    # Find affected shipment
    shipment = None
    if payload.shipment_id:
        shipment = db.query(Shipment).filter(Shipment.id == payload.shipment_id).first()
    elif truck.assigned_shipment_id:
        shipment = db.query(Shipment).filter(Shipment.id == truck.assigned_shipment_id).first()

    # Update truck state
    location_clean = payload.location_name.strip()
    if not location_clean:
        raise HTTPException(status_code=400, detail="Location name cannot be empty.")

    truck.status = "Delayed"
    truck.current_location_name = location_clean
    if payload.lat is not None and payload.lng is not None:
        truck.current_lat = payload.lat
        truck.current_lng = payload.lng

    # Update shipment ETA and check risk
    if shipment:
        shipment.current_eta = shipment.original_eta + timedelta(minutes=payload.delay_minutes)
        shipment.is_at_risk = shipment.current_eta > shipment.delivery_deadline
        shipment.status = "Delayed"
        shipment.last_update_note = f"Disruption detected: {payload.disruption_type} at {location_clean} (+{payload.delay_minutes} min delay)."

    disruption_id = f"DIS-{uuid.uuid4().hex[:8].upper()}"
    disruption = Disruption(
        id=disruption_id,
        truck_id=payload.truck_id,
        shipment_id=shipment.id if shipment else None,
        disruption_type=payload.disruption_type.strip(),
        location_name=location_clean,
        lat=payload.lat if payload.lat is not None else truck.current_lat,
        lng=payload.lng if payload.lng is not None else truck.current_lng,
        delay_minutes=payload.delay_minutes,
        severity=payload.severity,
        description=(payload.description or "").strip() or f"{payload.disruption_type} reported at {location_clean}.",
        status="Active",
        reported_by=payload.reported_by or "Fleet Manager",
        created_at=datetime.utcnow(),
    )
    db.add(disruption)

    # Log operational event
    event = OperationalEvent(
        id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
        truck_id=payload.truck_id,
        event_type="DISRUPTION_CREATED",
        summary=f"{payload.severity.upper()}: {payload.disruption_type} for {payload.truck_id}",
        details=f"Location: {payload.location_name}. Delay: +{payload.delay_minutes} mins. Reported by {payload.reported_by}.",
        severity="CRITICAL" if payload.severity in ["Critical", "High"] else "WARNING",
        created_at=datetime.utcnow(),
    )

    db.add(event)
    db.commit()
    db.refresh(disruption)

    return {
        "id": disruption.id,
        "truck_id": disruption.truck_id,
        "shipment_id": disruption.shipment_id,
        "disruption_type": disruption.disruption_type,
        "location_name": disruption.location_name,
        "lat": disruption.lat,
        "lng": disruption.lng,
        "delay_minutes": disruption.delay_minutes,
        "severity": disruption.severity,
        "description": disruption.description,
        "status": disruption.status,
        "reported_by": disruption.reported_by,
        "created_at": disruption.created_at.isoformat(),
    }
