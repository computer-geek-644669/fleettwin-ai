import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  GitBranch,
  Sliders,
  DollarSign,
  Clock,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Truck,
  ArrowRight,
  TrendingDown,
  Layers,
  Fuel,
  Package,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { fetchTrucks, fetchDisruptions, runSimulation, approveSimulation } from '../api';
import { TruckItem, DisruptionItem, SimulationRunResult, SimulationOptionItem } from '../types';
import { AIExplanationCard } from '../components/AIExplanationCard';

export const WhatIfSimulator: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [trucks, setTrucks] = useState<TruckItem[]>([]);
  const [disruptions, setDisruptions] = useState<DisruptionItem[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>('');
  const [selectedDisruptionId, setSelectedDisruptionId] = useState<string | undefined>(undefined);
  const [simulationResult, setSimulationResult] = useState<SimulationRunResult | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(true);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [approvalOption, setApprovalOption] = useState<SimulationOptionItem | null>(null);
  const [customInstructions, setCustomInstructions] = useState<string>('');
  const [approvalSuccess, setApprovalSuccess] = useState<any | null>(null);

  const [delayMinutes, setDelayMinutes] = useState<number>(180);
  const [fuelPrice, setFuelPrice] = useState<number>(96.0);
  const [fuelEfficiency, setFuelEfficiency] = useState<number>(3.8);
  const [delayImpactRate, setDelayImpactRate] = useState<number>(25.0);
  const [additionalDistanceKm, setAdditionalDistanceKm] = useState<number>(38.0);
  const [transferHandlingTime, setTransferHandlingTime] = useState<number>(45);

  const reqSeqRef = useRef<number>(0);
  const readyToSimulateRef = useRef<boolean>(false);

  const applyDefaultsForTruck = useCallback(
    (truck: TruckItem | undefined, disList: DisruptionItem[], explicitDisId?: string | null) => {
      if (!truck) return;
      const matchedDis =
        (explicitDisId ? disList.find((d) => d.id === explicitDisId) : undefined) ||
        disList.find((d) => d.truck_id === truck.id && d.status === 'Active');

      setSelectedDisruptionId(matchedDis?.id);
      setDelayMinutes(matchedDis ? matchedDis.delay_minutes : 180);
      setFuelPrice(truck.fuel_price_per_l ?? 96.0);
      setFuelEfficiency(truck.fuel_efficiency_kmpl ?? 3.8);
      setDelayImpactRate(truck.shipment?.delay_impact_rate_per_min ?? 25.0);
      setAdditionalDistanceKm(38.0);
      setTransferHandlingTime(45);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        setIsBootstrapping(true);
        const [trucksRes, disRes] = await Promise.all([fetchTrucks(), fetchDisruptions()]);
        if (cancelled) return;
        setTrucks(trucksRes);
        setDisruptions(disRes);
        setError(null);

        const paramTruck = searchParams.get('truck');
        const paramDisruption = searchParams.get('disruption');

        let chosen: TruckItem | undefined;
        if (paramTruck) chosen = trucksRes.find((t) => t.id === paramTruck);
        if (!chosen && paramDisruption) {
          const d = disRes.find((x) => x.id === paramDisruption);
          if (d) chosen = trucksRes.find((t) => t.id === d.truck_id);
        }
        if (!chosen) chosen = trucksRes.find((t) => t.assigned_shipment_id) || trucksRes[0];

        if (chosen) {
          applyDefaultsForTruck(chosen, disRes, paramDisruption);
          setSelectedTruckId(chosen.id);
        }
        readyToSimulateRef.current = true;
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Unable to load fleet data for simulation.');
      } finally {
        if (!cancelled) setIsBootstrapping(false);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [searchParams, applyDefaultsForTruck]);

  const currentTruck = trucks.find((t) => t.id === selectedTruckId);
  const currentHasShipment = Boolean(currentTruck?.assigned_shipment_id);

  const executeSimulation = useCallback(
    async (opts?: { keepApprovalBanner?: boolean }) => {
      if (!selectedTruckId) return;
      const truck = trucks.find((t) => t.id === selectedTruckId);
      if (!truck || !truck.assigned_shipment_id) {
        setSimulationResult(null);
        setIsSimulating(false);
        return;
      }

      const seq = ++reqSeqRef.current;
      try {
        setIsSimulating(true);
        setError(null);
        const res = await runSimulation({
          disruption_id: selectedDisruptionId,
          truck_id: selectedTruckId,
          delay_minutes: delayMinutes,
          fuel_price: fuelPrice,
          fuel_efficiency: fuelEfficiency,
          delay_impact_rate: delayImpactRate,
          transfer_handling_time_mins: transferHandlingTime,
          additional_route_distance_km: additionalDistanceKm,
        });
        if (seq !== reqSeqRef.current) return;
        setSimulationResult(res);
        if (!opts?.keepApprovalBanner) setApprovalSuccess(null);
      } catch (e: any) {
        if (seq !== reqSeqRef.current) return;
        setError(e?.message || 'Error running simulation calculation.');
      } finally {
        if (seq === reqSeqRef.current) setIsSimulating(false);
      }
    },
    [
      selectedTruckId,
      selectedDisruptionId,
      trucks,
      delayMinutes,
      fuelPrice,
      fuelEfficiency,
      delayImpactRate,
      transferHandlingTime,
      additionalDistanceKm,
    ]
  );

  useEffect(() => {
    if (!readyToSimulateRef.current || !selectedTruckId) return;
    if (!currentHasShipment) {
      setSimulationResult(null);
      return;
    }
    const timer = window.setTimeout(() => {
      executeSimulation();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    selectedTruckId,
    delayMinutes,
    fuelPrice,
    fuelEfficiency,
    delayImpactRate,
    additionalDistanceKm,
    transferHandlingTime,
    currentHasShipment,
  ]);

  const handleTruckSelectionChange = (newTruckId: string) => {
    const newTruck = trucks.find((t) => t.id === newTruckId);
    setApprovalSuccess(null);
    setApprovalOption(null);
    setError(null);
    applyDefaultsForTruck(newTruck, disruptions);
    setSelectedTruckId(newTruckId);
  };

  const handleApprove = async (option: SimulationOptionItem) => {
    if (!simulationResult) return;
    try {
      setIsApproving(true);
      setError(null);
      const res = await approveSimulation(simulationResult.id, option.id, customInstructions);
      setApprovalSuccess(res);
      setApprovalOption(null);
      setCustomInstructions('');
      setSimulationResult((prev) => (prev ? { ...prev, status: 'Approved' } : prev));
      const [trucksRes, disRes] = await Promise.all([fetchTrucks(), fetchDisruptions()]);
      setTrucks(trucksRes);
      setDisruptions(disRes);
    } catch (e: any) {
      setError(e?.message || 'Failed to approve recommendation.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleResetParameters = () => {
    setApprovalSuccess(null);
    applyDefaultsForTruck(currentTruck, disruptions, selectedDisruptionId);
  };

  const recommendedOption = simulationResult?.options.find((o) => o.is_recommended);
  const isAlreadyApproved = simulationResult?.status === 'Approved';

  const costChartData =
    simulationResult?.options.map((opt) => ({
      name:
        opt.option_code === 'OPTION_A'
          ? 'Continue'
          : opt.option_code === 'OPTION_B'
          ? 'Bypass Route'
          : 'Reassign',
      'Operating Cost': opt.is_feasible ? opt.total_incremental_operating_cost : 0,
      'Late Penalty': opt.is_feasible ? opt.late_delivery_penalty_impact : 0,
      'Total Impact': opt.is_feasible ? opt.total_estimated_impact : 0,
    })) || [];

  const delayChartData =
    simulationResult?.options
      .filter((opt) => opt.is_feasible)
      .map((opt) => ({
        name:
          opt.option_code === 'OPTION_A'
            ? 'Continue'
            : opt.option_code === 'OPTION_B'
            ? 'Bypass Route'
            : 'Reassign',
        'Delay (Mins)': opt.estimated_delay_minutes,
      })) || [];

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="p-6 rounded-2xl bg-white border border-borderwarm shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-[#EA580C]" />
              What-If Simulator
            </h1>
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
              Core Decision Engine
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-soft mt-1">
            Adjust delay, fuel, and penalty assumptions to compare rerouting against reassignment before you dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-[#FAF8F4] border border-borderwarm rounded-xl px-3 py-2">
            <Truck className="w-4 h-4 text-[#EA580C]" />
            <span className="text-xs font-semibold text-ink-muted">Truck:</span>
            <select
              value={selectedTruckId}
              onChange={(e) => handleTruckSelectionChange(e.target.value)}
              className="bg-transparent text-xs font-bold text-ink focus:outline-none cursor-pointer"
            >
              {trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — {t.assigned_shipment_id ? `${t.assigned_shipment_id} (${t.status})` : 'No Shipment'}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => executeSimulation()}
            disabled={isSimulating || !currentHasShipment}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102320] hover:bg-[#EA580C] text-white font-bold text-xs shadow-sm transition disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isSimulating ? 'animate-spin' : ''}`} />
            <span>{isSimulating ? 'Calculating...' : 'Run Simulation'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => setError(null)}
            className="text-red-700 hover:text-red-900 text-[11px] font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {approvalSuccess && (
        <div className="p-5 rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7] shadow-card text-xs space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display font-bold text-[#065F46] text-base">
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
              Decision Approved & Dispatched to Driver!
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/analytics')}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#A7F3D0] hover:bg-[#F0FDF4] text-[#065F46] font-bold text-xs transition"
              >
                View Analytics
              </button>
              <button
                onClick={() => navigate('/driver')}
                className="px-3 py-1.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs flex items-center gap-1 transition"
              >
                Driver App
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-[#065F46] leading-relaxed font-medium">
            {approvalSuccess.operational_instructions}
          </p>
          <div className="text-[11px] text-[#047857] font-mono">
            Audit ID: {approvalSuccess.decision_id} · Est. savings: ₹
            {Number(approvalSuccess.estimated_cost_saved || 0).toLocaleString()} · Avoided:{' '}
            {approvalSuccess.estimated_delay_avoided_mins} mins
          </div>
        </div>
      )}

      {!isBootstrapping && currentTruck && !currentHasShipment && !approvalSuccess && (
        <div className="p-10 rounded-2xl border border-borderwarm bg-white text-center space-y-3 shadow-card">
          <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center mx-auto">
            <Package className="w-6 h-6 text-[#1D4ED8]" />
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            No Active Shipment Assigned to {currentTruck.id}
          </h3>
          <p className="text-xs text-ink-soft max-w-md mx-auto">
            {currentTruck.id} ({currentTruck.model}) is currently <strong>{currentTruck.status}</strong> with no cargo loaded. Pick an active vehicle below:
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {trucks
              .filter((t) => t.assigned_shipment_id)
              .map((t) => (
                <button
                  key={t.id}
                  onClick={() => handleTruckSelectionChange(t.id)}
                  className="px-3.5 py-2 rounded-xl bg-[#FFF7ED] hover:bg-[#EA580C] border border-[#FED7AA] text-[#C2410C] hover:text-white font-bold text-xs transition"
                >
                  {t.id} ({t.assigned_shipment_id})
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Interactive Controls */}
      {currentHasShipment && (
        <div className="p-5 sm:p-6 rounded-2xl border border-borderwarm bg-white shadow-card space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-borderwarm">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#EA580C]" />
              <h3 className="font-display font-bold text-ink text-sm">
                Adjust Scenario Assumptions
              </h3>
            </div>
            <button
              onClick={handleResetParameters}
              className="text-xs font-semibold text-ink-soft hover:text-[#EA580C] transition flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="flex justify-between font-bold">
                <span className="text-ink-soft flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#DC2626]" /> Disruption Delay
                </span>
                <span className="text-[#DC2626] font-mono tabular-nums">{delayMinutes} mins</span>
              </div>
              <input
                type="range"
                min="0"
                max="480"
                step="15"
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(Number(e.target.value))}
                className="w-full accent-[#DC2626]"
              />
              <div className="flex justify-between text-[10px] text-ink-muted font-medium">
                <span>0m</span>
                <span>180m (Demo)</span>
                <span>480m</span>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="flex justify-between font-bold">
                <span className="text-ink-soft flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-[#D97706]" /> Late Impact Rate
                </span>
                <span className="text-[#D97706] font-mono tabular-nums">₹{delayImpactRate}/min</span>
              </div>
              <input
                type="range"
                min="0"
                max="80"
                step="5"
                value={delayImpactRate}
                onChange={(e) => setDelayImpactRate(Number(e.target.value))}
                className="w-full accent-[#D97706]"
              />
              <div className="flex justify-between text-[10px] text-ink-muted font-medium">
                <span>₹0/min</span>
                <span>₹25/min</span>
                <span>₹80/min</span>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="flex justify-between font-bold">
                <span className="text-ink-soft flex items-center gap-1.5">
                  <Fuel className="w-3.5 h-3.5 text-[#1D4ED8]" /> Diesel Price
                </span>
                <span className="text-[#1D4ED8] font-mono tabular-nums">₹{fuelPrice}/L</span>
              </div>
              <input
                type="range"
                min="80"
                max="150"
                step="2"
                value={fuelPrice}
                onChange={(e) => setFuelPrice(Number(e.target.value))}
                className="w-full accent-[#1D4ED8]"
              />
              <div className="flex justify-between text-[10px] text-ink-muted font-medium">
                <span>₹80/L</span>
                <span>₹96/L</span>
                <span>₹150/L</span>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="flex justify-between font-bold">
                <span className="text-ink-soft flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-[#EA580C]" /> Detour Distance
                </span>
                <span className="text-[#EA580C] font-mono tabular-nums">+{additionalDistanceKm} km</span>
              </div>
              <input
                type="range"
                min="10"
                max="150"
                step="5"
                value={additionalDistanceKm}
                onChange={(e) => setAdditionalDistanceKm(Number(e.target.value))}
                className="w-full accent-[#EA580C]"
              />
              <div className="flex justify-between text-[10px] text-ink-muted font-medium">
                <span>+10 km</span>
                <span>+38 km</span>
                <span>+150 km</span>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="flex justify-between font-bold">
                <span className="text-ink-soft flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#059669]" /> Fuel Efficiency
                </span>
                <span className="text-[#059669] font-mono tabular-nums">{fuelEfficiency} km/L</span>
              </div>
              <input
                type="range"
                min="2.0"
                max="6.0"
                step="0.2"
                value={fuelEfficiency}
                onChange={(e) => setFuelEfficiency(Number(e.target.value))}
                className="w-full accent-[#059669]"
              />
              <div className="flex justify-between text-[10px] text-ink-muted font-medium">
                <span>2.0 km/L</span>
                <span>3.8 km/L</span>
                <span>6.0 km/L</span>
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="flex justify-between font-bold">
                <span className="text-ink-soft flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#7C3AED]" /> Transfer Time
                </span>
                <span className="text-[#7C3AED] font-mono tabular-nums">{transferHandlingTime} mins</span>
              </div>
              <input
                type="range"
                min="20"
                max="90"
                step="5"
                value={transferHandlingTime}
                onChange={(e) => setTransferHandlingTime(Number(e.target.value))}
                className="w-full accent-[#7C3AED]"
              />
              <div className="flex justify-between text-[10px] text-ink-muted font-medium">
                <span>20m</span>
                <span>45m</span>
                <span>90m</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recommended Decision Hero Strip */}
      {simulationResult && recommendedOption && (
        <div className="p-6 rounded-2xl bg-[#102320] text-white shadow-pop flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#EA580C] text-white uppercase tracking-wider">
                {isAlreadyApproved ? 'Approved Action' : 'Recommended'}
              </span>
              <h3 className="font-display text-lg font-bold text-white">
                {recommendedOption.title}
              </h3>
            </div>
            <p className="text-xs text-[#C6D6D0] leading-relaxed max-w-2xl">
              {simulationResult.recommendation_reason}
            </p>
            <div className="flex flex-wrap items-center gap-5 text-xs font-bold pt-1">
              <span className="text-[#6EE7B7] flex items-center gap-1.5">
                <TrendingDown className="w-4 h-4" />
                Est. Savings: ₹
                {Math.max(0, simulationResult.cost_difference_vs_baseline || 0).toLocaleString()}
              </span>
              <span className="text-[#FDE68A] flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                Avoids {Math.max(0, simulationResult.delay_difference_vs_baseline || 0)} mins delay
              </span>
            </div>
          </div>

          <button
            onClick={() => setApprovalOption(recommendedOption)}
            disabled={isApproving || isAlreadyApproved}
            className="flex items-center gap-2 px-5 py-3 rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-white font-bold text-xs shadow-lg transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isAlreadyApproved ? 'Already Approved' : 'Approve Recommendation'}</span>
            {!isAlreadyApproved && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* Scenario Comparison Cards */}
      {simulationResult && (
        <>
          <div className="space-y-3">
            <h3 className="font-display text-sm font-bold text-ink uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#EA580C]" />
              Compare All Options
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {simulationResult.options.map((opt) => {
                const isRec = opt.is_recommended;
                const isFeas = opt.is_feasible;

                return (
                  <div
                    key={opt.id}
                    className={`relative overflow-hidden rounded-2xl border p-5 flex flex-col justify-between space-y-4 transition-all ${
                      isRec
                        ? 'bg-white border-[#EA580C] ring-2 ring-orange-100 shadow-pop'
                        : !isFeas
                        ? 'bg-[#FAF8F4] border-borderwarm opacity-85'
                        : 'bg-white border-borderwarm shadow-card hover:border-[#D4CCBC]'
                    }`}
                  >
                    {isRec && <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#EA580C]" />}

                    <div>
                      <div className="flex items-center justify-between mb-2 pt-1">
                        <span className="font-mono text-[11px] font-bold text-ink-muted">
                          {opt.option_code.replace('_', ' ')}
                        </span>
                        {isRec ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EA580C] text-white uppercase tracking-wide">
                            ★ Lowest Impact
                          </span>
                        ) : !isFeas ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            Infeasible
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EDE9DF] text-ink-soft">
                            Alternative
                          </span>
                        )}
                      </div>
                      <h4 className="font-display font-bold text-ink text-[15px] mb-1">
                        {opt.title}
                      </h4>
                      <p className="text-[11.5px] text-ink-soft leading-relaxed min-h-[38px]">
                        {opt.description}
                      </p>
                    </div>

                    {isFeas ? (
                      <div className="space-y-2 text-xs border-y border-borderwarm py-3">
                        <div className="flex justify-between">
                          <span className="text-ink-soft">Projected Delay</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              opt.estimated_delay_minutes > 90 ? 'text-red-600' : 'text-ink'
                            }`}
                          >
                            {opt.estimated_delay_minutes} mins
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-soft">Extra Distance</span>
                          <span className="font-mono font-bold text-ink tabular-nums">
                            {opt.additional_distance_km > 0
                              ? `+${opt.additional_distance_km} km`
                              : '0 km'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-soft">Operating Cost</span>
                          <span className="font-mono font-bold text-ink tabular-nums">
                            ₹{opt.total_incremental_operating_cost.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ink-soft">Late Penalty Impact</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              opt.late_delivery_penalty_impact > 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            ₹{opt.late_delivery_penalty_impact.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-borderwarm font-display font-bold text-[15px]">
                          <span className="text-ink">Total Impact</span>
                          <span
                            className={`font-mono tabular-nums ${
                              isRec ? 'text-[#EA580C]' : 'text-ink'
                            }`}
                          >
                            ₹{opt.total_estimated_impact.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-1">
                        <div className="font-bold flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                          Rejected Reason
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          {opt.infeasible_reason || 'Vehicle constraints violated.'}
                        </p>
                      </div>
                    )}

                    <div>
                      {isFeas ? (
                        <button
                          onClick={() => setApprovalOption(opt)}
                          disabled={isApproving || isAlreadyApproved}
                          className={`w-full py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                            isRec
                              ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-sm'
                              : 'bg-[#F6F4EF] hover:bg-[#EDE9DF] text-ink border border-borderwarm'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {isAlreadyApproved
                              ? 'Decision Logged'
                              : isRec
                              ? 'Approve Recommended'
                              : 'Select This Option'}
                          </span>
                        </button>
                      ) : (
                        <button
                          disabled
                          className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#EDE9DF] text-ink-muted cursor-not-allowed"
                        >
                          Infeasible
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-borderwarm bg-white p-5 shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-ink text-sm flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-[#EA580C]" />
                  Cost & Penalty Comparison (₹)
                </h4>
                <span className="text-[11px] text-ink-muted">Lower is better</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DED2" vertical={false} />
                    <XAxis dataKey="name" stroke="#778580" fontSize={11} fontWeight={600} />
                    <YAxis stroke="#778580" fontSize={11} tickFormatter={(val) => `₹${val}`} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E4DED2',
                        borderRadius: '12px',
                        boxShadow: '0 8px 24px rgba(16,35,32,0.12)',
                      }}
                      formatter={(value: any) => [`₹${Number(value).toLocaleString()}`, '']}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                    <Bar dataKey="Operating Cost" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Late Penalty" fill="#DC2626" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Total Impact" fill="#EA580C" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-borderwarm bg-white p-5 shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-ink text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#7C3AED]" />
                  Estimated Delivery Delay (Mins)
                </h4>
                <span className="text-[11px] text-ink-muted">Feasible options</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={delayChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4DED2" vertical={false} />
                    <XAxis dataKey="name" stroke="#778580" fontSize={11} fontWeight={600} />
                    <YAxis stroke="#778580" fontSize={11} tickFormatter={(val) => `${val}m`} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E4DED2',
                        borderRadius: '12px',
                        boxShadow: '0 8px 24px rgba(16,35,32,0.12)',
                      }}
                      formatter={(value: any) => [`${value} mins`, 'Delay']}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                    <Bar dataKey="Delay (Mins)" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {simulationResult.ai_explanation && (
            <AIExplanationCard data={simulationResult.ai_explanation} />
          )}
        </>
      )}

      {/* Confirmation Modal */}
      {approvalOption && simulationResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#102320]/45 backdrop-blur-sm">
          <div className="bg-white border border-borderwarm rounded-2xl w-full max-w-lg shadow-pop p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-bold text-ink text-base">
                  Approve Operational Decision
                </h3>
                <p className="text-xs text-ink-soft">
                  Authorizing: <strong className="text-[#EA580C]">{approvalOption.title}</strong>
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-ink-soft">Target Vehicle</span>
                <span className="font-mono font-bold text-ink">{selectedTruckId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Total Estimated Impact</span>
                <span className="font-mono font-bold text-ink">
                  ₹{approvalOption.total_estimated_impact.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-soft">Projected Delay</span>
                <span className="font-mono font-bold text-[#1D4ED8]">
                  {approvalOption.estimated_delay_minutes} mins
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink mb-1">
                Optional Note to Driver
              </label>
              <textarea
                rows={2}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="e.g. Take SH-58 bypass and keep the toll receipt."
                className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-xs text-ink focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2 text-xs">
              <button
                onClick={() => setApprovalOption(null)}
                className="px-4 py-2 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] text-ink font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleApprove(approvalOption)}
                disabled={isApproving}
                className="px-5 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold shadow-sm transition disabled:opacity-60"
              >
                {isApproving ? 'Dispatching...' : 'Approve & Dispatch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
