import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  AlertTriangle,
  GitBranch,
  Smartphone,
  BarChart3,
  Info,
  Truck,
  Compass,
} from 'lucide-react';

interface SidebarProps {
  activeDisruptionsCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeDisruptionsCount }) => {
  const navigate = useNavigate();

  const navItems = [
    { to: '/', label: 'Command Center', icon: LayoutDashboard, badge: null },
    {
      to: '/disruptions',
      label: 'Disruptions',
      icon: AlertTriangle,
      badge: activeDisruptionsCount > 0 ? activeDisruptionsCount : null,
    },
    { to: '/simulator', label: 'What-If Simulator', icon: GitBranch, tag: 'Key' },
    { to: '/driver', label: 'Driver App', icon: Smartphone },
    { to: '/analytics', label: 'Impact Analytics', icon: BarChart3 },
    { to: '/about', label: 'About & Pricing', icon: Info },
  ];

  return (
    <aside className="w-[248px] bg-[#102320] text-[#E6ECE9] flex-col justify-between py-5 px-3.5 shrink-0 hidden md:flex sticky top-0 h-screen border-r border-[#193530]">
      <div className="space-y-7">
        {/* Brand Lockup */}
        <div
          className="px-2 flex items-center gap-3 cursor-pointer"
          onClick={() => navigate('/')}
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F97316] to-[#EA580C] flex items-center justify-center shadow-lg shadow-orange-950/50 shrink-0">
            <Truck className="w-5 h-5 text-white stroke-[2.2]" />
          </div>
          <div className="leading-tight">
            <div className="font-display font-bold text-[18px] tracking-tight text-white">
              FleetTwin<span className="text-[#FB923C]">.ai</span>
            </div>
            <div className="text-[10.5px] text-[#8DA8A1] font-medium">
              South India Freight Ops
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#6D8B83]">
            Workspace
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${
                      isActive
                        ? 'bg-[#EA580C] text-white shadow-md shadow-orange-950/40'
                        : 'text-[#B4C7C1] hover:text-white hover:bg-[#1A3430]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={`w-[17px] h-[17px] ${
                            isActive ? 'text-white' : 'text-[#7FA098]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      {item.badge && (
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${
                            isActive
                              ? 'bg-white text-[#EA580C]'
                              : 'bg-[#DC2626] text-white'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {item.tag && !item.badge && (
                        <span
                          className={`px-1.5 py-0.5 text-[9.5px] font-bold rounded-md uppercase tracking-wide ${
                            isActive
                              ? 'bg-white/25 text-white'
                              : 'bg-[#1D4ED8]/25 text-[#93C5FD]'
                          }`}
                        >
                          {item.tag}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Network Summary Card */}
        <div className="mx-1 p-3.5 rounded-2xl bg-[#16302B] border border-[#22453F] space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Compass className="w-4 h-4 text-[#FB923C]" />
            <span>Active Network</span>
          </div>
          <div className="space-y-1.5 text-[11px] text-[#9BB4AD]">
            <div className="flex justify-between items-center">
              <span>Map Feed</span>
              <span className="text-[#34D399] font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                Live 3D
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span>Corridors</span>
              <span className="text-white font-semibold">5 Highways</span>
            </div>
            <div className="flex justify-between items-center">
              <span>Optimizer</span>
              <span className="text-[#FDE68A] font-semibold">Explainable</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-3 pt-4 border-t border-[#1D3934] flex items-center justify-between text-[11px] text-[#7A9890]">
        <span className="font-semibold">v1.0 Prototype</span>
        <span className="px-1.5 py-0.5 rounded bg-[#1A3430] text-[#9BB4AD] font-mono text-[10px]">
          LOCAL
        </span>
      </div>
    </aside>
  );
};
