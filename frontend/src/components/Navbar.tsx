import React, { useState } from 'react';
import { useNavigate, NavLink } from 'react-router-dom';
import {
  Truck,
  AlertTriangle,
  RotateCcw,
  Zap,
  User,
  ShieldCheck,
  Menu,
  X,
  LayoutDashboard,
  GitBranch,
  Smartphone,
  BarChart3,
  Info,
} from 'lucide-react';
import { triggerDemo, resetDemo } from '../api';

interface NavbarProps {
  currentRole: 'manager' | 'driver';
  onRoleChange: (role: 'manager' | 'driver') => void;
  selectedDriverId: string;
  onDriverChange: (driverId: string) => void;
  driversList?: any[];
  activeDisruptionsCount: number;
  onRefreshData: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  onRoleChange,
  selectedDriverId,
  onDriverChange,
  driversList = [],
  activeDisruptionsCount,
  onRefreshData,
}) => {
  const navigate = useNavigate();
  const [isTriggering, setIsTriggering] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  const showToast = (type: 'error' | 'success', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast((prev) => (prev?.message === message ? null : prev)), 4500);
  };

  const handleRunDemo = async () => {
    try {
      setIsTriggering(true);
      const res = await triggerDemo();
      onRefreshData();
      showToast('success', res.message || 'Demo disruption triggered on TN-07');
      navigate('/disruptions');
    } catch (e: any) {
      showToast('error', e?.message || 'Failed to trigger demo disruption');
    } finally {
      setIsTriggering(false);
    }
  };

  const handleResetDemo = async () => {
    try {
      setIsResetting(true);
      setShowResetConfirm(false);
      await resetDemo();
      onRefreshData();
      showToast('success', 'Demo dataset restored to clean initial state.');
      navigate('/');
    } catch (e: any) {
      showToast('error', e?.message || 'Failed to reset demo dataset');
    } finally {
      setIsResetting(false);
    }
  };

  const mobileLinks = [
    { to: '/', label: 'Command Center', icon: LayoutDashboard },
    { to: '/disruptions', label: 'Disruptions', icon: AlertTriangle },
    { to: '/simulator', label: 'What-If Simulator', icon: GitBranch },
    { to: '/driver', label: 'Driver App', icon: Smartphone },
    { to: '/analytics', label: 'Impact Analytics', icon: BarChart3 },
    { to: '/about', label: 'About & Pricing', icon: Info },
  ];

  const fallbackDrivers = [
    { id: 'DRV-101', name: 'Rajesh Kumar', assigned_truck_id: 'TN-07' },
    { id: 'DRV-102', name: 'Suresh Gowda', assigned_truck_id: 'KA-01' },
    { id: 'DRV-103', name: 'Murugan P', assigned_truck_id: 'TN-09' },
    { id: 'DRV-104', name: 'Venkat Rao', assigned_truck_id: 'AP-03' },
    { id: 'DRV-105', name: 'Anand Selvam', assigned_truck_id: 'TN-11' },
    { id: 'DRV-106', name: 'Manjunath K', assigned_truck_id: 'KA-05' },
    { id: 'DRV-107', name: 'Karthik V', assigned_truck_id: 'TN-15' },
  ];

  const driverOptions = driversList.length > 0 ? driversList : fallbackDrivers;

  return (
    <>
      <header className="h-16 bg-white/95 backdrop-blur border-b border-borderwarm sticky top-0 z-40 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        {/* Left: Mobile menu + Tagline / Alert */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl bg-[#102320] text-white"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <div
            className="flex md:hidden items-center gap-2 cursor-pointer"
            onClick={() => navigate('/')}
          >
            <div className="w-8 h-8 rounded-lg bg-[#EA580C] flex items-center justify-center">
              <Truck className="w-4 h-4 text-white" />
            </div>
            <span className="font-display font-bold text-base text-ink">
              FleetTwin<span className="text-[#EA580C]">.ai</span>
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <span className="text-xs font-semibold text-ink-soft">
              Predict. Simulate. Optimize. Deliver.
            </span>
            {activeDisruptionsCount > 0 && (
              <button
                onClick={() => navigate('/disruptions')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold hover:bg-red-100 transition"
              >
                <span className="w-2 h-2 rounded-full bg-red-600" />
                {activeDisruptionsCount} Active Incident{activeDisruptionsCount > 1 ? 's' : ''}
              </button>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunDemo}
            disabled={isTriggering}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FDBA74] text-[#C2410C] text-xs font-bold transition disabled:opacity-60"
            title="Triggers 180-min Traffic Disruption on TN-07 (Chennai–Bengaluru)"
          >
            <Zap className="w-3.5 h-3.5 text-[#EA580C] fill-[#EA580C] shrink-0" />
            <span className="hidden sm:inline">Demo:</span>
            <span className="whitespace-nowrap">
              {isTriggering ? 'Triggering...' : 'Chennai–BLR'}
            </span>
          </button>

          <button
            onClick={() => setShowResetConfirm(true)}
            disabled={isResetting}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-white hover:bg-[#F6F4EF] border border-borderwarm text-ink-soft text-xs font-semibold transition flex items-center gap-1.5 disabled:opacity-60"
            title="Reset sample fleet dataset"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span className="hidden lg:inline">Reset</span>
          </button>

          {/* Segmented Role Switcher */}
          <div className="flex items-center bg-[#EDE9DF] rounded-xl p-1 border border-borderwarm">
            <button
              onClick={() => {
                onRoleChange('manager');
                if (currentRole === 'driver') navigate('/');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                currentRole === 'manager'
                  ? 'bg-white text-ink shadow-sm'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span className="hidden lg:inline">Manager</span>
            </button>
            <button
              onClick={() => {
                onRoleChange('driver');
                navigate('/driver');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-lg transition ${
                currentRole === 'driver'
                  ? 'bg-[#102320] text-white shadow-sm'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Driver</span>
            </button>
          </div>

          {currentRole === 'driver' && (
            <select
              value={selectedDriverId}
              onChange={(e) => onDriverChange(e.target.value)}
              className="hidden sm:block bg-white text-xs font-semibold text-ink border border-borderwarm rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#EA580C] max-w-[165px]"
            >
              {driverOptions.map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.assigned_truck_id || 'Standby'})
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#102320] px-3 py-3 space-y-1 z-40">
          {mobileLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#EA580C] text-white'
                      : 'text-[#C6D6D0] hover:bg-[#1A3430]'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.to === '/disruptions' && activeDisruptionsCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-white text-[#EA580C]">
                    {activeDisruptionsCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl border shadow-pop text-xs font-semibold flex items-start justify-between gap-3 ${
              toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-[#102320] border-[#22453F] text-white'
            }`}
          >
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#102320]/40 backdrop-blur-sm">
          <div className="bg-white border border-borderwarm rounded-2xl w-full max-w-md p-6 shadow-pop space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-ink text-base">Reset Demo Dataset?</h3>
                <p className="text-xs text-ink-soft mt-0.5">
                  Clears disruptions, simulations, and approvals and restores the clean sample fleet.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 text-xs">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] text-ink font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleResetDemo}
                className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold transition"
              >
                Reset Fleet Data
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
