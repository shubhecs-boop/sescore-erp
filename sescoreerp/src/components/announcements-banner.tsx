import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { X, Info, AlertTriangle, CheckCircle2, AlertOctagon } from "lucide-react";
import { cn } from "@/lib/utils";

type A = {
  id: string;
  title: string;
  body: string;
  severity: "info" | "success" | "warning" | "critical";
  audience_roles: string[];
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
};

const SEV = {
  info: { icon: Info, cls: "bg-sky-500/10 text-sky-900 dark:text-sky-100 border-sky-500/30" },
  success: { icon: CheckCircle2, cls: "bg-emerald-500/10 text-emerald-900 dark:text-emerald-100 border-emerald-500/30" },
  warning: { icon: AlertTriangle, cls: "bg-amber-500/10 text-amber-900 dark:text-amber-100 border-amber-500/30" },
  critical: { icon: AlertOctagon, cls: "bg-rose-500/10 text-rose-900 dark:text-rose-100 border-rose-500/40" },
};

const DISMISS_KEY = "ses.announcements.dismissed";

function getDismissed(): string[] {
  try { return JSON.parse(localStorage.getItem(DISMISS_KEY) ?? "[]"); } catch { return []; }
}
function setDismissed(ids: string[]) {
  localStorage.setItem(DISMISS_KEY, JSON.stringify(ids.slice(-50)));
}

export function AnnouncementsBanner() {
  const { roles, user } = useAuth();
  const [rows, setRows] = useState<A[]>([]);
  const [dismissed, setD] = useState<string[]>([]);

  useEffect(() => { setD(getDismissed()); }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function load() {
      const nowIso = new Date().toISOString();
      const { data } = await supabase
        .from("announcements")
        .select("*")
        .eq("is_active", true)
        .lte("starts_at", nowIso)
        .or(`ends_at.is.null,ends_at.gte.${nowIso}`)
        .order("created_at", { ascending: false })
        .limit(10);
      if (!cancelled) setRows((data ?? []) as A[]);
    }
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => { cancelled = true; clearInterval(t); };
  }, [user]);

  function dismiss(id: string) {
    const next = [...dismissed, id];
    setD(next); setDismissed(next);
  }

  const visible = rows.filter(a => {
    if (dismissed.includes(a.id)) return false;
    if (a.audience_roles.length > 0 && !a.audience_roles.some(r => roles.includes(r as any))) return false;
    return true;
  });

  if (visible.length === 0) return null;

  return (
    <div className="space-y-1">
      {visible.map((a) => {
        const s = SEV[a.severity] ?? SEV.info;
        const Ico = s.icon;
        return (
          <div key={a.id} className={cn("border-b px-4 py-2 flex items-start gap-3 text-sm", s.cls)}>
            <Ico className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="font-medium">{a.title}</div>
              <div className="text-xs opacity-90 whitespace-pre-wrap">{a.body}</div>
            </div>
            <button onClick={() => dismiss(a.id)} className="shrink-0 opacity-60 hover:opacity-100" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
