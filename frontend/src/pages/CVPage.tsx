import { useState, useEffect, useCallback } from "react";
import { cvApi } from "../api";
import {
  Upload, Loader2, Briefcase, GraduationCap, Code, Sparkles, Rocket,
} from "lucide-react";
import { Link } from "react-router-dom";

export default function CVPage() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [pollId, setPollId] = useState<string | null>(null);

  const loadProfiles = () =>
    cvApi.listProfiles().then((r) => {
      setProfiles(r.data);
      if (r.data.length > 0 && !selected) loadProfile(r.data[0].id);
      return r.data;
    });

  const loadProfile = (id: string) =>
    cvApi.getProfile(id).then((r) => setSelected(r.data));

  useEffect(() => { loadProfiles(); }, []);

  useEffect(() => {
    if (!pollId) return;
    const iv = setInterval(() => {
      cvApi.getProfile(pollId).then((r) => {
        if (r.data.structured) {
          setSelected(r.data);
          setParsing(false);
          setPollId(null);
          loadProfiles();
          clearInterval(iv);
        }
      });
    }, 2000);
    return () => clearInterval(iv);
  }, [pollId]);

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) return alert("Only PDF files please");
    setUploading(true);
    try {
      const r = await cvApi.upload(file);
      setParsing(true);
      setPollId(r.data.profile_id);
    } finally {
      setUploading(false);
    }
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, []);

  const s = selected?.structured;

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">My CV</h1>
          <p className="text-slate-400 mt-1">Upload once — AI extracts and structures everything.</p>
        </div>
        {s && (
          <Link to="/autopilot" className="btn-primary flex items-center gap-2">
            <Rocket size={15} /> Engage Autopilot
          </Link>
        )}
      </div>

      <div
        className={`relative overflow-hidden rounded-2xl border-2 border-dashed p-10 text-center transition-all cursor-pointer ${
          dragOver ? "border-brand-500 bg-brand-500/10" : "border-white/10 hover:border-white/20 bg-white/[0.02]"
        }`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => document.getElementById("cv-input")?.click()}>
        <input id="cv-input" type="file" accept=".pdf" className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
        {uploading || parsing ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="animate-spin text-brand-400" size={30} />
            <p className="text-sm text-slate-400">{uploading ? "Uploading…" : "AI is reading your CV…"}</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="grid place-items-center w-14 h-14 rounded-2xl bg-brand-gradient shadow-glow">
              <Upload className="text-white" size={24} />
            </div>
            <p className="text-sm text-slate-200 font-medium">Drop your CV here or click to browse</p>
            <p className="text-xs text-slate-500">PDF only · parsed automatically</p>
          </div>
        )}
      </div>

      {profiles.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {profiles.map((p) => (
            <button key={p.id} onClick={() => loadProfile(p.id)}
              className={`px-3 py-1.5 rounded-xl text-sm font-medium transition-all ${
                selected?.id === p.id ? "bg-brand-gradient text-white shadow-glow" : "bg-white/[0.05] border border-white/10 text-slate-300 hover:text-white"
              }`}>{p.name}</button>
          ))}
        </div>
      )}

      {s && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="card space-y-4 lg:col-span-1">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-brand-gradient grid place-items-center text-xl font-bold shadow-glow">
                {s.name?.charAt(0) || "?"}
              </div>
              <div className="min-w-0">
                <p className="font-semibold truncate">{s.name}</p>
                <p className="text-xs text-slate-500 truncate">{s.email}</p>
                <p className="text-xs text-slate-500 truncate">{s.phone}</p>
              </div>
            </div>
            {s.summary && (
              <div>
                <p className="label">Summary</p>
                <p className="text-xs text-slate-300 leading-relaxed">{s.summary}</p>
              </div>
            )}
            {s.skills?.length > 0 && (
              <div>
                <p className="label">Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {s.skills.map((sk: string) => <span key={sk} className="chip">{sk}</span>)}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-2 space-y-5">
            {s.experience?.length > 0 && (
              <div className="card">
                <div className="flex items-center gap-2 mb-3">
                  <Briefcase size={15} className="text-brand-300" />
                  <h3 className="font-semibold text-sm">Experience</h3>
                </div>
                <div className="space-y-3">
                  {s.experience.map((exp: any, i: number) => (
                    <div key={i} className="border-l-2 border-brand-500/50 pl-3">
                      <p className="font-medium text-sm">{exp.title}</p>
                      <p className="text-xs text-slate-500">{exp.company} · {exp.start_date} – {exp.end_date}</p>
                      {exp.achievements?.slice(0, 2).map((a: string, j: number) => (
                        <p key={j} className="text-xs text-slate-400 mt-1">• {a}</p>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {s.education?.length > 0 && (
              <div className="card">
                <div className="flex items-center gap-2 mb-3">
                  <GraduationCap size={15} className="text-emerald-300" />
                  <h3 className="font-semibold text-sm">Education</h3>
                </div>
                {s.education.map((edu: any, i: number) => (
                  <div key={i} className="border-l-2 border-emerald-500/50 pl-3 mb-2">
                    <p className="font-medium text-sm">{edu.degree}</p>
                    <p className="text-xs text-slate-500">{edu.institution} · {edu.end_date}</p>
                  </div>
                ))}
              </div>
            )}
            {s.projects?.length > 0 && (
              <div className="card">
                <div className="flex items-center gap-2 mb-3">
                  <Code size={15} className="text-fuchsia-300" />
                  <h3 className="font-semibold text-sm">Projects</h3>
                </div>
                {s.projects.map((p: any, i: number) => (
                  <div key={i} className="mb-2">
                    <p className="font-medium text-sm">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!s && profiles.length === 0 && (
        <div className="card flex items-center gap-3 text-sm text-slate-400">
          <Sparkles size={16} className="text-brand-300" />
          Once your CV is parsed, Autopilot can start matching and applying.
        </div>
      )}
    </div>
  );
}
