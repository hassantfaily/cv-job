import { useState, useEffect } from "react";
import { applicationsApi } from "../api";
import {
  Download, RefreshCw, CheckCircle, Clock, AlertCircle, Send, Loader2, Rocket, Mail,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  sent: { label: "Sent", color: "bg-emerald-500/15 text-emerald-300", icon: CheckCircle },
  pending: { label: "Pending", color: "bg-amber-500/15 text-amber-300", icon: Clock },
  customizing: { label: "Customizing", color: "bg-brand-500/15 text-brand-300", icon: Loader2 },
  sending: { label: "Sending", color: "bg-fuchsia-500/15 text-fuchsia-300", icon: Send },
  ready: { label: "Ready to send", color: "bg-sky-500/15 text-sky-300", icon: Mail },
  error: { label: "Error", color: "bg-red-500/15 text-red-300", icon: AlertCircle },
  portal_pending: { label: "Portal", color: "bg-orange-500/15 text-orange-300", icon: Clock },
};

export default function ApplicationsPage() {
  const [apps, setApps] = useState<any[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sending, setSending] = useState<Record<string, boolean>>({});

  const load = async () => {
    setLoading(true);
    try {
      const params = filter !== "all" ? { status: filter } : {};
      const [appsR, statsR] = await Promise.all([
        applicationsApi.list({ ...params, limit: 100 }),
        applicationsApi.stats(),
      ]);
      setApps(appsR.data);
      setStats(statsR.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filter]);

  const sendNow = async (id: string) => {
    setSending((s) => ({ ...s, [id]: true }));
    try {
      await applicationsApi.send(id);
      setTimeout(load, 1500);
    } finally {
      setSending((s) => ({ ...s, [id]: false }));
    }
  };

  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const readyCount = stats.ready || 0;

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Applications</h1>
          <p className="text-slate-400 mt-1">{total} tracked · {readyCount} awaiting your approval</p>
        </div>
        <button onClick={load} className="btn-secondary flex items-center gap-2">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex gap-2 flex-wrap">
        {[{ id: "all", label: `All (${total})` },
          ...Object.entries(stats).map(([k, v]) => ({ id: k, label: `${STATUS_CONFIG[k]?.label || k} (${v})` }))
        ].map(({ id, label }) => (
          <button key={id} onClick={() => setFilter(id)}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-all ${
              filter === id ? "bg-brand-gradient text-white shadow-glow" : "bg-white/[0.05] border border-white/10 text-slate-400 hover:text-white"
            }`}>{label}</button>
        ))}
      </div>

      <div className="space-y-2.5">
        {apps.length === 0 && !loading && (
          <div className="card text-center text-slate-500 py-14">
            No applications yet. Engage Autopilot to start.
          </div>
        )}
        {apps.map((app) => {
          const cfg = STATUS_CONFIG[app.status] || STATUS_CONFIG.pending;
          const Icon = cfg.icon;
          const isExpanded = expanded === app.id;
          const spin = ["customizing", "sending"].includes(app.status);
          const canSend = ["ready", "error"].includes(app.status) && app.email_to;

          return (
            <div key={app.id} className="card !p-0 overflow-hidden">
              <div className="flex items-center justify-between p-4 cursor-pointer"
                onClick={() => setExpanded(isExpanded ? null : app.id)}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-xl ${cfg.color}`}>
                    <Icon size={15} className={spin ? "animate-spin" : ""} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-sm truncate">{app.job?.title}</p>
                      {app.via_autopilot && (
                        <span className="badge bg-brand-500/15 text-brand-300 shrink-0"><Rocket size={10} /> auto</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {app.job?.company} · {app.method === "email" ? `✉ ${app.email_to || "no email"}` : "🌐 portal"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {app.job?.match_score != null && (
                    <span className="hidden sm:grid place-items-center w-9 h-9 rounded-lg bg-white/[0.05] text-xs font-bold text-brand-300">
                      {app.job.match_score}
                    </span>
                  )}
                  <div className="text-right">
                    <span className={`badge ${cfg.color}`}>{cfg.label}</span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {app.created_at ? formatDistanceToNow(new Date(app.created_at), { addSuffix: true }) : ""}
                    </p>
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="px-4 pb-4 pt-1 border-t border-white/[0.06] space-y-3">
                  {app.subject && (
                    <div><p className="label">Subject</p><p className="text-sm">{app.subject}</p></div>
                  )}
                  {app.email_body && (
                    <div>
                      <p className="label">Email to HR</p>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed whitespace-pre-line">{app.email_body}</p>
                    </div>
                  )}
                  {app.cover_letter_text && (
                    <div>
                      <p className="label">Motivational letter</p>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed line-clamp-4 whitespace-pre-line">{app.cover_letter_text}</p>
                    </div>
                  )}
                  {app.error && (
                    <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                      <p className="text-xs text-red-300 font-medium">Error</p>
                      <p className="text-xs text-red-300/80 mt-0.5">{app.error}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {canSend && (
                      <button onClick={() => sendNow(app.id)} disabled={sending[app.id]}
                        className="btn-primary text-xs py-2 flex items-center gap-1.5">
                        {sending[app.id] ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                        Send to HR now
                      </button>
                    )}
                    <a href={applicationsApi.downloadCv(app.id)} target="_blank" rel="noopener noreferrer"
                      className="btn-secondary text-xs py-2 flex items-center gap-1.5">
                      <Download size={12} /> Custom CV
                    </a>
                    <a href={applicationsApi.downloadCl(app.id)} target="_blank" rel="noopener noreferrer"
                      className="btn-secondary text-xs py-2 flex items-center gap-1.5">
                      <Download size={12} /> Letter
                    </a>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
