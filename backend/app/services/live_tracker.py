import asyncio
import json
import math
import os
from datetime import datetime
from typing import Dict, Any, List, Optional, Set
from fastapi import WebSocket
from sqlalchemy.orm import Session
from ..database import SessionLocal
from ..models import Truck, Disruption

DATA_FILE = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "route_geometries.json")

# Approximate initial progress along each route matching seeded truck coordinates
INITIAL_PROGRESS = {
    "TN-07": 0.14,  # Sriperumbudur (near Chennai on NH-48)
    "TN-09": 0.56,  # Salem bypass (NH-544)
    "AP-03": 0.42,  # Anantapur corridor (NH-44)
    "TN-11": 0.62,  # Tiruchirappalli (NH-38)
    "KA-05": 0.88,  # Hosur toll (approaching Bengaluru)
}


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _bearing_deg(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lng2 - lng1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    brng = math.degrees(math.atan2(y, x))
    return (brng + 360.0) % 360.0


def _build_cumulative_km(points: List[List[float]]) -> List[float]:
    cum = [0.0]
    for i in range(1, len(points)):
        cum.append(cum[-1] + _haversine_km(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]))
    return cum


def _interpolate_along_route(points: List[List[float]], cum_km: List[float], progress: float):
    """Returns (lat, lng, heading_deg, segment_index, dist_remaining_km)."""
    if not points:
        return 12.97, 77.59, 0.0, 0, 0.0
    if len(points) == 1:
        return points[0][0], points[0][1], 0.0, 0, 0.0

    clamped = max(0.0, min(1.0, progress))
    total = cum_km[-1] if cum_km[-1] > 0 else 1.0
    target_km = clamped * total

    idx = 0
    for i in range(1, len(cum_km)):
        if cum_km[i] >= target_km:
            idx = i - 1
            break
    else:
        idx = len(points) - 2

    seg_start = cum_km[idx]
    seg_end = cum_km[idx + 1]
    seg_len = seg_end - seg_start
    t = (target_km - seg_start) / seg_len if seg_len > 1e-6 else 0.0

    p1 = points[idx]
    p2 = points[idx + 1]
    lat = p1[0] + (p2[0] - p1[0]) * t
    lng = p1[1] + (p2[1] - p1[1]) * t
    heading = _bearing_deg(p1[0], p1[1], p2[0], p2[1])
    dist_rem = max(0.0, total - target_km)
    return round(lat, 5), round(lng, 5), round(heading, 1), idx, round(dist_rem, 1)


def _nearest_progress_on_route(points: List[List[float]], cum_km: List[float], lat: float, lng: float) -> float:
    if not points or cum_km[-1] <= 0:
        return 0.0
    best_i = 0
    best_d = float("inf")
    for i, pt in enumerate(points):
        d = (pt[0] - lat) ** 2 + (pt[1] - lng) ** 2
        if d < best_d:
            best_d = d
            best_i = i
    return cum_km[best_i] / cum_km[-1]


class LiveFleetTracker:
    def __init__(self):
        self.geometries: Dict[str, Dict[str, Any]] = {}
        self.cum_km: Dict[str, List[float]] = {}
        self.truck_states: Dict[str, Dict[str, Any]] = {}
        self.clients: Set[WebSocket] = set()
        self.is_running: bool = True
        self.speed_multiplier: float = 2.0  # 1x / 2x / 5x demo speed
        self.tick_interval_sec: float = 1.5
        self._load_geometries()

    def _load_geometries(self):
        if os.path.exists(DATA_FILE):
            try:
                with open(DATA_FILE, "r") as f:
                    raw = json.load(f)
                self.geometries = raw
                for rid, info in raw.items():
                    self.cum_km[rid] = _build_cumulative_km(info.get("points", []))
            except Exception as e:
                print(f"[LiveTracker] Failed to load route geometries: {e}")

    def get_route_geometry(self, route_id: Optional[str]) -> Optional[Dict[str, Any]]:
        if not route_id:
            return None
        return self.geometries.get(route_id)

    def get_all_geometries(self) -> Dict[str, Dict[str, Any]]:
        return self.geometries

    def _resolve_route_id(self, truck: Truck) -> Optional[str]:
        if truck.route_name and "Alternative" in truck.route_name and truck.active_route_id == "RT-CHN-BLR":
            return "RT-CHN-BLR-ALT"
        if truck.active_route_id and truck.active_route_id in self.geometries:
            return truck.active_route_id
        # Fallback match by origin/destination
        orig = (truck.origin_name or "").lower()
        dest = (truck.destination_name or "").lower()
        if "chennai" in orig and "bengaluru" in dest:
            return "RT-CHN-BLR-ALT" if (truck.route_name and "Alternative" in truck.route_name) else "RT-CHN-BLR"
        if "chennai" in orig and "coimbatore" in dest:
            return "RT-CHN-CBE"
        if "bengaluru" in orig and "hyderabad" in dest:
            return "RT-BLR-HYD"
        if "chennai" in orig and "madurai" in dest:
            return "RT-CHN-MDU"
        if "coimbatore" in orig and "bengaluru" in dest:
            return "RT-CBE-BLR"
        return None

    def sync_from_db(self, db: Session, reset_positions: bool = False):
        trucks = db.query(Truck).all()
        active_disruptions = {
            d.truck_id: d
            for d in db.query(Disruption).filter(Disruption.status == "Active").all()
        }

        if reset_positions:
            self.truck_states.clear()

        for t in trucks:
            route_id = self._resolve_route_id(t)
            is_delayed = t.status in ["Delayed", "Disrupted"] or (t.id in active_disruptions)
            is_available = t.status in ["Available", "Idle"] and not t.assigned_shipment_id

            existing = self.truck_states.get(t.id)
            if existing and not reset_positions:
                # If manager switched TN-07 to alternative bypass route, swap geometry & resume!
                if route_id and existing.get("route_id") != route_id:
                    pts = self.geometries[route_id]["points"]
                    ck = self.cum_km[route_id]
                    prog = _nearest_progress_on_route(pts, ck, existing["lat"], existing["lng"])
                    existing["route_id"] = route_id
                    existing["progress"] = prog
                    existing["is_alternative"] = route_id.endswith("-ALT")
                existing["status"] = t.status
                existing["is_delayed"] = is_delayed
                existing["is_available"] = is_available
                existing["route_name"] = t.route_name
                continue

            # Initialize state for truck
            if route_id and route_id in self.geometries and not is_available:
                pts = self.geometries[route_id]["points"]
                ck = self.cum_km[route_id]
                prog = INITIAL_PROGRESS.get(t.id, _nearest_progress_on_route(pts, ck, t.current_lat, t.current_lng))
                lat, lng, heading, seg_idx, dist_rem = _interpolate_along_route(pts, ck, prog)
                speed = 0.0 if is_delayed else 62.0
                self.truck_states[t.id] = {
                    "truck_id": t.id,
                    "route_id": route_id,
                    "route_name": t.route_name,
                    "is_alternative": route_id.endswith("-ALT"),
                    "lat": lat,
                    "lng": lng,
                    "heading": heading,
                    "speed_kmph": speed,
                    "progress": prog,
                    "segment_index": seg_idx,
                    "distance_remaining_km": dist_rem,
                    "total_distance_km": round(ck[-1], 1),
                    "status": t.status,
                    "is_delayed": is_delayed,
                    "is_available": is_available,
                    "source": "Simulated GPS",
                    "last_gps_at": None,
                    "updated_at": datetime.utcnow().isoformat(),
                }
            else:
                self.truck_states[t.id] = {
                    "truck_id": t.id,
                    "route_id": route_id,
                    "route_name": t.route_name,
                    "is_alternative": False,
                    "lat": t.current_lat,
                    "lng": t.current_lng,
                    "heading": 0.0,
                    "speed_kmph": 0.0,
                    "progress": 0.0,
                    "segment_index": 0,
                    "distance_remaining_km": 0.0,
                    "total_distance_km": 0.0,
                    "status": t.status,
                    "is_delayed": is_delayed,
                    "is_available": is_available,
                    "source": "Yard Telemetry",
                    "last_gps_at": None,
                    "updated_at": datetime.utcnow().isoformat(),
                }

    def set_truck_standstill(self, truck_id: str, lat: float, lng: float):
        st = self.truck_states.get(truck_id)
        if not st:
            return
        st["lat"] = lat
        st["lng"] = lng
        st["speed_kmph"] = 0.0
        st["is_delayed"] = True
        st["status"] = "Delayed"
        rid = st.get("route_id")
        if rid and rid in self.geometries:
            pts = self.geometries[rid]["points"]
            ck = self.cum_km[rid]
            prog = _nearest_progress_on_route(pts, ck, lat, lng)
            _, _, heading, seg_idx, dist_rem = _interpolate_along_route(pts, ck, prog)
            st["progress"] = prog
            st["heading"] = heading
            st["segment_index"] = seg_idx
            st["distance_remaining_km"] = dist_rem
        st["updated_at"] = datetime.utcnow().isoformat()

    def update_real_gps(
        self,
        truck_id: str,
        lat: float,
        lng: float,
        speed_kmph: Optional[float] = None,
        heading: Optional[float] = None,
    ) -> Dict[str, Any]:
        st = self.truck_states.get(truck_id)
        now_iso = datetime.utcnow().isoformat()
        if st:
            computed_heading = heading
            if computed_heading is None:
                if abs(lat - st["lat"]) > 1e-5 or abs(lng - st["lng"]) > 1e-5:
                    computed_heading = _bearing_deg(st["lat"], st["lng"], lat, lng)
                else:
                    computed_heading = st.get("heading", 0.0)
            st["lat"] = round(lat, 6)
            st["lng"] = round(lng, 6)
            st["heading"] = round(float(computed_heading), 1)
            if speed_kmph is not None:
                st["speed_kmph"] = round(max(0.0, float(speed_kmph)), 1)
            st["source"] = "Live Phone GPS"
            st["last_gps_at"] = now_iso
            st["updated_at"] = now_iso
            rid = st.get("route_id")
            if rid and rid in self.geometries:
                pts = self.geometries[rid]["points"]
                ck = self.cum_km[rid]
                prog = _nearest_progress_on_route(pts, ck, lat, lng)
                st["progress"] = prog
                st["distance_remaining_km"] = round(ck[-1] * (1.0 - prog), 1)
                st["segment_index"] = min(len(pts) - 2, max(0, int(prog * (len(pts) - 1))))
        else:
            st = {
                "truck_id": truck_id,
                "route_id": None,
                "route_name": "Live GPS",
                "is_alternative": False,
                "lat": round(lat, 6),
                "lng": round(lng, 6),
                "heading": round(float(heading or 0.0), 1),
                "speed_kmph": round(max(0.0, float(speed_kmph or 0.0)), 1),
                "progress": 0.0,
                "segment_index": 0,
                "distance_remaining_km": 0.0,
                "total_distance_km": 0.0,
                "status": "On Time",
                "is_delayed": False,
                "is_available": False,
                "source": "Live Phone GPS",
                "last_gps_at": now_iso,
                "updated_at": now_iso,
            }
            self.truck_states[truck_id] = st
        return st

    def step(self):
        """Advances simulated active trucks smoothly along their real road-snapped polylines."""
        if not self.is_running:
            return

        db = SessionLocal()
        try:
            self.sync_from_db(db, reset_positions=False)
            now = datetime.utcnow()

            for tid, st in self.truck_states.items():
                # Skip trucks currently receiving real phone GPS within the last 30s
                if st.get("source") == "Live Phone GPS" and st.get("last_gps_at"):
                    try:
                        age = (now - datetime.fromisoformat(st["last_gps_at"])).total_seconds()
                        if age < 30:
                            continue
                    except Exception:
                        pass

                rid = st.get("route_id")
                if not rid or rid not in self.geometries or st.get("is_available"):
                    continue

                if st.get("is_delayed"):
                    # Delayed / disrupted trucks sit in gridlock (0 km/h)
                    st["speed_kmph"] = 0.0
                    st["updated_at"] = now.isoformat()
                    continue

                pts = self.geometries[rid]["points"]
                ck = self.cum_km[rid]
                total_km = ck[-1] if ck[-1] > 0 else 1.0

                # Smooth demo speed: ~60 km/h realistic highway * speed_multiplier * visual scale
                base_speed = 58.0 + (hash(tid) % 11)
                km_per_tick = (base_speed / 3600.0) * self.tick_interval_sec * 18.0 * self.speed_multiplier
                new_prog = st["progress"] + (km_per_tick / total_km)

                # Loop back gracefully when reaching destination during extended hackathon demos
                if new_prog >= 0.995:
                    new_prog = 0.02

                lat, lng, heading, seg_idx, dist_rem = _interpolate_along_route(pts, ck, new_prog)
                st["progress"] = round(new_prog, 5)
                st["lat"] = lat
                st["lng"] = lng
                st["heading"] = heading
                st["speed_kmph"] = round(base_speed, 1)
                st["segment_index"] = seg_idx
                st["distance_remaining_km"] = dist_rem
                st["source"] = "Simulated GPS"
                st["updated_at"] = now.isoformat()

                # Persist latest coordinates into Truck table so REST APIs stay consistent
                truck = db.query(Truck).filter(Truck.id == tid).first()
                if truck:
                    truck.current_lat = lat
                    truck.current_lng = lng
            db.commit()
        except Exception as e:
            db.rollback()
            print(f"[LiveTracker] tick error: {e}")
        finally:
            db.close()

    def get_snapshot(self) -> Dict[str, Any]:
        return {
            "type": "fleet_positions",
            "is_running": self.is_running,
            "speed_multiplier": self.speed_multiplier,
            "timestamp": datetime.utcnow().isoformat(),
            "trucks": [
                {
                    **st,
                    "progress_pct": round(st.get("progress", 0.0) * 100.0, 1),
                    "eta_mins_remaining": int(round((st.get("distance_remaining_km", 0.0) / max(st.get("speed_kmph", 55.0), 30.0)) * 60))
                    if not st.get("is_available") and not st.get("is_delayed")
                    else None,
                }
                for st in self.truck_states.values()
            ],
        }

    async def broadcast(self, payload: Dict[str, Any]):
        dead = []
        for ws in list(self.clients):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)


live_tracker = LiveFleetTracker()


async def live_tracker_loop():
    """Background asyncio task ticking truck coordinates & broadcasting to WebSocket clients."""
    while True:
        try:
            if live_tracker.is_running:
                live_tracker.step()
            if live_tracker.clients:
                await live_tracker.broadcast(live_tracker.get_snapshot())
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[LiveTracker] loop error: {e}")
        await asyncio.sleep(live_tracker.tick_interval_sec)
