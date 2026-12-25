from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional, Tuple
from pydantic import BaseModel, Field
from .engine import calculate_simulation_options, CalculatedOption
from .optimizer import optimize_simulation_options


# Default active factor weights (sum to 1.0 = 100%)
# Factor C (Cargo Importance) is excluded because cargo monetary value / customer priority tier
# is not stored in the existing schema. Its weight is proportionally allocated across active factors.
DEFAULT_WEIGHTS = {
    "urgency": 0.30,
    "financial_impact": 0.35,
    "recovery_feasibility": 0.20,
    "rescue_cost_efficiency": 0.15,
}

# Normalization constants (based on South Indian corridor operations)
MAX_BENCHMARK_LATENESS_MINS = 180.0     # 3 hours delay beyond deadline = 100 points
MAX_BENCHMARK_SLA_LOSS_INR = 10000.0    # ₹10,000 late penalty = 100 points
MAX_BENCHMARK_RESCUE_COST_INR = 5000.0  # ₹5,000 rescue operating cost = 0 points (high cost)


class FactorScoreDetail(BaseModel):
    factor_name: str
    weight_pct: float
    raw_value: float
    raw_unit: str
    normalized_score: float
    description: str


class PrioritizedDelivery(BaseModel):
    shipment_id: str
    tracking_number: str
    customer_name: str
    origin: str
    destination: str
    cargo_type: str
    cargo_weight_kg: float
    truck_id: str
    truck_model: str
    disruption_id: Optional[str] = None
    disruption_type: str = "Traffic congestion"
    location_name: str = "Corridor"
    delay_minutes: int = 0
    original_eta: datetime
    current_eta: datetime
    delivery_deadline: datetime
    is_at_risk: bool = False

    # Scoring Results
    priority_score: float = 0.0
    display_score: int = 0
    rank: int = 1
    priority_tier: str = "Medium"  # "High" (>=70), "Medium" (40-69), "Low" (<40)
    is_recommended: bool = False
    recommendation_status: str = "LOWER RESCUE PRIORITY"  # "RECOMMENDED FOR RESCUE", "LOWER RESCUE PRIORITY", "INFEASIBLE FOR RESCUE"
    is_feasible_for_rescue: bool = True

    # Factors Breakdown
    factor_breakdown: List[FactorScoreDetail] = Field(default_factory=list)

    # Outcomes Comparison
    unmitigated_financial_loss: float = 0.0
    unmitigated_delay_minutes: int = 0
    unmitigated_projected_eta: datetime
    
    mitigated_financial_loss: float = 0.0
    mitigated_delay_minutes: int = 0
    mitigated_projected_eta: Optional[datetime] = None
    avoided_financial_loss: float = 0.0
    avoided_delay_minutes: int = 0
    rescue_operating_cost: float = 0.0
    recommended_option_code: Optional[str] = None
    recommended_option_title: Optional[str] = None

    # Transparent Explainability
    ranking_reason: str = ""
    outcome_without_rescue: str = ""
    outcome_with_rescue: str = ""
    compromise_explanation: str = ""
    data_limitations_note: str = ""
    tie_explanation: Optional[str] = None


def normalize_urgency(lateness_minutes: float, delay_minutes: float) -> float:
    """
    Factor A: Delivery Urgency (0 to 100)
    Based on actual lateness beyond contractual SLA deadline.
    If already breaching deadline, scores up to 100 based on breach duration.
    If not yet breaching deadline but delay is significant, scores up to 35 based on slack reduction.
    """
    safe_lateness = max(0.0, lateness_minutes)
    if safe_lateness > 0.0:
        score = (safe_lateness / MAX_BENCHMARK_LATENESS_MINS) * 100.0
        return round(min(100.0, max(15.0, score)), 2)
    elif delay_minutes > 0.0:
        # Buffer consumed but not yet breaching deadline
        return round(min(35.0, (delay_minutes / 180.0) * 35.0), 2)
    return 0.0


def normalize_financial_impact(unmitigated_loss_inr: float) -> float:
    """
    Factor B: Expected Financial Impact (0 to 100)
    Based on contractual SLA delay penalty rate per minute without intervention.
    """
    safe_loss = max(0.0, unmitigated_loss_inr)
    score = (safe_loss / MAX_BENCHMARK_SLA_LOSS_INR) * 100.0
    return round(min(100.0, max(0.0, score)), 2)


def normalize_recovery_feasibility(
    has_feasible_alternative: bool,
    prevented_loss_inr: float,
    unmitigated_loss_inr: float,
    avoided_delay_mins: int,
    baseline_delay_mins: int,
) -> float:
    """
    Factor D: Recovery Feasibility (0 to 100)
    A delivery must NOT receive high rescue priority if the available options cannot help.
    If no alternative is feasible or alternative provides 0 savings/delay reduction, feasibility is 0.
    """
    if not has_feasible_alternative or (prevented_loss_inr <= 0.0 and avoided_delay_mins <= 0):
        return 0.0

    loss_ratio = (prevented_loss_inr / max(unmitigated_loss_inr, 1.0)) if unmitigated_loss_inr > 0 else 0.5
    delay_ratio = (avoided_delay_mins / max(baseline_delay_mins, 1.0)) if baseline_delay_mins > 0 else 0.5

    # 70% weight on financial loss recovery, 30% weight on transit time recovery
    score = (min(1.0, max(0.0, loss_ratio)) * 70.0) + (min(1.0, max(0.0, delay_ratio)) * 30.0)
    return round(min(100.0, max(10.0, score)), 2)


def normalize_rescue_cost_efficiency(rescue_operating_cost_inr: float, is_feasible: bool) -> float:
    """
    Factor E: Rescue Cost Efficiency (0 to 100)
    Lower rescue operating cost yields a higher cost efficiency score.
    If no feasible intervention exists, efficiency is 0.
    """
    if not is_feasible:
        return 0.0

    safe_cost = max(0.0, rescue_operating_cost_inr)
    # At 0 cost: 100 points. At ₹5,000 cost: 0 points.
    score = 100.0 - ((safe_cost / MAX_BENCHMARK_RESCUE_COST_INR) * 100.0)
    return round(min(100.0, max(0.0, score)), 2)


def evaluate_affected_delivery(
    truck: Any,
    shipment: Any,
    disruption: Optional[Any],
    candidate_trucks: List[Any],
    weights: Dict[str, float] = DEFAULT_WEIGHTS,
    delay_minutes_override: Optional[int] = None,
    fuel_price_override: Optional[float] = None,
    delay_impact_rate_override: Optional[float] = None,
) -> PrioritizedDelivery:
    """
    Evaluates a single affected delivery using the existing simulation engine,
    calculates normalized factor points, and builds an explainable priority profile.
    """
    now = datetime.utcnow()
    original_eta = getattr(shipment, "original_eta", now + timedelta(hours=3))
    deadline = getattr(shipment, "delivery_deadline", original_eta + timedelta(minutes=30))
    cargo_weight = getattr(shipment, "cargo_weight_kg", 14000.0)
    delay_rate = (
        delay_impact_rate_override
        if delay_impact_rate_override is not None
        else getattr(shipment, "delay_impact_rate_per_min", 25.0)
    )
    delay_rate = max(0.0, float(delay_rate))

    # Effective delay
    if delay_minutes_override is not None:
        effective_delay = max(0, int(delay_minutes_override))
    elif disruption and getattr(disruption, "delay_minutes", None) is not None:
        effective_delay = max(0, int(disruption.delay_minutes))
    else:
        # Compute difference between current ETA and original ETA
        current_eta = getattr(shipment, "current_eta", original_eta)
        effective_delay = max(0, int((current_eta - original_eta).total_seconds() / 60))

    fuel_price = fuel_price_override if fuel_price_override is not None else getattr(truck, "fuel_price_per_l", 96.0)
    fuel_price = max(0.0, float(fuel_price))
    fuel_eff = max(0.5, float(getattr(truck, "fuel_efficiency_kmpl", 3.8)))

    # Calculate operational options via existing simulation engine
    sim_options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=candidate_trucks,
        delay_minutes=effective_delay,
        fuel_price=fuel_price,
        fuel_efficiency=fuel_eff,
        delay_impact_rate=delay_rate,
    )

    baseline_opt = next((o for o in sim_options if o.option_code == "OPTION_A"), sim_options[0])
    best_opt, cost_diff, delay_diff, optimizer_reason = optimize_simulation_options(sim_options)

    # Baseline calculations
    unmitigated_eta = original_eta + timedelta(minutes=effective_delay)
    unmitigated_lateness = max(0.0, (unmitigated_eta - deadline).total_seconds() / 60.0)
    unmitigated_loss = round(baseline_opt.total_estimated_impact, 2)

    # Feasibility of rescue:
    # A rescue is feasible if an alternative option (detour route or candidate truck) is operationally feasible
    has_operational_alternative = any(
        opt.is_feasible for opt in sim_options if opt.option_code in ["OPTION_B", "OPTION_C"]
    )
    has_feasible_mitigation = (best_opt.is_feasible and best_opt.option_code != "OPTION_A")
    prevented_loss = max(0.0, cost_diff) if has_feasible_mitigation else 0.0
    avoided_delay = max(0, delay_diff) if has_feasible_mitigation else 0
    rescue_operating_cost = round(best_opt.total_incremental_operating_cost, 2) if has_feasible_mitigation else 0.0

    # Factor normalization
    urgency_norm = normalize_urgency(unmitigated_lateness, float(effective_delay))
    financial_norm = normalize_financial_impact(unmitigated_loss)
    feasibility_norm = normalize_recovery_feasibility(
        has_feasible_alternative=has_operational_alternative,
        prevented_loss_inr=prevented_loss,
        unmitigated_loss_inr=unmitigated_loss,
        avoided_delay_mins=avoided_delay,
        baseline_delay_mins=effective_delay,
    )
    rescue_cost_norm = normalize_rescue_cost_efficiency(rescue_operating_cost, has_operational_alternative)

    # Compute weighted score strictly bounded [0, 100]
    total_score = (
        (urgency_norm * weights.get("urgency", 0.30))
        + (financial_norm * weights.get("financial_impact", 0.35))
        + (feasibility_norm * weights.get("recovery_feasibility", 0.20))
        + (rescue_cost_norm * weights.get("rescue_cost_efficiency", 0.15))
    )
    total_score = round(min(100.0, max(0.0, total_score)), 2)
    display_score = int(round(total_score))

    # Priority tier
    if total_score >= 70.0:
        priority_tier = "High"
    elif total_score >= 40.0:
        priority_tier = "Medium"
    else:
        priority_tier = "Low"

    # Factor breakdown details
    factor_breakdown = [
        FactorScoreDetail(
            factor_name="Delivery Urgency",
            weight_pct=weights.get("urgency", 0.30) * 100.0,
            raw_value=round(unmitigated_lateness, 1),
            raw_unit="mins past SLA deadline",
            normalized_score=urgency_norm,
            description=f"Projected lateness of {int(unmitigated_lateness)} mins past contractual SLA deadline ({deadline.strftime('%I:%M %p')}).",
        ),
        FactorScoreDetail(
            factor_name="Expected Financial Impact",
            weight_pct=weights.get("financial_impact", 0.35) * 100.0,
            raw_value=unmitigated_loss,
            raw_unit="INR unmitigated SLA penalty",
            normalized_score=financial_norm,
            description=f"Estimated late SLA penalty exposure of ₹{unmitigated_loss:,.2f} at ₹{delay_rate:.2f}/min rate.",
        ),
        FactorScoreDetail(
            factor_name="Recovery Feasibility",
            weight_pct=weights.get("recovery_feasibility", 0.20) * 100.0,
            raw_value=prevented_loss,
            raw_unit="INR net impact prevented",
            normalized_score=feasibility_norm,
            description=(
                f"Feasible alternative ({best_opt.title}) prevents ₹{prevented_loss:,.2f} of loss and cuts delay by {avoided_delay} mins."
                if has_feasible_mitigation
                else (
                    "Continuing on primary corridor is the lowest impact option."
                    if has_operational_alternative
                    else "No feasible detour corridor or available candidate truck with sufficient payload capacity can mitigate this delay."
                )
            ),
        ),
        FactorScoreDetail(
            factor_name="Rescue Cost Efficiency",
            weight_pct=weights.get("rescue_cost_efficiency", 0.15) * 100.0,
            raw_value=rescue_operating_cost,
            raw_unit="INR incremental rescue cost",
            normalized_score=rescue_cost_norm,
            description=(
                f"Incremental operational rescue expenditure is ₹{rescue_operating_cost:,.2f} (detour fuel/toll/labor)."
                if has_feasible_mitigation
                else "No incremental rescue expenditure deployed."
            ),
        ),
    ]

    # Outcome text descriptions
    outcome_without = (
        f"Delivery remains delayed by {effective_delay} mins (Projected ETA: {unmitigated_eta.strftime('%I:%M %p')}), "
        f"breaching the SLA deadline ({deadline.strftime('%I:%M %p')}) by {int(unmitigated_lateness)} mins and incurring ₹{unmitigated_loss:,.2f} in penalties."
        if unmitigated_lateness > 0
        else f"Delivery delayed by {effective_delay} mins but arrives within deadline buffer. Penalty: ₹0.00."
    )

    if has_feasible_mitigation:
        outcome_with = (
            f"Executing {best_opt.title} achieves projected ETA of {best_opt.projected_eta.strftime('%I:%M %p')}, "
            f"avoiding {avoided_delay} mins of transit delay, saving ₹{prevented_loss:,.2f} in business impact with rescue cost ₹{rescue_operating_cost:,.2f}."
        )
    else:
        outcome_with = "No alternative intervention required or feasible to improve outcome. Delivery continues along current route."

    ranking_reason = (
        f"Scored {total_score:.1f}/100. Delivery for {getattr(shipment, 'customer_name', 'Customer')} "
        f"carries ₹{unmitigated_loss:,.2f} SLA breach risk with {int(unmitigated_lateness)} min lateness. "
        f"{'Feasible rescue ' + best_opt.title + ' recovers ₹' + f'{prevented_loss:,.2f}' if has_feasible_mitigation else 'Route continuation evaluated as optimal operational baseline.'}"
    )

    data_limitations_note = (
        "Cargo monetary invoice value and customer strategic priority tier are not stored in telemetry schema; "
        "Factor C is excluded with weights normalized across Urgency (30%), Financial Impact (35%), Feasibility (20%), and Cost Efficiency (15%)."
    )

    return PrioritizedDelivery(
        shipment_id=getattr(shipment, "id", "SHP-UNKNOWN"),
        tracking_number=getattr(shipment, "tracking_number", "FT-UNKNOWN"),
        customer_name=getattr(shipment, "customer_name", "Unknown Customer"),
        origin=getattr(shipment, "origin", getattr(truck, "origin_name", "Origin")),
        destination=getattr(shipment, "destination", getattr(truck, "destination_name", "Destination")),
        cargo_type=getattr(shipment, "cargo_type", "Standard Freight"),
        cargo_weight_kg=float(cargo_weight),
        truck_id=getattr(truck, "id", "TRK-UNKNOWN"),
        truck_model=getattr(truck, "model", "Standard Fleet Vehicle"),
        disruption_id=getattr(disruption, "id", None) if disruption else None,
        disruption_type=getattr(disruption, "disruption_type", "Traffic delay") if disruption else "Route delay",
        location_name=getattr(disruption, "location_name", getattr(truck, "current_location_name", "Corridor")),
        delay_minutes=effective_delay,
        original_eta=original_eta,
        current_eta=getattr(shipment, "current_eta", unmitigated_eta),
        delivery_deadline=deadline,
        is_at_risk=getattr(shipment, "is_at_risk", False) or (unmitigated_lateness > 0),
        priority_score=total_score,
        display_score=display_score,
        rank=1,
        priority_tier=priority_tier,
        is_recommended=False,
        recommendation_status="LOWER RESCUE PRIORITY",
        is_feasible_for_rescue=has_operational_alternative,
        factor_breakdown=factor_breakdown,
        unmitigated_financial_loss=unmitigated_loss,
        unmitigated_delay_minutes=effective_delay,
        unmitigated_projected_eta=unmitigated_eta,
        mitigated_financial_loss=round(best_opt.total_estimated_impact, 2) if has_feasible_mitigation else unmitigated_loss,
        mitigated_delay_minutes=best_opt.estimated_delay_minutes if has_feasible_mitigation else effective_delay,
        mitigated_projected_eta=best_opt.projected_eta if has_feasible_mitigation else unmitigated_eta,
        avoided_financial_loss=prevented_loss,
        avoided_delay_minutes=avoided_delay,
        rescue_operating_cost=rescue_operating_cost,
        recommended_option_code=best_opt.option_code if has_feasible_mitigation else None,
        recommended_option_title=best_opt.title if has_feasible_mitigation else None,
        ranking_reason=ranking_reason,
        outcome_without_rescue=outcome_without,
        outcome_with_rescue=outcome_with,
        compromise_explanation="",
        data_limitations_note=data_limitations_note,
    )


def rank_and_allocate_rescues(
    evaluations: List[PrioritizedDelivery],
    available_rescue_resources: int = 2,
) -> List[PrioritizedDelivery]:
    """
    Ranks affected deliveries by priority score and allocates rescue resources
    under resource limit K. Uses deterministic tie-breaking:
    1. Priority Score (descending)
    2. Unmitigated Financial Loss (descending)
    3. Delivery Deadline (ascending - earlier first)
    4. Tracking Number (lexicographical)
    """
    if not evaluations:
        return []

    # Sort deterministically
    def sort_key(d: PrioritizedDelivery):
        # Python sort is ascending; use negative for descending
        return (
            -d.priority_score,
            -d.unmitigated_financial_loss,
            d.delivery_deadline,
            d.tracking_number,
        )

    sorted_deliveries = sorted(evaluations, key=sort_key)

    allocated_count = 0
    total_resources = max(0, int(available_rescue_resources))

    for idx, item in enumerate(sorted_deliveries):
        item.rank = idx + 1

        # Check for ties with predecessor or successor
        has_tie = False
        if idx > 0 and abs(sorted_deliveries[idx - 1].priority_score - item.priority_score) < 0.05:
            has_tie = True
            other = sorted_deliveries[idx - 1]
        elif idx < len(sorted_deliveries) - 1 and abs(sorted_deliveries[idx + 1].priority_score - item.priority_score) < 0.05:
            has_tie = True
            other = sorted_deliveries[idx + 1]

        if has_tie:
            item.tie_explanation = (
                f"Tied priority score ({item.priority_score:.1f}) with {other.truck_id} ({other.tracking_number}). "
                f"Ranking ordered by unmitigated financial impact (₹{item.unmitigated_financial_loss:,.2f}), "
                f"delivery deadline ({item.delivery_deadline.strftime('%I:%M %p')}), and asset identifier."
            )

        # Allocate rescue resources
        if not item.is_feasible_for_rescue:
            item.is_recommended = False
            item.recommendation_status = "INFEASIBLE FOR RESCUE"
            item.compromise_explanation = (
                "No feasible rescue corridor or available vehicle with sufficient payload capacity exists. "
                "Allocating a rescue resource to this shipment would not improve outcome."
            )
        elif total_resources == 0:
            item.is_recommended = False
            item.recommendation_status = "LOWER RESCUE PRIORITY"
            item.compromise_explanation = (
                "0 rescue resources currently available in fleet. Shipment requires manual dispatch or standby."
            )
        elif allocated_count < total_resources:
            item.is_recommended = True
            item.recommendation_status = "RECOMMENDED FOR RESCUE"
            item.compromise_explanation = (
                f"Selected for rescue allocation ({allocated_count + 1} of {total_resources} units). "
                f"High-return intervention saves ₹{item.avoided_financial_loss:,.2f}."
            )
            allocated_count += 1
        else:
            item.is_recommended = False
            item.recommendation_status = "LOWER RESCUE PRIORITY"
            higher_priority_trucks = [d.truck_id for d in sorted_deliveries[:allocated_count]]
            item.compromise_explanation = (
                f"Designated as lower rescue priority due to fleet resource ceiling ({total_resources} rescue trucks). "
                f"Available rescue units prioritized for higher-impact deliveries ({', '.join(higher_priority_trucks)}). "
                f"Expected delay of {item.unmitigated_delay_minutes} mins and ₹{item.unmitigated_financial_loss:,.2f} SLA penalty must be absorbed or renegotiated."
            )

    return sorted_deliveries

