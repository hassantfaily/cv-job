import { Routes, Route, NavLink } from "react-router-dom";
import { LayoutDashboard, FileText, Search, Send, Settings, Rocket, Zap } from "lucide-react";
import clsx from "clsx";
import Dashboard from "./pages/Dashboard";
import CVPage from "./pages/CVPage";
import JobsPage from "./pages/JobsPage";
import ApplicationsPage from "./pages/ApplicationsPage";
import SettingsPage from "./pages/SettingsPage";
import AutopilotPage from "./pages/AutopilotPage";

const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/autopilot", icon: Rocket, label: "Autopilot", flag: true },
  { to: "/cv", icon: FileText, label: "My CV" },
  { to: "/jobs", icon: Search, label: "Find Jobs" },
  { to: "/applications", icon: Send, label: "Applications" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

export default function App() {
  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-64 shrink-0 flex flex-col border-r border-white/[0.06] bg-ink-850/60 backdrop-blur-xl">
        <div className="p-5 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="relative grid place-items-center w-10 h-10 rounded-xl bg-brand-gradient shadow-glow">
              <Zap className="text-white" size={20} fill="white" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight">JobPilot</span>
              <p className="text-[11px] text-slate-500 -mt-0.5">autonomous job hunt</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(({ to, icon: Icon, label, flag }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                clsx(
                  "group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                  isActive
                    ? "bg-brand-gradient text-white shadow-glow"
                    : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                )
              }
            >
              <Icon size={17} />
              {label}
              {flag && (
                <span className="ml-auto text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-white/15 text-white">
                  AI
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 m-3 rounded-xl bg-gradient-to-br from-brand-500/10 to-fuchsia-500/10 border border-white/[0.06]">
          <p className="text-xs font-semibold text-slate-200">Upload once. Apply everywhere.</p>
          <p className="text-[11px] text-slate-500 mt-1">
            Autopilot scores every role against your CV and applies for you.
          </p>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/autopilot" element={<AutopilotPage />} />
          <Route path="/cv" element={<CVPage />} />
          <Route path="/jobs" element={<JobsPage />} />
          <Route path="/applications" element={<ApplicationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}
