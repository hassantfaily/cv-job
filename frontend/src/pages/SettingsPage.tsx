import { useState, useEffect } from "react";
import { settingsApi } from "../api";
import { CheckCircle, AlertCircle, Loader2, Mail, User, Sparkles } from "lucide-react";

export default function SettingsPage() {
  const [settings, setSettings] = useState<any>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; error?: string } | null>(null);

  useEffect(() => {
    settingsApi.get().then((r) => setSettings(r.data)).catch(() => {});
  }, []);

  const testEmail = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const r = await settingsApi.testEmail();
      setTestResult(r.data);
    } finally {
      setTesting(false);
    }
  };

  const StatusBadge = ({ ok }: { ok: boolean }) => (
    <span className={`ml-auto badge ${ok ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300"}`}>
      {ok ? "✓ Configured" : "⚠ Not set"}
    </span>
  );

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Settings</h1>
        <p className="text-slate-400 mt-1">Connections that power your autonomous applications.</p>
      </div>

      {settings ? (
        <div className="space-y-4">
          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <Mail size={16} className="text-brand-300" />
              <h2 className="font-semibold">Email</h2>
              <StatusBadge ok={settings.email.configured} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="label">Provider</p><p className="font-medium capitalize">{settings.email.provider}</p></div>
              <div><p className="label">Send as</p><p className="font-medium">{settings.email.display_name || "—"}</p></div>
              <div className="col-span-2"><p className="label">Address</p><p className="font-medium">{settings.email.address || "—"}</p></div>
            </div>
            <div className="mt-4 pt-4 border-t border-white/[0.06]">
              <button onClick={testEmail} disabled={testing || !settings.email.configured}
                className="btn-primary flex items-center gap-2">
                {testing ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                {testing ? "Sending…" : "Send test email"}
              </button>
              {testResult && (
                <div className={`mt-3 flex items-center gap-2 text-sm ${testResult.success ? "text-emerald-300" : "text-red-300"}`}>
                  {testResult.success ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
                  {testResult.success ? "Sent! Check your inbox." : testResult.error}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <User size={16} className="text-emerald-300" />
              <h2 className="font-semibold">Your details</h2>
              <span className="ml-auto badge bg-emerald-500/15 text-emerald-300">{settings.user.source}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="label">Name</p><p className="font-medium">{settings.user.name || "—"}</p></div>
              <div><p className="label">Email</p><p className="font-medium">{settings.user.email || "—"}</p></div>
              <div><p className="label">Phone</p><p className="font-medium">{settings.user.phone || "—"}</p></div>
              <div><p className="label">Location</p><p className="font-medium">{settings.user.location || "—"}</p></div>
              <div><p className="label">LinkedIn</p><p className="font-medium truncate">{settings.user.linkedin_url || "—"}</p></div>
              <div><p className="label">GitHub</p><p className="font-medium truncate">{settings.user.github_url || "—"}</p></div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-fuchsia-300" />
              <h2 className="font-semibold">AI engine</h2>
              <StatusBadge ok={settings.ai.configured} />
            </div>
            <p className="text-sm text-slate-400">
              {settings.ai.provider} · <span className="text-slate-200">{settings.ai.model}</span>
            </p>
            <p className="text-xs text-slate-500 mt-2">
              Scores every job against your CV, then writes a unique CV and motivational letter per role.
            </p>
          </div>

          <div className="card border-dashed">
            <h2 className="font-semibold mb-2">Configure in <code className="text-brand-300 bg-white/[0.05] px-1.5 py-0.5 rounded">.env</code></h2>
            <ol className="text-sm text-slate-400 space-y-1.5">
              <li>1. Set <code className="text-brand-300 bg-white/[0.05] px-1 rounded">OPENAI_API_KEY</code></li>
              <li>2. Set your Gmail/iCloud app password in <code className="text-emerald-300 bg-white/[0.05] px-1 rounded">EMAIL_PASSWORD</code></li>
              <li>3. Restart: <code className="text-amber-300 bg-white/[0.05] px-1 rounded">docker compose restart api</code></li>
            </ol>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-brand-400" size={24} />
        </div>
      )}
    </div>
  );
}
