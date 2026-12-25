import React from 'react';
import { useNavigate } from 'react-router-dom';
import { TruckItem } from '../types';
import {
  X,
  Truck,
  User,
  Package,
  MapPin,
  Fuel,
  GitBranch,
  AlertTriangle,
} from 'lucide-react';

interface TruckDetailModalProps {
  truck: TruckItem | null;
  onClose: () => void;
}

export const TruckDetailModal: React.FC<TruckDetailModalProps> = ({ truck, onClose }) => {
  const navigate = useNavigate();

  if (!truck) return null;

  const isDelayed = truck.status === 'Delayed' || truck.status === 'Disrupted';
  const isAvailable = truck.status === 'Available' || truck.status === 'Idle';
  const hasShipment = Boolean(truck.shipment || truck.assigned_shipment_id);
  const loadPercentage =
    truck.capacity_kg > 0 ? Math.round((truck.current_load_kg / truck.capacity_kg) * 100) : 0;

  const formatTime = (isoString?: string) => {
    if (!isoString) return '--';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#102320]/45 backdrop-blur-sm">
      <div className="bg-white border border-borderwarm rounded-2xl w-full max-w-xl shadow-pop overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-borderwarm flex items-center justify-between bg-[#FAF8F4]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center text-[#EA580C]">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold text-ink">{truck.id}</h3>
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${
                    isDelayed
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : isAvailable
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {truck.status}
                </span>
              </div>
              <p className="text-xs text-ink-soft">{truck.model}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-[#EDE9DF] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs text-ink-soft">
          {isDelayed && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Disruption Delay Active</div>
                <div className="text-[11px] text-red-700 mt-0.5">
                  Shipment delivery deadline is at risk. Open the What-If Simulator to compare rerouting and reassignment options.
                </div>
              </div>
            </div>
          )}

          {/* Location & Route */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm">
            <div>
              <span className="text-[10px] text-ink-muted uppercase font-bold tracking-wider flex items-center gap-1 mb-1">
                <MapPin className="w-3 h-3 text-[#EA580C]" /> Current Location
              </span>
              <p className="font-bold text-ink text-sm">{truck.current_location_name}</p>
              <p className="text-[10.5px] font-mono text-ink-muted mt-0.5">
                {truck.current_lat.toFixed(4)}, {truck.current_lng.toFixed(4)}
              </p>
            </div>
            <div>
              <span className="text-[10px] text-ink-muted uppercase font-bold tracking-wider flex items-center gap-1 mb-1">
                <MapPin className="w-3 h-3 text-[#1D4ED8]" /> Assigned Corridor
              </span>
              <p className="font-bold text-ink text-sm">{truck.route_name}</p>
              <p className="text-[10.5px] text-ink-muted mt-0.5">
                {truck.origin_name} → {truck.destination_name}
              </p>
            </div>
          </div>

          {/* Shipment & Payload */}
          <div className="p-4 rounded-xl bg-white border border-borderwarm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-ink-muted uppercase font-bold tracking-wider flex items-center gap-1">
                <Package className="w-3 h-3 text-[#D97706]" /> Assigned Shipment
              </span>
              <span className="font-mono text-[#1D4ED8] font-bold">
                {truck.shipment?.tracking_number || 'None'}
              </span>
            </div>

            {truck.shipment ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                  <div>
                    <span className="text-ink-muted">Customer:</span>{' '}
                    <span className="text-ink font-semibold">{truck.shipment.customer_name}</span>
                  </div>
                  <div>
                    <span className="text-ink-muted">Cargo:</span>{' '}
                    <span className="text-ink font-semibold">{truck.shipment.cargo_type}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-ink-soft font-medium">Payload Utilization</span>
                    <span className="text-ink font-bold tabular-nums">
                      {truck.current_load_kg.toLocaleString()} / {truck.capacity_kg.toLocaleString()} kg ({loadPercentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-[#EDE9DF] h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        loadPercentage > 90 ? 'bg-[#EA580C]' : 'bg-[#059669]'
                      }`}
                      style={{ width: `${Math.min(loadPercentage, 100)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-borderwarm text-center">
                  <div className="p-2.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
                    <div className="text-[10px] text-ink-muted font-semibold">Original ETA</div>
                    <div className="font-mono font-bold text-ink mt-0.5 tabular-nums">
                      {formatTime(truck.shipment.original_eta)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
                    <div className="text-[10px] text-ink-muted font-semibold">Current ETA</div>
                    <div
                      className={`font-mono font-bold mt-0.5 tabular-nums ${
                        isDelayed ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatTime(truck.shipment.current_eta)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <div className="text-[10px] text-amber-800 font-semibold">SLA Deadline</div>
                    <div className="font-mono font-bold text-amber-700 mt-0.5 tabular-nums">
                      {formatTime(truck.shipment.delivery_deadline)}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-ink-muted italic">
                No cargo currently loaded. Vehicle is available for dispatch.
              </p>
            )}
          </div>

          {/* Driver & Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <span className="text-[10px] text-ink-muted uppercase font-bold tracking-wider flex items-center gap-1 mb-1">
                <User className="w-3 h-3 text-[#059669]" /> Driver Profile
              </span>
              <p className="font-bold text-ink text-sm">{truck.driver?.name || 'Unassigned'}</p>
              <p className="text-[11px] text-ink-soft">{truck.driver?.phone || 'No phone'}</p>
              <div className="mt-1 text-[11px] text-amber-600 font-bold">
                ★ {truck.driver?.rating || 4.8} / 5.0 Rating
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <span className="text-[10px] text-ink-muted uppercase font-bold tracking-wider flex items-center gap-1 mb-1">
                <Fuel className="w-3 h-3 text-[#7C3AED]" /> Fuel & Cost Spec
              </span>
              <div className="space-y-0.5 text-[11.5px]">
                <div>
                  <span className="text-ink-muted">Efficiency:</span>{' '}
                  <span className="text-ink font-bold">{truck.fuel_efficiency_kmpl} km/L</span>
                </div>
                <div>
                  <span className="text-ink-muted">Fuel Price:</span>{' '}
                  <span className="text-ink font-bold">₹{truck.fuel_price_per_l}/L</span>
                </div>
                <div>
                  <span className="text-ink-muted">Delay Rate:</span>{' '}
                  <span className="text-ink font-bold">
                    ₹{truck.shipment?.delay_impact_rate_per_min || 25}/min
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-borderwarm bg-[#FAF8F4] flex items-center justify-between gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#EDE9DF] border border-borderwarm text-ink text-xs font-semibold transition"
          >
            Close
          </button>

          {hasShipment ? (
            <button
              onClick={() => {
                onClose();
                navigate(`/simulator?truck=${encodeURIComponent(truck.id)}`);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-sm transition"
            >
              <GitBranch className="w-4 h-4" />
              <span>Launch What-If Simulator</span>
            </button>
          ) : (
            <span className="text-[11px] text-ink-muted italic">
              Assign a shipment to run What-If simulations
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
