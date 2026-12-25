import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck,
  Package,
  AlertTriangle,
  Clock,
  TrendingUp,
  Fuel,
  CheckCircle2,
  ChevronRight,
  Search,
  Activity,
  GitBranch,
  RefreshCw,
} from 'lucide-react';
import { fetchDashboard, fetchTrucks, fetchShipments, fetchRoutes, fetchDisruptions } from '../api';
import { DashboardData, TruckItem, ShipmentBasic, RouteItem, DisruptionItem } from '../types';
import { StatCard } from '../components/StatCard';
import { FleetMap } from '../components/FleetMap';
import { TruckDetailModal } from '../components/TruckDetailModal';
import { FleetRescuePriorities } from '../components/FleetRescuePriorities';

export const CommandCenter: React.FC = () => {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [trucks, setTrucks] = useState<TruckItem[]>([]);
  const [shipments, setShipments] = useState<ShipmentBasic[]>([]);
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [disruptions, setDisruptions] = useState<DisruptionItem[]>([]);
  const [selectedTruck, setSelectedTruck] = useState<TruckItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [dashRes, trucksRes, shipRes, routesRes, disRes] = await Promise.all([
        fetchDashboard(),
        fetchTrucks(),
        fetchShipments(),
        fetchRoutes(),
        fetchDisruptions(),
      ]);
      setDashboard(dashRes);
      setTrucks(trucksRes);
      setShipments(shipRes);
      setRoutes(routesRes);
      setDisruptions(disRes);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Unable to load fleet dashboard data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (isoString?: string) => {
    if (!isoString) return '--';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  const activeDisruptions = disruptions.filter((d) => d.status === 'Active');
  const primaryDisruption = activeDisruptions[0];

  const filteredShipments = shipments.filter((s) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      s.tracking_number.toLowerCase().includes(q) ||
      s.customer_name.toLowerCase().includes(q) ||
      (s.assigned_truck_id && s.assigned_truck_id.toLowerCase().includes(q));

    if (statusFilter === 'AT_RISK') return matchesSearch && s.is_at_risk;
    if (statusFilter === 'IN_TRANSIT') return matchesSearch && s.status === 'In Transit';
    if (statusFilter === 'DELAYED') return matchesSearch && s.status === 'Delayed';
    return matchesSearch;
  });

  const stats = dashboard?.stats;

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            Fleet Command Center
          </h1>
          <p className="text-xs sm:text-sm text-ink-soft mt-0.5">
            Live vehicles, corridor disruptions, and SLA delivery tracking across South India.
          </p>
        </div>
        <button
          onClick={loadData}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#EDE9DF] border border-borderwarm text-xs font-semibold text-ink transition shadow-sm"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#EA580C]" />
          Refresh
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={loadData}
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 shrink-0 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Dynamic Active Disruption Banner */}
      {activeDisruptions.length > 0 && primaryDisruption && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#DC2626] to-[#EA580C] text-white shadow-pop flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/20 backdrop-blur">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <h4 className="font-display font-bold text-sm sm:text-base">
                {activeDisruptions.length === 1
                  ? 'Active Disruption Needs Action'
                  : `${activeDisruptions.length} Active Disruptions Need Action`}
              </h4>
              <p className="text-xs text-white/90">
                {primaryDisruption.delay_minutes}-min {primaryDisruption.disruption_type.toLowerCase()} affecting{' '}
                <strong>{primaryDisruption.truck_id}</strong> at {primaryDisruption.location_name}.
                {activeDisruptions.length > 1 ? ` (+${activeDisruptions.length - 1} more)` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={() =>
              navigate(
                `/simulator?disruption=${encodeURIComponent(primaryDisruption.id)}&truck=${encodeURIComponent(
                  primaryDisruption.truck_id
                )}`
              )
            }
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#FFF7ED] text-[#C2410C] font-bold text-xs shadow-sm transition whitespace-nowrap"
          >
            <GitBranch className="w-4 h-4" />
            <span>Open Simulator</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Total Trucks"
          value={stats ? stats.total_trucks : '--'}
          subtitle="South India fleet size"
          icon={Truck}
          variant="blue"
        />
        <StatCard
          title="Active Trucks"
          value={stats ? stats.active_trucks : '--'}
          subtitle="On highway routes"
          icon={Activity}
          variant="emerald"
        />
        <StatCard
          title="Available"
          value={stats ? stats.available_trucks : '--'}
          subtitle="Ready for dispatch"
          icon={CheckCircle2}
          variant="default"
        />
        <StatCard
          title="Delayed Trucks"
          value={stats ? stats.delayed_trucks : '--'}
          subtitle="Impacted by incidents"
          icon={AlertTriangle}
          variant={stats && stats.delayed_trucks > 0 ? 'rose' : 'default'}
          onClick={() => navigate('/disruptions')}
        />
        <StatCard
          title="Active Shipments"
          value={stats ? stats.active_shipments : '--'}
          subtitle="Cargo in transit"
          icon={Package}
          variant="blue"
        />
        <StatCard
          title="At-Risk Loads"
          value={stats ? stats.at_risk_deliveries : '--'}
          subtitle="Past SLA deadline"
          icon={Clock}
          variant={stats && stats.at_risk_deliveries > 0 ? 'rose' : 'emerald'}
          onClick={() => setStatusFilter('AT_RISK')}
        />
        <StatCard
          title="Daily Fuel & Ops"
          value={stats ? `₹${stats.estimated_daily_operating_cost.toLocaleString()}` : '--'}
          subtitle="Estimated corridor cost"
          icon={Fuel}
          variant="amber"
        />
        <StatCard
          title="On-Time Rate"
          value={stats ? `${stats.on_time_delivery_percentage}%` : '--'}
          subtitle="SLA delivery health"
          icon={TrendingUp}
          variant="emerald"
          onClick={() => navigate('/analytics')}
        />
      </div>

      {/* Main Grid: 3D Map + Live Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
              Live 3D Highway Map
            </h3>
            <span className="text-xs text-ink-muted">
              Click any truck for trip telemetry & chase camera
            </span>
          </div>
          <div className="h-[510px]">
            <FleetMap
              trucks={trucks}
              routes={routes}
              disruptions={disruptions}
              selectedTruckId={selectedTruck?.id}
              onSelectTruck={(t) => setSelectedTruck(t)}
            />
          </div>
        </div>

        {/* Activity Feed */}
        <div className="space-y-2.5 flex flex-col">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#EA580C]" />
              Operations Feed
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {error ? 'Offline' : 'Auto-Sync'}
            </span>
          </div>

          <div className="h-[510px] rounded-2xl border border-borderwarm bg-white p-4 overflow-y-auto space-y-2.5 shadow-card">
            {isLoading ? (
              <p className="text-ink-muted text-center py-10 text-xs">Loading fleet activity...</p>
            ) : dashboard?.recent_events && dashboard.recent_events.length > 0 ? (
              dashboard.recent_events.map((evt) => {
                const isCrit = evt.severity === 'CRITICAL';
                const isWarn = evt.severity === 'WARNING';
                const isSucc = evt.severity === 'SUCCESS';

                let badgeColor = 'bg-[#EDE9DF] text-ink-soft';
                let dotColor = 'bg-[#778580]';
                if (isCrit) {
                  badgeColor = 'bg-red-50 text-red-700 border border-red-200';
                  dotColor = 'bg-red-600';
                } else if (isWarn) {
                  badgeColor = 'bg-amber-50 text-amber-800 border border-amber-200';
                  dotColor = 'bg-amber-500';
                } else if (isSucc) {
                  badgeColor = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                  dotColor = 'bg-emerald-600';
                }

                return (
                  <div
                    key={evt.id}
                    className="p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm text-xs space-y-1.5 hover:border-[#D4CCBC] transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wide ${badgeColor}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                        {evt.event_type.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] text-ink-muted font-mono tabular-nums">
                        {formatTime(evt.created_at)}
                      </span>
                    </div>
                    <div className="font-bold text-ink leading-snug">{evt.summary}</div>
                    {evt.details && (
                      <div className="text-[11px] text-ink-soft leading-relaxed">{evt.details}</div>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-ink-muted text-center py-10 text-xs">No recent events.</p>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Factor Rescue Priorities */}
      <FleetRescuePriorities onRefreshParent={loadData} />

      {/* Shipments Table */}
      <div className="rounded-2xl border border-borderwarm bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-ink text-lg flex items-center gap-2">
              <Package className="w-4.5 h-4.5 text-[#1D4ED8]" />
              Active Shipments
            </h3>
            <p className="text-xs text-ink-soft">
              Live shipment ETAs compared against customer SLA delivery deadlines.
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search shipment, customer, truck..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-[#FAF8F4] border border-borderwarm rounded-xl text-xs text-ink placeholder-ink-muted focus:outline-none focus:border-[#EA580C] focus:bg-white transition"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-[#FAF8F4] border border-borderwarm rounded-xl px-3 py-2 text-xs font-semibold text-ink focus:outline-none focus:border-[#EA580C]"
            >
              <option value="ALL">All Status</option>
              <option value="AT_RISK">At Risk</option>
              <option value="DELAYED">Delayed</option>
              <option value="IN_TRANSIT">In Transit</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto -mx-5 sm:mx-0">
          <table className="w-full text-left text-xs min-w-[820px]">
            <thead className="bg-[#FAF8F4] text-ink-muted uppercase text-[10px] font-bold tracking-wider border-y border-borderwarm">
              <tr>
                <th className="py-3 px-4">Tracking #</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Corridor</th>
                <th className="py-3 px-4">Vehicle</th>
                <th className="py-3 px-4">Load</th>
                <th className="py-3 px-4">Current ETA</th>
                <th className="py-3 px-4">Deadline</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderwarm text-ink-soft">
              {filteredShipments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-ink-muted">
                    {isLoading ? 'Loading shipments...' : 'No shipments match your filter.'}
                  </td>
                </tr>
              ) : (
                filteredShipments.map((shp) => {
                  const isDelayed = shp.status === 'Delayed';
                  const isAtRisk = shp.is_at_risk;
                  const assignedTruck = trucks.find((t) => t.id === shp.assigned_truck_id);

                  return (
                    <tr key={shp.id} className="hover:bg-[#FAF8F4] transition">
                      <td className="py-3.5 px-4 font-mono font-bold text-[#1D4ED8]">
                        {shp.tracking_number}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-ink">{shp.customer_name}</div>
                        <div className="text-[10.5px] text-ink-muted">{shp.cargo_type}</div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-ink">
                        {shp.origin} → {shp.destination}
                      </td>
                      <td className="py-3.5 px-4">
                        {shp.assigned_truck_id ? (
                          <button
                            onClick={() => assignedTruck && setSelectedTruck(assignedTruck)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] font-mono font-bold text-[#C2410C] text-[11px] transition"
                          >
                            <Truck className="w-3 h-3" />
                            {shp.assigned_truck_id}
                          </button>
                        ) : (
                          <span className="text-ink-muted italic">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-ink font-medium">
                        {shp.cargo_weight_kg.toLocaleString()} kg
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold tabular-nums">
                        <span className={isDelayed ? 'text-red-600' : 'text-ink'}>
                          {formatTime(shp.current_eta)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-amber-700 tabular-nums">
                        {formatTime(shp.delivery_deadline)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                            isAtRisk
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : isDelayed
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : shp.status === 'Pending'
                              ? 'bg-[#EDE9DF] text-ink-soft border-borderwarm'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isAtRisk ? 'At Risk' : shp.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {shp.assigned_truck_id && (
                          <button
                            onClick={() =>
                              navigate(`/simulator?truck=${encodeURIComponent(shp.assigned_truck_id!)}`)
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#102320] hover:bg-[#EA580C] text-white font-bold text-[11px] transition"
                          >
                            Simulate
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TruckDetailModal truck={selectedTruck} onClose={() => setSelectedTruck(null)} />
    </div>
  );
};
