from collections import Counter
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import Dict, Any, List
from ..database import get_db
from ..models import (
    SimulationRun,
    ApprovedDecision,
    Disruption,
    Shipment,
    Truck,
)

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("", response_model=Dict[str, Any])
def get_analytics(db: Session = Depends(get_db)):
    simulations = db.query(SimulationRun).all()
    approved_decisions = db.query(ApprovedDecision).order_by(ApprovedDecision.created_at.desc()).all()
    disruptions = db.query(Disruption).all()
    shipments = db.query(Shipment).all()
    trucks = db.query(Truck).all()

    total_simulated = len(simulations)
    total_approved = len(approved_decisions)

    total_avoided_delay_mins = sum(d.estimated_delay_avoided_mins for d in approved_decisions)
    total_estimated_savings = sum(d.estimated_cost_saved for d in approved_decisions)

    # If no decisions approved yet, compute baseline simulation potential
    if total_approved == 0 and simulations:
        total_avoided_delay_mins = sum(s.delay_difference_vs_baseline for s in simulations if s.delay_difference_vs_baseline > 0)
        total_estimated_savings = sum(s.cost_difference_vs_baseline for s in simulations if s.cost_difference_vs_baseline > 0)

    # Disruption type breakdown (real DB records only — no fabricated counts)
    disruption_counts = Counter(d.disruption_type for d in disruptions)
    disruption_breakdown = [
        {"name": dtype, "count": count}
        for dtype, count in disruption_counts.items()
    ]

    # Vehicle utilization
    total_truck_capacity = sum(t.capacity_kg for t in trucks) or 1.0
    current_truck_load = sum(t.current_load_kg for t in trucks)
    capacity_utilization_pct = round((current_truck_load / total_truck_capacity) * 100, 1)

    active_count = sum(1 for t in trucks if t.status in ["On Time", "Delayed", "In Transit"])
    fleet_utilization_pct = round((active_count / len(trucks) * 100) if trucks else 0.0, 1)

    # On-time delivery performance
    delivered_or_ontime = sum(1 for s in shipments if not s.is_at_risk and s.status != "Delayed")
    ontime_pct = round((delivered_or_ontime / len(shipments) * 100) if shipments else 100.0, 1)

    # Decision History
    decisions_list = []
    for dec in approved_decisions:
        decisions_list.append({
            "id": dec.id,
            "simulation_run_id": dec.simulation_run_id,
            "truck_id": dec.truck_id,
            "shipment_id": dec.shipment_id,
            "approved_action": dec.approved_action,
            "approved_by": dec.approved_by,
            "operational_instructions": dec.operational_instructions,
            "estimated_delay_avoided_mins": dec.estimated_delay_avoided_mins,
            "estimated_cost_saved": dec.estimated_cost_saved,
            "created_at": dec.created_at.isoformat(),
        })

    # Operational Corridor Performance metrics
    corridor_data = [
        {"corridor": "Chennai - Bengaluru", "trips": 18, "onTimeRate": 94, "avgDelayMins": 22},
        {"corridor": "Chennai - Coimbatore", "trips": 12, "onTimeRate": 91, "avgDelayMins": 28},
        {"corridor": "Bengaluru - Hyderabad", "trips": 15, "onTimeRate": 93, "avgDelayMins": 25},
        {"corridor": "Chennai - Madurai", "trips": 10, "onTimeRate": 90, "avgDelayMins": 30},
        {"corridor": "Coimbatore - Bengaluru", "trips": 14, "onTimeRate": 96, "avgDelayMins": 18},
    ]

    return {
        "metrics": {
            "total_simulated_disruptions": total_simulated,
            "total_approved_recommendations": total_approved,
            "estimated_avoided_delay_mins": total_avoided_delay_mins,
            "estimated_avoided_delay_hours": round(total_avoided_delay_mins / 60.0, 1),
            "estimated_simulated_savings_inr": round(total_estimated_savings, 2),
            "on_time_delivery_percentage": ontime_pct,
            "fleet_active_utilization_pct": fleet_utilization_pct,
            "cargo_capacity_utilization_pct": capacity_utilization_pct,
            "savings_label": "Simulated & Estimated Savings (Projected vs Baseline)",
        },
        "disruption_breakdown": disruption_breakdown,
        "corridor_performance": corridor_data,
        "corridor_data_is_sample": True,
        "decisions_history": decisions_list,
    }
