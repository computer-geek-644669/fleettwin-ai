from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional
from pydantic import BaseModel


class CalculatedOption(BaseModel):
    option_code: str
    title: str
    description: str
    is_feasible: bool
    infeasible_reason: Optional[str] = None
    estimated_delay_minutes: int
    projected_eta: datetime
    additional_distance_km: float
    additional_fuel_cost: float
    additional_toll_cost: float
    transfer_cost: float
    total_incremental_operating_cost: float
    late_delivery_penalty_impact: float
    total_estimated_impact: float
    is_recommended: bool = False
    reassigned_truck_id: Optional[str] = None
    alternative_route_name: Optional[str] = None


def calculate_simulation_options(
    truck: Any,
    shipment: Any,
    candidate_trucks: List[Any],
    delay_minutes: int = 180,
    fuel_price: float = 96.0,
    fuel_efficiency: float = 3.8,
    delay_impact_rate: float = 25.0,
    transfer_handling_time_mins: int = 45,
    additional_route_distance_km: float = 38.0,
) -> List[CalculatedOption]:
    """
    Deterministically calculates three operational options in response to a disruption:
    - Option A: Continue Existing Route
    - Option B: Take Alternative Route
    - Option C: Reassign Shipment to another vehicle
    """
    options: List[CalculatedOption] = []
    original_eta = shipment.original_eta if hasattr(shipment, "original_eta") else datetime.utcnow()
    deadline = shipment.delivery_deadline if hasattr(shipment, "delivery_deadline") else (original_eta + timedelta(minutes=30))
    cargo_weight = shipment.cargo_weight_kg if hasattr(shipment, "cargo_weight_kg") else 14000.0

    # ---------------------------------------------------------
    # Option A: Continue Existing Route
    # ---------------------------------------------------------
    delay_a = delay_minutes
    eta_a = original_eta + timedelta(minutes=delay_a)
    late_minutes_a = max(0, int((eta_a - deadline).total_seconds() / 60))
    late_penalty_a = round(late_minutes_a * delay_impact_rate, 2)
    oper_cost_a = 0.0
    total_impact_a = round(oper_cost_a + late_penalty_a, 2)

    options.append(CalculatedOption(
        option_code="OPTION_A",
        title="Option A: Continue Existing Route",
        description=f"Remain on primary corridor through congestion/delay. Incurs {delay_a} min delivery delay with zero additional route detour costs.",
        is_feasible=True,
        infeasible_reason=None,
        estimated_delay_minutes=delay_a,
        projected_eta=eta_a,
        additional_distance_km=0.0,
        additional_fuel_cost=0.0,
        additional_toll_cost=0.0,
        transfer_cost=0.0,
        total_incremental_operating_cost=oper_cost_a,
        late_delivery_penalty_impact=late_penalty_a,
        total_estimated_impact=total_impact_a,
        is_recommended=False,
    ))

    # ---------------------------------------------------------
    # Option B: Take Alternative Route (e.g. NH-44 / SH-58 Bypass)
    # ---------------------------------------------------------
    # Detour takes some travel time, but avoids the heavy standstill delay
    # Approx detour travel time: 48 km/h average speed on state bypass
    detour_travel_time_mins = int(round((additional_route_distance_km / 45.0) * 60)) + 15
    delay_b = detour_travel_time_mins
    eta_b = original_eta + timedelta(minutes=delay_b)
    late_minutes_b = max(0, int((eta_b - deadline).total_seconds() / 60))
    late_penalty_b = round(late_minutes_b * delay_impact_rate, 2)

    fuel_consumed_b = additional_route_distance_km / max(fuel_efficiency, 1.0)
    fuel_cost_b = round(fuel_consumed_b * fuel_price, 2)
    toll_cost_b = 450.0  # State highway / outer bypass toll
    oper_cost_b = round(fuel_cost_b + toll_cost_b, 2)
    total_impact_b = round(oper_cost_b + late_penalty_b, 2)

    options.append(CalculatedOption(
        option_code="OPTION_B",
        title="Option B: Take Alternative Route (Bypass Corridor)",
        description=f"Divert via outer state highway/bypass corridor (+{additional_route_distance_km} km). Drastically cuts delay to {delay_b} mins, bypassing standstill.",
        is_feasible=True,
        infeasible_reason=None,
        estimated_delay_minutes=delay_b,
        projected_eta=eta_b,
        additional_distance_km=additional_route_distance_km,
        additional_fuel_cost=fuel_cost_b,
        additional_toll_cost=toll_cost_b,
        transfer_cost=0.0,
        total_incremental_operating_cost=oper_cost_b,
        late_delivery_penalty_impact=late_penalty_b,
        total_estimated_impact=total_impact_b,
        is_recommended=False,
        alternative_route_name="SH-58 / Ranipet Bypass Route",
    ))

    # ---------------------------------------------------------
    # Option C: Reassign Shipment (Cross-Dock / Transfer)
    # ---------------------------------------------------------
    # Check if any candidate truck has sufficient capacity and is available
    eligible_truck = None
    ineligible_reason = None

    for cand in candidate_trucks:
        # Cannot reassign to the same truck
        if cand.id == truck.id:
            continue
        # Must have sufficient capacity
        if cand.capacity_kg < cargo_weight:
            continue
        # Must be genuinely Available or Idle and not carrying another active shipment
        if cand.status in ["Available", "Idle"] and not getattr(cand, "assigned_shipment_id", None):
            eligible_truck = cand
            break

    if not eligible_truck:
        # Check why it failed for explicit explainability
        cap_candidates = [c for c in candidate_trucks if c.id != truck.id and c.capacity_kg >= cargo_weight]
        if not cap_candidates:
            ineligible_reason = f"Rejected: No candidate truck has sufficient payload capacity (requires {cargo_weight:,.0f} kg)."
        else:
            ineligible_reason = f"Rejected: Trucks with sufficient capacity ({', '.join(c.id for c in cap_candidates)}) are currently committed on other active routes."

        options.append(CalculatedOption(
            option_code="OPTION_C",
            title="Option C: Reassign to Alternate Truck",
            description="Attempt cross-dock cargo transfer to nearby available fleet vehicle.",
            is_feasible=False,
            infeasible_reason=ineligible_reason,
            estimated_delay_minutes=delay_a,
            projected_eta=eta_a,
            additional_distance_km=0.0,
            additional_fuel_cost=0.0,
            additional_toll_cost=0.0,
            transfer_cost=0.0,
            total_incremental_operating_cost=0.0,
            late_delivery_penalty_impact=late_penalty_a,
            total_estimated_impact=total_impact_a,
            is_recommended=False,
        ))
    else:
        # Feasible reassignment!
        detour_transfer_km = 22.0
        fuel_cost_c = round((detour_transfer_km / max(fuel_efficiency, 1.0)) * fuel_price, 2)
        transfer_labor_cost = 2200.0  # Forklift / labor transfer fee
        toll_cost_c = 200.0
        oper_cost_c = round(fuel_cost_c + transfer_labor_cost + toll_cost_c, 2)

        delay_c = transfer_handling_time_mins + 25  # Dock transfer + transit adjustment
        eta_c = original_eta + timedelta(minutes=delay_c)
        late_minutes_c = max(0, int((eta_c - deadline).total_seconds() / 60))
        late_penalty_c = round(late_minutes_c * delay_impact_rate, 2)
        total_impact_c = round(oper_cost_c + late_penalty_c, 2)

        options.append(CalculatedOption(
            option_code="OPTION_C",
            title=f"Option C: Reassign to {eligible_truck.id} ({eligible_truck.model})",
            description=f"Transfer {cargo_weight:,.0f} kg load to nearby available vehicle {eligible_truck.id} at transshipment point ({transfer_handling_time_mins} min cross-dock).",
            is_feasible=True,
            infeasible_reason=None,
            estimated_delay_minutes=delay_c,
            projected_eta=eta_c,
            additional_distance_km=detour_transfer_km,
            additional_fuel_cost=fuel_cost_c,
            additional_toll_cost=toll_cost_c,
            transfer_cost=transfer_labor_cost,
            total_incremental_operating_cost=oper_cost_c,
            late_delivery_penalty_impact=late_penalty_c,
            total_estimated_impact=total_impact_c,
            is_recommended=False,
            reassigned_truck_id=eligible_truck.id,
        ))

    return options
