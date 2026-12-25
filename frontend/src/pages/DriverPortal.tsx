import React, { useEffect, useState, useRef } from 'react';
import {
  Smartphone,
  Truck,
  Package,
  MapPin,
  AlertTriangle,
  Send,
  CheckCircle2,
  Navigation,
  RefreshCw,
  Radio,
} from 'lucide-react';
import {
  fetchDriverAssignments,
  fetchDriversList,
  submitDriverReport,
  sendTruckLocation,
} from '../api';

interface DriverPortalProps {
  driverId: string;
  onDriverChange: (id: string) => void;
}

export const DriverPortal: React.FC<DriverPortalProps> = ({
  driverId,
  onDriverChange,
}) => {
  const [assignmentData, setAssignmentData] = useState<any | null>(null);
  const [driversList, setDriversList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [incidentType, setIncidentType] = useState('Traffic delay');
  const [locationName, setLocationName] = useState('Sriperumbudur NH-48');
  const [estimatedDelay, setEstimatedDelay] = useState(60);
  const [notes, setNotes] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const [isSharingGps, setIsSharingGps] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsPings, setGpsPings] = useState(0);
  const watchIdRef = useRef<number | null>(null);

  const stopGpsSharing = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsSharingGps(false);
    setGpsStatus(null);
  };

  useEffect(() => {
    return () => stopGpsSharing();
  }, [driverId]);

  const toggleGpsSharing = () => {
    if (isSharingGps) {
      stopGpsSharing();
      return;
    }
    setGpsError(null);
    if (!assignmentData?.truck) {
      setGpsError('No truck assigned to broadcast GPS for.');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by this browser.');
      return;
    }
    const targetTruckId = assignmentData.truck.id;
    setIsSharingGps(true);
    setGpsStatus('Waiting for GPS fix...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const { latitude, longitude, speed, heading } = pos.coords;
        const speedKmph = speed != null && speed >= 0 ? speed * 3.6 : undefined;
        try {
          await sendTruckLocation(targetTruckId, {
            lat: latitude,
            lng: longitude,
            speed_kmph: speedKmph,
            heading: heading != null && !Number.isNaN(heading) ? heading : undefined,
          });
          setGpsPings((c) => c + 1);
          setGpsError(null);
          setGpsStatus(
            `${latitude.toFixed(4)}, ${longitude.toFixed(4)}${
              speedKmph !== undefined ? ` · ${Math.round(speedKmph)} km/h` : ''
            }`
          );
        } catch (err: any) {
          setGpsError(err?.message || 'Failed to upload live GPS ping.');
        }
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Location permission denied. Allow location access in your browser.'
            : 'Unable to acquire GPS signal (phones require HTTPS or localhost).'
        );
        stopGpsSharing();
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  };

  const loadDriverData = async () => {
    try {
      const [assignRes, driversRes] = await Promise.all([
        fetchDriverAssignments(driverId),
        fetchDriversList(),
      ]);
      setAssignmentData(assignRes);
      setDriversList(driversRes);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Unable to load driver assignment data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDriverData();
    const interval = setInterval(loadDriverData, 3000);
    return () => clearInterval(interval);
  }, [driverId]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError(null);
    setReportSuccess(null);

    if (!assignmentData?.truck) {
      setReportError('No truck is currently assigned to this driver.');
      return;
    }
    if (!locationName.trim()) {
      setReportError('Please enter your current location or milestone.');
      return;
    }
    const delayVal = Number(estimatedDelay);
    if (!Number.isFinite(delayVal) || delayVal < 1 || delayVal > 1440) {
      setReportError('Estimated delay must be between 1 and 1440 minutes.');
      return;
    }

    try {
      setIsSubmittingReport(true);
      await submitDriverReport({
        driver_id: driverId,
        truck_id: assignmentData.truck.id,
        incident_type: incidentType,
        location_name: locationName.trim(),
        estimated_delay_mins: delayVal,
        notes: notes.trim() || undefined,
      });
      setReportSuccess('Incident sent to Fleet Disruption Center!');
      setNotes('');
      await loadDriverData();
      setTimeout(() => setReportSuccess(null), 5000);
    } catch (e: any) {
      setReportError(e?.message || 'Failed to submit incident report.');
    } finally {
      setIsSubmittingReport(false);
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

  const driver = assignmentData?.driver;
  const truck = assignmentData?.truck;
  const shipment = assignmentData?.shipment;

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-12">
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={loadDriverData}
            className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {/* Partner App Header */}
      <div className="p-4 rounded-2xl bg-white border border-borderwarm shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-lg font-bold text-ink">Driver Companion</h1>
              <span
                className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                  error
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {error ? 'Offline' : 'Live Sync'}
              </span>
            </div>
            <p className="text-[11px] text-ink-soft">In-cab manifest & manager dispatch receiver</p>
          </div>
        </div>

        <select
          value={driverId}
          onChange={(e) => onDriverChange(e.target.value)}
          className="bg-[#FAF8F4] border border-borderwarm rounded-xl text-xs font-bold text-ink px-3 py-2 focus:outline-none focus:border-[#EA580C]"
        >
          {driversList.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.assigned_truck_id || 'Standby'})
            </option>
          ))}
        </select>
      </div>

      {isLoading && !driver && (
        <div className="p-8 rounded-2xl bg-white border border-borderwarm text-center text-xs text-ink-muted shadow-card">
          Loading driver manifest...
        </div>
      )}

      {/* Driver Badge Card */}
      {driver && (
        <div className="p-5 rounded-2xl bg-[#102320] text-white shadow-pop flex items-center justify-between text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-[#8DA8A1] font-bold">
              On-Duty Partner
            </div>
            <h2 className="font-display font-bold text-lg text-white mt-0.5">{driver.name}</h2>
            <p className="text-[#C6D6D0] text-[11px] flex items-center gap-2 mt-0.5">
              <span>{driver.phone}</span>
              <span>·</span>
              <span className="text-[#FCD34D] font-bold">★ {driver.rating}</span>
            </p>
          </div>
          <div className="text-right">
            <div className="px-3 py-1 rounded-xl bg-[#EA580C] font-mono font-bold text-white text-sm inline-block">
              {truck?.id || 'NONE'}
            </div>
            <div className="text-[10.5px] text-[#9BB4AD] mt-1">{truck?.model || 'Standby'}</div>
          </div>
        </div>
      )}

      {/* Live Phone GPS Sharing */}
      {truck && (
        <div className="p-4 rounded-2xl bg-white border border-borderwarm shadow-card space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-display font-bold text-ink text-sm flex items-center gap-1.5">
                <Radio
                  className={`w-4 h-4 ${
                    isSharingGps ? 'text-[#1D4ED8] animate-pulse' : 'text-ink-muted'
                  }`}
                />
                Share Live Phone GPS
              </div>
              <p className="text-[11px] text-ink-soft mt-0.5">
                Streams your device location directly onto the Command Center 3D map.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleGpsSharing}
              className={`px-4 py-2 rounded-xl font-bold text-xs shrink-0 transition ${
                isSharingGps
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
              }`}
            >
              {isSharingGps ? 'Stop Sharing' : 'Start GPS'}
            </button>
          </div>
          {gpsStatus && (
            <div className="px-3 py-2 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-mono text-[11px] font-semibold flex items-center justify-between">
              <span>{gpsStatus}</span>
              <span>{gpsPings} pings</span>
            </div>
          )}
          {gpsError && (
            <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-800 text-[11px]">
              {gpsError}
            </div>
          )}
        </div>
      )}

      {/* Approved Manager Instructions */}
      {driver?.active_instructions && (
        <div className="p-5 rounded-2xl bg-[#FFF7ED] border-2 border-[#F97316] shadow-card space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EA580C] text-white uppercase tracking-wider inline-flex items-center gap-1">
              <Navigation className="w-3 h-3" />
              Dispatch Directive
            </span>
            <span className="text-[10.5px] text-[#C2410C] font-semibold">Auto-updated</span>
          </div>
          <div className="text-xs font-bold text-[#7C2D12] leading-relaxed bg-white p-3.5 rounded-xl border border-[#FED7AA]">
            {driver.active_instructions}
          </div>
        </div>
      )}

      {/* Active Delivery Manifest */}
      {shipment ? (
        <div className="p-5 rounded-2xl bg-white border border-borderwarm shadow-card space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-borderwarm pb-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#EA580C]" />
              <span className="font-display font-bold text-ink text-sm">Current Trip</span>
            </div>
            <span className="font-mono text-[#1D4ED8] font-bold">{shipment.tracking_number}</span>
          </div>

          <div className="space-y-1">
            <div className="font-display font-bold text-ink text-base">
              {shipment.customer_name}
            </div>
            <p className="text-[11.5px] text-ink-soft">{shipment.cargo_type}</p>
            <div className="text-[11.5px] text-ink font-semibold">
              {shipment.cargo_weight_kg.toLocaleString()} kg · Status:{' '}
              <span className="text-[#1D4ED8]">{shipment.status}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-borderwarm space-y-2">
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#059669] shrink-0" />
              <div>
                <span className="text-[10px] text-ink-muted block uppercase font-bold">Pickup</span>
                <span className="font-bold text-ink">{shipment.origin}</span>
              </div>
            </div>
            <div className="w-0.5 h-3.5 bg-[#D4CCBC] ml-[7px]" />
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#DC2626] shrink-0" />
              <div>
                <span className="text-[10px] text-ink-muted block uppercase font-bold">Drop-off</span>
                <span className="font-bold text-ink">{shipment.destination}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <span className="text-[10px] text-ink-muted block font-bold uppercase">Current ETA</span>
              <span
                className={`font-mono text-lg font-bold mt-0.5 block tabular-nums ${
                  shipment.is_at_risk ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatTime(shipment.current_eta)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
              <span className="text-[10px] text-amber-800 block font-bold uppercase">Deadline</span>
              <span className="font-mono text-lg font-bold text-amber-700 mt-0.5 block tabular-nums">
                {formatTime(shipment.delivery_deadline)}
              </span>
            </div>
          </div>
        </div>
      ) : (
        driver && (
          <div className="p-8 rounded-2xl bg-white border border-borderwarm text-center text-xs text-ink-soft shadow-card space-y-2">
            <Truck className="w-8 h-8 text-ink-muted mx-auto" />
            <p className="font-display font-bold text-ink text-sm">No Active Load</p>
            <p>You are currently on standby at your staging yard.</p>
          </div>
        )
      )}

      {/* Incident Report Form */}
      <div className="p-5 rounded-2xl bg-white border border-borderwarm shadow-card space-y-4 text-xs">
        <div className="flex items-center justify-between pb-2 border-b border-borderwarm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#EA580C]" />
            <h3 className="font-display font-bold text-ink text-sm">Report Road Issue</h3>
          </div>
          <span className="text-[10.5px] text-ink-muted font-medium">Alerts Dispatcher</span>
        </div>

        {reportSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
            <span>{reportSuccess}</span>
          </div>
        )}
        {reportError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{reportError}</span>
          </div>
        )}

        <form onSubmit={handleSubmitReport} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-ink font-bold mb-1">Issue Type</label>
              <select
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
                className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink font-semibold focus:outline-none focus:border-[#EA580C]"
              >
                <option value="Traffic delay">Traffic delay</option>
                <option value="Vehicle breakdown">Vehicle breakdown</option>
                <option value="Road closure">Road closure</option>
                <option value="Unexpected stop">Unexpected stop</option>
                <option value="Other operational issue">Other operational issue</option>
              </select>
            </div>
            <div>
              <label className="block text-ink font-bold mb-1">Est. Delay (Mins)</label>
              <input
                type="number"
                min="15"
                max="1440"
                step="15"
                required
                value={estimatedDelay}
                onChange={(e) => setEstimatedDelay(Number(e.target.value))}
                className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink font-mono font-bold focus:outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div>
            <label className="block text-ink font-bold mb-1">Current Location</label>
            <input
              type="text"
              required
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink focus:outline-none focus:border-[#EA580C]"
              placeholder="e.g. Ranipet Toll, NH-48"
            />
          </div>

          <div>
            <label className="block text-ink font-bold mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-[#FAF8F4] border border-borderwarm rounded-xl p-2.5 text-ink focus:outline-none focus:border-[#EA580C]"
              placeholder="Describe the blockage, breakdown, or delay..."
            />
          </div>

          <button
            type="submit"
            disabled={isSubmittingReport || !truck}
            className="w-full py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-xs shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isSubmittingReport ? 'Sending...' : 'Send Report to Dispatch'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
