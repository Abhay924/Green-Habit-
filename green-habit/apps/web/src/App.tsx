import React, { useEffect, useState } from 'react';
import { Leaf, Coins, ShieldCheck, MapPin, MessageSquare, Trophy, LogOut, Wind, Award, Globe } from 'lucide-react';
import { AuthProvider, useAuth } from './modules/auth/AuthContext';
import { apiFetch } from './shared/services/api';
import { CivicMap } from './modules/civic/CivicMap';
import { Lang, translations } from './shared/i18n/translations';

type Tab = 'dashboard' | 'habits' | 'rewards' | 'civic' | 'dharti' | 'certificates';

function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('Kanpur');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password, city);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.18),_#060d0b_65%)]">
      <div className="glass rounded-2xl p-8 w-full max-w-md shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400">
            <Leaf className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Green Habit India</h1>
            <p className="text-xs text-slate-400">One Nation. One Green Ecosystem.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <input className="w-full rounded-xl bg-black/40 border border-emerald-500/20 px-4 py-2.5 text-sm" placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <input className="w-full rounded-xl bg-black/40 border border-emerald-500/20 px-4 py-2.5 text-sm" placeholder="City (e.g. Kanpur)" value={city} onChange={(e) => setCity(e.target.value)} required />
            </>
          )}
          <input type="email" className="w-full rounded-xl bg-black/40 border border-emerald-500/20 px-4 py-2.5 text-sm" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" className="w-full rounded-xl bg-black/40 border border-emerald-500/20 px-4 py-2.5 text-sm" placeholder="Password (min 8 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button type="submit" className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold py-2.5 text-sm transition">
            {mode === 'login' ? 'Sign In' : 'Create Citizen Account'}
          </button>
        </form>

        <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-4 w-full text-center text-xs text-emerald-400 hover:underline">
          {mode === 'login' ? 'New to Green Habit? Register now' : 'Already have an account? Sign in'}
        </button>
      </div>
    </div>
  );
}

function EcosystemApp() {
  const { user, logout, refreshUser } = useAuth();
  const [lang, setLang] = useState<Lang>('en');
  const t = translations[lang];
  const [tab, setTab] = useState<Tab>('dashboard');
  const [envData, setEnvData] = useState<any>(null);
  const [rewards, setRewards] = useState<any[]>([]);
  const [categoryCode, setCategoryCode] = useState('TREE_PLANTATION');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatReply, setChatReply] = useState('');
  const [cert, setCert] = useState<any>(null);

  useEffect(() => {
    apiFetch('/environment/overview?city=Kanpur').then((r) => setEnvData(r.data)).catch(() => {});
    apiFetch<{ rewards: any[] }>('/rewards').then((r) => setRewards(r.data?.rewards || [])).catch(() => {});
  }, []);

  if (!user) return <AuthScreen />;

  const submitHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('Verifying habit...');
    try {
      const res = await apiFetch<any>('/habits', {
        method: 'POST',
        body: JSON.stringify({ categoryCode, quantity: Number(quantity), notes }),
      });
      setStatusMsg(`Decision: ${res.data?.verification?.decision} | +${res.data?.ecoCoinsAwarded || 0} EcoCoins`);
      setNotes('');
      refreshUser();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Submission failed');
    }
  };

  const redeem = async (rewardId: string) => {
    try {
      const res = await apiFetch<any>(`/rewards/${rewardId}/redeem`, { method: 'POST' });
      setStatusMsg(`Redeemed! Voucher: ${res.data?.redemption?.voucher_code}`);
      refreshUser();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Redemption failed');
    }
  };

  const askDhartiMitra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setChatReply('Dharti Mitra is thinking...');
    try {
      const res = await apiFetch<{ reply: string }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: chatInput, city: user.city }),
      });
      setChatReply(res.data?.reply || '');
      setChatInput('');
    } catch (err) {
      setChatReply(err instanceof Error ? err.message : 'AI unavailable');
    }
  };

  const issueCertificate = async () => {
    try {
      const res = await apiFetch<{ certificate: any }>('/esg/certificates/issue', { method: 'POST' });
      setCert(res.data?.certificate);
      setStatusMsg('Official Verified Green Citizen Certificate Issued!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Certificate generation failed');
    }
  };

  return (
    <div className="min-h-screen bg-[#060d0b] text-slate-100">
      <header className="glass sticky top-0 z-20 px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Leaf className="w-6 h-6 text-emerald-400" />
          <span className="font-bold tracking-tight">{t.brand}</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {t.pilotBadge}
          </span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <button
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 text-xs text-emerald-300 hover:bg-white/10"
          >
            <Globe className="w-3.5 h-3.5" /> {lang === 'en' ? 'हिंदी' : 'EN'}
          </button>
          <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
            <Coins className="w-4 h-4" /> {user.ecoCoins}
          </span>
          <span className="text-slate-400 hidden sm:inline">{user.name}</span>
          <button onClick={logout} className="text-slate-400 hover:text-rose-400" title="Logout">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <nav className="flex flex-wrap gap-2">
          {([
            ['dashboard', t.overview, Trophy],
            ['habits', t.habits, ShieldCheck],
            ['rewards', t.rewards, Coins],
            ['civic', t.civic, MapPin],
            ['dharti', t.dharti, MessageSquare],
            ['certificates', t.certificates, Award],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
                tab === id ? 'bg-emerald-500 text-black' : 'glass text-slate-300 hover:border-emerald-400/40'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </nav>

        {statusMsg && <div className="glass rounded-xl px-4 py-3 text-sm text-emerald-300 border-emerald-400/40">{statusMsg}</div>}

        {tab === 'dashboard' && (
          <div className="grid md:grid-cols-3 gap-5">
            <div className="glass rounded-2xl p-5">
              <p className="text-xs text-slate-400">{t.balance}</p>
              <p className="text-3xl font-bold text-amber-300 mt-1">{user.ecoCoins}</p>
            </div>
            <div className="glass rounded-2xl p-5">
              <p className="text-xs text-slate-400">{t.jurisdiction}</p>
              <p className="text-2xl font-bold text-emerald-400 mt-1">{user.city}, UP</p>
            </div>
            <div className="glass rounded-2xl p-5">
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-emerald-400" /> {t.liveEnv}
              </p>
              <p className="text-lg font-semibold mt-1">
                {envData?.weather ? `${envData.weather.temperature_2m}°C` : 'Connecting...'} · PM2.5: {envData?.airQuality?.pm2_5 ?? '--'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Source: {envData?.provenance?.source || 'Open-Meteo'}</p>
            </div>
          </div>
        )}

        {tab === 'habits' && (
          <form onSubmit={submitHabit} className="glass rounded-2xl p-6 max-w-xl space-y-4">
            <h2 className="text-lg font-semibold">{t.habits}</h2>
            <select value={categoryCode} onChange={(e) => setCategoryCode(e.target.value)} className="w-full rounded-xl bg-black/50 border border-emerald-500/20 px-4 py-2.5 text-sm">
              <option value="TREE_PLANTATION">Tree Plantation & Care</option>
              <option value="WASTE_SEGREGATION">Waste Segregation (kg)</option>
              <option value="PUBLIC_TRANSIT">Low-Carbon Commute (km)</option>
              <option value="WATER_CONSERVATION">Water Conservation</option>
              <option value="ENERGY_SAVING">Energy Saving (kWh)</option>
            </select>
            <input type="number" min="1" max="500" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="w-full rounded-xl bg-black/50 border border-emerald-500/20 px-4 py-2.5 text-sm" placeholder="Quantity" />
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl bg-black/50 border border-emerald-500/20 px-4 py-2.5 text-sm" placeholder="Activity details & location (e.g. Planted Neem sapling in Mandhana)" rows={3} />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-semibold text-sm">{t.submitHabit}</button>
          </form>
        )}

        {tab === 'rewards' && (
          <div className="grid md:grid-cols-2 gap-4">
            {rewards.map((r) => (
              <div key={r.id} className="glass rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <h3 className="font-semibold text-emerald-300">{r.name}</h3>
                  <p className="text-xs text-slate-400 mt-1">{r.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-sm font-bold text-amber-300">{r.coin_price} EcoCoins</span>
                  <button onClick={() => redeem(r.id)} className="px-4 py-1.5 rounded-lg bg-emerald-500 text-black text-xs font-semibold">Redeem</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'civic' && <CivicMap />}

        {tab === 'dharti' && (
          <div className="glass rounded-2xl p-6 max-w-2xl space-y-4">
            <h2 className="text-lg font-semibold">Dharti Mitra – AI Sustainability Guide</h2>
            <form onSubmit={askDhartiMitra} className="flex gap-2">
              <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask how to reduce household carbon footprint in Kanpur..." className="flex-1 rounded-xl bg-black/50 border border-emerald-500/20 px-4 py-2.5 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-semibold text-sm">Ask</button>
            </form>
            {chatReply && <div className="rounded-xl bg-black/40 p-4 text-sm text-slate-200 whitespace-pre-wrap">{chatReply}</div>}
          </div>
        )}

        {tab === 'certificates' && (
          <div className="glass rounded-2xl p-6 max-w-xl space-y-4">
            <h2 className="text-lg font-semibold">Verified Impact Certificates</h2>
            <p className="text-sm text-slate-400">Generate a publicly verifiable certificate backed by your audited CO₂ savings.</p>
            <button onClick={issueCertificate} className="px-5 py-2.5 rounded-xl bg-emerald-500 text-black font-semibold text-sm">
              Issue My Impact Certificate
            </button>
            {cert && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/30 p-5 space-y-1">
                <p className="text-xs text-emerald-400 uppercase tracking-wider">Verified National Impact</p>
                <p className="text-lg font-bold">{cert.title}</p>
                <p className="text-sm text-slate-300">Certificate Code: <code>{cert.certificate_number}</code></p>
                <p className="text-sm text-amber-300">Verified CO₂ Impact: {cert.total_co2_kg} kg CO₂e</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <EcosystemApp />
    </AuthProvider>
  );
}
