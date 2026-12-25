import uuid
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Dict, Any, List
from ..database import get_db
from ..models import Driver, Truck, Shipment, DriverReport, Disruption, OperationalEvent
from ..schemas import DriverReportCreate


router = APIRouter(prefix="/api/drivers", tags=["Drivers"])


@router.get("", response_model=List[Dict[str, Any]])
def list_drivers(db: Session = Depends(get_db)):
    drivers = db.query(Driver).all()
    results = []
    for d in drivers:
        truck = db.query(Truck).filter(Truck.driver_id == d.id).first()
        results.append({
            "id": d.id,
            "name": d.name,
            "phone": d.phone,
            "license_number": d.license_number,
            "rating": d.rating,
            "status": d.status,
            "assigned_truck_id": truck.id if truck else None,
            "assigned_truck_model": truck.model if truck else None,
        })
    return results


@router.get("/{driver_id}/assignments", response_model=Dict[str, Any])
def get_driver_assignments(driver_id: str, db: Session = Depends(get_db)):
    driver = db.query(Driver).filter(Driver.id == driver_id).first()
    if not driver:
        # Check if driver_id is a truck_id like "TN-07"
        truck = db.query(Truck).filter(Truck.id == driver_id).first()
        if truck and truck.driver_id:
            driver = db.query(Driver).filter(Driver.id == truck.driver_id).first()
        if not driver:
            raise HTTPException(status_code=404, detail=f"Driver '{driver_id}' not found.")

    truck = db.query(Truck).filter(Truck.driver_id == driver.id).first()
    shipment = None
    if truck and truck.assigned_shipment_id:
        shipment = db.query(Shipment).filter(Shipment.id == truck.assigned_shipment_id).first()

    return {
        "driver": {
            "id": driver.id,
            "name": driver.name,
            "phone": driver.phone,
            "license_number": driver.license_number,
            "rating": driver.rating,
            "status": driver.status,
            "active_instructions": driver.active_instructions or "Proceed on assigned route safely according to traffic laws.",
        },
        "truck": {
            "id": truck.id,
            "model": truck.model,
            "capacity_kg": truck.capacity_kg,
            "current_load_kg": truck.current_load_kg,
            "status": truck.status,
            "current_location_name": truck.current_location_name,
            "route_name": truck.route_name,
        } if truck else None,
        "shipment": {
            "id": shipment.id,
            "tracking_number": shipment.tracking_number,
            "customer_name": shipment.customer_name,
            "origin": shipment.origin,
            "destination": shipment.destination,
            "cargo_weight_kg": shipment.cargo_weight_kg,
            "cargo_type": shipment.cargo_type,
            "original_eta": shipment.original_eta.isoformat(),
            "current_eta": shipment.current_eta.isoformat(),
            "delivery_deadline": shipment.delivery_deadline.isoformat(),
            "is_at_risk": shipment.is_at_risk,
            "status": shipment.status,
            "last_update_note": shipment.last_update_note,
        } if shipment else None,
    }


@router.post("/reports", response_model=Dict[str, Any])
def submit_driver_report(payload: DriverReportCreate, db: Session = Depends(get_db)):
    location_clean = payload.location_name.strip()
    if not location_clean:
        raise HTTPException(status_code=400, detail="Location name cannot be empty.")

    driver = db.query(Driver).filter(Driver.id == payload.driver_id).first()
    if not driver:
        raise HTTPException(status_code=404, detail=f"Driver '{payload.driver_id}' not found.")
    truck = db.query(Truck).filter(Truck.id == payload.truck_id).first()
    if not truck:
        raise HTTPException(status_code=404, detail=f"Truck '{payload.truck_id}' not found.")

    report_id = f"REP-{uuid.uuid4().hex[:8].upper()}"
    report = DriverReport(
        id=report_id,
        driver_id=payload.driver_id,
        truck_id=payload.truck_id,
        incident_type=payload.incident_type.strip(),
        location_name=location_clean,
        estimated_delay_mins=payload.estimated_delay_mins,
        notes=(payload.notes or "").strip() or None,
        created_at=datetime.utcnow(),
    )
    db.add(report)

    # Automatically create a Disruption for Fleet Manager
    shipment = db.query(Shipment).filter(Shipment.id == truck.assigned_shipment_id).first() if truck.assigned_shipment_id else None

    # Update truck state
    truck.status = "Delayed"
    truck.current_location_name = location_clean

    if shipment:
        shipment.current_eta = shipment.original_eta + timedelta(minutes=payload.estimated_delay_mins)
        shipment.is_at_risk = shipment.current_eta > shipment.delivery_deadline
        shipment.status = "Delayed"
        shipment.last_update_note = f"Driver report: {payload.incident_type} at {location_clean} (+{payload.estimated_delay_mins} min delay)."

    disruption_id = f"DIS-{uuid.uuid4().hex[:8].upper()}"
    disruption = Disruption(
        id=disruption_id,
        truck_id=truck.id,
        shipment_id=shipment.id if shipment else None,
        disruption_type=payload.incident_type.strip(),
        location_name=location_clean,
        lat=truck.current_lat,
        lng=truck.current_lng,
        delay_minutes=payload.estimated_delay_mins,
        severity="High" if payload.estimated_delay_mins >= 90 else "Medium",
        description=f"Driver {driver.name} reported: {(payload.notes or '').strip() or payload.incident_type}",
        status="Active",
        reported_by=f"Driver {driver.name}",
        created_at=datetime.utcnow(),
    )
    db.add(disruption)

    # Log operational event
    event = OperationalEvent(
        id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
        truck_id=truck.id,
        event_type="DRIVER_INCIDENT_REPORTED",
        summary=f"Incident report by Driver for {truck.id}: {payload.incident_type}",
        details=f"Location: {location_clean}. Delay: +{payload.estimated_delay_mins} mins. {(payload.notes or '').strip()}",
        severity="WARNING",
        created_at=datetime.utcnow(),
    )

    db.add(event)
    db.commit()
    db.refresh(report)

    return {
        "success": True,
        "report_id": report.id,
        "disruption_id": disruption.id,
        "message": "Incident report logged and propagated to Fleet Disruption Center.",
        "created_at": report.created_at.isoformat(),
    }
