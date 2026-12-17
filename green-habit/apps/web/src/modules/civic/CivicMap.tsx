import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { apiFetch } from '../../shared/services/api';

interface CivicIssue {
  id: string;
  category: string;
  title: string;
  status: string;
  latitude: number;
  longitude: number;
}

export const CivicMap: React.FC = () => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const [issues, setIssues] = useState<CivicIssue[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('waste_dump');
  const [coords, setCoords] = useState({ lat: 26.4499, lon: 80.3319 });
  const [msg, setMsg] = useState('');

  const loadIssues = async () => {
    try {
      const res = await apiFetch<{ issues: CivicIssue[] }>('/civic/map?lat=26.4499&lon=80.3319&radius=20000');
      setIssues(res.data?.issues || []);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    loadIssues();
  }, []);

  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return;
    const map = L.map(mapRef.current).setView([26.4499, 80.3319], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors | Green Habit GIS',
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      setCoords({ lat: Number(e.latlng.lat.toFixed(5)), lon: Number(e.latlng.lng.toFixed(5)) });
    });

    leafletMap.current = map;
    return () => {
      map.remove();
      leafletMap.current = null;
    };
  }, []);

  useEffect(() => {
    const map = leafletMap.current;
    if (!map) return;
    issues.forEach((issue) => {
      L.circleMarker([issue.latitude, issue.longitude], {
        radius: 8,
        color: issue.status === 'resolved' ? '#10b981' : '#f59e0b',
        fillOpacity: 0.75,
      })
        .bindPopup(`<strong>${issue.title}</strong><br/>${issue.category} · ${issue.status}`)
        .addTo(map);
    });
  }, [issues]);

  const reportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('Submitting civic issue...');
    try {
      await apiFetch('/civic/issues', {
        method: 'POST',
        body: JSON.stringify({ category, title, latitude: coords.lat, longitude: coords.lon }),
      });
      setTitle('');
      setMsg('Civic issue reported to Kanpur Municipal queue!');
      loadIssues();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to report issue');
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 glass rounded-2xl p-4">
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-semibold text-emerald-300">Kanpur Pilot Live GIS Map</h2>
          <span className="text-xs text-slate-400">Click map to pick coordinates</span>
        </div>
        <div ref={mapRef} className="h-[400px] w-full rounded-xl overflow-hidden z-0" />
      </div>

      <form onSubmit={reportIssue} className="glass rounded-2xl p-5 space-y-3">
        <h3 className="font-semibold">Report Civic Issue</h3>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-xl bg-black/50 border border-emerald-500/20 px-3 py-2 text-sm"
        >
          <option value="waste_dump">Open Waste Dump</option>
          <option value="water_leak">Water Pipeline Leak</option>
          <option value="air_pollution">Air Pollution / Burning</option>
          <option value="illegal_felling">Illegal Tree Felling</option>
          <option value="drainage">Blocked Drainage</option>
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Short title (e.g. Garbage pile near Mandhana crossing)"
          className="w-full rounded-xl bg-black/50 border border-emerald-500/20 px-3 py-2 text-sm"
          required
        />
        <div className="text-xs text-slate-400">
          Selected GPS: <span className="text-emerald-300">{coords.lat}, {coords.lon}</span>
        </div>
        <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-semibold text-sm">
          Submit Geo-Tagged Report
        </button>
        {msg && <p className="text-xs text-emerald-300">{msg}</p>}
      </form>
    </div>
  );
};
