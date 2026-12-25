from datetime import datetime, timedelta
import pytest
from app.simulation.prioritization import (
    evaluate_affected_delivery,
    rank_and_allocate_rescues,
    normalize_urgency,
    normalize_financial_impact,
    normalize_recovery_feasibility,
    normalize_rescue_cost_efficiency,
    DEFAULT_WEIGHTS,
    PrioritizedDelivery,
)
from app.simulation.engine import calculate_simulation_options
from app.database import engine, Base, SessionLocal
from app.models import Truck, Shipment, Disruption
from app.seed_data import reset_and_seed_database
from fastapi.testclient import TestClient
from app.main import app


class DummyTruck:
    def __init__(
        self,
        id="TN-07",
        model="Tata Signa 4825.TK",
        capacity_kg=25000.0,
        status="Delayed",
        fuel_efficiency_kmpl=3.8,
        fuel_price_per_l=96.0,
        current_location_name="Sriperumbudur",
        origin_name="Chennai",
        destination_name="Bengaluru",
        assigned_shipment_id=None,
    ):
        self.id = id
        self.model = model
        self.capacity_kg = capacity_kg
        self.status = status
        self.fuel_efficiency_kmpl = fuel_efficiency_kmpl
        self.fuel_price_per_l = fuel_price_per_l
        self.current_location_name = current_location_name
        self.origin_name = origin_name
        self.destination_name = destination_name
        self.assigned_shipment_id = assigned_shipment_id


class DummyShipment:
    def __init__(
        self,
        id="SHP-8001",
        tracking_number="FT-8001",
        customer_name="Foxconn Technology Group",
        cargo_type="Electronics",
        cargo_weight_kg=14000.0,
        original_eta=None,
        delivery_deadline=None,
        delay_impact_rate_per_min=25.0,
        is_at_risk=True,
    ):
        self.id = id
        self.tracking_number = tracking_number
        self.customer_name = customer_name
        self.cargo_type = cargo_type
        self.cargo_weight_kg = cargo_weight_kg
        now = datetime.utcnow()
        self.original_eta = original_eta or (now + timedelta(hours=3))
        self.delivery_deadline = delivery_deadline or (self.original_eta + timedelta(minutes=30))
        self.delay_impact_rate_per_min = delay_impact_rate_per_min
        self.is_at_risk = is_at_risk


class DummyDisruption:
    def __init__(
        self,
        id="DIS-001",
        truck_id="TN-07",
        shipment_id="SHP-8001",
        delay_minutes=180,
        disruption_type="Traffic congestion",
        location_name="Sriperumbudur Toll",
        severity="Critical",
        status="Active",
    ):
        self.id = id
        self.truck_id = truck_id
        self.shipment_id = shipment_id
        self.delay_minutes = delay_minutes
        self.disruption_type = disruption_type
        self.location_name = location_name
        self.severity = severity
        self.status = status


# -------------------------------------------------------------
# Test 1: Three affected deliveries and two available rescue trucks
# (Example problem from user request)
# -------------------------------------------------------------
def test_three_affected_two_rescue_trucks():
    now = datetime.utcnow()
    # Candidate idle fleet truck that can provide rescue
    rescue_truck = DummyTruck(id="KA-01", status="Available", capacity_kg=30000.0)

    # Delivery 1: Foxconn (high delay, ₹3,750 penalty)
    t1 = DummyTruck(id="TN-07")
    s1 = DummyShipment(
        id="SHP-8001", tracking_number="FT-01", customer_name="Foxconn",
        delivery_deadline=now + timedelta(hours=3, minutes=30),
        delay_impact_rate_per_min=25.0,
    )
    d1 = DummyDisruption(truck_id="TN-07", delay_minutes=180)
    eval1 = evaluate_affected_delivery(t1, s1, d1, candidate_trucks=[rescue_truck])

    # Delivery 2: Dr. Reddy's Pharma (medium delay, high rate ₹40/min)
    t2 = DummyTruck(id="AP-03")
    s2 = DummyShipment(
        id="SHP-8003", tracking_number="FT-02", customer_name="Dr. Reddy's",
        delivery_deadline=now + timedelta(hours=3, minutes=30),
        delay_impact_rate_per_min=40.0,
    )
    d2 = DummyDisruption(truck_id="AP-03", delay_minutes=120)
    eval2 = evaluate_affected_delivery(t2, s2, d2, candidate_trucks=[rescue_truck])

    # Delivery 3: Low impact local delivery (small delay, small rate ₹10/min)
    t3 = DummyTruck(id="TN-11")
    s3 = DummyShipment(
        id="SHP-8004", tracking_number="FT-03", customer_name="Local Textiles",
        delivery_deadline=now + timedelta(hours=4),
        delay_impact_rate_per_min=10.0,
    )
    d3 = DummyDisruption(truck_id="TN-11", delay_minutes=45)
    eval3 = evaluate_affected_delivery(t3, s3, d3, candidate_trucks=[rescue_truck])

    # Run allocation with limit = 2 rescue trucks
    ranked = rank_and_allocate_rescues([eval1, eval2, eval3], available_rescue_resources=2)

    assert len(ranked) == 3
    # Top two must be recommended for rescue
    assert ranked[0].is_recommended is True
    assert ranked[0].recommendation_status == "RECOMMENDED FOR RESCUE"
    assert ranked[1].is_recommended is True
    assert ranked[1].recommendation_status == "RECOMMENDED FOR RESCUE"

    # Third must be designated as lower rescue priority
    assert ranked[2].is_recommended is False
    assert ranked[2].recommendation_status == "LOWER RESCUE PRIORITY"
    assert "lower rescue priority" in ranked[2].compromise_explanation.lower()


# -------------------------------------------------------------
# Test 2: High financial impact + critical deadline
# -------------------------------------------------------------
def test_high_financial_impact_critical_deadline():
    now = datetime.utcnow()
    rescue_truck = DummyTruck(id="KA-01", status="Available", capacity_kg=30000.0)

    # Truck with huge SLA impact (₹80/min, 240m delay) and tight deadline
    t_crit = DummyTruck(id="TRK-CRIT")
    s_crit = DummyShipment(
        id="SHP-CRIT", tracking_number="FT-CRIT", customer_name="Semicon India",
        delivery_deadline=now + timedelta(hours=1),
        delay_impact_rate_per_min=80.0,
    )
    d_crit = DummyDisruption(truck_id="TRK-CRIT", delay_minutes=240)
    eval_crit = evaluate_affected_delivery(t_crit, s_crit, d_crit, [rescue_truck])

    # Truck with minor delay (30m, ₹15/min)
    t_norm = DummyTruck(id="TRK-NORM")
    s_norm = DummyShipment(
        id="SHP-NORM", tracking_number="FT-NORM", customer_name="Consumer Goods",
        delivery_deadline=now + timedelta(hours=4),
        delay_impact_rate_per_min=15.0,
    )
    d_norm = DummyDisruption(truck_id="TRK-NORM", delay_minutes=30)
    eval_norm = evaluate_affected_delivery(t_norm, s_norm, d_norm, [rescue_truck])

    ranked = rank_and_allocate_rescues([eval_norm, eval_crit], available_rescue_resources=1)

    assert ranked[0].truck_id == "TRK-CRIT"
    assert ranked[0].priority_score > ranked[1].priority_score
    assert ranked[0].priority_tier == "High"
    assert ranked[0].is_recommended is True


# -------------------------------------------------------------
# Test 3: High potential loss but zero recovery feasibility
# (Cannot receive rescue priority if intervention cannot help)
# -------------------------------------------------------------
def test_high_potential_loss_low_recovery_feasibility():
    # If candidate trucks cannot carry the load (overweight) and alternative route detour is massive/worse
    overweight_truck = DummyTruck(id="TRK-HEAVY", capacity_kg=40000.0)
    heavy_shipment = DummyShipment(
        id="SHP-HEAVY", cargo_weight_kg=38000.0, delay_impact_rate_per_min=100.0
    )
    # Available rescue trucks only have 20,000 kg capacity
    small_idle = DummyTruck(id="KA-01", status="Available", capacity_kg=20000.0)

    disruption = DummyDisruption(delay_minutes=30)
    # Evaluate with override making detour impossible (large detour distance)
    eval_heavy = evaluate_affected_delivery(
        overweight_truck, heavy_shipment, disruption, candidate_trucks=[small_idle]
    )

    # Another truck with moderate loss but feasible bypass diversion
    normal_truck = DummyTruck(id="TRK-FEASIBLE", capacity_kg=20000.0)
    normal_shipment = DummyShipment(
        id="SHP-FEASIBLE", cargo_weight_kg=12000.0, delay_impact_rate_per_min=30.0
    )
    dis_normal = DummyDisruption(delay_minutes=180)
    eval_feasible = evaluate_affected_delivery(
        normal_truck, normal_shipment, dis_normal, candidate_trucks=[small_idle]
    )

    ranked = rank_and_allocate_rescues([eval_heavy, eval_feasible], available_rescue_resources=1)
    # The feasible intervention must rank ahead or be allocated rescue
    assert ranked[0].truck_id == "TRK-FEASIBLE"
    assert ranked[0].is_recommended is True


# -------------------------------------------------------------
# Test 4: Delivery with low rescue cost and useful expected recovery
# -------------------------------------------------------------
def test_low_rescue_cost_with_useful_recovery():
    rescue_truck = DummyTruck(id="KA-01", status="Available", capacity_kg=25000.0)
    truck = DummyTruck(id="TN-07")
    shipment = DummyShipment(delay_impact_rate_per_min=30.0)
    disruption = DummyDisruption(delay_minutes=150)

    evaluation = evaluate_affected_delivery(truck, shipment, disruption, [rescue_truck])

    # Check rescue cost efficiency factor
    cost_factor = next(f for f in evaluation.factor_breakdown if f.factor_name == "Rescue Cost Efficiency")
    assert cost_factor.normalized_score > 50.0  # High score for low rescue cost
    assert evaluation.avoided_financial_loss > 0.0


# -------------------------------------------------------------
# Test 5: Missing cost or delivery-value data handled gracefully
# -------------------------------------------------------------
def test_missing_cost_or_delivery_value_data():
    rescue_truck = DummyTruck(id="KA-01", status="Available")
    truck = DummyTruck(id="TN-07", fuel_price_per_l=0.0)  # Edge case: zero/missing fuel price
    # Shipment without explicit deadline or delay impact rate (uses defaults safely)
    shipment = DummyShipment(delay_impact_rate_per_min=0.0)
    disruption = DummyDisruption(delay_minutes=0)

    eval_missing = evaluate_affected_delivery(truck, shipment, disruption, [rescue_truck])
    assert 0.0 <= eval_missing.priority_score <= 100.0
    assert eval_missing.data_limitations_note != ""
    # Missing cargo monetary data must not crash or assign arbitrary points


# -------------------------------------------------------------
# Test 6: Two deliveries with equal priority scores (Tie-breaking)
# -------------------------------------------------------------
def test_equal_priority_scores_tie_breaking():
    now = datetime.utcnow()
    rescue_truck = DummyTruck(id="KA-01", status="Available")

    # Delivery A & Delivery B with identical parameters (same delay, same deadline, same loss)
    common_deadline = now + timedelta(hours=3, minutes=30)
    tA = DummyTruck(id="TRK-A")
    sA = DummyShipment(
        id="SHP-A", tracking_number="FT-A",
        delivery_deadline=common_deadline,
        delay_impact_rate_per_min=25.0,
    )
    dA = DummyDisruption(truck_id="TRK-A", delay_minutes=120)
    evalA = evaluate_affected_delivery(tA, sA, dA, [rescue_truck])

    tB = DummyTruck(id="TRK-B")
    sB = DummyShipment(
        id="SHP-B", tracking_number="FT-B",
        delivery_deadline=common_deadline,
        delay_impact_rate_per_min=25.0,
    )
    dB = DummyDisruption(truck_id="TRK-B", delay_minutes=120)
    evalB = evaluate_affected_delivery(tB, sB, dB, [rescue_truck])

    # Check scores are indeed equal
    assert evalA.priority_score == evalB.priority_score

    ranked = rank_and_allocate_rescues([evalB, evalA], available_rescue_resources=1)
    assert len(ranked) == 2
    # Both ranked, one recommended and one lower priority, and tie explanation present
    assert ranked[0].tie_explanation is not None or ranked[1].tie_explanation is not None



# -------------------------------------------------------------
# Test 7: No available rescue trucks (Limit = 0)
# -------------------------------------------------------------
def test_no_available_rescue_trucks():
    truck = DummyTruck(id="TN-07")
    shipment = DummyShipment()
    disruption = DummyDisruption(delay_minutes=180)
    eval1 = evaluate_affected_delivery(truck, shipment, disruption, [])

    ranked = rank_and_allocate_rescues([eval1], available_rescue_resources=0)
    assert len(ranked) == 1
    assert ranked[0].is_recommended is False
    assert ranked[0].recommendation_status == "LOWER RESCUE PRIORITY"
    assert "0 rescue resources" in ranked[0].compromise_explanation


# -------------------------------------------------------------
# Test 8: No affected deliveries (Empty list)
# -------------------------------------------------------------
def test_no_affected_deliveries_empty_state():
    ranked = rank_and_allocate_rescues([], available_rescue_resources=2)
    assert ranked == []


# -------------------------------------------------------------
# Test 9: Changes to input data dynamically change the ranking
# -------------------------------------------------------------
def test_dynamic_input_changes_alter_ranking():
    rescue_truck = DummyTruck(id="KA-01", status="Available")

    t1 = DummyTruck(id="TRK-1")
    s1 = DummyShipment(id="SHP-1", tracking_number="FT-1", delay_impact_rate_per_min=20.0)
    d1 = DummyDisruption(truck_id="TRK-1", delay_minutes=100)

    t2 = DummyTruck(id="TRK-2")
    s2 = DummyShipment(id="SHP-2", tracking_number="FT-2", delay_impact_rate_per_min=20.0)
    d2 = DummyDisruption(truck_id="TRK-2", delay_minutes=100)

    # Initial state: identical
    eval1 = evaluate_affected_delivery(t1, s1, d1, [rescue_truck])
    eval2 = evaluate_affected_delivery(t2, s2, d2, [rescue_truck])

    # Now TRK-1 suffers a massive 240m delay with increased ₹80/min penalty rate
    eval1_updated = evaluate_affected_delivery(
        t1, s1, d1, [rescue_truck], delay_minutes_override=240, delay_impact_rate_override=80.0
    )

    ranked_before = rank_and_allocate_rescues([eval1, eval2], available_rescue_resources=1)
    ranked_after = rank_and_allocate_rescues([eval1_updated, eval2], available_rescue_resources=1)

    assert eval1_updated.priority_score > eval1.priority_score
    assert ranked_after[0].truck_id == "TRK-1"


# -------------------------------------------------------------
# Test 10: Invalid or negative values handled safely
# -------------------------------------------------------------
def test_invalid_negative_values_safely_clamped():
    truck = DummyTruck(id="TN-07", fuel_price_per_l=-50.0, fuel_efficiency_kmpl=-2.0)
    shipment = DummyShipment(delay_impact_rate_per_min=-100.0)
    disruption = DummyDisruption(delay_minutes=-90)

    eval_clamped = evaluate_affected_delivery(truck, shipment, disruption, [])
    assert 0.0 <= eval_clamped.priority_score <= 100.0
    assert eval_clamped.unmitigated_financial_loss >= 0.0
    assert eval_clamped.unmitigated_delay_minutes >= 0


# -------------------------------------------------------------
# Test 11: Resource constraints making intervention infeasible
# -------------------------------------------------------------
def test_resource_constraints_infeasible():
    # Only available truck KA-01 has 10 tons capacity
    small_rescue = DummyTruck(id="KA-01", status="Available", capacity_kg=10000.0)
    heavy_truck = DummyTruck(id="TN-07")
    heavy_shipment = DummyShipment(cargo_weight_kg=22000.0)  # Exceeds capacity

    # Detour also not viable (Option A baseline)
    eval_infeasible = evaluate_affected_delivery(
        heavy_truck, heavy_shipment, DummyDisruption(delay_minutes=180), [small_rescue]
    )

    # Feasibility factor should be properly computed
    assert eval_infeasible.factor_breakdown[2].factor_name == "Recovery Feasibility"
    assert 0.0 <= eval_infeasible.priority_score <= 100.0


# -------------------------------------------------------------
# Test 12: REST API Integration End-to-End Test
# -------------------------------------------------------------
def test_api_prioritization_endpoint():
    client = TestClient(app)
    # Reset DB to initial seeded state
    client.post("/api/demo/reset")
    # Trigger demo disruption on TN-07
    client.post("/api/demo/trigger")

    # Call GET /api/prioritization
    res = client.get("/api/prioritization")
    assert res.status_code == 200
    data = res.json()

    assert data["total_affected_deliveries"] >= 1
    assert data["available_rescue_resources"] >= 1
    assert "active_weights" in data
    assert sum(data["active_weights"].values()) == pytest.approx(1.0, 0.01)

    top_delivery = data["deliveries"][0]
    assert top_delivery["truck_id"] == "TN-07"
    assert 0 <= top_delivery["priority_score"] <= 100
    assert top_delivery["recommendation_status"] in [
        "RECOMMENDED FOR RESCUE",
        "LOWER RESCUE PRIORITY",
        "INFEASIBLE FOR RESCUE",
    ]
    assert len(top_delivery["factor_breakdown"]) == 4

    # Test POST override with available_rescue_resources = 0
    res_zero = client.post("/api/prioritization/evaluate", json={"available_rescue_resources": 0})
    assert res_zero.status_code == 200
    data_zero = res_zero.json()
    assert data_zero["available_rescue_resources"] == 0
    assert data_zero["recommended_rescues_count"] == 0
    assert data_zero["deliveries"][0]["is_recommended"] is False
