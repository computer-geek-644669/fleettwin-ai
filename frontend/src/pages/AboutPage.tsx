import React, { useState } from 'react';
import {
  Rocket,
  Target,
  CheckCircle2,
  Layers,
  Calculator,
} from 'lucide-react';

export const AboutPage: React.FC = () => {
  const [fleetSize, setFleetSize] = useState<number>(12);
  const [disruptionsPerMonth, setDisruptionsPerMonth] = useState<number>(10);
  const [avgPenaltySavedPerIncident, setAvgPenaltySavedPerIncident] = useState<number>(3500);
  const [selectedPlan, setSelectedPlan] = useState<{
    name: string;
    price: string;
    limit: string;
  } | null>(null);

  const monthlyProjectedSavings = disruptionsPerMonth * avgPenaltySavedPerIncident;
  const suggestedPlanCost = fleetSize <= 5 ? 999 : fleetSize <= 20 ? 2999 : 6999;
  const monthlyNetBenefit = monthlyProjectedSavings - suggestedPlanCost;
  const monthlyRoiPercentage =
    suggestedPlanCost > 0 ? Math.round((monthlyNetBenefit / suggestedPlanCost) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      {/* Hero */}
      <div className="rounded-3xl bg-[#102320] text-white p-8 sm:p-10 shadow-pop text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EA580C]/20 border border-[#EA580C]/40 text-[#FDBA74] text-xs font-bold">
          <Rocket className="w-3.5 h-3.5" />
          Built for Indian SME Fleets
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
          FleetTwin<span className="text-[#FB923C]">.ai</span> — Smart Dispatch Before You Move
        </h1>
        <p className="text-[#C6D6D0] text-sm max-w-2xl mx-auto leading-relaxed">
          Predict. Simulate. Optimize. Deliver. Explainable disruption simulation designed for small and mid-sized transport operators running 5 to 50 trucks.
        </p>
      </div>

      {/* Problem & Solution */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white border border-red-200 shadow-card space-y-3">
          <div className="flex items-center gap-2.5 text-red-700 font-display font-bold text-lg">
            <Target className="w-5 h-5" />
            The Problem
          </div>
          <p className="text-xs sm:text-sm text-ink-soft leading-relaxed">
            Small logistics owners face daily highway congestion, breakdowns, and dock delays—costing extra diesel and SLA penalties whenever dispatchers guess the wrong response.
          </p>
          <ul className="space-y-2 text-xs text-ink-soft pt-2 border-t border-borderwarm">
            <li className="flex items-start gap-2">
              <span className="text-red-600 font-bold">✕</span>
              <span>No easy way to weigh detour diesel cost against late penalties.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-red-600 font-bold">✕</span>
              <span>Enterprise TMS suites are too expensive and overly complex.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-red-600 font-bold">✕</span>
              <span>Disconnected phone calls delay driver rerouting instructions.</span>
            </li>
          </ul>
        </div>

        <div className="p-6 rounded-2xl bg-white border border-emerald-200 shadow-card space-y-3">
          <div className="flex items-center gap-2.5 text-[#059669] font-display font-bold text-lg">
            <CheckCircle2 className="w-5 h-5" />
            Our Solution
          </div>
          <p className="text-xs sm:text-sm text-ink-soft leading-relaxed">
            FleetTwin AI models your fleet, compares staying on route vs. taking a bypass vs. reassigning cargo, explains the math, and pushes approved instructions straight to the driver app.
          </p>
          <ul className="space-y-2 text-xs text-ink-soft pt-2 border-t border-borderwarm">
            <li className="flex items-start gap-2">
              <span className="text-[#059669] font-bold">✓</span>
              <span>Real-time What-If simulation with transparent cost formulas.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#059669] font-bold">✓</span>
              <span>Automatic feasibility checks so impossible transfers are rejected.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#059669] font-bold">✓</span>
              <span>3D live map tracking + mobile-friendly driver companion.</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Market & UVP */}
      <div className="p-6 rounded-2xl bg-white border border-borderwarm shadow-card space-y-4">
        <h3 className="font-display text-lg font-bold text-ink flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#1D4ED8]" />
          Target Customers & Value Proposition
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-ink-soft leading-relaxed">
          <div className="p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm">
            <span className="text-[#EA580C] font-bold uppercase tracking-wider text-[10.5px] block mb-1">
              Target Market
            </span>
            SME logistics operators and fleet owners managing 5–50 commercial vehicles along busy industrial corridors like Chennai–Bengaluru–Hyderabad.
          </div>
          <div className="p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm">
            <span className="text-[#1D4ED8] font-bold uppercase tracking-wider text-[10.5px] block mb-1">
              Unique Value
            </span>
            Affordable, explainable disruption-response simulation—helping smaller fleets make enterprise-grade dispatch decisions in seconds.
          </div>
        </div>
      </div>

      {/* Interactive ROI Calculator */}
      <div className="p-6 rounded-2xl bg-white border border-borderwarm shadow-card space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-borderwarm">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#059669]" />
            <h3 className="font-display font-bold text-ink text-lg">Fleet ROI Estimator</h3>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]">
            Interactive
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="space-y-2 p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm">
            <label className="text-ink-soft font-bold block">Fleet Size</label>
            <input
              type="range"
              min="2"
              max="50"
              value={fleetSize}
              onChange={(e) => setFleetSize(Number(e.target.value))}
              className="w-full accent-[#1D4ED8]"
            />
            <div className="font-display text-lg font-bold text-ink tabular-nums">
              {fleetSize} Trucks
            </div>
          </div>

          <div className="space-y-2 p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm">
            <label className="text-ink-soft font-bold block">Disruptions / Month</label>
            <input
              type="range"
              min="2"
              max="40"
              value={disruptionsPerMonth}
              onChange={(e) => setDisruptionsPerMonth(Number(e.target.value))}
              className="w-full accent-[#EA580C]"
            />
            <div className="font-display text-lg font-bold text-[#EA580C] tabular-nums">
              {disruptionsPerMonth} Incidents
            </div>
          </div>

          <div className="space-y-2 p-4 rounded-xl bg-[#FAF8F4] border border-borderwarm">
            <label className="text-ink-soft font-bold block">Avg Penalty Saved</label>
            <input
              type="range"
              min="1000"
              max="8000"
              step="500"
              value={avgPenaltySavedPerIncident}
              onChange={(e) => setAvgPenaltySavedPerIncident(Number(e.target.value))}
              className="w-full accent-[#059669]"
            />
            <div className="font-display text-lg font-bold text-[#059669] tabular-nums">
              ₹{avgPenaltySavedPerIncident.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[#065F46] font-semibold">
              Estimated Net Savings vs Suggested Plan (₹{suggestedPlanCost.toLocaleString()}/mo)
            </div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-[#065F46] mt-0.5 tabular-nums">
              ₹{monthlyNetBenefit.toLocaleString()} / month
            </div>
          </div>
          <span className="px-4 py-2 rounded-xl bg-[#059669] text-white font-bold text-xs shadow-sm tabular-nums">
            {monthlyRoiPercentage}% Est. Monthly ROI
          </span>
        </div>
      </div>

      {/* Pricing Cards */}
      <div className="space-y-4">
        <div className="text-center space-y-1">
          <h3 className="font-display text-2xl font-bold text-ink">Proposed SaaS Pricing</h3>
          <p className="text-xs text-amber-800 font-semibold">
            Illustrative and unvalidated pricing for hackathon demonstration.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-borderwarm shadow-card flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-bold text-ink-muted uppercase">Starter</div>
              <div className="font-display text-2xl font-bold text-ink mt-1">
                ₹999 <span className="text-xs font-normal text-ink-muted">/mo</span>
              </div>
              <p className="text-[11px] text-ink-soft mt-2">Up to 5 trucks.</p>
              <ul className="space-y-2 text-xs text-ink-soft mt-4 border-t border-borderwarm pt-3">
                <li>• What-If Reroute Simulator</li>
                <li>• Driver Companion App</li>
                <li>• Email & alert feed</li>
              </ul>
            </div>
            <button
              onClick={() =>
                setSelectedPlan({ name: 'Starter', price: '₹999/month', limit: 'Up to 5 trucks' })
              }
              className="w-full py-2.5 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] border border-borderwarm text-xs font-bold text-ink transition"
            >
              Select Starter
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-[#102320] text-white border-2 border-[#EA580C] shadow-pop flex flex-col justify-between space-y-4 relative">
            <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EA580C] text-white uppercase">
              Popular
            </span>
            <div>
              <div className="text-xs font-bold text-[#FB923C] uppercase">Growth</div>
              <div className="font-display text-2xl font-bold text-white mt-1">
                ₹2,999 <span className="text-xs font-normal text-[#9BB4AD]">/mo</span>
              </div>
              <p className="text-[11px] text-[#C6D6D0] mt-2">Up to 20 trucks.</p>
              <ul className="space-y-2 text-xs text-[#E6ECE9] mt-4 border-t border-[#1E3F39] pt-3">
                <li>• Cross-dock reassignment</li>
                <li>• Custom SLA & fuel rates</li>
                <li>• Live 3D corridor map</li>
              </ul>
            </div>
            <button
              onClick={() =>
                setSelectedPlan({ name: 'Growth', price: '₹2,999/month', limit: 'Up to 20 trucks' })
              }
              className="w-full py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#F97316] text-xs font-bold text-white transition"
            >
              Select Growth
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-borderwarm shadow-card flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-bold text-[#1D4ED8] uppercase">Pro</div>
              <div className="font-display text-2xl font-bold text-ink mt-1">
                ₹6,999 <span className="text-xs font-normal text-ink-muted">/mo</span>
              </div>
              <p className="text-[11px] text-ink-soft mt-2">Up to 50 trucks.</p>
              <ul className="space-y-2 text-xs text-ink-soft mt-4 border-t border-borderwarm pt-3">
                <li>• Multi-corridor optimization</li>
                <li>• Full audit trail exports</li>
                <li>• Priority onboarding</li>
              </ul>
            </div>
            <button
              onClick={() =>
                setSelectedPlan({ name: 'Pro', price: '₹6,999/month', limit: 'Up to 50 trucks' })
              }
              className="w-full py-2.5 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] border border-borderwarm text-xs font-bold text-ink transition"
            >
              Select Pro
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-borderwarm shadow-card flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-bold text-[#7C3AED] uppercase">Enterprise</div>
              <div className="font-display text-2xl font-bold text-ink mt-1">Custom</div>
              <p className="text-[11px] text-ink-soft mt-2">50+ trucks & custom ERP.</p>
              <ul className="space-y-2 text-xs text-ink-soft mt-4 border-t border-borderwarm pt-3">
                <li>• Real-time GPS & TMS APIs</li>
                <li>• Dedicated SLA & hosting</li>
                <li>• Custom optimization rules</li>
              </ul>
            </div>
            <button
              onClick={() =>
                setSelectedPlan({
                  name: 'Enterprise',
                  price: 'Custom Pricing',
                  limit: '50+ trucks / custom ERP integration',
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] border border-borderwarm text-xs font-bold text-ink transition"
            >
              Contact Sales
            </button>
          </div>
        </div>
      </div>

      {/* Selected Plan Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#102320]/45 backdrop-blur-sm">
          <div className="bg-white border border-borderwarm rounded-2xl w-full max-w-md p-6 shadow-pop space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-ink text-base">
                  {selectedPlan.name} Plan Selected
                </h3>
                <p className="text-xs text-[#EA580C] font-bold">
                  {selectedPlan.price} · {selectedPlan.limit}
                </p>
              </div>
            </div>
            <p className="text-xs text-ink-soft leading-relaxed">
              This pricing tier is proposed and unvalidated for the hackathon prototype. No payment or signup is charged—all features are unlocked locally.
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => setSelectedPlan(null)}
                className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs transition"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Roadmap */}
      <div className="p-6 rounded-2xl bg-white border border-borderwarm shadow-card space-y-4">
        <h3 className="font-display text-lg font-bold text-ink flex items-center gap-2">
          <Rocket className="w-5 h-5 text-[#EA580C]" />
          Future Roadmap
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] space-y-1">
            <span className="text-[#C2410C] font-bold block">1. AIS-140 GPS & Telematics</span>
            <p className="text-ink-soft leading-relaxed">
              Direct hardware GPS pings and FASTag toll event ingestion.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] space-y-1">
            <span className="text-[#1D4ED8] font-bold block">2. Historical ETA Prediction</span>
            <p className="text-ink-soft leading-relaxed">
              Traffic-aware arrival predictions from past corridor runs.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] space-y-1">
            <span className="text-[#7C3AED] font-bold block">3. Native Driver Mobile App</span>
            <p className="text-ink-soft leading-relaxed">
              Offline-ready voice alerts in Tamil, Kannada, Telugu, and Hindi.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
