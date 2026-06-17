import { useEffect, useState } from "react";
import { applicationsApi, jobsApi, cvApi, autopilotApi } from "../api";
import {
  Send, FileText, CheckCircle, Clock, AlertCircle, Rocket, Search, ArrowRight, Target,
} from "lucide-react";
import { Link } from "react-router-dom";

export default function Dashboard() {
  const [stats, setStats] = useState<Record<string, number>>({});
  const [recentApps, setRecentApps] = useState<any[]>([]);
  const [jobCount, setJobCount] = useState(0);
  const [profileCount, setProfileCount] = useState(0);
  const [runs, setRuns] = useState<any[]>([]);

  useEffect(() => {
    applicationsApi.stats().then((r) => setStats(r.data)).catch(() => {});
    applicationsApi.list({ limit: 6 }).then((r) => setRecentApps(r.data)).catch(() => {});
    jobsApi.list({ limit: 200 }).then((r) => setJobCount(r.data.length)).catch(() => {});
    cvApi.listProfiles().then((r) => setProfileCount(r.data.length)).catch(() => {});
    autopilotApi.runs().then((r) => setRuns(r.data)).catch(() => {});
  }, []);

  const total = Object.values(stats).reduce((a, b) => a + (b || 0), 0);
  const statCards = [
    { label: "Applications", value: total, icon: Send, color: "text-brand-300" },
    { label: "Sent to HR", value: stats.sent || 0, icon: CheckCircle, color: "text-emerald-300" },
    { label: "In progress", value: (stats.pending || 0) + (stats.customizing || 0) + (stats.sending || 0) + (stats.ready || 0), icon: Clock, color: "text-amber-300" },
    { label: "Jobs tracked", value: jobCount, icon: Target, color: "text-fuchsia-300" },
  ];

  const statusColor: Record<string, string> = {
    sent: "bg-emerald-500/15 text-emerald-300",
    pending: "bg-amber-500/15 text-amber-300",
    customizing: "bg-brand-500/15 text-brand-300",
    sending: "bg-fuchsia-500/15 text-fuchsia-300",
    ready: "bg-sky-500/15 text-sky-300",
    error: "bg-red-500/15 text-red-300",
    portal_pending: "bg-orange-500/15 text-orange-300",
  };

  const lastRun = runs[0];

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Command Center</h1>
          <p className="text-slate-400 mt-1">Your autonomous job search, at a glance.</p>
        </div>
        <Link to="/autopilot" className="btn-primary flex items-center gap-2">
          <Rocket size={16} /> Engage Autopilot
        </Link>
      </div>

      {/* Hero CTA */}
      <Link to="/autopilot"
        className="group relative block overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-brand-500/15 via-fuchsia-500/10 to-transparent p-7">
        <div className="absolute -top-16 -right-10 w-64 h-64 rounded-full bg-brand-gradient opacity-20 blur-3xl group-hover:opacity-30 transition" />
        <div className="relative flex items-center justify-between">
          <div>
            <p className="text-sm text-brand-300 font-semibold">One CV. Hundreds of applications.</p>
            <h2 className="text-2xl font-bold mt-1">Let JobPilot apply for you</h2>
            <p className="text-slate-400 text-sm mt-1 max-w-md">
              {profileCount > 0
                ? "Set your target role, hit engage, and watch it match, tailor, and send."
                : "Upload your CV to unlock fully autonomous applications."}
            </p>
          </div>
          <ArrowRight className="text-white shrink-0 group-hover:translate-x-1 transition" size={28} />
        </div>
      </Link>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card card-hover">
            <Icon size={18} className={color} />
            <p className="stat-value mt-3">{value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recent applications */}
        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">Recent applications</h2>
            <Link to="/applications" className="btn-ghost flex items-center gap-1">
              View all <ArrowRight size={13} />
            </Link>
          </div>
          {recentApps.length === 0 ? (
            <div className="text-center py-10 text-slate-500 text-sm">
              No applications yet. Engage Autopilot to begin.
            </div>
          ) : (
            <div className="space-y-2">
              {recentApps.map((app) => (
                <div key={app.id} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/[0.05]">
                  <div className="flex items-center gap-3 min-w-0">
                    {app.job?.match_score != null && (
                      <span className="grid place-items-center w-9 h-9 rounded-lg bg-white/[0.05] text-xs font-bold text-brand-300 shrink-0">
                        {app.job.match_score}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{app.job?.title}</p>
                      <p className="text-xs text-slate-500 truncate">{app.job?.company}</p>
                    </div>
                  </div>
                  <span className={`badge ${statusColor[app.status] || "bg-white/10 text-slate-300"}`}>
                    {app.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Last autopilot run + quick links */}
        <div className="space-y-5">
          <div className="card">
            <h2 className="font-semibold mb-3 flex items-center gap-2"><Rocket size={15} className="text-brand-300" /> Last run</h2>
            {lastRun ? (
              <div className="space-y-2">
                <p className="text-sm font-medium truncate">“{lastRun.query}”</p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><p className="text-lg font-bold text-brand-300">{lastRun.jobs_scanned}</p><p className="text-[10px] text-slate-500">scanned</p></div>
                  <div><p className="text-lg font-bold text-fuchsia-300">{lastRun.jobs_matched}</p><p className="text-[10px] text-slate-500">matched</p></div>
                  <div><p className="text-lg font-bold text-emerald-300">{lastRun.applications_sent}</p><p className="text-[10px] text-slate-500">sent</p></div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No runs yet.</p>
            )}
          </div>

          <div className="card space-y-1.5">
            <h2 className="font-semibold mb-2">Quick links</h2>
            {[
              { to: "/cv", icon: FileText, label: "Upload CV", sub: `${profileCount} loaded` },
              { to: "/jobs", icon: Search, label: "Browse jobs", sub: `${jobCount} found` },
              { to: "/applications", icon: Send, label: "Applications", sub: `${total} total` },
            ].map(({ to, icon: Icon, label, sub }) => (
              <Link key={to} to={to}
                className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.05] transition group">
                <Icon size={15} className="text-slate-400" />
                <span className="text-sm flex-1">{label}</span>
                <span className="text-xs text-slate-500">{sub}</span>
                <ArrowRight size={13} className="text-slate-600 group-hover:translate-x-0.5 transition" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
