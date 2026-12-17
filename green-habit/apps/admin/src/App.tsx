import React, { useEffect, useState } from 'react';
import { Shield, CheckCircle, XCircle, Building2, Cpu, FileSpreadsheet, Activity } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('gh_admin_token') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [overview, setOverview] = useState<any>(null);
  const [reviewQueue, setReviewQueue] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const authHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  const loadCommandCenter = async () => {
    if (!token) return;
    try {
      const [ov, rq, dev] = await Promise.all([
        fetch(`${API_URL}/organizations/government/overview`, { headers: authHeaders }).then((r) => r.json()),
        fetch(`${API_URL}/habits/review-queue`, { headers: authHeaders }).then((r) => r.json()),
        fetch(`${API_URL}/iot/devices`, { headers: authHeaders }).then((r) => r.json()),
      ]);
      if (ov.success) setOverview(ov.data);
      if (rq.success) setReviewQueue(rq.data.queue || []);
      if (dev.success) setDevices(dev.data.devices || []);
    } catch {
      setMsg('Failed to connect to National API');
    }
  };

  useEffect(() => {
    loadCommandCenter();
  }, [token]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (json.success && json.data?.accessToken) {
      localStorage.setItem('gh_admin_token', json.data.accessToken);
      setToken(json.data.accessToken);
    } else {
      setMsg(json.error?.message || 'Admin login failed');
    }
  };

  const reviewHabit = async (id: string, decision: 'approved' | 'rejected') => {
    await fetch(`${API_URL}/habits/${id}/review`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ decision, reason: `Reviewed via Command Center (${decision})` }),
    });
    setMsg(`Habit ${id.slice(0, 8)} marked as ${decision}`);
    loadCommandCenter();
  };

  const downloadEsgCsv = async () => {
    const res = await fetch(`${API_URL}/esg/reports/csv`, { headers: authHeaders });
    if (!res.ok) return setMsg('ESG export requires org_admin or national_admin role');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'green-habit-esg-report.csv';
    a.click();
  };

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <form onSubmit={login} className="bg-slate-900 border border-slate-800 rounded-2xl p-8 w-full max-w-md space-y-4">
          <div className="flex items-center gap-2 text-emerald-400">
            <Shield className="w-6 h-6" />
            <h1 className="text-lg font-bold">Green Habit Command Center</h1>
          </div>
          <p className="text-xs text-slate-400">Government, Municipal Officer, Verifier & Organization Admin Portal</p>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Official Email" className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm" required />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm" required />
          {msg && <p className="text-xs text-rose-400">{msg}</p>}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-black font-semibold text-sm">Authenticate</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <Building2 className="w-7 h-7 text-emerald-400" />
          <div>
            <h1 className="text-xl font-bold">National Sustainability Command Center</h1>
            <p className="text-xs text-slate-400">Kanpur Municipal Pilot · Multi-Tenant ESG & Verification Ops</p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={downloadEsgCsv} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <FileSpreadsheet className="w-4 h-4" /> Export ESG CSV
          </button>
          <button onClick={() => { localStorage.removeItem('gh_admin_token'); setToken(''); }} className="px-4 py-2 rounded-xl bg-slate-800 text-xs">Logout</button>
        </div>
      </header>

      {msg && <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">{msg}</div>}

      <div className="grid sm:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Active Citizens</p>
          <p className="text-2xl font-bold mt-1">{overview?.citizens ?? '--'}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Verified Habits</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{overview?.verifiedHabits ?? '--'}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-400">Audited CO₂ Saved</p>
          <p className="text-2xl font-bold text-amber-300 mt-1">{overview?.totalCo2SavedKg ?? 0} kg</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-400">IoT Devices Registered</p>
          <p className="text-2xl font-bold text-sky-400 mt-1">{devices.length}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-emerald-400" /> Human Habit Review Queue ({reviewQueue.length})</h2>
          {reviewQueue.length === 0 ? (
            <p className="text-xs text-slate-500">No items pending manual review.</p>
          ) : (
            reviewQueue.map((item) => (
              <div key={item.id} className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{item.citizen_name} · {item.category_code} (x{item.quantity})</p>
                  <p className="text-xs text-slate-400">{item.notes || 'No notes'} — AI: {item.ai_reason}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => reviewHabit(item.id, 'approved')} className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"><CheckCircle className="w-4 h-4" /></button>
                  <button onClick={() => reviewHabit(item.id, 'rejected')} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-500/30"><XCircle className="w-4 h-4" /></button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="font-semibold flex items-center gap-2"><Cpu className="w-4 h-4 text-sky-400" /> Smart City IoT Fleet</h2>
          {devices.length === 0 ? (
            <p className="text-xs text-slate-500">No IoT devices registered yet. Use POST /api/v1/iot/devices/register.</p>
          ) : (
            devices.map((d) => (
              <div key={d.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex justify-between text-xs">
                <span><strong>{d.device_code}</strong> ({d.type}) — {d.ward_name || 'Kanpur'}</span>
                <span className="text-emerald-400">{d.status}</span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
