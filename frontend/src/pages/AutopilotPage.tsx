import { useEffect, useRef, useState } from "react";
import { autopilotApi, cvApi } from "../api";
import {
  Rocket, Radar, Target, Mail, FileCheck, Square, Loader2,
  Sparkles, ChevronRight, CircleDot, CheckCircle2, AlertTriangle, ClipboardList,
} from "lucide-react";

const SOURCES = [
  { id: "remoteok", label: "RemoteOK" },
  { id: "arbeitnow", label: "Arbeitnow" },
  { id: "themuse", label: "TheMuse" },
  { id: "linkedin", label: "LinkedIn" },
];

const LOG_ICON: Record<string, any> = {
  start: Rocket, score: Target, milestone: Sparkles, applied: Mail,
  prepared: ClipboardList, done: CheckCircle2, warn: AlertTriangle, error: AlertTriangle,
};

function scoreColor(s?: number) {
  if (s == null) return "text-slate-400 border-white/10 bg-white/5";
  if (s >= 85) return "text-emerald-300 border-emerald-500/30 bg-emerald-500/10";
  if (s >= 70) return "text-brand-300 border-brand-500/30 bg-brand-500/10";
  if (s >= 50) return "text-amber-300 border-amber-500/30 bg-amber-500/10";
  return "text-slate-400 border-white/10 bg-white/5";
}

export default function AutopilotPage() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [profileId, setProfileId] = useState("");
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [sources, setSources] = useState(["remoteok", "arbeitnow", "themuse"]);
  const [minScore, setMinScore] = useState(70);
  const [maxApps, setMaxApps] = useState(10);
  const [autoSend, setAutoSend] = useState(false);
  const [method, setMethod] = useState("email");

  const [run, setRun] = useState<any>(null);
  const [engaging, setEngaging] = useState(false);
  const pollRef = useRef<any>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    cvApi.listProfiles().then((r) => {
      setProfiles(r.data);
      if (r.data.length > 0) setProfileId(r.data[0].id);
    }).catch(() => {});
    return () => clearInterval(pollRef.current);
  }, []);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [run?.log?.length]);

  const poll = (id: string) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const r = await autopilotApi.get(id);
      setRun(r.data);
      if (["completed", "stopped", "error"].includes(r.data.status)) {
        clearInterval(pollRef.current);
      }
    }, 1500);
  };

  const engage = async () => {
    if (!query) return;
    if (profiles.length === 0) return alert("Upload your CV first.");
    setEngaging(true);
    try {
      const r = await autopilotApi.engage({
        query, location, sources, min_score: minScore,
        max_applications: maxApps, auto_send: autoSend, method, profile_id: profileId,
      });
      const id = r.data.run_id;
      const first = await autopilotApi.get(id);
      setRun(first.data);
      poll(id);
    } finally {
      setEngaging(false);
    }
  };

  const stop = async () => {
    if (run?.id) await autopilotApi.stop(run.id);
  };

  const toggleSource = (id: string) =>
    setSources((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const isRunning = run && run.status === "running";

  const counters = [
    { label: "Scanned", value: run?.jobs_scanned ?? 0, icon: Radar, color: "text-brand-300" },
    { label: "Matched", value: run?.jobs_matched ?? 0, icon: Target, color: "text-fuchsia-300" },
    { label: "Sent", value: run?.applications_sent ?? 0, icon: Mail, color: "text-emerald-300" },
    { label: "Prepared", value: run?.applications_prepared ?? 0, icon: FileCheck, color: "text-amber-300" },
  ];

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-brand-500/15 via-fuchsia-500/10 to-transparent p-8">
        <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-brand-gradient opacity-20 blur-3xl" />
        <div className="relative">
          <div className="inline-flex items-center gap-2 chip mb-3">
            <Sparkles size={13} className="text-brand-300" /> Autonomous engine
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            Engage <span className="gradient-text">Autopilot</span>
          </h1>
          <p className="text-slate-400 mt-2 max-w-xl">
            It searches every source, scores each role against your CV, writes a tailored CV +
            motivational letter, and applies to HR — while you watch.
          </p>
        </div>
      </div>

      {/* Config panel */}
      <div className="card space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="label">Target role</label>
            <input className="input" placeholder="e.g. Machine Learning Engineer"
              value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !isRunning && engage()} />
          </div>
          <div>
            <label className="label">Location</label>
            <input className="input" placeholder="Remote, Berlin…"
              value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>

        <div>
          <label className="label">Sources</label>
          <div className="flex gap-2 flex-wrap">
            {SOURCES.map(({ id, label }) => (
              <button key={id} onClick={() => toggleSource(id)}
                className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-all ${
                  sources.includes(id)
                    ? "bg-brand-gradient text-white shadow-glow"
                    : "bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white"
                }`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="label mb-0">Min match score</label>
              <span className="text-sm font-bold text-brand-300">{minScore}/100</span>
            </div>
            <input type="range" min={40} max={95} step={5} value={minScore}
              onChange={(e) => setMinScore(+e.target.value)}
              className="w-full accent-brand-500" />
            <p className="text-[11px] text-slate-500 mt-1">Only apply to roles scoring at or above this.</p>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="label mb-0">Max applications</label>
              <span className="text-sm font-bold text-fuchsia-300">{maxApps}</span>
            </div>
            <input type="range" min={1} max={25} step={1} value={maxApps}
              onChange={(e) => setMaxApps(+e.target.value)}
              className="w-full accent-fuchsia-500" />
            <p className="text-[11px] text-slate-500 mt-1">Cap per run, best matches first.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {profiles.length > 0 && (
            <select className="input w-auto" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select className="input w-auto" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="email">Apply via email</option>
            <option value="portal">Apply via portal</option>
          </select>

          <button onClick={() => setAutoSend((v) => !v)}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-all ${
              autoSend
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-white/[0.04] border-white/10 text-slate-400"
            }`}>
            <span className={`w-9 h-5 rounded-full p-0.5 transition-colors ${autoSend ? "bg-emerald-500" : "bg-white/15"}`}>
              <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${autoSend ? "translate-x-4" : ""}`} />
            </span>
            Auto-send {autoSend ? "ON" : "OFF"}
          </button>

          <div className="ml-auto">
            {isRunning ? (
              <button onClick={stop} className="btn-secondary flex items-center gap-2">
                <Square size={14} /> Stop
              </button>
            ) : (
              <button onClick={engage} disabled={engaging || !query}
                className="btn-primary flex items-center gap-2 text-base px-6 py-2.5">
                {engaging ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />}
                Engage Autopilot
              </button>
            )}
          </div>
        </div>
        {!autoSend && (
          <p className="text-[11px] text-amber-300/80 flex items-center gap-1.5">
            <AlertTriangle size={12} /> Auto-send is off — applications are prepared and wait for your one-click approval in the Applications tab.
          </p>
        )}
      </div>

      {/* Mission control */}
      {run && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 animate-fade-up">
          <div className="lg:col-span-2 space-y-5">
            <div className="card">
              <div className="flex items-center gap-3">
                <span className="relative grid place-items-center w-3 h-3">
                  {isRunning && <span className="absolute inset-0 rounded-full bg-brand-500 animate-pulse-ring" />}
                  <span className={`w-3 h-3 rounded-full ${
                    isRunning ? "bg-brand-400" :
                    run.status === "completed" ? "bg-emerald-400" :
                    run.status === "error" ? "bg-red-400" : "bg-slate-400"}`} />
                </span>
                <div>
                  <p className="font-semibold capitalize">{run.status}</p>
                  <p className="text-xs text-slate-500">{run.stage || "—"}</p>
                </div>
              </div>
              {run.error && (
                <div className="mt-3 text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-2.5">
                  {run.error}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {counters.map(({ label, value, icon: Icon, color }) => (
                <div key={label} className="card !p-4">
                  <Icon size={16} className={color} />
                  <p className="stat-value mt-2">{value}</p>
                  <p className="text-xs text-slate-500">{label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Live feed */}
          <div className="lg:col-span-3 card !p-0 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <CircleDot size={14} className={isRunning ? "text-brand-400 animate-pulse" : "text-slate-500"} />
                <span className="font-semibold text-sm">Live activity</span>
              </div>
              <span className="text-xs text-slate-500">{run.log?.length || 0} events</span>
            </div>
            <div ref={feedRef} className="max-h-[420px] overflow-y-auto p-3 space-y-1">
              {(!run.log || run.log.length === 0) && (
                <p className="text-sm text-slate-500 p-4 text-center">Warming up…</p>
              )}
              {run.log?.map((e: any, i: number) => {
                const Icon = LOG_ICON[e.level] || ChevronRight;
                return (
                  <div key={i} className="flex items-start gap-3 px-3 py-2 rounded-xl hover:bg-white/[0.03] animate-fade-up">
                    <Icon size={15} className={`mt-0.5 shrink-0 ${
                      e.level === "applied" ? "text-emerald-300" :
                      e.level === "prepared" ? "text-amber-300" :
                      e.level === "error" || e.level === "warn" ? "text-red-300" :
                      "text-brand-300"}`} />
                    <p className="text-sm text-slate-300 flex-1 leading-snug">{e.message}</p>
                    {e.score != null && (
                      <span className={`badge border ${scoreColor(e.score)} shrink-0`}>{e.score}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
