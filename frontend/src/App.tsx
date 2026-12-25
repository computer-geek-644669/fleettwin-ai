import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { CommandCenter } from './pages/CommandCenter';
import { DisruptionCenter } from './pages/DisruptionCenter';
import { WhatIfSimulator } from './pages/WhatIfSimulator';
import { DriverPortal } from './pages/DriverPortal';
import { ImpactAnalytics } from './pages/ImpactAnalytics';
import { AboutPage } from './pages/AboutPage';
import { fetchDashboard, fetchDriversList } from './api';
import { AlertTriangle } from 'lucide-react';

const AppShell: React.FC = () => {
  const location = useLocation();
  const [currentRole, setCurrentRole] = useState<'manager' | 'driver'>('manager');
  const [selectedDriverId, setSelectedDriverId] = useState<string>('DRV-101');
  const [driversList, setDriversList] = useState<any[]>([]);
  const [activeDisruptionsCount, setActiveDisruptionsCount] = useState<number>(0);
  const [backendOffline, setBackendOffline] = useState<boolean>(false);

  useEffect(() => {
    if (location.pathname === '/driver') {
      setCurrentRole('driver');
    } else if (currentRole === 'driver') {
      setCurrentRole('manager');
    }
  }, [location.pathname]);

  const refreshGlobalData = useCallback(async () => {
    try {
      const data = await fetchDashboard();
      setActiveDisruptionsCount(data.active_disruptions_count);
      setBackendOffline(false);
    } catch {
      setBackendOffline(true);
    }
  }, []);

  const refreshDrivers = useCallback(async () => {
    try {
      const list = await fetchDriversList();
      setDriversList(list);
    } catch {
      // Handled via backendOffline banner
    }
  }, []);

  useEffect(() => {
    refreshGlobalData();
    refreshDrivers();
    const interval = setInterval(refreshGlobalData, 4000);
    return () => clearInterval(interval);
  }, [refreshGlobalData, refreshDrivers]);

  return (
    <div className="min-h-screen bg-workspace-grid text-ink flex flex-col font-sans">
      <div className="flex-1 flex min-h-screen">
        {/* Signature Deep Forest-Ink Sidebar */}
        <Sidebar activeDisruptionsCount={activeDisruptionsCount} />

        {/* Right Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <Navbar
            currentRole={currentRole}
            onRoleChange={setCurrentRole}
            selectedDriverId={selectedDriverId}
            onDriverChange={setSelectedDriverId}
            driversList={driversList}
            activeDisruptionsCount={activeDisruptionsCount}
            onRefreshData={() => {
              refreshGlobalData();
              refreshDrivers();
            }}
          />

          {backendOffline && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Unable to reach the FleetTwin AI backend server (port 8000). Make sure FastAPI is running and try again.
                </span>
              </div>
              <button
                onClick={() => {
                  refreshGlobalData();
                  refreshDrivers();
                }}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] shrink-0 transition"
              >
                Retry
              </button>
            </div>
          )}

          <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
            <Routes>
              <Route path="/" element={<CommandCenter />} />
              <Route path="/disruptions" element={<DisruptionCenter />} />
              <Route path="/simulator" element={<WhatIfSimulator />} />
              <Route
                path="/driver"
                element={
                  <DriverPortal
                    driverId={selectedDriverId}
                    onDriverChange={setSelectedDriverId}
                  />
                }
              />
              <Route path="/analytics" element={<ImpactAnalytics />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AppShell />
  </BrowserRouter>
);

export default App;
