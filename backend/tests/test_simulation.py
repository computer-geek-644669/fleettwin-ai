from datetime import datetime, timedelta
import pytest
from app.simulation.engine import calculate_simulation_options, CalculatedOption
from app.simulation.optimizer import optimize_simulation_options
from app.database import engine, Base, SessionLocal
from app.models import Truck, Shipment, Driver, Route, Disruption, SimulationRun, SimulationOption, ApprovedDecision
from app.seed_data import reset_and_seed_database
from fastapi.testclient import TestClient
from app.main import app


class MockTruck:
    def __init__(self, id, capacity_kg=25000.0, status="On Time", fuel_efficiency_kmpl=3.8, fuel_price_per_l=96.0, model="Tata Signa"):
        self.id = id
        self.capacity_kg = capacity_kg
        self.status = status
        self.fuel_efficiency_kmpl = fuel_efficiency_kmpl
        self.fuel_price_per_l = fuel_price_per_l
        self.model = model


class MockShipment:
    def __init__(self, id="SHP-8001", cargo_weight_kg=14000.0, original_eta=None, delivery_deadline=None, delay_impact_rate_per_min=25.0):
        self.id = id
        self.cargo_weight_kg = cargo_weight_kg
        now = datetime.utcnow()
        self.original_eta = original_eta or (now + timedelta(hours=3))
        # Deadline 30 minutes after original ETA
        self.delivery_deadline = delivery_deadline or (self.original_eta + timedelta(minutes=30))
        self.delay_impact_rate_per_min = delay_impact_rate_per_min


# Test 1: No-disruption scenario (0 min delay)
def test_no_disruption_scenario():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment()
    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[],
        delay_minutes=0,
    )
    best_opt, cost_diff, delay_diff, reason = optimize_simulation_options(options)
    # With 0 delay, Option A arrives on time, with 0 late penalty and 0 operating cost
    opt_a = next(o for o in options if o.option_code == "OPTION_A")
    assert opt_a.estimated_delay_minutes == 0
    assert opt_a.late_delivery_penalty_impact == 0.0
    assert opt_a.total_estimated_impact == 0.0
    assert best_opt.option_code == "OPTION_A"


# Test 2: Traffic-delay scenario (180 mins)
def test_traffic_delay_scenario():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment()
    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[],
        delay_minutes=180,
        delay_impact_rate=25.0,
    )
    opt_a = next(o for o in options if o.option_code == "OPTION_A")
    assert opt_a.estimated_delay_minutes == 180
    # Deadline was +30 min, so late by 150 min => 150 * 25 = 3750 INR
    assert opt_a.late_delivery_penalty_impact == 3750.0
    assert opt_a.total_estimated_impact == 3750.0


# Test 3: Rerouting scenario (Option B avoids heavy delay)
def test_rerouting_scenario():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment()
    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[],
        delay_minutes=180,
        delay_impact_rate=25.0,
        additional_route_distance_km=38.0,
    )
    opt_b = next(o for o in options if o.option_code == "OPTION_B")
    assert opt_b.is_feasible is True
    # Option B delay is much lower than 180 min (approx 66 mins)
    assert opt_b.estimated_delay_minutes < 180
    assert opt_b.total_incremental_operating_cost > 0.0
    best_opt, cost_diff, delay_diff, reason = optimize_simulation_options(options)
    # Option B total impact is lower than Option A penalty (3750)
    assert best_opt.option_code == "OPTION_B"
    assert cost_diff > 0


# Test 4: Feasible truck reassignment (Option C)
def test_feasible_truck_reassignment():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment(cargo_weight_kg=12000.0)
    candidate_available = MockTruck(id="KA-01", capacity_kg=20000.0, status="Available")

    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[candidate_available],
        delay_minutes=180,
        transfer_handling_time_mins=45,
    )
    opt_c = next(o for o in options if o.option_code == "OPTION_C")
    assert opt_c.is_feasible is True
    assert opt_c.reassigned_truck_id == "KA-01"
    assert opt_c.transfer_cost == 2200.0


# Test 5: Reassignment rejected because of insufficient capacity
def test_reassignment_rejected_insufficient_capacity():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment(cargo_weight_kg=18000.0)
    # Available truck only has 10,000 kg capacity
    candidate_small = MockTruck(id="TN-15", capacity_kg=10000.0, status="Available")

    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[candidate_small],
        delay_minutes=180,
    )
    opt_c = next(o for o in options if o.option_code == "OPTION_C")
    assert opt_c.is_feasible is False
    assert "payload capacity" in opt_c.infeasible_reason


# Test 6: No feasible alternative (No other trucks and excessive detour)
def test_no_feasible_alternative():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment()
    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[],
        delay_minutes=20,  # small delay, delay penalty is 0 since deadline is +30m
        additional_route_distance_km=150.0,  # huge detour
    )
    opt_b = next(o for o in options if o.option_code == "OPTION_B")
    best_opt, cost_diff, delay_diff, reason = optimize_simulation_options(options)
    # Continuing on original route is better than huge detour
    assert best_opt.option_code == "OPTION_A"


# Test 7: Recommendation changing when cost assumptions change
def test_recommendation_changes_with_assumptions():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment()

    # Case 7A: High late penalty rate (₹100/min) => Option B (Reroute) wins by a landslide
    options_high_penalty = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[],
        delay_minutes=180,
        delay_impact_rate=100.0,
        fuel_price=96.0,
    )
    best_high, _, _, _ = optimize_simulation_options(options_high_penalty)
    assert best_high.option_code == "OPTION_B"

    # Case 7B: Zero late penalty rate (₹0/min) and very expensive fuel (₹500/L)
    # Operating cost of rerouting is high, while continuing route has zero penalty
    options_zero_penalty = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[],
        delay_minutes=180,
        delay_impact_rate=0.0,
        fuel_price=500.0,
    )
    best_zero, _, _, _ = optimize_simulation_options(options_zero_penalty)
    assert best_zero.option_code == "OPTION_A"


# Test 8: Correct state update after manager approval
def test_correct_state_update_after_manager_approval():
    client = TestClient(app)
    # Reset DB
    client.post("/api/demo/reset")

    # Trigger demo disruption
    res_trigger = client.post("/api/demo/trigger")
    assert res_trigger.status_code == 200

    # Verify truck TN-07 is Delayed
    res_truck = client.get("/api/trucks/TN-07")
    assert res_truck.json()["status"] == "Delayed"

    # Run simulation
    res_sim = client.post("/api/simulations", json={"truck_id": "TN-07"})
    assert res_sim.status_code == 200
    sim_data = res_sim.json()
    sim_id = sim_data["id"]

    # Manager approves Option B
    res_approve = client.post(f"/api/simulations/{sim_id}/approve", json={"option_id": "OPTION_B"})
    assert res_approve.status_code == 200
    approval_result = res_approve.json()
    assert approval_result["success"] is True

    # Check updated truck status
    res_truck_updated = client.get("/api/trucks/TN-07")
    assert res_truck_updated.json()["status"] == "On Time"
    assert "Alternative" in res_truck_updated.json()["route_name"]

    # Check driver instructions updated
    res_driver = client.get("/api/drivers/DRV-101/assignments")
    assert "ACTION APPROVED BY MANAGER" in res_driver.json()["driver"]["active_instructions"]

    # Check decision appears in analytics
    res_analytics = client.get("/api/analytics")
    assert len(res_analytics.json()["decisions_history"]) >= 1


def test_demo_trigger_idempotent_no_500():
    client = TestClient(app)
    client.post("/api/demo/reset")
    r1 = client.post("/api/demo/trigger")
    r2 = client.post("/api/demo/trigger")
    assert r1.status_code == 200
    assert r2.status_code == 200
    disruptions = client.get("/api/disruptions").json()
    active = [d for d in disruptions if d["status"] == "Active" and d["truck_id"] == "TN-07"]
    assert len(active) == 1


def test_double_approve_rejected_with_409():
    client = TestClient(app)
    client.post("/api/demo/reset")
    client.post("/api/demo/trigger")
    sim_id = client.post("/api/simulations", json={"truck_id": "TN-07"}).json()["id"]
    first = client.post(f"/api/simulations/{sim_id}/approve", json={"option_id": "OPTION_B"})
    second = client.post(f"/api/simulations/{sim_id}/approve", json={"option_id": "OPTION_B"})
    assert first.status_code == 200
    assert second.status_code == 409


def test_zero_delay_override_not_replaced_with_180():
    client = TestClient(app)
    client.post("/api/demo/reset")
    res = client.post("/api/simulations", json={"truck_id": "TN-07", "delay_minutes": 0})
    assert res.status_code == 200
    data = res.json()
    assert data["delay_minutes"] == 0
    assert data["recommended_option_id"] == "OPTION_A"


def test_reassignment_skips_busy_on_time_trucks():
    truck = MockTruck(id="TN-07")
    shipment = MockShipment(cargo_weight_kg=14000.0)
    busy_truck = MockTruck(id="TN-09", capacity_kg=28000.0, status="On Time")
    busy_truck.assigned_shipment_id = "SHP-8002"
    options = calculate_simulation_options(
        truck=truck,
        shipment=shipment,
        candidate_trucks=[busy_truck],
        delay_minutes=180,
    )
    opt_c = next(o for o in options if o.option_code == "OPTION_C")
    assert opt_c.is_feasible is False


def test_option_c_approval_transfers_shipment_cleanly():
    client = TestClient(app)
    client.post("/api/demo/reset")
    client.post("/api/demo/trigger")
    sim = client.post("/api/simulations", json={"truck_id": "TN-07"}).json()
    res = client.post(f"/api/simulations/{sim['id']}/approve", json={"option_id": "OPTION_C"})
    assert res.status_code == 200
    old_truck = client.get("/api/trucks/TN-07").json()
    new_truck = client.get("/api/trucks/KA-01").json()
    assert old_truck["status"] == "Available"
    assert old_truck["assigned_shipment_id"] is None
    assert new_truck["status"] == "On Time"
    assert new_truck["assigned_shipment_id"] == "SHP-8001"
    # Subsequent simulation on now-empty TN-07 cleanly returns 400 (not 500)
    empty_sim = client.post("/api/simulations", json={"truck_id": "TN-07"})
    assert empty_sim.status_code == 400


def test_driver_report_validation():
    client = TestClient(app)
    client.post("/api/demo/reset")
    bad = client.post("/api/drivers/reports", json={
        "driver_id": "DRV-101",
        "truck_id": "TN-07",
        "incident_type": "Traffic delay",
        "location_name": "Ranipet",
        "estimated_delay_mins": -30,
    })
    assert bad.status_code == 422
    blank_loc = client.post("/api/drivers/reports", json={
        "driver_id": "DRV-101",
        "truck_id": "TN-07",
        "incident_type": "Traffic delay",
        "location_name": "   ",
        "estimated_delay_mins": 60,
    })
    assert blank_loc.status_code == 400


def test_analytics_no_fake_disruptions_when_empty():
    client = TestClient(app)
    client.post("/api/demo/reset")
    data = client.get("/api/analytics").json()
    assert data["disruption_breakdown"] == []
    assert data["corridor_data_is_sample"] is True

