import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  PlusCircle,
  Clock,
  MapPin,
  Truck,
  GitBranch,
  ShieldAlert,
  Zap,
  CheckCircle2,
  X,
  RefreshCw,
} from 'lucide-react';
import { fetchDisruptions, fetchTrucks, createDisruption, triggerDemo } from '../api';
import { DisruptionItem, TruckItem } from '../types';

export const DisruptionCenter: React.FC = () => {
  const navigate = useNavigate();
  const [disruptions, setDisruptions] = useState<DisruptionItem[]>([]);
  const [trucks, setTrucks] = useState<TruckItem[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isTriggeringDemo, setIsTriggeringDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [truckId, setTruckId] = useState('TN-07');
  const [disruptionType, setDisruptionType] = useState('Traffic congestion');
  const [delayMinutes, setDelayMinutes] = useState(180);
  const [locationName, setLocationName] = useState('Sriperumbudur Toll (NH-48)');
  const [severity, setSeverity] = useState('Critical');
  const [description, setDescription] = useState(
    'Heavy multi-axle vehicle overturning blocking primary lanes.'
  );

  const loadData = async () => {
    try {
      const [disRes, trucksRes] = await Promise.all([fetchDisruptions(), fetchTrucks()]);
      setDisruptions(disRes);
      setTrucks(trucksRes);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Unable to load disruptions.');
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleCreateDisruption = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!truckId) {
      setFormError('Please select a truck.');
      return;
    }
    if (!locationName.trim()) {
      setFormError('Location / highway checkpoint is required.');
      return;
    }
    const delayVal = Number(delayMinutes);
    if (!Number.isFinite(delayVal) || delayVal < 15 || delayVal > 1440) {
      setFormError('Estimated delay must be between 15 and 1440 minutes.');
      return;
    }

    try {
      setIsSubmitting(true);
      const selectedTruck = trucks.find((t) => t.id === truckId);
      const res = await createDisruption({
        truck_id: truckId,
        disruption_type: disruptionType,
        location_name: locationName.trim(),
        delay_minutes: delayVal,
        severity,
        description: description.trim() || undefined,
        reported_by: 'Fleet Manager (Simulated)',
      });
      setShowCreateModal(false);
      await loadData();
      if (selectedTruck?.assigned_shipment_id) {
        navigate(
          `/simulator?disruption=${encodeURIComponent(res.id)}&truck=${encodeURIComponent(res.truck_id)}`
        );
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create disruption.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTriggerPresetDemo = async () => {
    try {
      setIsTriggeringDemo(true);
      setError(null);
      const res = await triggerDemo();
      await loadData();
      if (res.disruption?.id) {
        navigate(`/simulator?disruption=${encodeURIComponent(res.disruption.id)}&truck=TN-07`);
      } else {
        navigate('/simulator?truck=TN-07');
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to trigger demo disruption.');
    } finally {
      setIsTriggeringDemo(false);
    }
  };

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
  const resolvedDisruptions = disruptions.filter((d) => d.status === 'Resolved');

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={loadData}
            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Header Card */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-6 rounded-2xl bg-white border border-borderwarm shadow-card">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-ink tracking-tight">
              Disruption Center
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-red-50 text-red-700 border border-red-200">
              {activeDisruptions.length} Active
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-soft mt-1">
            Monitor road bottlenecks, trigger simulated incidents, and launch response comparisons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleTriggerPresetDemo}
            disabled={isTriggeringDemo}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FDBA74] text-[#C2410C] font-bold text-xs transition disabled:opacity-60"
          >
            <Zap className="w-4 h-4 fill-[#EA580C] text-[#EA580C]" />
            <span>{isTriggeringDemo ? 'Triggering...' : 'Demo: 180m Gridlock (TN-07)'}</span>
          </button>

          <button
            onClick={() => {
              setFormError(null);
              const firstActive = trucks.find((t) => t.assigned_shipment_id);
              if (firstActive && !trucks.find((t) => t.id === truckId)?.assigned_shipment_id) {
                setTruckId(firstActive.id);
              }
              setShowCreateModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Disruption</span>
          </button>
        </div>
      </div>

      {/* Active Incidents */}
      <div className="space-y-3">
        <h2 className="font-display text-sm font-bold text-ink uppercase tracking-wider flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600" />
          Active Incidents
        </h2>

        {activeDisruptions.length === 0 ? (
          <div className="p-10 rounded-2xl border border-borderwarm bg-white text-center space-y-3 shadow-card">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-[#059669]" />
            </div>
            <h3 className="font-display font-bold text-ink text-base">All Corridors Clear</h3>
            <p className="text-xs text-ink-soft max-w-md mx-auto">
              No active disruptions right now. Trigger the Chennai–Bengaluru demo scenario or inject a custom incident to run the What-If Simulator.
            </p>
            <button
              onClick={handleTriggerPresetDemo}
              disabled={isTriggeringDemo}
              className="mt-1 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#102320] hover:bg-[#EA580C] text-white font-bold text-xs transition"
            >
              <Zap className="w-4 h-4" />
              Trigger Chennai–Bengaluru Demo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeDisruptions.map((d) => {
              const affectedTruck = trucks.find((t) => t.id === d.truck_id);
              const canSimulate = Boolean(d.shipment_id || affectedTruck?.assigned_shipment_id);

              return (
                <div
                  key={d.id}
                  className="relative overflow-hidden rounded-2xl border border-red-200 bg-white p-5 shadow-card space-y-4"
                >
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#DC2626] to-[#EA580C]" />

                  <div className="flex items-center justify-between pt-1 pb-3 border-b border-borderwarm">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-red-50 text-red-600 border border-red-200">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-display font-bold text-ink text-base block">
                          {d.disruption_type}
                        </span>
                        <span className="text-[10.5px] text-ink-muted font-mono">{d.id}</span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 text-[10.5px] font-bold rounded-full bg-red-600 text-white uppercase tracking-wider">
                      {d.severity}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-borderwarm">
                      <span className="text-[10px] text-ink-muted uppercase font-bold flex items-center gap-1">
                        <Truck className="w-3 h-3 text-[#EA580C]" /> Affected Truck
                      </span>
                      <p className="font-mono font-bold text-ink text-sm mt-0.5">{d.truck_id}</p>
                      <p className="text-[10.5px] text-ink-soft">{d.truck_model || 'Freight Truck'}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-red-50/70 border border-red-200">
                      <span className="text-[10px] text-red-700 uppercase font-bold flex items-center gap-1">
                        <Clock className="w-3 h-3 text-red-600" /> Estimated Delay
                      </span>
                      <p className="font-display font-bold text-red-700 text-sm mt-0.5 tabular-nums">
                        +{d.delay_minutes} mins
                      </p>
                      <p className="text-[10.5px] text-red-700/80">Reported {formatTime(d.created_at)}</p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-ink font-semibold">
                      <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                      <span>{d.location_name}</span>
                    </div>
                    <p className="text-ink-soft text-[11.5px] leading-relaxed">{d.description}</p>
                    <div className="text-[10.5px] text-ink-muted pt-1">
                      Source: <strong className="text-ink-soft">{d.reported_by}</strong>
                      {d.shipment_id ? (
                        <>
                          {' '}· Shipment: <strong className="font-mono text-[#1D4ED8]">{d.shipment_id}</strong>
                        </>
                      ) : (
                        <> · No active shipment</>
                      )}
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-red-700 font-semibold">
                      {canSimulate ? 'SLA deadline impact pending' : 'No active shipment on vehicle'}
                    </span>

                    <button
                      onClick={() =>
                        navigate(
                          `/simulator?disruption=${encodeURIComponent(d.id)}&truck=${encodeURIComponent(
                            d.truck_id
                          )}`
                        )
                      }
                      disabled={!canSimulate}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <GitBranch className="w-4 h-4" />
                      <span>{canSimulate ? 'Run Simulation' : 'No Shipment'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Resolved History */}
      {resolvedDisruptions.length > 0 && (
        <div className="rounded-2xl border border-borderwarm bg-white p-5 shadow-card space-y-3">
          <h3 className="font-display font-bold text-ink text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            Resolved Disruption History
          </h3>
          <div className="divide-y divide-borderwarm text-xs">
            {resolvedDisruptions.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-ink">
                    {d.disruption_type} at {d.location_name} ({d.truck_id})
                  </div>
                  <div className="text-[11px] text-ink-soft">
                    Mitigated via manager-approved What-If decision.
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  Resolved
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Disruption Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#102320]/45 backdrop-blur-sm">
          <div className="bg-white border border-borderwarm rounded-2xl w-full max-w-lg shadow-pop overflow-hidden">
            <div className="px-6 py-4 border-b border-borderwarm flex items-center justify-between bg-[#FAF8F4]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA]">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="font-display font-bold text-ink text-base">
                  Simulate Corridor Disruption
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-[#EDE9DF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDisruption} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-ink font-bold mb-1">Affected Truck</label>
                  <select
                    value={truckId}
                    onChange={(e) => setTruckId(e.target.value)}
                    className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink font-semibold focus:outline-none focus:border-[#EA580C]"
                  >
                    {trucks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id} ({t.assigned_shipment_id || 'No Shipment'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-ink font-bold mb-1">Disruption Type</label>
                  <select
                    value={disruptionType}
                    onChange={(e) => setDisruptionType(e.target.value)}
                    className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink font-semibold focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="Traffic congestion">Traffic congestion</option>
                    <option value="Vehicle breakdown">Vehicle breakdown</option>
                    <option value="Unexpected delivery delay">Unexpected delivery delay</option>
                    <option value="Road closure">Road closure</option>
                    <option value="Driver unavailability">Driver unavailability</option>
                    <option value="Warehouse loading or unloading delay">
                      Warehouse loading or unloading delay
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-ink font-bold mb-1">Estimated Delay (Minutes)</label>
                  <input
                    type="number"
                    min="15"
                    max="1440"
                    step="15"
                    required
                    value={delayMinutes}
                    onChange={(e) => setDelayMinutes(Number(e.target.value))}
                    className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink font-mono font-bold focus:outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div>
                  <label className="block text-ink font-bold mb-1">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value)}
                    className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink font-semibold focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-ink font-bold mb-1">Location / Highway Checkpoint</label>
                <input
                  type="text"
                  required
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink focus:outline-none focus:border-[#EA580C]"
                  placeholder="e.g. Sriperumbudur Toll (NH-48)"
                />
              </div>

              <div>
                <label className="block text-ink font-bold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="pt-3 border-t border-borderwarm flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] text-ink font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold transition disabled:opacity-60"
                >
                  {isSubmitting ? 'Creating...' : 'Trigger & Simulate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
