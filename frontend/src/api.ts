import {
  DashboardData,
  TruckItem,
  ShipmentBasic,
  DisruptionItem,
  SimulationRunResult,
  RouteItem,
  PrioritizationEvaluationData,
  LiveFleetSnapshot,
  RouteGeometryMap,
} from './types';

const API_BASE = '/api';

async function parseError(res: Response, fallback: string): Promise<Error> {
  try {
    const body = await res.json();
    if (body && typeof body.detail === 'string') {
      return new Error(body.detail);
    }
    if (body && Array.isArray(body.detail) && body.detail.length > 0) {
      const msg = body.detail
        .map((e: any) => {
          const field = Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : '';
          return field ? `${field}: ${e.msg}` : e.msg;
        })
        .join('; ');
      return new Error(msg || fallback);
    }
    if (body && typeof body.message === 'string') {
      return new Error(body.message);
    }
  } catch {
    // Non-JSON error response (e.g., proxy down / 502)
  }
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    return new Error('Backend server is unreachable. Verify FastAPI is running on port 8000.');
  }
  return new Error(`${fallback} (HTTP ${res.status})`);
}

async function safeFetch(url: string, options?: RequestInit, fallback = 'Request failed'): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, options);
  } catch {
    throw new Error('Cannot connect to FleetTwin AI backend (http://127.0.0.1:8000). Check that the server is running.');
  }
  if (!res.ok) {
    throw await parseError(res, fallback);
  }
  return res.json();
}

export async function fetchDashboard(): Promise<DashboardData> {
  return safeFetch(`${API_BASE}/dashboard`, undefined, 'Failed to fetch dashboard data');
}

export async function fetchTrucks(): Promise<TruckItem[]> {
  return safeFetch(`${API_BASE}/trucks`, undefined, 'Failed to fetch trucks');
}

export async function fetchTruckDetail(truckId: string): Promise<TruckItem> {
  return safeFetch(
    `${API_BASE}/trucks/${encodeURIComponent(truckId)}`,
    undefined,
    `Failed to fetch truck ${truckId}`
  );
}

export async function fetchShipments(): Promise<ShipmentBasic[]> {
  return safeFetch(`${API_BASE}/shipments`, undefined, 'Failed to fetch shipments');
}

export async function fetchDisruptions(): Promise<DisruptionItem[]> {
  return safeFetch(`${API_BASE}/disruptions`, undefined, 'Failed to fetch disruptions');
}

export async function createDisruption(data: {
  truck_id: string;
  shipment_id?: string;
  disruption_type: string;
  location_name: string;
  lat?: number;
  lng?: number;
  delay_minutes: number;
  severity: string;
  description?: string;
  reported_by?: string;
}): Promise<DisruptionItem> {
  return safeFetch(
    `${API_BASE}/disruptions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
    'Failed to create disruption'
  );
}

export async function runSimulation(data: {
  disruption_id?: string;
  truck_id: string;
  shipment_id?: string;
  delay_minutes?: number;
  fuel_price?: number;
  fuel_efficiency?: number;
  delay_impact_rate?: number;
  transfer_handling_time_mins?: number;
  additional_route_distance_km?: number;
}): Promise<SimulationRunResult> {
  return safeFetch(
    `${API_BASE}/simulations`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
    'Failed to run simulation'
  );
}

export async function approveSimulation(
  simId: string,
  optionId: string,
  customInstructions?: string
): Promise<{
  success: boolean;
  decision_id: string;
  approved_action: string;
  truck_id: string;
  operational_instructions: string;
  estimated_delay_avoided_mins: number;
  estimated_cost_saved: number;
  updated_truck_status: string;
}> {
  return safeFetch(
    `${API_BASE}/simulations/${encodeURIComponent(simId)}/approve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        option_id: optionId,
        custom_instructions: customInstructions?.trim() || undefined,
      }),
    },
    'Failed to approve recommendation'
  );
}

export async function fetchDriverAssignments(driverId: string): Promise<any> {
  return safeFetch(
    `${API_BASE}/drivers/${encodeURIComponent(driverId)}/assignments`,
    undefined,
    'Failed to fetch driver assignments'
  );
}

export async function fetchDriversList(): Promise<any[]> {
  return safeFetch(`${API_BASE}/drivers`, undefined, 'Failed to fetch drivers list');
}

export async function submitDriverReport(data: {
  driver_id: string;
  truck_id: string;
  incident_type: string;
  location_name: string;
  estimated_delay_mins: number;
  notes?: string;
}): Promise<any> {
  return safeFetch(
    `${API_BASE}/drivers/reports`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
    'Failed to submit driver report'
  );
}

export async function fetchAnalytics(): Promise<any> {
  return safeFetch(`${API_BASE}/analytics`, undefined, 'Failed to fetch analytics');
}

export async function fetchRoutes(): Promise<RouteItem[]> {
  return safeFetch(`${API_BASE}/routes`, undefined, 'Failed to fetch routes');
}

export async function triggerDemo(): Promise<any> {
  return safeFetch(
    `${API_BASE}/demo/trigger`,
    { method: 'POST' },
    'Failed to trigger demo disruption'
  );
}

export async function resetDemo(): Promise<any> {
  return safeFetch(
    `${API_BASE}/demo/reset`,
    { method: 'POST' },
    'Failed to reset demo'
  );
}

export async function fetchPriorities(
  availableRescueResources?: number,
  fuelPrice?: number,
  delayImpactRate?: number
): Promise<PrioritizationEvaluationData> {
  const params = new URLSearchParams();
  if (availableRescueResources !== undefined && availableRescueResources !== null) {
    params.append('available_resources', String(availableRescueResources));
  }
  if (fuelPrice !== undefined && fuelPrice !== null) {
    params.append('fuel_price', String(fuelPrice));
  }
  if (delayImpactRate !== undefined && delayImpactRate !== null) {
    params.append('delay_impact_rate', String(delayImpactRate));
  }
  const url = `${API_BASE}/prioritization${params.toString() ? `?${params.toString()}` : ''}`;
  return safeFetch(url, undefined, 'Failed to fetch prioritization evaluation');
}

export async function fetchLiveState(): Promise<LiveFleetSnapshot> {
  return safeFetch(`${API_BASE}/live/state`, undefined, 'Failed to fetch live fleet state');
}

export async function fetchRouteGeometries(): Promise<RouteGeometryMap> {
  return safeFetch(`${API_BASE}/live/geometries`, undefined, 'Failed to fetch route geometries');
}

export async function controlLiveTracker(payload: {
  is_running?: boolean;
  speed_multiplier?: number;
}): Promise<LiveFleetSnapshot> {
  return safeFetch(
    `${API_BASE}/live/control`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update live tracking controls'
  );
}

export async function sendTruckLocation(
  truckId: string,
  payload: { lat: number; lng: number; speed_kmph?: number; heading?: number }
): Promise<any> {
  return safeFetch(
    `${API_BASE}/trucks/${encodeURIComponent(truckId)}/location`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to send live GPS location'
  );
}
