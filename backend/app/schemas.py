from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


# Truck Schemas
class DriverBasic(BaseModel):
    id: str
    name: str
    phone: str
    rating: float
    status: str
    active_instructions: Optional[str] = None

    class Config:
        from_attributes = True


class TruckBase(BaseModel):
    id: str
    model: str
    capacity_kg: float
    current_load_kg: float
    fuel_efficiency_kmpl: float
    fuel_price_per_l: float
    status: str
    current_location_name: str
    current_lat: float
    current_lng: float
    origin_name: str
    destination_name: str
    assigned_shipment_id: Optional[str] = None
    route_name: str


class TruckResponse(TruckBase):
    driver_id: Optional[str] = None
    driver: Optional[DriverBasic] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Shipment Schemas
class ShipmentResponse(BaseModel):
    id: str
    tracking_number: str
    customer_name: str
    origin: str
    destination: str
    cargo_weight_kg: float
    cargo_type: str
    assigned_truck_id: Optional[str] = None
    status: str
    scheduled_departure: datetime
    original_eta: datetime
    current_eta: datetime
    delivery_deadline: datetime
    delay_impact_rate_per_min: float
    is_at_risk: bool
    last_update_note: str

    class Config:
        from_attributes = True


# Disruption Schemas
class DisruptionCreate(BaseModel):
    truck_id: str
    shipment_id: Optional[str] = None
    disruption_type: str = Field(min_length=1)
    location_name: str = Field(min_length=1)
    lat: Optional[float] = None
    lng: Optional[float] = None
    delay_minutes: int = Field(gt=0, le=1440, default=180)
    severity: str = "Critical"
    description: Optional[str] = None
    reported_by: Optional[str] = "Fleet Manager"


class DisruptionResponse(BaseModel):
    id: str
    truck_id: str
    shipment_id: Optional[str] = None
    disruption_type: str
    location_name: str
    lat: float
    lng: float
    delay_minutes: int
    severity: str
    description: Optional[str] = None
    status: str
    reported_by: str
    created_at: datetime

    class Config:
        from_attributes = True


# Simulation Schemas
class SimulationRequest(BaseModel):
    disruption_id: Optional[str] = None
    truck_id: str
    shipment_id: Optional[str] = None
    delay_minutes: Optional[int] = Field(default=None, ge=0, le=1440)
    fuel_price: Optional[float] = Field(default=None, ge=0)
    fuel_efficiency: Optional[float] = Field(default=None, gt=0)
    delay_impact_rate: Optional[float] = Field(default=None, ge=0)
    transfer_handling_time_mins: Optional[int] = Field(default=None, ge=0, le=720)
    additional_route_distance_km: Optional[float] = Field(default=None, ge=0, le=1000)


class SimulationOptionResponse(BaseModel):
    id: str
    simulation_run_id: str
    option_code: str
    title: str
    description: str
    is_feasible: bool
    infeasible_reason: Optional[str] = None
    estimated_delay_minutes: int
    projected_eta: Optional[datetime] = None
    additional_distance_km: float
    additional_fuel_cost: float
    additional_toll_cost: float
    transfer_cost: float
    total_incremental_operating_cost: float
    late_delivery_penalty_impact: float
    total_estimated_impact: float
    is_recommended: bool
    reassigned_truck_id: Optional[str] = None
    alternative_route_name: Optional[str] = None

    class Config:
        from_attributes = True


class SimulationRunResponse(BaseModel):
    id: str
    disruption_id: Optional[str] = None
    truck_id: str
    shipment_id: Optional[str] = None
    delay_minutes: int
    fuel_price: float
    fuel_efficiency: float
    delay_impact_rate: float
    transfer_handling_time_mins: int
    additional_route_distance_km: float
    recommended_option_id: Optional[str] = None
    recommended_action: Optional[str] = None
    recommendation_reason: Optional[str] = None
    cost_difference_vs_baseline: float
    delay_difference_vs_baseline: int
    status: str
    created_at: datetime
    options: List[SimulationOptionResponse] = []

    class Config:
        from_attributes = True


class SimulationApproveRequest(BaseModel):
    option_id: str
    approved_by: Optional[str] = "Fleet Operations Manager"
    custom_instructions: Optional[str] = None


class ApprovedDecisionResponse(BaseModel):
    id: str
    simulation_run_id: str
    option_id: str
    truck_id: str
    shipment_id: Optional[str] = None
    approved_by: str
    approved_action: str
    operational_instructions: str
    estimated_delay_avoided_mins: int
    estimated_cost_saved: float
    created_at: datetime

    class Config:
        from_attributes = True


# Driver Report Schemas
class DriverReportCreate(BaseModel):
    driver_id: str
    truck_id: str
    incident_type: str = Field(min_length=1)
    location_name: str = Field(min_length=1)
    estimated_delay_mins: int = Field(gt=0, le=1440, default=60)
    notes: Optional[str] = None


class DriverReportResponse(BaseModel):
    id: str
    driver_id: str
    truck_id: str
    incident_type: str
    location_name: str
    estimated_delay_mins: int
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


# Operational Event Schema
class OperationalEventResponse(BaseModel):
    id: str
    truck_id: Optional[str] = None
    event_type: str
    summary: str
    details: Optional[str] = None
    severity: str
    created_at: datetime

    class Config:
        from_attributes = True


# Dashboard Summary Schema
class DashboardStats(BaseModel):
    total_trucks: int
    active_trucks: int
    available_trucks: int
    delayed_trucks: int
    active_shipments: int
    at_risk_deliveries: int
    estimated_daily_operating_cost: float
    on_time_delivery_percentage: float


# Prioritization Engine Schemas
class FactorScoreSchema(BaseModel):
    factor_name: str
    weight_pct: float
    raw_value: float
    raw_unit: str
    normalized_score: float
    description: str


class PrioritizedDeliverySchema(BaseModel):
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
    disruption_type: str
    location_name: str
    delay_minutes: int
    original_eta: datetime
    current_eta: datetime
    delivery_deadline: datetime
    is_at_risk: bool

    priority_score: float
    display_score: int
    rank: int
    priority_tier: str
    is_recommended: bool
    recommendation_status: str
    is_feasible_for_rescue: bool

    factor_breakdown: List[FactorScoreSchema]

    unmitigated_financial_loss: float
    unmitigated_delay_minutes: int
    unmitigated_projected_eta: datetime
    mitigated_financial_loss: float
    mitigated_delay_minutes: int
    mitigated_projected_eta: Optional[datetime] = None
    avoided_financial_loss: float
    avoided_delay_minutes: int
    rescue_operating_cost: float
    recommended_option_code: Optional[str] = None
    recommended_option_title: Optional[str] = None

    ranking_reason: str
    outcome_without_rescue: str
    outcome_with_rescue: str
    compromise_explanation: str
    data_limitations_note: str
    tie_explanation: Optional[str] = None


class PrioritizationEvaluationRequest(BaseModel):
    available_rescue_resources: Optional[int] = None
    fuel_price_override: Optional[float] = None
    delay_impact_rate_override: Optional[float] = None


class PrioritizationEvaluationResponse(BaseModel):
    total_affected_deliveries: int
    available_rescue_resources: int
    recommended_rescues_count: int
    lower_priority_count: int
    infeasible_count: int
    active_weights: dict
    deliveries: List[PrioritizedDeliverySchema]
    evaluated_at: str

