from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any
from ..database import get_db
from ..models import Truck, Driver, Shipment

router = APIRouter(prefix="/api/trucks", tags=["Trucks"])


@router.get("", response_model=List[Dict[str, Any]])
def list_trucks(db: Session = Depends(get_db)):
    trucks = db.query(Truck).all()
    results = []
    for t in trucks:
        driver = db.query(Driver).filter(Driver.id == t.driver_id).first()
        shipment = db.query(Shipment).filter(Shipment.id == t.assigned_shipment_id).first()
        results.append({
            "id": t.id,
            "model": t.model,
            "capacity_kg": t.capacity_kg,
            "current_load_kg": t.current_load_kg,
            "fuel_efficiency_kmpl": t.fuel_efficiency_kmpl,
            "fuel_price_per_l": t.fuel_price_per_l,
            "status": t.status,
            "current_location_name": t.current_location_name,
            "current_lat": t.current_lat,
            "current_lng": t.current_lng,
            "origin_name": t.origin_name,
            "destination_name": t.destination_name,
            "route_name": t.route_name,
            "assigned_shipment_id": t.assigned_shipment_id,
            "driver": {
                "id": driver.id,
                "name": driver.name,
                "phone": driver.phone,
                "rating": driver.rating,
                "status": driver.status,
            } if driver else None,
            "shipment": {
                "id": shipment.id,
                "tracking_number": shipment.tracking_number,
                "customer_name": shipment.customer_name,
                "cargo_weight_kg": shipment.cargo_weight_kg,
                "cargo_type": shipment.cargo_type,
                "original_eta": shipment.original_eta.isoformat(),
                "current_eta": shipment.current_eta.isoformat(),
                "delivery_deadline": shipment.delivery_deadline.isoformat(),
                "is_at_risk": shipment.is_at_risk or (shipment.current_eta > shipment.delivery_deadline),
                "status": shipment.status,
            } if shipment else None,
        })
    return results


@router.get("/{truck_id}", response_model=Dict[str, Any])
def get_truck_detail(truck_id: str, db: Session = Depends(get_db)):
    truck = db.query(Truck).filter(Truck.id == truck_id).first()
    if not truck:
        raise HTTPException(status_code=404, detail=f"Truck '{truck_id}' not found.")

    driver = db.query(Driver).filter(Driver.id == truck.driver_id).first()
    shipment = db.query(Shipment).filter(Shipment.id == truck.assigned_shipment_id).first()

    return {
        "id": truck.id,
        "model": truck.model,
        "capacity_kg": truck.capacity_kg,
        "current_load_kg": truck.current_load_kg,
        "fuel_efficiency_kmpl": truck.fuel_efficiency_kmpl,
        "fuel_price_per_l": truck.fuel_price_per_l,
        "status": truck.status,
        "current_location_name": truck.current_location_name,
        "current_lat": truck.current_lat,
        "current_lng": truck.current_lng,
        "origin_name": truck.origin_name,
        "destination_name": truck.destination_name,
        "route_name": truck.route_name,
        "assigned_shipment_id": truck.assigned_shipment_id,
        "driver": {
            "id": driver.id,
            "name": driver.name,
            "phone": driver.phone,
            "license_number": driver.license_number,
            "rating": driver.rating,
            "status": driver.status,
            "active_instructions": driver.active_instructions,
        } if driver else None,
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
            "is_at_risk": shipment.is_at_risk or (shipment.current_eta > shipment.delivery_deadline),
            "delay_impact_rate_per_min": shipment.delay_impact_rate_per_min,
            "last_update_note": shipment.last_update_note,
            "status": shipment.status,
        } if shipment else None,
    }
