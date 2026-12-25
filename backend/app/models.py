from datetime import datetime
from sqlalchemy import (
    Column,
    String,
    Integer,
    Float,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
)
from sqlalchemy.orm import relationship
from .database import Base


class Truck(Base):
    __tablename__ = "trucks"

    id = Column(String(50), primary_key=True, index=True)
    driver_id = Column(String(50), ForeignKey("drivers.id"), nullable=True)
    model = Column(String(100), default="Tata Signa 4825.TK")
    capacity_kg = Column(Float, default=25000.0)
    current_load_kg = Column(Float, default=0.0)
    fuel_efficiency_kmpl = Column(Float, default=3.8)
    fuel_price_per_l = Column(Float, default=96.0)
    status = Column(String(50), default="Available")  # "On Time", "Delayed", "Disrupted", "Available"
    current_location_name = Column(String(150), default="Chennai")
    current_lat = Column(Float, default=13.0827)
    current_lng = Column(Float, default=80.2707)
    origin_name = Column(String(100), default="Chennai")
    destination_name = Column(String(100), default="Bengaluru")
    assigned_shipment_id = Column(String(50), nullable=True)
    active_route_id = Column(String(50), nullable=True)
    route_name = Column(String(150), default="NH-48 Corridor")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    driver = relationship("Driver", back_populates="truck", foreign_keys=[driver_id])


class Driver(Base):
    __tablename__ = "drivers"

    id = Column(String(50), primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    phone = Column(String(50), default="+91 98401 23456")
    license_number = Column(String(50), default="DL-0420110012345")
    rating = Column(Float, default=4.8)
    assigned_truck_id = Column(String(50), nullable=True)
    active_instructions = Column(Text, nullable=True)
    status = Column(String(50), default="On Duty")

    truck = relationship("Truck", back_populates="driver", foreign_keys=[Truck.driver_id], uselist=False)


class Shipment(Base):
    __tablename__ = "shipments"

    id = Column(String(50), primary_key=True, index=True)
    tracking_number = Column(String(50), unique=True, index=True)
    customer_name = Column(String(150), nullable=False)
    origin = Column(String(100), nullable=False)
    destination = Column(String(100), nullable=False)
    cargo_weight_kg = Column(Float, default=14000.0)
    cargo_type = Column(String(100), default="Electronics & High-Value Cargo")
    assigned_truck_id = Column(String(50), ForeignKey("trucks.id"), nullable=True)
    status = Column(String(50), default="In Transit")  # "In Transit", "Delivered", "Delayed", "Pending"
    scheduled_departure = Column(DateTime, default=datetime.utcnow)
    original_eta = Column(DateTime, nullable=False)
    current_eta = Column(DateTime, nullable=False)
    delivery_deadline = Column(DateTime, nullable=False)
    delay_impact_rate_per_min = Column(Float, default=25.0)  # INR per minute late
    is_at_risk = Column(Boolean, default=False)
    last_update_note = Column(String(250), default="En route on schedule")


class Route(Base):
    __tablename__ = "routes"

    id = Column(String(50), primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    origin = Column(String(100), nullable=False)
    destination = Column(String(100), nullable=False)
    total_distance_km = Column(Float, default=340.0)
    standard_duration_mins = Column(Integer, default=390)
    estimated_toll_cost = Column(Float, default=1150.0)
    is_alternative = Column(Boolean, default=False)
    waypoints_json = Column(Text, default="[]")


class Disruption(Base):
    __tablename__ = "disruptions"

    id = Column(String(50), primary_key=True, index=True)
    truck_id = Column(String(50), ForeignKey("trucks.id"), nullable=False)
    shipment_id = Column(String(50), ForeignKey("shipments.id"), nullable=True)
    disruption_type = Column(String(100), nullable=False)
    location_name = Column(String(150), nullable=False)
    lat = Column(Float, default=12.9654)
    lng = Column(Float, default=79.9415)
    delay_minutes = Column(Integer, default=180)
    severity = Column(String(50), default="Critical")  # Low, Medium, High, Critical
    description = Column(Text, nullable=True)
    status = Column(String(50), default="Active")  # Active, Simulating, Resolved
    reported_by = Column(String(100), default="System Telemetry")
    created_at = Column(DateTime, default=datetime.utcnow)


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id = Column(String(50), primary_key=True, index=True)
    disruption_id = Column(String(50), ForeignKey("disruptions.id"), nullable=True)
    truck_id = Column(String(50), ForeignKey("trucks.id"), nullable=False)
    shipment_id = Column(String(50), ForeignKey("shipments.id"), nullable=True)
    delay_minutes = Column(Integer, default=180)
    fuel_price = Column(Float, default=96.0)
    fuel_efficiency = Column(Float, default=3.8)
    delay_impact_rate = Column(Float, default=25.0)
    transfer_handling_time_mins = Column(Integer, default=45)
    additional_route_distance_km = Column(Float, default=38.0)
    recommended_option_id = Column(String(50), nullable=True)
    recommended_action = Column(String(150), nullable=True)
    recommendation_reason = Column(Text, nullable=True)
    cost_difference_vs_baseline = Column(Float, default=0.0)
    delay_difference_vs_baseline = Column(Integer, default=0)
    status = Column(String(50), default="Completed")  # Completed, Approved
    created_at = Column(DateTime, default=datetime.utcnow)

    options = relationship("SimulationOption", back_populates="simulation_run", cascade="all, delete-orphan")


class SimulationOption(Base):
    __tablename__ = "simulation_options"

    id = Column(String(50), primary_key=True, index=True)
    simulation_run_id = Column(String(50), ForeignKey("simulation_runs.id"), nullable=False)
    option_code = Column(String(50), nullable=False)  # "OPTION_A", "OPTION_B", "OPTION_C"
    title = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    is_feasible = Column(Boolean, default=True)
    infeasible_reason = Column(Text, nullable=True)
    estimated_delay_minutes = Column(Integer, default=0)
    projected_eta = Column(DateTime, nullable=True)
    additional_distance_km = Column(Float, default=0.0)
    additional_fuel_cost = Column(Float, default=0.0)
    additional_toll_cost = Column(Float, default=0.0)
    transfer_cost = Column(Float, default=0.0)
    total_incremental_operating_cost = Column(Float, default=0.0)
    late_delivery_penalty_impact = Column(Float, default=0.0)
    total_estimated_impact = Column(Float, default=0.0)
    is_recommended = Column(Boolean, default=False)
    reassigned_truck_id = Column(String(50), nullable=True)
    alternative_route_name = Column(String(150), nullable=True)

    simulation_run = relationship("SimulationRun", back_populates="options")


class ApprovedDecision(Base):
    __tablename__ = "approved_decisions"

    id = Column(String(50), primary_key=True, index=True)
    simulation_run_id = Column(String(50), ForeignKey("simulation_runs.id"), nullable=False)
    option_id = Column(String(50), nullable=False)
    truck_id = Column(String(50), ForeignKey("trucks.id"), nullable=False)
    shipment_id = Column(String(50), ForeignKey("shipments.id"), nullable=True)
    approved_by = Column(String(100), default="Fleet Operations Manager")
    approved_action = Column(String(150), nullable=False)
    operational_instructions = Column(Text, nullable=False)
    estimated_delay_avoided_mins = Column(Integer, default=0)
    estimated_cost_saved = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)


class DriverReport(Base):
    __tablename__ = "driver_reports"

    id = Column(String(50), primary_key=True, index=True)
    driver_id = Column(String(50), ForeignKey("drivers.id"), nullable=False)
    truck_id = Column(String(50), ForeignKey("trucks.id"), nullable=False)
    incident_type = Column(String(100), nullable=False)
    location_name = Column(String(150), nullable=False)
    estimated_delay_mins = Column(Integer, default=60)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class OperationalEvent(Base):
    __tablename__ = "operational_events"

    id = Column(String(50), primary_key=True, index=True)
    truck_id = Column(String(50), nullable=True)
    event_type = Column(String(100), nullable=False)
    summary = Column(String(200), nullable=False)
    details = Column(Text, nullable=True)
    severity = Column(String(50), default="INFO")  # INFO, WARNING, CRITICAL, SUCCESS
    created_at = Column(DateTime, default=datetime.utcnow)
