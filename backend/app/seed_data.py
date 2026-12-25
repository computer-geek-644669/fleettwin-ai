import json
import uuid
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from .models import Truck, Driver, Shipment, Route, Disruption, SimulationRun, SimulationOption, ApprovedDecision, DriverReport, OperationalEvent


from .database import Base, engine


def reset_and_seed_database(db: Session):
    """
    Clears demonstration tables and populates with realistic South Indian logistics operations.
    """
    Base.metadata.create_all(bind=engine)
    # Delete child records first

    db.query(OperationalEvent).delete()
    db.query(DriverReport).delete()
    db.query(ApprovedDecision).delete()
    db.query(SimulationOption).delete()
    db.query(SimulationRun).delete()
    db.query(Disruption).delete()
    db.query(Shipment).delete()
    db.query(Truck).delete()
    db.query(Driver).delete()
    db.query(Route).delete()
    db.commit()

    now = datetime.utcnow()
    # Baseline timing for today's active shipments:
    # Original ETA: today 5:30 PM (i.e. now + 3 hours approx)
    today_base = datetime(now.year, now.month, now.day, 12, 0, 0)
    eta_tn07 = today_base + timedelta(hours=5, minutes=30)  # 5:30 PM
    deadline_tn07 = today_base + timedelta(hours=6, minutes=0)  # 6:00 PM

    # Drivers
    drivers = [
        Driver(id="DRV-101", name="Rajesh Kumar", phone="+91 98401 23456", license_number="DL-0420110012345", rating=4.9, assigned_truck_id="TN-07", status="On Duty", active_instructions="Operating on primary corridor NH-48 towards Bengaluru."),
        Driver(id="DRV-102", name="Suresh Gowda", phone="+91 98802 34567", license_number="DL-0520120023456", rating=4.8, assigned_truck_id="KA-01", status="Available", active_instructions="Staged at Ranipet Logistics Yard. Ready for load dispatch."),
        Driver(id="DRV-103", name="Murugan P", phone="+91 97903 45678", license_number="DL-0420130034567", rating=4.7, assigned_truck_id="TN-09", status="On Duty", active_instructions="Passing Salem bypass on NH-544 towards Coimbatore."),
        Driver(id="DRV-104", name="Venkat Rao", phone="+91 94404 56789", license_number="DL-0920140045678", rating=4.85, assigned_truck_id="AP-03", status="On Duty", active_instructions="Anantapur bypass corridor, steady 60 km/h towards Hyderabad."),
        Driver(id="DRV-105", name="Anand Selvam", phone="+91 99405 67890", license_number="DL-0420150056789", rating=4.75, assigned_truck_id="TN-11", status="On Duty", active_instructions="Crossing Tiruchirappalli toll, proceeding to Madurai on NH-38."),
        Driver(id="DRV-106", name="Manjunath K", phone="+91 98806 78901", license_number="DL-0520160067890", rating=4.9, assigned_truck_id="KA-05", status="On Duty", active_instructions="Approaching Hosur toll on NH-44 towards Bengaluru."),
        Driver(id="DRV-107", name="Karthik V", phone="+91 97107 89012", license_number="DL-0420170078901", rating=4.6, assigned_truck_id="TN-15", status="Available", active_instructions="Depot standby at Kanchipuram yard."),
    ]
    for d in drivers:
        db.add(d)
    db.commit()

    # Routes with coordinates
    routes = [
        Route(
            id="RT-CHN-BLR",
            name="Chennai to Bengaluru (NH-48)",
            origin="Chennai",
            destination="Bengaluru",
            total_distance_km=340.0,
            standard_duration_mins=390,
            estimated_toll_cost=1150.0,
            is_alternative=False,
            waypoints_json=json.dumps([
                [13.0827, 80.2707, "Chennai Hub"],
                [12.9654, 79.9415, "Sriperumbudur"],
                [12.9279, 79.3330, "Ranipet"],
                [12.9165, 79.1325, "Vellore"],
                [12.8252, 78.5996, "Ambur"],
                [12.5937, 78.2327, "Krishnagiri"],
                [12.7409, 77.8253, "Hosur"],
                [12.9716, 77.5946, "Bengaluru Terminal"]
            ]),
        ),
        Route(
            id="RT-CHN-CBE",
            name="Chennai to Coimbatore (NH-544)",
            origin="Chennai",
            destination="Coimbatore",
            total_distance_km=510.0,
            standard_duration_mins=540,
            estimated_toll_cost=1520.0,
            is_alternative=False,
            waypoints_json=json.dumps([
                [13.0827, 80.2707, "Chennai Hub"],
                [12.2253, 79.0747, "Tiruvannamalai"],
                [11.6643, 78.1460, "Salem"],
                [11.3410, 77.7172, "Erode"],
                [11.0168, 76.9558, "Coimbatore Industrial Estate"]
            ]),
        ),
        Route(
            id="RT-BLR-HYD",
            name="Bengaluru to Hyderabad (NH-44)",
            origin="Bengaluru",
            destination="Hyderabad",
            total_distance_km=570.0,
            standard_duration_mins=600,
            estimated_toll_cost=1850.0,
            is_alternative=False,
            waypoints_json=json.dumps([
                [12.9716, 77.5946, "Bengaluru Hub"],
                [13.6288, 77.7281, "Chikkaballapur"],
                [14.6819, 77.6006, "Anantapur"],
                [15.8281, 78.0373, "Kurnool"],
                [17.3850, 78.4867, "Hyderabad Pharma City"]
            ]),
        ),
        Route(
            id="RT-CHN-MDU",
            name="Chennai to Madurai (NH-38)",
            origin="Chennai",
            destination="Madurai",
            total_distance_km=465.0,
            standard_duration_mins=490,
            estimated_toll_cost=1340.0,
            is_alternative=False,
            waypoints_json=json.dumps([
                [13.0827, 80.2707, "Chennai Hub"],
                [11.9401, 79.4861, "Villupuram"],
                [10.7905, 78.7047, "Tiruchirappalli"],
                [9.9252, 78.1198, "Madurai Logistics Park"]
            ]),
        ),
        Route(
            id="RT-CBE-BLR",
            name="Coimbatore to Bengaluru (NH-44)",
            origin="Coimbatore",
            destination="Bengaluru",
            total_distance_km=365.0,
            standard_duration_mins=420,
            estimated_toll_cost=1180.0,
            is_alternative=False,
            waypoints_json=json.dumps([
                [11.0168, 76.9558, "Coimbatore Hub"],
                [11.6643, 78.1460, "Salem"],
                [12.5937, 78.2327, "Krishnagiri"],
                [12.7409, 77.8253, "Hosur"],
                [12.9716, 77.5946, "Bengaluru Facility"]
            ]),
        ),
    ]
    for r in routes:
        db.add(r)
    db.commit()

    # Trucks
    trucks = [
        Truck(
            id="TN-07",
            driver_id="DRV-101",
            model="Tata Signa 4825.TK",
            capacity_kg=25000.0,
            current_load_kg=14200.0,
            fuel_efficiency_kmpl=3.8,
            fuel_price_per_l=96.0,
            status="On Time",
            current_location_name="Sriperumbudur (NH-48)",
            current_lat=12.9654,
            current_lng=79.9415,
            origin_name="Chennai Hub",
            destination_name="Bengaluru Electronics City",
            assigned_shipment_id="SHP-8001",
            active_route_id="RT-CHN-BLR",
            route_name="Chennai to Bengaluru (NH-48)",
        ),
        Truck(
            id="KA-01",
            driver_id="DRV-102",
            model="BharatBenz 3528R",
            capacity_kg=20000.0,
            current_load_kg=0.0,
            fuel_efficiency_kmpl=4.0,
            fuel_price_per_l=96.0,
            status="Available",
            current_location_name="Ranipet Logistics Yard",
            current_lat=12.9279,
            current_lng=79.3330,
            origin_name="Ranipet",
            destination_name="Standby",
            assigned_shipment_id=None,
            active_route_id=None,
            route_name="Standby / Ready for Dispatch",
        ),
        Truck(
            id="TN-09",
            driver_id="DRV-103",
            model="Ashok Leyland 4220",
            capacity_kg=28000.0,
            current_load_kg=18500.0,
            fuel_efficiency_kmpl=3.5,
            fuel_price_per_l=96.0,
            status="On Time",
            current_location_name="Salem Bypass (NH-544)",
            current_lat=11.6643,
            current_lng=78.1460,
            origin_name="Chennai Hub",
            destination_name="Coimbatore Industrial Estate",
            assigned_shipment_id="SHP-8002",
            active_route_id="RT-CHN-CBE",
            route_name="Chennai to Coimbatore (NH-544)",
        ),
        Truck(
            id="AP-03",
            driver_id="DRV-104",
            model="Tata Prima 5530.S",
            capacity_kg=32000.0,
            current_load_kg=22000.0,
            fuel_efficiency_kmpl=3.2,
            fuel_price_per_l=96.0,
            status="On Time",
            current_location_name="Anantapur Corridor (NH-44)",
            current_lat=14.6819,
            current_lng=77.6006,
            origin_name="Bengaluru Hub",
            destination_name="Hyderabad Pharma City",
            assigned_shipment_id="SHP-8003",
            active_route_id="RT-BLR-HYD",
            route_name="Bengaluru to Hyderabad (NH-44)",
        ),
        Truck(
            id="TN-11",
            driver_id="DRV-105",
            model="Eicher Pro 6028",
            capacity_kg=18000.0,
            current_load_kg=11400.0,
            fuel_efficiency_kmpl=4.2,
            fuel_price_per_l=96.0,
            status="On Time",
            current_location_name="Tiruchirappalli Hub (NH-38)",
            current_lat=10.7905,
            current_lng=78.7047,
            origin_name="Chennai Hub",
            destination_name="Madurai Logistics Park",
            assigned_shipment_id="SHP-8004",
            active_route_id="RT-CHN-MDU",
            route_name="Chennai to Madurai (NH-38)",
        ),
        Truck(
            id="KA-05",
            driver_id="DRV-106",
            model="Mahindra Blazo X 35",
            capacity_kg=22000.0,
            current_load_kg=15100.0,
            fuel_efficiency_kmpl=3.7,
            fuel_price_per_l=96.0,
            status="On Time",
            current_location_name="Hosur Toll Plaza (NH-44)",
            current_lat=12.7409,
            current_lng=77.8253,
            origin_name="Coimbatore Hub",
            destination_name="Bengaluru Adugodi Facility",
            assigned_shipment_id="SHP-8005",
            active_route_id="RT-CBE-BLR",
            route_name="Coimbatore to Bengaluru (NH-44)",
        ),
        Truck(
            id="TN-15",
            driver_id="DRV-107",
            model="Tata Ultra T.16",
            capacity_kg=10000.0,
            current_load_kg=0.0,
            fuel_efficiency_kmpl=5.2,
            fuel_price_per_l=96.0,
            status="Available",
            current_location_name="Kanchipuram Depot",
            current_lat=12.8342,
            current_lng=79.7036,
            origin_name="Kanchipuram",
            destination_name="Standby",
            assigned_shipment_id=None,
            active_route_id=None,
            route_name="Standby / Yard Staging",
        ),
    ]
    for t in trucks:
        db.add(t)
    db.commit()

    # Shipments
    shipments = [
        Shipment(
            id="SHP-8001",
            tracking_number="FT-CHN-BLR-8001",
            customer_name="Foxconn Technology Group",
            origin="Chennai Hub",
            destination="Bengaluru Electronics City",
            cargo_weight_kg=14200.0,
            cargo_type="Precision Display Panels & High-Value ICs",
            assigned_truck_id="TN-07",
            status="In Transit",
            scheduled_departure=today_base - timedelta(hours=3),
            original_eta=eta_tn07,
            current_eta=eta_tn07,
            delivery_deadline=deadline_tn07,
            delay_impact_rate_per_min=25.0,
            is_at_risk=False,
            last_update_note="Departed Sriperumbudur checkpoint on schedule.",
        ),
        Shipment(
            id="SHP-8002",
            tracking_number="FT-CHN-CBE-8002",
            customer_name="Hyundai Mobis India",
            origin="Chennai Hub",
            destination="Coimbatore Industrial Estate",
            cargo_weight_kg=18500.0,
            cargo_type="Automotive Transmission & Chassis Parts",
            assigned_truck_id="TN-09",
            status="In Transit",
            scheduled_departure=today_base - timedelta(hours=4),
            original_eta=today_base + timedelta(hours=7, minutes=0),
            current_eta=today_base + timedelta(hours=7, minutes=0),
            delivery_deadline=today_base + timedelta(hours=8, minutes=0),
            delay_impact_rate_per_min=30.0,
            is_at_risk=False,
            last_update_note="En route near Salem bypass.",
        ),
        Shipment(
            id="SHP-8003",
            tracking_number="FT-BLR-HYD-8003",
            customer_name="Dr. Reddy's Laboratories",
            origin="Bengaluru Hub",
            destination="Hyderabad Pharma City",
            cargo_weight_kg=22000.0,
            cargo_type="Cold-Chain Active Pharmaceutical Ingredients",
            assigned_truck_id="AP-03",
            status="In Transit",
            scheduled_departure=today_base - timedelta(hours=5),
            original_eta=today_base + timedelta(hours=8, minutes=30),
            current_eta=today_base + timedelta(hours=8, minutes=30),
            delivery_deadline=today_base + timedelta(hours=9, minutes=0),
            delay_impact_rate_per_min=40.0,
            is_at_risk=False,
            last_update_note="Reefer temperature nominal at 4°C. Anantapur sector.",
        ),
        Shipment(
            id="SHP-8004",
            tracking_number="FT-CHN-MDU-8004",
            customer_name="Madura Fashion & Lifestyle",
            origin="Chennai Hub",
            destination="Madurai Logistics Park",
            cargo_weight_kg=11400.0,
            cargo_type="Export Finished Garments & Fabrics",
            assigned_truck_id="TN-11",
            status="In Transit",
            scheduled_departure=today_base - timedelta(hours=2),
            original_eta=today_base + timedelta(hours=6, minutes=45),
            current_eta=today_base + timedelta(hours=6, minutes=45),
            delivery_deadline=today_base + timedelta(hours=7, minutes=30),
            delay_impact_rate_per_min=20.0,
            is_at_risk=False,
            last_update_note="Trichy ring road cleared smoothly.",
        ),
        Shipment(
            id="SHP-8005",
            tracking_number="FT-CBE-BLR-8005",
            customer_name="Bosch India Automotive",
            origin="Coimbatore Hub",
            destination="Bengaluru Adugodi Facility",
            cargo_weight_kg=15100.0,
            cargo_type="Common Rail Fuel Injection Systems",
            assigned_truck_id="KA-05",
            status="In Transit",
            scheduled_departure=today_base - timedelta(hours=3, minutes=30),
            original_eta=today_base + timedelta(hours=4, minutes=30),
            current_eta=today_base + timedelta(hours=4, minutes=30),
            delivery_deadline=today_base + timedelta(hours=5, minutes=0),
            delay_impact_rate_per_min=35.0,
            is_at_risk=False,
            last_update_note="Hosur toll cleared. Approaching Attibele border.",
        ),
        Shipment(
            id="SHP-8006",
            tracking_number="FT-HSR-CHN-8006",
            customer_name="Titan Precision Engineering",
            origin="Hosur",
            destination="Chennai Port",
            cargo_weight_kg=6500.0,
            cargo_type="High-Precision Watch Micro-drives",
            assigned_truck_id=None,
            status="Pending",
            scheduled_departure=today_base + timedelta(hours=14),
            original_eta=today_base + timedelta(hours=22),
            current_eta=today_base + timedelta(hours=22),
            delivery_deadline=today_base + timedelta(hours=23),
            delay_impact_rate_per_min=25.0,
            is_at_risk=False,
            last_update_note="Awaiting vehicle allocation at Hosur dispatch dock.",
        ),
        Shipment(
            id="SHP-8007",
            tracking_number="FT-HSR-HYD-8007",
            customer_name="TVS Motor Company",
            origin="Hosur",
            destination="Hyderabad Distribution Center",
            cargo_weight_kg=12000.0,
            cargo_type="Two-Wheeler Transmission Sub-assemblies",
            assigned_truck_id=None,
            status="Pending",
            scheduled_departure=today_base + timedelta(hours=16),
            original_eta=today_base + timedelta(hours=28),
            current_eta=today_base + timedelta(hours=28),
            delivery_deadline=today_base + timedelta(hours=30),
            delay_impact_rate_per_min=20.0,
            is_at_risk=False,
            last_update_note="Staged in bay 4, manifest verified.",
        ),
        Shipment(
            id="SHP-8008",
            tracking_number="FT-CHN-BLR-8008",
            customer_name="Lucas-TVS Automotive",
            origin="Chennai Padi",
            destination="Bengaluru Peenya Hub",
            cargo_weight_kg=9800.0,
            cargo_type="Heavy Starter Motors & Alternators",
            assigned_truck_id=None,
            status="Delivered",
            scheduled_departure=today_base - timedelta(days=1, hours=8),
            original_eta=today_base - timedelta(days=1),
            current_eta=today_base - timedelta(days=1),
            delivery_deadline=today_base - timedelta(days=1, hours=-1),
            delay_impact_rate_per_min=25.0,
            is_at_risk=False,
            last_update_note="Delivered on-time. Proof of delivery signed by receiver.",
        ),
    ]
    for s in shipments:
        db.add(s)
    db.commit()

    # Initial Operational Events
    events = [
        OperationalEvent(
            id="EVT-001",
            truck_id="TN-07",
            event_type="DISPATCH_COMPLETED",
            summary="TN-07 departed Chennai Hub for Bengaluru",
            details="Carrying 14.2 tons of precision electronics for Foxconn.",
            severity="INFO",
            created_at=now - timedelta(minutes=140),
        ),
        OperationalEvent(
            id="EVT-002",
            truck_id="KA-01",
            event_type="STAGING_VERIFIED",
            summary="KA-01 stationed at Ranipet staging terminal",
            details="Vehicle inspected, fuel tank 100%, 20-ton payload capacity available.",
            severity="INFO",
            created_at=now - timedelta(minutes=90),
        ),
        OperationalEvent(
            id="EVT-003",
            truck_id="AP-03",
            event_type="TELEMETRY_CHECK",
            summary="AP-03 reefer temperature optimal at 4.2°C",
            details="Cold chain API payload verified on NH-44 Anantapur corridor.",
            severity="SUCCESS",
            created_at=now - timedelta(minutes=45),
        ),
        OperationalEvent(
            id="EVT-004",
            truck_id="TN-11",
            event_type="TOLL_TRANSIT",
            summary="TN-11 cleared Samayapuram Toll Plaza",
            details="FASTag auto-debit successful (₹215). Average speed 58 km/h.",
            severity="INFO",
            created_at=now - timedelta(minutes=30),
        ),
    ]
    for e in events:
        db.add(e)
    db.commit()


def trigger_demo_disruption(db: Session):
    """
    Triggers the critical live demo scenario:
    Chennai–Bengaluru Delivery Disruption (TN-07)
    - Truck ID: TN-07
    - Route: Chennai to Bengaluru
    - Disruption: Traffic Congestion at Sriperumbudur (NH-48)
    - Delay: 180 minutes
    - Original ETA: 5:30 PM -> Updated ETA: 8:30 PM
    - Shipment Deadline: 6:00 PM (breached by 2.5 hours / 150 min lateness!)
    """
    truck = db.query(Truck).filter(Truck.id == "TN-07").first()
    shipment = db.query(Shipment).filter(Shipment.id == "SHP-8001").first()

    if not truck or not shipment:
        return None

    # Reuse existing active demo disruption if already triggered (prevents duplicate IDs & clutter)
    existing = (
        db.query(Disruption)
        .filter(
            Disruption.truck_id == "TN-07",
            Disruption.shipment_id == "SHP-8001",
            Disruption.status == "Active",
        )
        .order_by(Disruption.created_at.desc())
        .first()
    )

    # Update truck state
    truck.status = "Delayed"
    truck.current_location_name = "Sriperumbudur (NH-48) - Gridlock"

    # Update shipment ETA and flag at risk
    shipment.current_eta = shipment.original_eta + timedelta(minutes=180)
    shipment.is_at_risk = True
    shipment.status = "Delayed"
    shipment.last_update_note = "Severe multi-vehicle collision gridlock near Sriperumbudur toll. Traffic halted."

    if existing:
        existing.delay_minutes = 180
        existing.severity = "Critical"
        existing.location_name = "Sriperumbudur Toll (NH-48)"
        db.commit()
        db.refresh(existing)
        return existing

    # Create Disruption record with unique UUID-based ID
    disruption = Disruption(
        id=f"DIS-DEMO-{uuid.uuid4().hex[:6].upper()}",
        truck_id="TN-07",
        shipment_id="SHP-8001",
        disruption_type="Traffic congestion",
        location_name="Sriperumbudur Toll (NH-48)",
        lat=12.9654,
        lng=79.9415,
        delay_minutes=180,
        severity="Critical",
        description="Massive multi-axle freight overturning blocking all 3 lanes on NH-48 Sriperumbudur stretch. Estimated police clearance time: 3 hours.",
        status="Active",
        reported_by="System Telemetry (FASTag & GPS Anomaly)",
        created_at=datetime.utcnow(),
    )
    db.add(disruption)

    # Log operational event with unique UUID-based ID
    event = OperationalEvent(
        id=f"EVT-DEMO-{uuid.uuid4().hex[:6].upper()}",
        truck_id="TN-07",
        event_type="DISRUPTION_DETECTED",
        summary="CRITICAL: 180 min traffic standstill on NH-48 Sriperumbudur for TN-07",
        details="Delivery to Foxconn Bengaluru will breach 6:00 PM deadline (Projected ETA 8:30 PM). Simulation required immediately.",
        severity="CRITICAL",
        created_at=datetime.utcnow(),
    )

    db.add(event)
    db.commit()
    db.refresh(disruption)
    return disruption
