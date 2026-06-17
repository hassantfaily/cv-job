import { useState, useEffect } from "react";
import { jobsApi, applicationsApi, cvApi, linkedinApi } from "../api";
import {
  Search, MapPin, ExternalLink, Send, Loader2, CheckCircle, Sparkles,
} from "lucide-react";

const SOURCES = [
  { id: "remoteok", label: "RemoteOK" },
  { id: "arbeitnow", label: "Arbeitnow" },
  { id: "themuse", label: "TheMuse" },
  { id: "linkedin", label: "LinkedIn" },
];

function ScoreRing({ score }: { score: number }) {
  const tone =
    score >= 85 ? "#34d399" : score >= 70 ? "#818cf8" : score >= 50 ? "#fbbf24" : "#64748b";
  const r = 18, c = 2 * Math.PI * r, off = c - (score / 100) * c;
  return (
    <div className="relative grid place-items-center w-12 h-12 shrink-0">
      <svg width="48" height="48" className="-rotate-90">
        <circle cx="24" cy="24" r={r} stroke="rgba(255,255,255,0.08)" strokeWidth="4" fill="none" />
        <circle cx="24" cy="24" r={r} stroke={tone} strokeWidth="4" fill="none"
          strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round" />
      </svg>
      <span className="absolute text-xs font-bold" style={{ color: tone }}>{score}</span>
    </div>
  );
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [profileId, setProfileId] = useState("");
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [sources, setSources] = useState(["remoteok", "arbeitnow", "themuse"]);
  const [searching, setSearching] = useState(false);
  const [applying, setApplying] = useState<Record<string, boolean>>({});
  const [applied, setApplied] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkApplying, setBulkApplying] = useState(false);
  const [method, setMethod] = useState("email");

  useEffect(() => {
    jobsApi.list({ limit: 100 }).then((r) => setJobs(r.data)).catch(() => {});
    cvApi.listProfiles().then((r) => {
      setProfiles(r.data);
      if (r.data.length > 0) setProfileId(r.data[0].id);
    }).catch(() => {});
  }, []);

  const toggleSource = (id: string) =>
    setSources((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const toggleSelect = (id: string) =>
    setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const doSearch = async () => {
    if (!query) return;
    setSearching(true);
    try {
      const apiSources = sources.filter((s) => s !== "linkedin");
      if (apiSources.length > 0) {
        const r = await jobsApi.search(query, location, apiSources);
        const runId = r.data.search_run_id;
        await new Promise<void>((resolve) => {
          const iv = setInterval(async () => {
            const status = await jobsApi.searchStatus(runId);
            if (["completed", "error"].includes(status.data.status)) { clearInterval(iv); resolve(); }
          }, 2000);
        });
      }
      if (sources.includes("linkedin")) {
        try { await linkedinApi.search(query, location); } catch {}
      }
      const all = await jobsApi.list({ limit: 100 });
      setJobs(all.data);
    } finally {
      setSearching(false);
    }
  };

  const applyJob = async (job: any) => {
    if (!profileId) return alert("Upload your CV first");
    setApplying((a) => ({ ...a, [job.id]: true }));
    try {
      await applicationsApi.create(job.id, profileId, method, job.hr_email);
      setApplied((a) => ({ ...a, [job.id]: true }));
    } finally {
      setApplying((a) => ({ ...a, [job.id]: false }));
    }
  };

  const bulkApply = async () => {
    if (!profileId) return alert("Upload your CV first");
    if (selected.size === 0) return;
    setBulkApplying(true);
    try {
      const ids = Array.from(selected).filter((id) => !applied[id]);
      for (const jid of ids) {
        const job = jobs.find((j) => j.id === jid);
        if (job) await applicationsApi.create(jid, profileId, method, job.hr_email);
      }
      const next = { ...applied };
      ids.forEach((id) => (next[id] = true));
      setApplied(next);
      setSelected(new Set());
    } finally {
      setBulkApplying(false);
    }
  };

  const sourceColor: Record<string, string> = {
    linkedin: "bg-sky-500/15 text-sky-300",
    remoteok: "bg-emerald-500/15 text-emerald-300",
    arbeitnow: "bg-orange-500/15 text-orange-300",
    themuse: "bg-fuchsia-500/15 text-fuchsia-300",
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Find Jobs</h1>
        <p className="text-slate-400 mt-1">Search every source — ranked by AI match score.</p>
      </div>

      <div className="card space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="label">Job title or keywords</label>
            <input className="input" placeholder="e.g. Software Engineer, Product Manager"
              value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doSearch()} />
          </div>
          <div>
            <label className="label">Location</label>
            <input className="input" placeholder="Remote, London, Berlin"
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
                }`}>{label}</button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button onClick={doSearch} disabled={searching || !query} className="btn-primary flex items-center gap-2">
            {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
            {searching ? "Searching…" : "Search"}
          </button>
          {profiles.length > 0 && (
            <select className="input w-auto" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select className="input w-auto" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="email">Via email</option>
            <option value="portal">Via portal</option>
          </select>
          {selected.size > 0 && (
            <button onClick={bulkApply} disabled={bulkApplying} className="btn-primary flex items-center gap-2 ml-auto">
              {bulkApplying ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Apply to {selected.size}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">{jobs.length} jobs</p>
        {jobs.length > 0 && (
          <button onClick={() => setSelected(jobs.length === selected.size ? new Set() : new Set(jobs.map((j) => j.id)))}
            className="btn-ghost">
            {selected.size === jobs.length ? "Deselect all" : "Select all"}
          </button>
        )}
      </div>

      <div className="space-y-3">
        {jobs.map((job) => (
          <div key={job.id || job.source_url}
            onClick={() => job.id && toggleSelect(job.id)}
            className={`card card-hover cursor-pointer flex items-start gap-4 ${
              selected.has(job.id) ? "!border-brand-500/60 bg-brand-500/[0.06]" : ""
            }`}>
            {job.match_score != null
              ? <ScoreRing score={job.match_score} />
              : <input type="checkbox" readOnly checked={selected.has(job.id)} className="mt-1.5 accent-brand-500 w-4 h-4 shrink-0" />}

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{job.title}</p>
                  <p className="text-sm text-slate-400 truncate">{job.company}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`badge ${sourceColor[job.source] || "bg-white/10 text-slate-300"}`}>{job.source}</span>
                  {job.source_url && (
                    <a href={job.source_url} target="_blank" rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()} className="text-slate-500 hover:text-white">
                      <ExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>

              {job.match_summary && (
                <p className="text-xs text-slate-400 mt-1.5 flex items-start gap-1.5">
                  <Sparkles size={12} className="text-brand-300 mt-0.5 shrink-0" />
                  {job.match_summary}
                </p>
              )}

              <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 flex-wrap">
                {job.location && <span className="flex items-center gap-1"><MapPin size={11} />{job.location}</span>}
                {job.salary_range && <span>💰 {job.salary_range}</span>}
                {job.job_type && <span className="chip !py-0.5">{job.job_type}</span>}
                {job.hr_email && <span className="text-emerald-300">✉ {job.hr_email}</span>}
              </div>
            </div>

            <button onClick={(e) => { e.stopPropagation(); applyJob(job); }}
              disabled={applying[job.id] || applied[job.id] || !job.id}
              className={`shrink-0 text-xs py-2 px-3.5 rounded-xl font-semibold flex items-center gap-1.5 transition-all ${
                applied[job.id]
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-brand-gradient text-white shadow-glow hover:brightness-110 disabled:opacity-40"
              }`}>
              {applying[job.id] ? <Loader2 size={12} className="animate-spin" /> :
                applied[job.id] ? <CheckCircle size={12} /> : <Send size={12} />}
              {applying[job.id] ? "Applying…" : applied[job.id] ? "Applied" : "Apply"}
            </button>
          </div>
        ))}
        {jobs.length === 0 && (
          <div className="card text-center py-14 text-slate-500">
            No jobs yet. Run a search or let <span className="text-brand-300">Autopilot</span> find them.
          </div>
        )}
      </div>
    </div>
  );
}
