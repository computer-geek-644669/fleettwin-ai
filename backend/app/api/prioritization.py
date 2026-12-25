from datetime import datetime
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from ..database import get_db
from ..models import Truck, Shipment, Disruption
from ..schemas import (
    PrioritizationEvaluationRequest,
    PrioritizationEvaluationResponse,
    PrioritizedDeliverySchema,
)
from ..simulation.prioritization import (
    evaluate_affected_delivery,
    rank_and_allocate_rescues,
    DEFAULT_WEIGHTS,
    PrioritizedDelivery,
)

router = APIRouter(prefix="/api/prioritization", tags=["Fleet Prioritization"])


def run_fleet_evaluation(
    db: Session,
    available_rescue_resources: Optional[int] = None,
    fuel_price_override: Optional[float] = None,
    delay_impact_rate_override: Optional[float] = None,
) -> PrioritizationEvaluationResponse:
    # 1. Fetch fleet candidate trucks
    all_trucks = db.query(Truck).all()

    # 2. Determine available rescue resources from fleet if not overridden
    # Available trucks are idle/available trucks that can be assigned to rescues
    fleet_available_count = sum(1 for t in all_trucks if t.status in ["Available", "Idle"])
    effective_resources = (
        max(0, int(available_rescue_resources))
        if available_rescue_resources is not None
        else fleet_available_count
    )

    # 3. Identify all affected trucks & shipments
    # A truck/shipment is affected if:
    # - Truck status is "Delayed" or "Disrupted"
    # - There is an active Disruption
    # - Shipment is "Delayed", "is_at_risk" is True, or current_eta > delivery_deadline
    active_disruptions = (
        db.query(Disruption)
        .filter(Disruption.status == "Active")
        .all()
    )
    disruption_by_truck = {d.truck_id: d for d in active_disruptions}
    disruption_by_shipment = {d.shipment_id: d for d in active_disruptions if d.shipment_id}

    affected_pairs = []  # tuples of (truck, shipment, disruption)
    seen_truck_ids = set()

    for t in all_trucks:
        # Check if truck has an assigned shipment
        shipment = None
        if t.assigned_shipment_id:
            shipment = db.query(Shipment).filter(Shipment.id == t.assigned_shipment_id).first()

        # Check disruption
        disruption = disruption_by_truck.get(t.id)

        is_affected = False
        if disruption:
            is_affected = True
        elif t.status in ["Delayed", "Disrupted"]:
            is_affected = True
        elif shipment and (shipment.status == "Delayed" or shipment.is_at_risk or shipment.current_eta > shipment.delivery_deadline):
            is_affected = True

        if is_affected and shipment:
            affected_pairs.append((t, shipment, disruption))
            seen_truck_ids.add(t.id)

    # Also check any active shipments not covered above that are delayed/at-risk
    active_shipments = db.query(Shipment).filter(Shipment.status.in_(["In Transit", "Delayed"])).all()
    for s in active_shipments:
        if s.assigned_truck_id and s.assigned_truck_id not in seen_truck_ids:
            disruption = disruption_by_shipment.get(s.id)
            if disruption or s.status == "Delayed" or s.is_at_risk or s.current_eta > s.delivery_deadline:
                truck = next((trk for trk in all_trucks if trk.id == s.assigned_truck_id), None)
                if truck:
                    affected_pairs.append((truck, s, disruption))
                    seen_truck_ids.add(truck.id)

    # 4. Evaluate each affected delivery
    evaluations: List[PrioritizedDelivery] = []
    for truck, shipment, disruption in affected_pairs:
        eval_item = evaluate_affected_delivery(
            truck=truck,
            shipment=shipment,
            disruption=disruption,
            candidate_trucks=all_trucks,
            weights=DEFAULT_WEIGHTS,
            fuel_price_override=fuel_price_override,
            delay_impact_rate_override=delay_impact_rate_override,
        )
        evaluations.append(eval_item)

    # 5. Rank and allocate rescue resources
    ranked = rank_and_allocate_rescues(
        evaluations=evaluations,
        available_rescue_resources=effective_resources,
    )

    recommended_count = sum(1 for d in ranked if d.is_recommended)
    lower_priority_count = sum(1 for d in ranked if not d.is_recommended and d.is_feasible_for_rescue)
    infeasible_count = sum(1 for d in ranked if not d.is_feasible_for_rescue)

    return PrioritizationEvaluationResponse(
        total_affected_deliveries=len(ranked),
        available_rescue_resources=effective_resources,
        recommended_rescues_count=recommended_count,
        lower_priority_count=lower_priority_count,
        infeasible_count=infeasible_count,
        active_weights=DEFAULT_WEIGHTS,
        deliveries=[PrioritizedDeliverySchema(**d.model_dump()) for d in ranked],
        evaluated_at=datetime.utcnow().isoformat(),
    )


@router.get("", response_model=PrioritizationEvaluationResponse)
def get_fleet_priorities(
    available_resources: Optional[int] = Query(None, description="Override number of available rescue trucks"),
    fuel_price: Optional[float] = Query(None, description="Override diesel fuel price per liter"),
    delay_impact_rate: Optional[float] = Query(None, description="Override penalty impact rate per min"),
    db: Session = Depends(get_db),
):
    return run_fleet_evaluation(
        db=db,
        available_rescue_resources=available_resources,
        fuel_price_override=fuel_price,
        delay_impact_rate_override=delay_impact_rate,
    )


@router.post("/evaluate", response_model=PrioritizationEvaluationResponse)
def evaluate_priorities_post(
    payload: PrioritizationEvaluationRequest,
    db: Session = Depends(get_db),
):
    return run_fleet_evaluation(
        db=db,
        available_rescue_resources=payload.available_rescue_resources,
        fuel_price_override=payload.fuel_price_override,
        delay_impact_rate_override=payload.delay_impact_rate_override,
    )
