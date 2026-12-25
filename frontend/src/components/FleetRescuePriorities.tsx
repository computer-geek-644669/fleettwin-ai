import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Truck,
  Layers,
  Info,
  Sparkles,
  GitBranch,
} from 'lucide-react';
import { fetchPriorities } from '../api';
import { PrioritizationEvaluationData } from '../types';

interface FleetRescuePrioritiesProps {
  onRefreshParent?: () => void;
}

export const FleetRescuePriorities: React.FC<FleetRescuePrioritiesProps> = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<PrioritizationEvaluationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [availableResources, setAvailableResources] = useState<number | undefined>(undefined);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadPriorities = async (resources?: number) => {
    try {
      const res = await fetchPriorities(resources);
      setData(res);
      setError(null);
      if (resources === undefined && res.available_rescue_resources !== undefined) {
        setAvailableResources(res.available_rescue_resources);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to evaluate rescue priorities.');
    }
  };

  useEffect(() => {
    loadPriorities(undefined);
  }, []);

  const handleResourceChange = (nextVal: number) => {
    const clamped = Math.max(0, nextVal);
    setAvailableResources(clamped);
    loadPriorities(clamped);
  };

  const getTierBadge = (tier: string, score: number) => {
    if (tier === 'High') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
          <AlertTriangle className="w-3 h-3 text-red-600" />
          High ({score}/100)
        </span>
      );
    }
    if (tier === 'Medium') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          <ShieldAlert className="w-3 h-3 text-amber-600" />
          Medium ({score}/100)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
        <Info className="w-3 h-3 text-blue-600" />
        Low ({score}/100)
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    if (status === 'RECOMMENDED FOR RESCUE') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          RECOMMENDED FOR RESCUE
        </span>
      );
    }
    if (status === 'LOWER RESCUE PRIORITY') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#EDE9DF] text-ink-soft border border-borderwarm">
          LOWER RESCUE PRIORITY
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-red-50 text-red-700 border border-red-200">
        INFEASIBLE FOR RESCUE
      </span>
    );
  };

  return (
    <div className="rounded-2xl border border-borderwarm bg-white p-5 sm:p-6 shadow-card space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-borderwarm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-ink text-lg flex flex-wrap items-center gap-2">
              Fleet Rescue Priorities
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA] uppercase tracking-wide">
                Multi-Factor Scoring
              </span>
            </h3>
            <p className="text-xs text-ink-soft mt-0.5">
              Ranks delayed deliveries (0–100) to allocate limited rescue trucks where they protect the most value.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[#FAF8F4] border border-borderwarm rounded-xl px-3 py-1.5">
          <span className="flex items-center gap-1.5 text-xs text-ink-soft font-semibold">
            <Truck className="w-3.5 h-3.5 text-[#EA580C]" />
            Rescue Trucks Available:
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                handleResourceChange((availableResources ?? data?.available_rescue_resources ?? 2) - 1)
              }
              className="w-6 h-6 flex items-center justify-center rounded-lg bg-white border border-borderwarm hover:bg-[#EDE9DF] text-ink font-bold text-xs transition"
            >
              -
            </button>
            <span className="w-6 text-center font-mono font-bold text-sm text-[#EA580C] tabular-nums">
              {availableResources ?? data?.available_rescue_resources ?? 0}
            </span>
            <button
              onClick={() =>
                handleResourceChange((availableResources ?? data?.available_rescue_resources ?? 2) + 1)
              }
              className="w-6 h-6 flex items-center justify-center rounded-lg bg-white border border-borderwarm hover:bg-[#EDE9DF] text-ink font-bold text-xs transition"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Mini Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
          <span className="text-ink-muted font-semibold block text-[11px]">Affected Deliveries</span>
          <span className="font-display text-xl font-bold text-ink mt-0.5 block tabular-nums">
            {data?.total_affected_deliveries ?? 0}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]">
          <span className="text-blue-700 font-semibold block text-[11px]">Rescue Unit Limit</span>
          <span className="font-display text-xl font-bold text-[#1D4ED8] mt-0.5 block tabular-nums">
            {data?.available_rescue_resources ?? 0}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#D1FAE5]">
          <span className="text-emerald-700 font-semibold block text-[11px]">Recommended Rescues</span>
          <span className="font-display text-xl font-bold text-[#059669] mt-0.5 block tabular-nums">
            {data?.recommended_rescues_count ?? 0}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
          <span className="text-amber-800 font-semibold block text-[11px]">Deferred (Lower Rank)</span>
          <span className="font-display text-xl font-bold text-[#D97706] mt-0.5 block tabular-nums">
            {data?.lower_priority_count ?? 0}
          </span>
        </div>
      </div>

      {/* Weights Bar */}
      <div className="px-3.5 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] text-[11px] text-blue-900 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
          <span>
            <strong>Weights:</strong> Urgency (30%) · Financial Impact (35%) · Recovery Feasibility (20%) · Rescue Cost Efficiency (15%)
          </span>
        </div>
        <span className="text-[10.5px] text-blue-700/80 italic">
          No subjective customer tiering invented.
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            onClick={() => loadPriorities(availableResources)}
            className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {!error && (!data || data.deliveries.length === 0) && (
        <div className="p-8 text-center rounded-xl bg-[#FAF8F4] border border-borderwarm space-y-1.5">
          <CheckCircle2 className="w-8 h-8 text-[#059669] mx-auto" />
          <h4 className="font-display font-bold text-ink text-sm">All Active Deliveries On Schedule</h4>
          <p className="text-xs text-ink-soft max-w-sm mx-auto">
            No delayed deliveries currently need rescue allocation. Trigger the Chennai–BLR demo to test triage ranking.
          </p>
        </div>
      )}

      {data && data.deliveries.length > 0 && (
        <div className="space-y-3">
          {data.deliveries.map((item) => {
            const isExpanded = expandedId === item.shipment_id;
            const isRecommended = item.is_recommended;

            return (
              <div
                key={item.shipment_id}
                className={`rounded-2xl border overflow-hidden transition-all ${
                  isRecommended
                    ? 'border-[#86EFAC] bg-[#F0FDF4]/60'
                    : 'border-borderwarm bg-white hover:border-[#D4CCBC]'
                }`}
              >
                <div className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-display font-bold text-sm shrink-0 border ${
                        item.rank === 1
                          ? 'bg-[#EA580C] text-white border-[#C2410C]'
                          : item.rank === 2
                          ? 'bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]'
                          : 'bg-[#EDE9DF] text-ink-soft border-borderwarm'
                      }`}
                    >
                      #{item.rank}
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink text-sm">{item.customer_name}</span>
                        <span className="font-mono text-xs text-[#1D4ED8] font-semibold">
                          {item.tracking_number}
                        </span>
                        {getTierBadge(item.priority_tier, item.display_score)}
                        {getStatusBadge(item.recommendation_status)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-soft">
                        <span className="inline-flex items-center gap-1 font-semibold text-ink">
                          <Truck className="w-3.5 h-3.5 text-[#EA580C]" />
                          {item.truck_id}
                        </span>
                        <span>·</span>
                        <span>{item.origin} → {item.destination}</span>
                        <span>·</span>
                        <span>{item.cargo_weight_kg.toLocaleString()} kg</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 pt-2.5 md:pt-0 border-borderwarm">
                    <div className="text-right">
                      <div className="text-[10px] text-ink-muted font-semibold">Unmitigated Risk</div>
                      <div className="font-mono font-bold text-red-600 text-sm tabular-nums">
                        ₹{item.unmitigated_financial_loss.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-ink-muted">+{item.unmitigated_delay_minutes}m delay</div>
                    </div>
                    <button
                      onClick={() => navigate(`/simulator?truck=${encodeURIComponent(item.truck_id)}`)}
                      className="px-3 py-1.5 rounded-xl bg-[#102320] hover:bg-[#1A3430] text-white text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Simulate
                    </button>
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : item.shipment_id)}
                      className="p-1.5 rounded-xl bg-[#FAF8F4] border border-borderwarm text-ink-soft hover:text-ink transition"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="px-4 py-2.5 bg-[#FAF8F4] border-t border-borderwarm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="text-ink-soft">
                    <strong className="text-ink uppercase text-[10.5px] tracking-wider mr-1.5">
                      Outcome:
                    </strong>
                    {isRecommended
                      ? `Saves ₹${item.avoided_financial_loss.toLocaleString()} & avoids ${item.avoided_delay_minutes}m delay (Cost: ₹${item.rescue_operating_cost.toLocaleString()}).`
                      : item.compromise_explanation}
                  </div>
                  {item.tie_explanation && (
                    <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      {item.tie_explanation}
                    </span>
                  )}
                </div>

                {isExpanded && (
                  <div className="p-4 bg-white border-t border-borderwarm space-y-4 text-xs">
                    <div>
                      <h5 className="font-bold text-ink uppercase text-[10.5px] tracking-wider mb-2 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
                        Factor Score Breakdown (0–100)
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {item.factor_breakdown.map((f) => (
                          <div
                            key={f.factor_name}
                            className="p-3 rounded-xl bg-[#FAF8F4] border border-borderwarm space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-ink">
                                {f.factor_name}{' '}
                                <span className="text-ink-muted font-normal">
                                  ({f.weight_pct.toFixed(0)}%)
                                </span>
                              </span>
                              <span className="font-mono font-bold text-[#1D4ED8] tabular-nums">
                                {f.normalized_score.toFixed(1)} / 100
                              </span>
                            </div>
                            <div className="w-full h-2 bg-[#EDE9DF] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#EA580C] to-[#F59E0B] rounded-full"
                                style={{ width: `${Math.min(100, Math.max(0, f.normalized_score))}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-ink-soft leading-relaxed">{f.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                        <span className="font-bold text-red-800 text-[11px] block mb-0.5">
                          Without Rescue Assistance:
                        </span>
                        <p className="text-[11.5px] text-red-900 leading-relaxed">
                          {item.outcome_without_rescue}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                        <span className="font-bold text-emerald-800 text-[11px] block mb-0.5">
                          With Rescue Allocation:
                        </span>
                        <p className="text-[11.5px] text-emerald-900 leading-relaxed">
                          {item.outcome_with_rescue}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
