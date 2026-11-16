import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
  Check, Trash2, Inbox, Settings, Bell, BellOff, Search,
  FileSearch, ClipboardCheck, ClipboardList, AlertTriangle, FileText,
  Wallet, ShieldAlert, Wrench, Receipt, CalendarClock, type LucideIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { usePushNotifications } from "@/hooks/use-push-notifications";

export const Route = createFileRoute("/_authenticated/notifications")({ component: NotificationsPage });

interface Notification {
  id: string; type: string; title: string; body: string | null; link: string | null;
  read_at: string | null; created_at: string;
}

type Category = "all" | "tender" | "approval" | "report" | "finance" | "operations" | "hr" | "other";

interface TypeConfig { key: string; label: string; urgent?: boolean; icon: LucideIcon; category: Exclude<Category, "all">; }

const TYPES: TypeConfig[] = [
  // Tender
  { key: "tender.new", label: "New tender published", icon: FileSearch, category: "tender" },
  { key: "tender.amendment", label: "Tender amendment", icon: FileSearch, category: "tender", urgent: true },
  { key: "tender.deadline_changed", label: "Tender deadline changed", icon: CalendarClock, category: "tender", urgent: true },
  { key: "tender.documents_uploaded", label: "New tender documents", icon: FileText, category: "tender" },
  { key: "tender.result_published", label: "Tender result published", icon: FileSearch, category: "tender" },
  // Approvals
  { key: "approval.requested", label: "Approval requested", icon: ClipboardCheck, category: "approval", urgent: true },
  { key: "approval.decided", label: "Approval decided", icon: ClipboardCheck, category: "approval" },
  { key: "indent.new", label: "New purchase indents", icon: ClipboardList, category: "approval" },
  { key: "invoice.variance", label: "3-way match variances", icon: Receipt, category: "approval", urgent: true },
  // Daily reports
  { key: "dpr.submitted", label: "Daily progress report submitted", icon: FileText, category: "report" },
  { key: "dpr.missing", label: "DPR not submitted (escalation)", icon: AlertTriangle, category: "report", urgent: true },
  { key: "rabill.new", label: "New RA bills", icon: Receipt, category: "report" },
  // HR
  { key: "leave.request", label: "New leave requests", icon: ClipboardList, category: "hr" },
  { key: "leave.decision", label: "Leave decisions", icon: Check, category: "hr" },
  // Finance
  { key: "finance.ar_overdue_high", label: "AR overdue (high)", icon: Wallet, category: "finance", urgent: true },
  { key: "finance.ap_overdue_high", label: "AP overdue (high)", icon: Wallet, category: "finance", urgent: true },
  // Operations
  { key: "hse.incident", label: "HSE incidents", icon: ShieldAlert, category: "operations", urgent: true },
  { key: "exception.hse_high", label: "High-severity HSE alerts", icon: ShieldAlert, category: "operations", urgent: true },
  { key: "equipment.breakdown", label: "Equipment breakdowns", icon: Wrench, category: "operations", urgent: true },
  { key: "qa.ncr", label: "Quality NCRs", icon: AlertTriangle, category: "operations" },
];

const TYPE_BY_KEY = new Map(TYPES.map((t) => [t.key, t]));

const CATEGORY_META: Record<Exclude<Category, "all">, { label: string; icon: LucideIcon; tint: string }> = {
  tender:     { label: "Tenders",          icon: FileSearch,     tint: "bg-amber-50 text-amber-700 border-amber-200" },
  approval:   { label: "Approvals",        icon: ClipboardCheck, tint: "bg-violet-50 text-violet-700 border-violet-200" },
  report:     { label: "Daily reports",    icon: FileText,       tint: "bg-sky-50 text-sky-700 border-sky-200" },
  finance:    { label: "Finance",          icon: Wallet,         tint: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  operations: { label: "Operations & HSE", icon: ShieldAlert,    tint: "bg-rose-50 text-rose-700 border-rose-200" },
  hr:         { label: "HR & leave",       icon: ClipboardList,  tint: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  other:      { label: "Other",            icon: Inbox,          tint: "bg-muted text-muted-foreground border-border" },
};

function categoryFor(typeKey: string): Exclude<Category, "all"> {
  const cfg = TYPE_BY_KEY.get(typeKey);
  if (cfg) return cfg.category;
  if (typeKey.startsWith("tender.")) return "tender";
  if (typeKey.startsWith("approval.") || typeKey.startsWith("indent.") || typeKey.startsWith("invoice.")) return "approval";
  if (typeKey.startsWith("dpr.") || typeKey.startsWith("rabill.")) return "report";
  if (typeKey.startsWith("finance.")) return "finance";
  if (typeKey.startsWith("hse.") || typeKey.startsWith("equipment.") || typeKey.startsWith("qa.") || typeKey.startsWith("exception.")) return "operations";
  if (typeKey.startsWith("leave.") || typeKey.startsWith("hr.")) return "hr";
  return "other";
}

function NotificationsPage() {
  const { user } = useAuth();
  const { permission, enable } = usePushNotifications();
  const [items, setItems] = useState<Notification[]>([]);
  const [tab, setTab] = useState<"all" | "unread" | "prefs">("unread");
  const [prefs, setPrefs] = useState<Record<string, { enabled: boolean; push: boolean }>>({});
  const [category, setCategory] = useState<Category>("all");
  const [query, setQuery] = useState("");

  async function load() {
    if (!user) return;
    const { data } = await supabase.from("notifications").select("*")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(200);
    setItems((data as any) || []);
    const { data: p } = await supabase.from("notification_preferences").select("type,enabled,push_enabled")
      .eq("user_id", user.id);
    const map: Record<string, { enabled: boolean; push: boolean }> = {};
    TYPES.forEach((t) => (map[t.key] = { enabled: true, push: false }));
    (p || []).forEach((r: any) => (map[r.type] = { enabled: r.enabled, push: !!r.push_enabled }));
    setPrefs(map);
  }

  useEffect(() => { load(); }, [user?.id]);

  const filteredByTab = tab === "unread" ? items.filter((i) => !i.read_at) : items;
  const filteredByCat = category === "all" ? filteredByTab : filteredByTab.filter((n) => categoryFor(n.type) === category);
  const visible = useMemo(() => {
    if (!query.trim()) return filteredByCat;
    const q = query.toLowerCase();
    return filteredByCat.filter((n) =>
      n.title.toLowerCase().includes(q) ||
      (n.body ?? "").toLowerCase().includes(q) ||
      n.type.toLowerCase().includes(q)
    );
  }, [filteredByCat, query]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: filteredByTab.length };
    for (const n of filteredByTab) {
      const c = categoryFor(n.type);
      counts[c] = (counts[c] ?? 0) + 1;
    }
    return counts;
  }, [filteredByTab]);

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    setItems((prev) => prev.map((n) => ids.includes(n.id) ? { ...n, read_at: new Date().toISOString() } : n));
  }
  async function del(id: string) {
    await supabase.from("notifications").delete().eq("id", id);
    setItems((prev) => prev.filter((n) => n.id !== id));
  }
  async function clearAllRead() {
    const ids = items.filter((i) => i.read_at).map((i) => i.id);
    if (!ids.length) return;
    await supabase.from("notifications").delete().in("id", ids);
    setItems((prev) => prev.filter((n) => !n.read_at));
    toast.success("Cleared read notifications");
  }
  async function savePref(type: string, patch: Partial<{ enabled: boolean; push: boolean }>) {
    if (!user) return;
    const next = { ...(prefs[type] || { enabled: true, push: false }), ...patch };
    setPrefs((p) => ({ ...p, [type]: next }));
    await supabase.from("notification_preferences")
      .upsert({
        user_id: user.id,
        type,
        enabled: next.enabled,
        push_enabled: next.push,
        updated_at: new Date().toISOString(),
      });
  }

  async function enableUrgentPush() {
    const p = await enable();
    if (p !== "granted") {
      toast.error(p === "denied" ? "Browser blocked notifications. Enable them in site settings." : "Push not supported in this browser.");
      return;
    }
    // Enable push for all urgent event types
    const urgent = TYPES.filter((t) => t.urgent);
    await Promise.all(urgent.map((t) => savePref(t.key, { push: true })));
    toast.success(`Browser push enabled for ${urgent.length} urgent event types`);
  }

  const unreadCount = items.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-4">
      <PageHeader title="Notifications" subtitle="Inbox & alert preferences" />
      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="unread">
              <Inbox className="w-4 h-4 mr-1" /> Unread {unreadCount > 0 && <Badge className="ml-2" variant="destructive">{unreadCount}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="prefs"><Settings className="w-4 h-4 mr-1" /> Preferences</TabsTrigger>
          </TabsList>
          <div className="flex gap-2">
            {unreadCount > 0 && (
              <Button size="sm" variant="outline" onClick={() => markRead(items.filter(i => !i.read_at).map(i => i.id))}>
                <Check className="w-4 h-4 mr-1" /> Mark all read
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={clearAllRead}>
              <Trash2 className="w-4 h-4 mr-1" /> Clear read
            </Button>
          </div>
        </div>

        {tab !== "prefs" && (
          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {(["all","tender","approval","report","finance","operations","hr","other"] as Category[]).map((c) => {
                const meta = c === "all" ? null : CATEGORY_META[c];
                const Icon = meta?.icon ?? Inbox;
                const count = categoryCounts[c] ?? 0;
                if (c !== "all" && count === 0) return null;
                const active = category === c;
                return (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border transition ${active ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted border-border"}`}
                  >
                    <Icon className="w-3 h-3" />
                    {c === "all" ? "All" : meta?.label}
                    <span className={`tabular-nums ${active ? "opacity-90" : "text-muted-foreground"}`}>{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notifications…" className="pl-8 h-9 text-sm" />
            </div>
          </div>
        )}

        <TabsContent value="unread" className="space-y-2 mt-4">
          {visible.length === 0 && <Card><CardContent className="p-8 text-center text-muted-foreground">You're all caught up.</CardContent></Card>}
          {visible.map((n) => <NotifRow key={n.id} n={n} onRead={() => markRead([n.id])} onDelete={() => del(n.id)} />)}
        </TabsContent>
        <TabsContent value="all" className="space-y-2 mt-4">
          {visible.length === 0 && <Card><CardContent className="p-8 text-center text-muted-foreground">No notifications yet.</CardContent></Card>}
          {visible.map((n) => <NotifRow key={n.id} n={n} onRead={() => markRead([n.id])} onDelete={() => del(n.id)} />)}
        </TabsContent>
        <TabsContent value="prefs" className="mt-4 space-y-4">
          <Card>
            <CardContent className="p-6 space-y-3">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {permission === "granted" ? <Bell className="w-4 h-4 text-primary" /> : <BellOff className="w-4 h-4 text-muted-foreground" />}
                    <div className="text-sm font-medium">Browser push notifications</div>
                    <Badge variant={permission === "granted" ? "default" : "outline"} className="text-[10px]">
                      {permission === "granted" ? "Allowed" : permission === "denied" ? "Blocked" : permission === "unsupported" ? "Unsupported" : "Not enabled"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground max-w-xl">
                    Get desktop alerts for in-app notifications even when this tab is in the background. Turn on per event below, or one-click enable urgent alerts.
                  </p>
                </div>
                <div className="flex gap-2">
                  {permission !== "granted" && permission !== "unsupported" && (
                    <Button size="sm" onClick={enable} variant="outline">
                      <Bell className="w-4 h-4 mr-1" /> Allow notifications
                    </Button>
                  )}
                  <Button size="sm" onClick={enableUrgentPush} disabled={permission === "unsupported"}>
                    Enable urgent push
                  </Button>
                </div>
              </div>
              {permission === "denied" && (
                <p className="text-xs text-destructive">
                  Notifications are blocked. Open your browser site settings for this page and allow notifications, then return here.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-1 text-xs font-medium text-muted-foreground pb-2 border-b">
                <div>Event</div>
                <div className="text-center w-20">In-app</div>
                <div className="text-center w-20">Push</div>
              </div>
              {TYPES.map((t) => {
                const pr = prefs[t.key] || { enabled: true, push: false };
                return (
                  <div key={t.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-1 py-3 border-b last:border-0">
                    <div>
                      <div className="text-sm font-medium flex items-center gap-2">
                        {t.label}
                        {t.urgent && <Badge variant="destructive" className="text-[9px] py-0">URGENT</Badge>}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{t.key}</div>
                    </div>
                    <div className="w-20 flex justify-center">
                      <Switch checked={pr.enabled} onCheckedChange={(v) => savePref(t.key, { enabled: v })} />
                    </div>
                    <div className="w-20 flex justify-center">
                      <Switch
                        checked={pr.push && permission === "granted"}
                        disabled={permission !== "granted" || !pr.enabled}
                        onCheckedChange={(v) => savePref(t.key, { push: v })}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function NotifRow({ n, onRead, onDelete }: { n: Notification; onRead: () => void; onDelete: () => void }) {
  const cat = categoryFor(n.type);
  const cfg = TYPE_BY_KEY.get(n.type);
  const Icon = cfg?.icon ?? CATEGORY_META[cat].icon;
  const tint = CATEGORY_META[cat].tint;
  const label = cfg?.label ?? n.type;
  return (
    <Card className={!n.read_at ? "border-primary/40 bg-primary/5" : ""}>
      <CardContent className="p-4 flex items-start gap-3">
        <div className={`grid place-items-center h-9 w-9 rounded-lg border shrink-0 ${tint}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-sm font-medium">{n.title}</div>
            {cfg?.urgent && <Badge variant="destructive" className="text-[9px] py-0">URGENT</Badge>}
            <Badge variant="outline" className="text-[10px]">{label}</Badge>
          </div>
          {n.body && <div className="text-xs text-muted-foreground mt-1">{n.body}</div>}
          <div className="text-[11px] text-muted-foreground mt-1">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</div>
        </div>
        <div className="flex flex-col gap-1">
          {n.link && <Link to={n.link} onClick={onRead}><Button size="sm" variant="ghost">Open</Button></Link>}
          {!n.read_at && <Button size="sm" variant="ghost" onClick={onRead}><Check className="w-4 h-4" /></Button>}
          <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 className="w-4 h-4" /></Button>
        </div>
      </CardContent>
    </Card>
  );
}
