from typing import List, Tuple
from .engine import CalculatedOption


def optimize_simulation_options(options: List[CalculatedOption]) -> Tuple[CalculatedOption, float, int, str]:
    """
    Ranks feasible options based on Total Estimated Impact (Operating Cost + Late Penalty).
    Marks the best feasible option as recommended and computes cost & delay delta vs Option A (Baseline).
    Returns (recommended_option, cost_difference_vs_baseline, delay_difference_vs_baseline, reason).
    """
    baseline_option = next((opt for opt in options if opt.option_code == "OPTION_A"), options[0])
    feasible_options = [opt for opt in options if opt.is_feasible]

    if not feasible_options:
        # Fallback to Option A if nothing is feasible
        baseline_option.is_recommended = True
        return baseline_option, 0.0, 0, "No feasible alternative routes or vehicle reassignments available. Continue original route."

    # Sort feasible options by lowest total_estimated_impact
    sorted_feasible = sorted(feasible_options, key=lambda opt: opt.total_estimated_impact)
    best_option = sorted_feasible[0]
    best_option.is_recommended = True

    # Delta compared to Option A (positive value means savings/reduction)
    cost_diff = round(baseline_option.total_estimated_impact - best_option.total_estimated_impact, 2)
    delay_diff = baseline_option.estimated_delay_minutes - best_option.estimated_delay_minutes

    if best_option.option_code == "OPTION_A":
        reason = (
            f"Option A is recommended: Total impact of continuing route (₹{best_option.total_estimated_impact:,.2f}) "
            f"is lower than the detour/handling costs of alternative options."
        )
    elif best_option.option_code == "OPTION_B":
        reason = (
            f"Option B is recommended: Rerouting via {best_option.alternative_route_name or 'bypass'} saves ₹{cost_diff:,.2f} "
            f"in net business impact and reduces delivery delay by {delay_diff} minutes compared to continuing through the disruption "
            f"(Operating cost: ₹{best_option.total_incremental_operating_cost:,.2f} vs Late delivery penalty: ₹{baseline_option.late_delivery_penalty_impact:,.2f})."
        )
    elif best_option.option_code == "OPTION_C":
        reason = (
            f"Option C is recommended: Reassigning cargo to {best_option.reassigned_truck_id} saves ₹{cost_diff:,.2f} "
            f"in net impact and avoids {delay_diff} minutes of delay, efficiently utilizing idle fleet capacity."
        )
    else:
        reason = f"{best_option.title} yields the lowest total estimated impact of ₹{best_option.total_estimated_impact:,.2f}."

    return best_option, cost_diff, delay_diff, reason
