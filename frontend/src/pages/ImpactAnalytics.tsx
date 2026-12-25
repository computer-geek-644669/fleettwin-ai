import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Truck,
  ShieldCheck,
  Info,
  DollarSign,
  RefreshCw,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { fetchAnalytics } from '../api';
import { StatCard } from '../components/StatCard';

const COLORS = ['#EA580C', '#1D4ED8', '#059669', '#7C3AED', '#D97706', '#E11D48'];

export const ImpactAnalytics: React.FC = () => {
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const res = await fetchAnalytics();
      setAnalytics(res);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Unable to load analytics.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const metrics = analytics?.metrics;
  const disruptionBreakdown = analytics?.disruption_breakdown || [];
  const corridorPerformance = analytics?.corridor_performance || [];
  const decisionsHistory = analytics?.decisions_history || [];

  const formatDateTime = (iso?: string) => {
    if (!iso) return '--';
    try {
      const d = new Date(iso);
      return d.toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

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

      {/* Header */}
      <div className="p-6 rounded-2xl bg-white border border-borderwarm shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#1D4ED8]" />
              Impact Analytics
            </h1>
            <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]">
              Decision ROI
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-soft mt-1">
            Review avoided delay, estimated savings, and approved recovery decisions stored in your database.
          </p>
        </div>

        <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-amber-900 max-w-sm flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Savings are labeled <strong>Estimated / Simulated Savings</strong> compared against unmitigated delay baselines.
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Simulated Savings"
          value={
            metrics ? `₹${Number(metrics.estimated_simulated_savings_inr).toLocaleString()}` : '--'
          }
          subtitle="Estimated vs baseline"
          icon={DollarSign}
          variant="emerald"
        />
        <StatCard
          title="Avoided Delay"
          value={metrics ? `${metrics.estimated_avoided_delay_hours} hrs` : '--'}
          subtitle={metrics ? `${metrics.estimated_avoided_delay_mins} mins saved` : 'Loading...'}
          icon={Clock}
          variant="blue"
        />
        <StatCard
          title="Approved Actions"
          value={metrics ? metrics.total_approved_recommendations : '--'}
          subtitle={metrics ? `${metrics.total_simulated_disruptions} total runs` : 'Loading...'}
          icon={ShieldCheck}
          variant="amber"
        />
        <StatCard
          title="On-Time Delivery"
          value={metrics ? `${metrics.on_time_delivery_percentage}%` : '--'}
          subtitle="Current fleet SLA"
          icon={CheckCircle2}
          variant="default"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-borderwarm bg-white p-5 sm:p-6 shadow-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-ink text-base flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#EA580C]" />
              Corridor On-Time Delivery Rates (%)
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFBEB] text-amber-800 border border-[#FDE68A]">
              Sample Baseline Data
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={corridorPerformance}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DED2" horizontal={false} />
                <XAxis type="number" domain={[70, 100]} stroke="#778580" fontSize={11} unit="%" />
                <YAxis dataKey="corridor" type="category" stroke="#16211F" fontSize={11} fontWeight={600} width={135} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E4DED2',
                    borderRadius: '12px',
                    boxShadow: '0 8px 24px rgba(16,35,32,0.12)',
                  }}
                  formatter={(val: any) => [`${val}%`, 'On-Time Rate']}
                />
                <Bar dataKey="onTimeRate" fill="#1D4ED8" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-borderwarm bg-white p-5 sm:p-6 shadow-card space-y-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-ink text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
              By Disruption Type
            </h3>
            <span className="text-[11px] text-ink-muted font-medium">Stored</span>
          </div>

          {disruptionBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-xs text-ink-soft">
              <CheckCircle2 className="w-8 h-8 text-ink-muted/60 mb-2" />
              <p className="font-bold text-ink">
                {isLoading ? 'Loading...' : 'No Disruptions Recorded'}
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Trigger a disruption to populate this chart from SQLite.
              </p>
            </div>
          ) : (
            <>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={disruptionBreakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="count"
                    >
                      {disruptionBreakdown.map((_: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E4DED2',
                        borderRadius: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 text-xs">
                {disruptionBreakdown.map((item: any, i: number) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-ink-soft font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{ backgroundColor: COLORS[i % COLORS.length] }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono font-bold text-ink">{item.count}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Audit History */}
      <div className="rounded-2xl border border-borderwarm bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div>
          <h3 className="font-display font-bold text-ink text-lg flex items-center gap-2">
            <ShieldCheck className="w-4.5 h-4.5 text-[#059669]" />
            Approved Decision History
          </h3>
          <p className="text-xs text-ink-soft">
            Complete audit log of manager-approved simulation actions and dispatched driver notes.
          </p>
        </div>

        {decisionsHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-soft border border-borderwarm rounded-xl bg-[#FAF8F4]">
            <ShieldCheck className="w-8 h-8 text-ink-muted/60 mx-auto mb-2" />
            <p className="font-bold text-ink">No Approvals Yet</p>
            <p className="mt-1">
              Run a What-If simulation and approve a recommendation to log it here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 sm:mx-0">
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead className="bg-[#FAF8F4] text-ink-muted uppercase text-[10px] font-bold tracking-wider border-y border-borderwarm">
                <tr>
                  <th className="py-3 px-4">Decision ID</th>
                  <th className="py-3 px-4">Truck</th>
                  <th className="py-3 px-4">Approved Action</th>
                  <th className="py-3 px-4">Delay Avoided</th>
                  <th className="py-3 px-4">Est. Savings</th>
                  <th className="py-3 px-4">Approved By</th>
                  <th className="py-3 px-4">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borderwarm text-ink-soft">
                {decisionsHistory.map((dec: any) => (
                  <tr key={dec.id} className="hover:bg-[#FAF8F4] transition">
                    <td className="py-3 px-4 font-mono font-bold text-[#1D4ED8]">{dec.id}</td>
                    <td className="py-3 px-4 font-mono font-bold text-ink">{dec.truck_id}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-ink">{dec.approved_action}</div>
                      <div className="text-[10.5px] text-ink-muted line-clamp-1">
                        {dec.operational_instructions}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#1D4ED8] tabular-nums">
                      {dec.estimated_delay_avoided_mins} mins
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-700 tabular-nums">
                      ₹{Number(dec.estimated_cost_saved).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-medium">{dec.approved_by}</td>
                    <td className="py-3 px-4 text-ink-muted font-mono text-[11px]">
                      {formatDateTime(dec.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
