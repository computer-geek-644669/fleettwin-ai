export interface DriverBasic {
  id: string;
  name: string;
  phone: string;
  license_number?: string;
  rating: number;
  status: string;
  active_instructions?: string;
}

export interface ShipmentBasic {
  id: string;
  tracking_number: string;
  customer_name: string;
  origin?: string;
  destination?: string;
  cargo_weight_kg: number;
  cargo_type: string;
  assigned_truck_id?: string | null;
  original_eta: string;
  current_eta: string;
  delivery_deadline: string;
  delay_impact_rate_per_min?: number;
  is_at_risk: boolean;
  status: string;
  last_update_note?: string;
}


export interface TruckItem {
  id: string;
  model: string;
  capacity_kg: number;
  current_load_kg: number;
  fuel_efficiency_kmpl: number;
  fuel_price_per_l: number;
  status: string;
  current_location_name: string;
  current_lat: number;
  current_lng: number;
  origin_name: string;
  destination_name: string;
  route_name: string;
  assigned_shipment_id?: string | null;
  driver?: DriverBasic | null;
  shipment?: ShipmentBasic | null;
}

export interface DisruptionItem {
  id: string;
  truck_id: string;
  truck_model?: string | null;
  shipment_id?: string | null;
  customer_name?: string | null;
  disruption_type: string;
  location_name: string;
  lat: number;
  lng: number;
  delay_minutes: number;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  description?: string;
  status: 'Active' | 'Simulating' | 'Resolved';
  reported_by: string;
  created_at: string;
}

export interface SimulationOptionItem {
  id: string;
  option_code: 'OPTION_A' | 'OPTION_B' | 'OPTION_C';
  title: string;
  description: string;
  is_feasible: boolean;
  infeasible_reason?: string | null;
  estimated_delay_minutes: number;
  projected_eta: string;
  additional_distance_km: number;
  additional_fuel_cost: number;
  additional_toll_cost: number;
  transfer_cost: number;
  total_incremental_operating_cost: number;
  late_delivery_penalty_impact: number;
  total_estimated_impact: number;
  is_recommended: boolean;
  reassigned_truck_id?: string | null;
  alternative_route_name?: string | null;
}

export interface AIExplanationData {
  problem_statement: string;
  options_considered: Array<{
    code: string;
    title: string;
    impact: string;
    delay: string;
    feasible: boolean;
  }>;
  rejections: Array<{
    option_code: string;
    title: string;
    reason: string;
  }>;
  why_recommended: string;
  assumptions: string[];
  engine_type: string;
}

export interface SimulationRunResult {
  id: string;
  disruption_id?: string | null;
  truck_id: string;
  shipment_id: string;
  delay_minutes: number;
  fuel_price: number;
  fuel_efficiency: number;
  delay_impact_rate: number;
  transfer_handling_time_mins: number;
  additional_route_distance_km: number;
  recommended_option_id: string;
  recommended_action: string;
  recommendation_reason: string;
  cost_difference_vs_baseline: number;
  delay_difference_vs_baseline: number;
  status: string;
  created_at: string;
  options: SimulationOptionItem[];
  ai_explanation?: AIExplanationData;
}

export interface ApprovedDecisionItem {
  id: string;
  simulation_run_id: string;
  truck_id: string;
  shipment_id?: string | null;
  approved_action: string;
  approved_by: string;
  operational_instructions: string;
  estimated_delay_avoided_mins: number;
  estimated_cost_saved: number;
  created_at: string;
}

export interface DashboardData {
  stats: {
    total_trucks: number;
    active_trucks: number;
    available_trucks: number;
    delayed_trucks: number;
    active_shipments: number;
    at_risk_deliveries: number;
    estimated_daily_operating_cost: number;
    on_time_delivery_percentage: number;
  };
  active_disruptions_count: number;
  recent_events: Array<{
    id: string;
    truck_id?: string | null;
    event_type: string;
    summary: string;
    details?: string | null;
    severity: string;
    created_at: string;
  }>;
}

export interface RouteItem {
  id: string;
  name: string;
  origin: string;
  destination: string;
  total_distance_km: number;
  standard_duration_mins: number;
  estimated_toll_cost: number;
  is_alternative: boolean;
  waypoints: Array<[number, number, string]>;
}

export interface FactorScoreItem {
  factor_name: string;
  weight_pct: number;
  raw_value: number;
  raw_unit: string;
  normalized_score: number;
  description: string;
}

export interface PrioritizedDeliveryItem {
  shipment_id: string;
  tracking_number: string;
  customer_name: string;
  origin: string;
  destination: string;
  cargo_type: string;
  cargo_weight_kg: number;
  truck_id: string;
  truck_model: string;
  disruption_id?: string | null;
  disruption_type: string;
  location_name: string;
  delay_minutes: number;
  original_eta: string;
  current_eta: string;
  delivery_deadline: string;
  is_at_risk: boolean;

  priority_score: number;
  display_score: number;
  rank: number;
  priority_tier: 'High' | 'Medium' | 'Low';
  is_recommended: boolean;
  recommendation_status: 'RECOMMENDED FOR RESCUE' | 'LOWER RESCUE PRIORITY' | 'INFEASIBLE FOR RESCUE';
  is_feasible_for_rescue: boolean;

  factor_breakdown: FactorScoreItem[];

  unmitigated_financial_loss: number;
  unmitigated_delay_minutes: number;
  unmitigated_projected_eta: string;
  mitigated_financial_loss: number;
  mitigated_delay_minutes: number;
  mitigated_projected_eta?: string | null;
  avoided_financial_loss: number;
  avoided_delay_minutes: number;
  rescue_operating_cost: number;
  recommended_option_code?: string | null;
  recommended_option_title?: string | null;

  ranking_reason: string;
  outcome_without_rescue: string;
  outcome_with_rescue: string;
  compromise_explanation: string;
  data_limitations_note: string;
  tie_explanation?: string | null;
}

export interface PrioritizationEvaluationData {
  total_affected_deliveries: number;
  available_rescue_resources: number;
  recommended_rescues_count: number;
  lower_priority_count: number;
  infeasible_count: number;
  active_weights: Record<string, number>;
  deliveries: PrioritizedDeliveryItem[];
  evaluated_at: string;
}

export interface LiveTruckTelemetry {
  truck_id: string;
  route_id?: string | null;
  route_name?: string;
  is_alternative?: boolean;
  lat: number;
  lng: number;
  heading: number;
  speed_kmph: number;
  progress: number;
  progress_pct: number;
  segment_index: number;
  distance_remaining_km: number;
  total_distance_km: number;
  eta_mins_remaining?: number | null;
  status: string;
  is_delayed: boolean;
  is_available: boolean;
  source: string;
  last_gps_at?: string | null;
  updated_at: string;
}

export interface LiveFleetSnapshot {
  type: string;
  is_running: boolean;
  speed_multiplier: number;
  timestamp: string;
  trucks: LiveTruckTelemetry[];
}

export interface RouteGeometryEntry {
  distance_km: number;
  duration_mins: number;
  points: Array<[number, number]>;
}

export type RouteGeometryMap = Record<string, RouteGeometryEntry>;


