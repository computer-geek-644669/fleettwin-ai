import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Dict, Any, List
from ..database import get_db
from ..models import (
    Truck,
    Driver,
    Shipment,
    Disruption,
    SimulationRun,
    SimulationOption,
    ApprovedDecision,
    OperationalEvent,
)
from ..schemas import SimulationRequest, SimulationApproveRequest
from ..simulation.engine import calculate_simulation_options
from ..simulation.optimizer import optimize_simulation_options
from ..simulation.explainer import generate_ai_explanation
from ..services.live_tracker import live_tracker

router = APIRouter(prefix="/api/simulations", tags=["Simulations"])


@router.post("", response_model=Dict[str, Any])
def run_simulation(payload: SimulationRequest, db: Session = Depends(get_db)):
    truck = db.query(Truck).filter(Truck.id == payload.truck_id).first()
    if not truck:
        raise HTTPException(status_code=404, detail=f"Truck '{payload.truck_id}' not found.")

    shipment_id = payload.shipment_id or truck.assigned_shipment_id
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first() if shipment_id else None
    if not shipment:
        raise HTTPException(status_code=400, detail=f"No active shipment found for truck '{payload.truck_id}'.")

    # Linked disruption if any
    disruption = None
    if payload.disruption_id:
        disruption = db.query(Disruption).filter(Disruption.id == payload.disruption_id).first()
    else:
        disruption = (
            db.query(Disruption)
            .filter(Disruption.truck_id == payload.truck_id, Disruption.status == "Active")
            .order_by(Disruption.created_at.desc())
            .first()
        )

    # Effective parameters (user override or fallback to fleet defaults)
    # Use explicit `is not None` so 0 is respected!
    delay_minutes = payload.delay_minutes if payload.delay_minutes is not None else (disruption.delay_minutes if disruption else 180)
    fuel_price = payload.fuel_price if payload.fuel_price is not None else truck.fuel_price_per_l
    fuel_efficiency = payload.fuel_efficiency if payload.fuel_efficiency is not None else truck.fuel_efficiency_kmpl
    delay_impact_rate = payload.delay_impact_rate if payload.delay_impact_rate is not None else shipment.delay_impact_rate_per_min
    transfer_handling_time_mins = payload.transfer_handling_time_mins if payload.transfer_handling_time_mins is not None else 45
    additional_route_distance_km = payload.additional_route_distance_km if payload.additional_route_distance_km is not None else 38.0

    # Fetch candidate trucks for Option C reassignment
    candidate_trucks = db.query(Truck).all()

    # Calculate 3 options
    calculated_options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=candidate_trucks,
        delay_minutes=delay_minutes,
        fuel_price=fuel_price,
        fuel_efficiency=fuel_efficiency,
        delay_impact_rate=delay_impact_rate,
        transfer_handling_time_mins=transfer_handling_time_mins,
        additional_route_distance_km=additional_route_distance_km,
    )

    # Run deterministic optimizer
    best_option, cost_diff, delay_diff, reason = optimize_simulation_options(calculated_options)

    # Generate Explainable AI metadata
    disruption_type = disruption.disruption_type if disruption else "Traffic congestion"
    location_name = disruption.location_name if disruption else truck.current_location_name
    ai_explanation = generate_ai_explanation(
        disruption_type=disruption_type,
        location_name=location_name,
        truck_id=truck.id,
        shipment_id=shipment.id,
        delay_minutes=delay_minutes,
        options=calculated_options,
        recommended_option=best_option,
        fuel_price=fuel_price,
        delay_impact_rate=delay_impact_rate,
    )

    # Persist simulation run and options
    sim_run_id = f"SIM-{uuid.uuid4().hex[:8].upper()}"
    sim_run = SimulationRun(
        id=sim_run_id,
        disruption_id=disruption.id if disruption else None,
        truck_id=truck.id,
        shipment_id=shipment.id,
        delay_minutes=delay_minutes,
        fuel_price=fuel_price,
        fuel_efficiency=fuel_efficiency,
        delay_impact_rate=delay_impact_rate,
        transfer_handling_time_mins=transfer_handling_time_mins,
        additional_route_distance_km=additional_route_distance_km,
        recommended_option_id=best_option.option_code,
        recommended_action=best_option.title,
        recommendation_reason=reason,
        cost_difference_vs_baseline=cost_diff,
        delay_difference_vs_baseline=delay_diff,
        status="Completed",
        created_at=datetime.utcnow(),
    )
    db.add(sim_run)

    persisted_options = []
    for opt in calculated_options:
        opt_id = f"OPT-{sim_run_id}-{opt.option_code}"
        db_opt = SimulationOption(
            id=opt_id,
            simulation_run_id=sim_run_id,
            option_code=opt.option_code,
            title=opt.title,
            description=opt.description,
            is_feasible=opt.is_feasible,
            infeasible_reason=opt.infeasible_reason,
            estimated_delay_minutes=opt.estimated_delay_minutes,
            projected_eta=opt.projected_eta,
            additional_distance_km=opt.additional_distance_km,
            additional_fuel_cost=opt.additional_fuel_cost,
            additional_toll_cost=opt.additional_toll_cost,
            transfer_cost=opt.transfer_cost,
            total_incremental_operating_cost=opt.total_incremental_operating_cost,
            late_delivery_penalty_impact=opt.late_delivery_penalty_impact,
            total_estimated_impact=opt.total_estimated_impact,
            is_recommended=opt.is_recommended,
            reassigned_truck_id=opt.reassigned_truck_id,
            alternative_route_name=opt.alternative_route_name,
        )
        db.add(db_opt)
        persisted_options.append({
            "id": opt_id,
            "option_code": opt.option_code,
            "title": opt.title,
            "description": opt.description,
            "is_feasible": opt.is_feasible,
            "infeasible_reason": opt.infeasible_reason,
            "estimated_delay_minutes": opt.estimated_delay_minutes,
            "projected_eta": opt.projected_eta.isoformat(),
            "additional_distance_km": opt.additional_distance_km,
            "additional_fuel_cost": opt.additional_fuel_cost,
            "additional_toll_cost": opt.additional_toll_cost,
            "transfer_cost": opt.transfer_cost,
            "total_incremental_operating_cost": opt.total_incremental_operating_cost,
            "late_delivery_penalty_impact": opt.late_delivery_penalty_impact,
            "total_estimated_impact": opt.total_estimated_impact,
            "is_recommended": opt.is_recommended,
            "reassigned_truck_id": opt.reassigned_truck_id,
            "alternative_route_name": opt.alternative_route_name,
        })

    # Log operational event
    event = OperationalEvent(
        id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
        truck_id=truck.id,
        event_type="SIMULATION_RUN",
        summary=f"What-If simulation evaluated 3 options for {truck.id}",
        details=f"Best action: {best_option.title}. Projected impact savings: ₹{cost_diff:,.2f}.",
        severity="INFO",
        created_at=datetime.utcnow(),
    )
    db.add(event)
    db.commit()

    return {
        "id": sim_run.id,
        "disruption_id": sim_run.disruption_id,
        "truck_id": sim_run.truck_id,
        "shipment_id": sim_run.shipment_id,
        "delay_minutes": sim_run.delay_minutes,
        "fuel_price": sim_run.fuel_price,
        "fuel_efficiency": sim_run.fuel_efficiency,
        "delay_impact_rate": sim_run.delay_impact_rate,
        "transfer_handling_time_mins": sim_run.transfer_handling_time_mins,
        "additional_route_distance_km": sim_run.additional_route_distance_km,
        "recommended_option_id": best_option.option_code,
        "recommended_action": best_option.title,
        "recommendation_reason": reason,
        "cost_difference_vs_baseline": cost_diff,
        "delay_difference_vs_baseline": delay_diff,
        "status": sim_run.status,
        "created_at": sim_run.created_at.isoformat(),
        "options": persisted_options,
        "ai_explanation": ai_explanation,
    }



@router.get("/{sim_id}", response_model=Dict[str, Any])
def get_simulation(sim_id: str, db: Session = Depends(get_db)):
    sim = db.query(SimulationRun).filter(SimulationRun.id == sim_id).first()
    if not sim:
        raise HTTPException(status_code=404, detail=f"Simulation '{sim_id}' not found.")

    options = db.query(SimulationOption).filter(SimulationOption.simulation_run_id == sim_id).all()
    return {
        "id": sim.id,
        "disruption_id": sim.disruption_id,
        "truck_id": sim.truck_id,
        "shipment_id": sim.shipment_id,
        "delay_minutes": sim.delay_minutes,
        "fuel_price": sim.fuel_price,
        "fuel_efficiency": sim.fuel_efficiency,
        "delay_impact_rate": sim.delay_impact_rate,
        "recommended_option_id": sim.recommended_option_id,
        "recommended_action": sim.recommended_action,
        "recommendation_reason": sim.recommendation_reason,
        "cost_difference_vs_baseline": sim.cost_difference_vs_baseline,
        "delay_difference_vs_baseline": sim.delay_difference_vs_baseline,
        "status": sim.status,
        "created_at": sim.created_at.isoformat(),
        "options": [
            {
                "id": opt.id,
                "option_code": opt.option_code,
                "title": opt.title,
                "description": opt.description,
                "is_feasible": opt.is_feasible,
                "infeasible_reason": opt.infeasible_reason,
                "estimated_delay_minutes": opt.estimated_delay_minutes,
                "projected_eta": opt.projected_eta.isoformat() if opt.projected_eta else None,
                "additional_distance_km": opt.additional_distance_km,
                "additional_fuel_cost": opt.additional_fuel_cost,
                "additional_toll_cost": opt.additional_toll_cost,
                "transfer_cost": opt.transfer_cost,
                "total_incremental_operating_cost": opt.total_incremental_operating_cost,
                "late_delivery_penalty_impact": opt.late_delivery_penalty_impact,
                "total_estimated_impact": opt.total_estimated_impact,
                "is_recommended": opt.is_recommended,
                "reassigned_truck_id": opt.reassigned_truck_id,
                "alternative_route_name": opt.alternative_route_name,
            }
            for opt in options
        ],
    }


@router.post("/{sim_id}/approve", response_model=Dict[str, Any])
async def approve_simulation_recommendation(
    sim_id: str,
    payload: SimulationApproveRequest,
    db: Session = Depends(get_db),
):
    sim = db.query(SimulationRun).filter(SimulationRun.id == sim_id).first()
    if not sim:
        raise HTTPException(status_code=404, detail=f"Simulation '{sim_id}' not found.")

    if sim.status == "Approved":
        raise HTTPException(status_code=409, detail="This simulation decision has already been approved.")

    # Find the chosen option (can be by option ID or option code)
    chosen_opt = (
        db.query(SimulationOption)
        .filter(
            SimulationOption.simulation_run_id == sim_id,
            (SimulationOption.id == payload.option_id) | (SimulationOption.option_code == payload.option_id),
        )
        .first()
    )
    if not chosen_opt:
        raise HTTPException(status_code=404, detail="Specified simulation option not found.")

    if not chosen_opt.is_feasible:
        raise HTTPException(status_code=400, detail="Cannot approve an infeasible option.")

    truck = db.query(Truck).filter(Truck.id == sim.truck_id).first()
    if not truck:
        raise HTTPException(status_code=404, detail=f"Truck '{sim.truck_id}' not found.")
    shipment = db.query(Shipment).filter(Shipment.id == sim.shipment_id).first() if sim.shipment_id else None
    driver = db.query(Driver).filter(Driver.id == truck.driver_id).first() if truck.driver_id else None

    # Fetch disruption info for dynamic instructions
    linked_disruption = None
    if sim.disruption_id:
        linked_disruption = db.query(Disruption).filter(Disruption.id == sim.disruption_id).first()
    if not linked_disruption:
        linked_disruption = (
            db.query(Disruption)
            .filter(Disruption.truck_id == truck.id, Disruption.status == "Active")
            .order_by(Disruption.created_at.desc())
            .first()
        )
    disruption_location = linked_disruption.location_name if linked_disruption else truck.current_location_name

    # Validate Option C reassignment is still feasible before mutating fleet state
    reassigned_truck = None
    if chosen_opt.option_code == "OPTION_C":
        reassigned_truck = db.query(Truck).filter(Truck.id == chosen_opt.reassigned_truck_id).first()
        if not reassigned_truck:
            raise HTTPException(status_code=400, detail=f"Reassignment truck '{chosen_opt.reassigned_truck_id}' no longer exists.")
        if reassigned_truck.status not in ["Available", "Idle"] or reassigned_truck.assigned_shipment_id:
            raise HTTPException(
                status_code=409,
                detail=f"Truck '{reassigned_truck.id}' is no longer available for reassignment. Re-run the simulation.",
            )
        if shipment and reassigned_truck.capacity_kg < shipment.cargo_weight_kg:
            raise HTTPException(
                status_code=400,
                detail=f"Truck '{reassigned_truck.id}' has insufficient capacity for this shipment.",
            )

    operational_instruction = ""

    if chosen_opt.option_code == "OPTION_B":
        # Reroute approved!
        truck.status = "On Time"
        truck.route_name = f"Alternative: {chosen_opt.alternative_route_name or 'SH-58 Bypass'}"
        eta_str = chosen_opt.projected_eta.strftime('%I:%M %p') if chosen_opt.projected_eta else 'TBD'
        if shipment and chosen_opt.projected_eta:
            shipment.current_eta = chosen_opt.projected_eta
            shipment.is_at_risk = shipment.current_eta > shipment.delivery_deadline
            shipment.status = "In Transit"
            shipment.last_update_note = f"Diverted via {truck.route_name}. Avoids disruption at {disruption_location}. ETA: {eta_str}."

        operational_instruction = (
            f"ACTION APPROVED BY MANAGER: Divert immediately to {chosen_opt.alternative_route_name or 'SH-58 Bypass Corridor'}. "
            f"Avoid disruption at {disruption_location}. New projected arrival is {eta_str}. Safe driving."
        )

    elif chosen_opt.option_code == "OPTION_C":
        # Reassignment approved!
        reassigned_driver = db.query(Driver).filter(Driver.id == reassigned_truck.driver_id).first() if reassigned_truck.driver_id else None
        eta_str = chosen_opt.projected_eta.strftime('%I:%M %p') if chosen_opt.projected_eta else 'TBD'

        if shipment and chosen_opt.projected_eta:
            # Shift shipment to new vehicle
            shipment.assigned_truck_id = reassigned_truck.id
            shipment.current_eta = chosen_opt.projected_eta
            shipment.is_at_risk = shipment.current_eta > shipment.delivery_deadline
            shipment.status = "In Transit"
            shipment.last_update_note = f"Transferred to {reassigned_truck.id} at staging terminal. New ETA: {eta_str}."

            reassigned_truck.status = "On Time"
            reassigned_truck.assigned_shipment_id = shipment.id
            reassigned_truck.current_load_kg = shipment.cargo_weight_kg
            reassigned_truck.origin_name = shipment.origin
            reassigned_truck.destination_name = shipment.destination
            reassigned_truck.route_name = f"Rescue Transfer: {shipment.origin} to {shipment.destination}"

            truck.status = "Available"
            truck.assigned_shipment_id = None
            truck.current_load_kg = 0.0
            truck.route_name = "Standby / Shipment Reassigned"

            if driver:
                driver.status = "Available"
            if reassigned_driver:
                reassigned_driver.status = "On Duty"
                reassigned_driver.active_instructions = (
                    f"ACTION APPROVED BY MANAGER: Receive transshipment {shipment.tracking_number} ({shipment.cargo_weight_kg:,.0f} kg) "
                    f"from {truck.id} at transshipment point. Proceed to {shipment.destination}. Target ETA: {eta_str}."
                )

        operational_instruction = (
            f"ACTION APPROVED BY MANAGER: Cargo transfer authorized to vehicle {chosen_opt.reassigned_truck_id}. "
            f"Pull into nearest cross-dock facility for cargo transfer."
        )

    else:
        # Option A approved (Continue route)
        truck.status = "Delayed"
        if shipment:
            if chosen_opt.projected_eta:
                shipment.current_eta = chosen_opt.projected_eta
                shipment.is_at_risk = shipment.current_eta > shipment.delivery_deadline
            else:
                shipment.is_at_risk = True
            shipment.status = "Delayed"
            shipment.last_update_note = f"Continuing on primary corridor. Estimated delay: {chosen_opt.estimated_delay_minutes} mins."

        operational_instruction = (
            f"ACTION APPROVED BY MANAGER: Proceed along current route through delay at {disruption_location}. Maintain safety speed and report hourly checkpoints."
        )

    # Resolve linked disruption and any active disruptions on the same truck when approved
    if linked_disruption:
        linked_disruption.status = "Resolved"
    if chosen_opt.option_code in ["OPTION_B", "OPTION_C"]:
        active_for_truck = db.query(Disruption).filter(
            Disruption.truck_id == truck.id,
            Disruption.status == "Active",
        ).all()
        for d in active_for_truck:
            d.status = "Resolved"

    if payload.custom_instructions:
        operational_instruction += f" [Manager Note: {payload.custom_instructions}]"

    if driver:
        driver.active_instructions = operational_instruction

    # Mark simulation as approved
    sim.status = "Approved"

    # Compute savings
    opt_a = db.query(SimulationOption).filter(
        SimulationOption.simulation_run_id == sim_id,
        SimulationOption.option_code == "OPTION_A",
    ).first()
    cost_saved = round(opt_a.total_estimated_impact - chosen_opt.total_estimated_impact, 2) if opt_a else 0.0
    delay_avoided = (opt_a.estimated_delay_minutes - chosen_opt.estimated_delay_minutes) if opt_a else 0

    decision = ApprovedDecision(
        id=f"DEC-{uuid.uuid4().hex[:8].upper()}",
        simulation_run_id=sim_id,
        option_id=chosen_opt.id,
        truck_id=truck.id,
        shipment_id=shipment.id if shipment else None,
        approved_by=payload.approved_by or "Fleet Operations Manager",
        approved_action=chosen_opt.title,
        operational_instructions=operational_instruction,
        estimated_delay_avoided_mins=delay_avoided,
        estimated_cost_saved=cost_saved,
        created_at=datetime.utcnow(),
    )
    db.add(decision)

    # Log operational event
    event = OperationalEvent(
        id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
        truck_id=truck.id,
        event_type="DECISION_APPROVED",
        summary=f"Decision approved for {truck.id}: {chosen_opt.title}",
        details=f"Estimated delay avoided: {delay_avoided} mins. Net impact savings: ₹{cost_saved:,.2f}. Driver notified.",
        severity="SUCCESS",
        created_at=datetime.utcnow(),
    )

    db.add(event)
    db.commit()
    db.refresh(decision)

    live_tracker.sync_from_db(db, reset_positions=False)
    await live_tracker.broadcast(live_tracker.get_snapshot())

    return {
        "success": True,
        "decision_id": decision.id,
        "approved_action": decision.approved_action,
        "truck_id": decision.truck_id,
        "operational_instructions": decision.operational_instructions,
        "estimated_delay_avoided_mins": decision.estimated_delay_avoided_mins,
        "estimated_cost_saved": decision.estimated_cost_saved,
        "updated_truck_status": truck.status,
        "created_at": decision.created_at.isoformat(),
    }
