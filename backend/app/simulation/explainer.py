import os
from typing import Dict, Any, List
from .engine import CalculatedOption


def generate_ai_explanation(
    disruption_type: str,
    location_name: str,
    truck_id: str,
    shipment_id: str,
    delay_minutes: int,
    options: List[CalculatedOption],
    recommended_option: CalculatedOption,
    fuel_price: float,
    delay_impact_rate: float,
) -> Dict[str, Any]:
    """
    Generates explainable AI insights detailing problem diagnosis, option evaluation,
    rejection rationale, and sensitivity to operational assumptions.
    Deterministic and explainable without requiring third-party API keys.
    """
    baseline = next((o for o in options if o.option_code == "OPTION_A"), options[0])
    rejected_options = [o for o in options if not o.is_feasible]
    feasible_options = [o for o in options if o.is_feasible and not o.is_recommended]

    problem_statement = (
        f"Vehicle {truck_id} transporting shipment {shipment_id} encountered {disruption_type} "
        f"at {location_name}, causing a projected delivery delay of {delay_minutes} minutes. "
        f"Without mitigation, delivery will breach customer SLA with estimated late penalties of ₹{baseline.late_delivery_penalty_impact:,.2f}."
    )

    options_considered = [
        {
            "code": opt.option_code,
            "title": opt.title,
            "impact": f"₹{opt.total_estimated_impact:,.2f}",
            "delay": f"{opt.estimated_delay_minutes} mins",
            "feasible": opt.is_feasible,
        }
        for opt in options
    ]

    rejections_summary = []
    for rej in rejected_options:
        rejections_summary.append({
            "option_code": rej.option_code,
            "title": rej.title,
            "reason": rej.infeasible_reason or "Operational constraint violation.",
        })

    why_recommended = (
        f"{recommended_option.title} was selected as the optimal action because it minimizes total organizational impact "
        f"(₹{recommended_option.total_estimated_impact:,.2f}) while reducing transit delay to {recommended_option.estimated_delay_minutes} minutes. "
        f"The net savings against the unmitigated baseline is ₹{round(baseline.total_estimated_impact - recommended_option.total_estimated_impact, 2):,.2f}."
    )

    assumptions_evaluated = [
        f"Diesel fuel price modeled at ₹{fuel_price:.2f}/Liter.",
        f"Delay impact business rate configured at ₹{delay_impact_rate:.2f}/minute beyond deadline.",
        "Deterministic routing heuristics based on South India corridor speed indices (NH-48 / SH-58).",
        "Vehicle transshipment assumes standard pallet cross-dock handling protocols.",
    ]

    return {
        "problem_statement": problem_statement,
        "options_considered": options_considered,
        "rejections": rejections_summary,
        "why_recommended": why_recommended,
        "assumptions": assumptions_evaluated,
        "engine_type": "Deterministic Rule & Mathematical Optimization Engine (Explainable Digital Twin)",
    }
