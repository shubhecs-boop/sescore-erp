import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveTable } from "@/components/responsive-table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Headphones, AlertTriangle, Clock, ShieldCheck, CheckCircle2, Search, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { differenceInHours, differenceInCalendarDays, format, formatDistanceToNowStrict } from "date-fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/crm/complaints")({ component: ComplaintsPage });

const SEV_TONE: Record<string, string> = {
  critical: "bg-red-500/15 text-red-700",
  high: "bg-orange-500/15 text-orange-700",
  medium: "bg-amber-500/15 text-amber-700",
  low: "bg-slate-500/15 text-slate-700",
};
/** Default resolution SLA by severity (hours). Editable per ticket. */
const SLA_BY_SEV: Record<string, number> = { critical: 4, high: 24, medium: 48, low: 72 };
const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
const NONE = "__none__";

const blank = () => ({ subject: "", description: "", severity: "medium", status: "open", client_id: null, project_id: null, site_name: "", quotation_id: null, invoice_id: null, sla_hours: 48, dlp_end_date: "", resolution: "" });

type SlaState = { label: string; cls: string; icon: any; pct: number };
function slaState(r: any): SlaState | null {
  if (!r.raised_at) return null;
  const raised = new Date(r.raised_at);
  const due = r.sla_due_at ? new Date(r.sla_due_at) : new Date(raised.getTime() + Number(r.sla_hours || 48) * 3600_000);
  const closed = r.status === "resolved" || r.status === "closed";
  const end = closed && r.resolved_at ? new Date(r.resolved_at) : new Date();
  const total = Math.max(1, due.getTime() - raised.getTime());
  const used = Math.max(0, end.getTime() - raised.getTime());
  const pct = Math.min(100, Math.round((used / total) * 100));
  if (closed) return end <= due
    ? { label: "Met", cls: "bg-emerald-500/10 text-emerald-700", icon: CheckCircle2, pct }
    : { label: "Breached", cls: "bg-red-500/10 text-red-700", icon: AlertTriangle, pct };
  const left = differenceInHours(due, end);
  if (left < 0) return { label: `Breached ${formatDistanceToNowStrict(due)} ago`, cls: "bg-red-500/10 text-red-700", icon: AlertTriangle, pct };
  if (pct >= 75) return { label: `${left}h left`, cls: "bg-amber-500/10 text-amber-700", icon: Clock, pct };
  return { label: `${left}h left`, cls: "bg-sky-500/10 text-sky-700", icon: Clock, pct };
}
function dlpState(r: any) {
  if (!r.dlp_end_date) return null;
  const days = differenceInCalendarDays(new Date(r.dlp_end_date), new Date());
  if (days < 0) return { label: "DLP expired", cls: "bg-slate-500/10 text-slate-600" };
  if (days <= 30) return { label: `DLP ends in ${days}d`, cls: "bg-amber-500/10 text-amber-700" };
  return { label: `Under DLP · ${days}d left`, cls: "bg-emerald-500/10 text-emerald-700" };
}

function ComplaintsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>(blank());
  const [filter, setFilter] = useState("open");
  const [q, setQ] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["complaints"],
    queryFn: async () => (await supabase.from("complaints").select("*,clients(name),projects(name)").order("raised_at", { ascending: false })).data ?? [],
  });
  // Columns from migration 20261025093000 — until it is applied, the new fields are hidden and a banner explains.
  const hasCols = (rows as any[]).length === 0 || "sla_hours" in (rows as any[])[0];

  const { data: clients = [] } = useQuery({ queryKey: ["clients-min"], queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [] });
  const { data: projects = [] } = useQuery({ queryKey: ["proj-min"], queryFn: async () => (await supabase.from("projects").select("id,name,client_id,location").order("name")).data ?? [] });
  const { data: quotes = [] } = useQuery({ queryKey: ["quotes-min"], queryFn: async () => (await supabase.from("quotations").select("id,quote_no,title,client_id,total,quote_date").order("quote_date", { ascending: false }).limit(300)).data ?? [], enabled: hasCols });
  const { data: invoices = [] } = useQuery({ queryKey: ["inv-min"], queryFn: async () => (await supabase.from("gst_invoices").select("id,invoice_no,client_id,total,invoice_date,project_id").order("invoice_date", { ascending: false }).limit(300)).data ?? [], enabled: hasCols });

  const save = useMutation({
    mutationFn: async (c: any) => {
      if (!c.subject?.trim()) throw new Error("Subject required");
      const { id, clients: _c, projects: _p, ...p } = c;
      if (!id) { p.channel = "internal"; }
      p.site_name = p.site_name?.trim() || null;
      p.dlp_end_date = p.dlp_end_date || null;
      p.resolution = p.resolution?.trim() || null;
      p.sla_hours = Number(p.sla_hours || SLA_BY_SEV[p.severity] || 48);
      if ((p.status === "resolved" || p.status === "closed") && !p.resolved_at) p.resolved_at = new Date().toISOString();
      if (!id) p.raised_at = new Date().toISOString();
      if (!hasCols) for (const k of ["site_name", "quotation_id", "invoice_id", "sla_hours", "sla_due_at", "dlp_end_date", "assigned_to", "resolution", "ticket_no"]) delete p[k];
      const { error } = id ? await supabase.from("complaints").update(p).eq("id", id) : await supabase.from("complaints").insert(p);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["complaints"] }); qc.invalidateQueries({ queryKey: ["crm-kpis"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const openAtt = async (path: string) => {
    const { data, error } = await supabase.storage.from("client-tickets").createSignedUrl(path, 600);
    if (error || !data?.signedUrl) { toast.error("Could not open file"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const list = useMemo(() => (rows as any[]).filter((r) => {
    if (filter === "client" && r.channel !== "client_portal") return false;
    if (filter === "open" && (r.status === "resolved" || r.status === "closed")) return false;
    if (filter === "breached" && slaState(r)?.label.startsWith("Breached") !== true) return false;
    if (filter === "closed" && !(r.status === "resolved" || r.status === "closed")) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [r.subject, r.ticket_no, r.clients?.name, r.site_name, r.projects?.name].some((v) => v?.toLowerCase().includes(s));
  }), [rows, filter, q]);

  const k = {
    open: (rows as any[]).filter((r) => r.status !== "resolved" && r.status !== "closed").length,
    breached: (rows as any[]).filter((r) => slaState(r)?.label.startsWith("Breached")).length,
    dueSoon: (rows as any[]).filter((r) => { const s = slaState(r); return s && !s.label.startsWith("Breached") && s.pct >= 75 && r.status !== "resolved" && r.status !== "closed"; }).length,
    underDlp: (rows as any[]).filter((r) => r.dlp_end_date && new Date(r.dlp_end_date) >= new Date()).length,
  };

  const clientQuotes = (quotes as any[]).filter((x) => !edit.client_id || x.client_id === edit.client_id);
  const clientInvoices = (invoices as any[]).filter((x) => !edit.client_id || x.client_id === edit.client_id);
  const clientProjects = (projects as any[]).filter((x) => !edit.client_id || x.client_id === edit.client_id);

  return (
    <div>
      <PageHeader title="Service Tickets" subtitle="Complaints & after-sales tickets per client site — with SLA clock and DLP tracking."
        action={<Button onClick={() => { setEdit(blank()); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New ticket</Button>} />

      {!hasCols && (
        <Card className="mb-4 border-amber-500/40 bg-amber-500/5"><CardContent className="p-3 text-sm flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div><div className="font-medium">Site, quote / bill references, SLA and DLP are not enabled yet.</div>
            <div className="text-xs text-muted-foreground">Run <span className="font-mono">supabase/migrations/20261025093000_complaints_sla_dlp.sql</span> in the Supabase SQL editor. Tickets keep working meanwhile.</div></div>
        </CardContent></Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Open tickets" value={k.open} icon={Headphones} />
        <Kpi label="SLA breached" value={k.breached} icon={AlertTriangle} tone={k.breached ? "danger" : undefined} />
        <Kpi label="Due within 25% of SLA" value={k.dueSoon} icon={Clock} tone={k.dueSoon ? "warn" : undefined} />
        <Kpi label="Sites under DLP" value={k.underDlp} icon={ShieldCheck} tone="ok" />
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ticket, client, site, subject…" className="pl-8" />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="client">Raised by clients</SelectItem>
            <SelectItem value="breached">SLA breached</SelectItem>
            <SelectItem value="closed">Resolved / closed</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable rows={list} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No tickets."} primaryColumn="subject"
        onRowClick={(r) => { setEdit({ ...blank(), ...r, sla_hours: r.sla_hours ?? SLA_BY_SEV[r.severity] ?? 48 }); setOpen(true); }}
        columns={[
          { key: "subject", header: "Ticket", cell: (r) => (
            <div>
              <div className="font-medium flex items-center gap-1.5">{r.subject}{r.channel === "client_portal" && <Badge className="bg-sky-500/15 text-sky-700 text-[9px] px-1 py-0">CLIENT</Badge>}{Array.isArray(r.attachments) && r.attachments.length > 0 && <Paperclip className="h-3 w-3 text-muted-foreground" />}</div>
              <div className="text-xs text-muted-foreground">{r.ticket_no ? <span className="font-mono">{r.ticket_no} · </span> : null}{r.clients?.name ?? "—"}{r.site_name ? ` · ${r.site_name}` : r.projects?.name ? ` · ${r.projects.name}` : ""}</div>
            </div>
          )},
          { key: "sev", header: "Severity", cell: (r) => <Badge className={cn("capitalize", SEV_TONE[r.severity ?? "medium"])}>{r.severity}</Badge> },
          { key: "sla", header: "SLA", cell: (r) => { const s = slaState(r); if (!s) return "—"; const I = s.icon; return (
            <div className="min-w-[120px]">
              <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium", s.cls)}><I className="h-3 w-3" />{s.label}</span>
              <div className="h-1 mt-1 rounded bg-muted overflow-hidden"><div className={cn("h-full", s.pct >= 100 ? "bg-red-500" : s.pct >= 75 ? "bg-amber-500" : "bg-sky-500")} style={{ width: `${s.pct}%` }} /></div>
            </div>
          ); } },
          { key: "dlp", header: "DLP", cell: (r) => { const d = dlpState(r); return d ? <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", d.cls)}>{d.label}</span> : <span className="text-xs text-muted-foreground">—</span>; }, hideOnMobile: true },
          { key: "refs", header: "Quote / Bill", cell: (r) => {
            const qn = (quotes as any[]).find((x) => x.id === r.quotation_id)?.quote_no;
            const inv = (invoices as any[]).find((x) => x.id === r.invoice_id)?.invoice_no;
            return <div className="text-xs font-mono">{qn ?? "—"}<br />{inv ?? "—"}</div>;
          }, hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{String(r.status).replace("_", " ")}</Badge> },
          { key: "raised", header: "Raised", cell: (r) => <span className="text-xs">{r.raised_at ? format(new Date(r.raised_at), "dd MMM HH:mm") : "—"}</span>, hideOnMobile: true },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent size="lg">
        <DrawerHeader><DrawerTitle>{edit.id ? `Ticket ${edit.ticket_no ?? ""}` : "New ticket"}</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          <Field label="Subject *"><Input value={edit.subject ?? ""} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} /></Field>
          <Field label="Description"><Textarea rows={3} value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>

          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Client">
              <Select value={edit.client_id ?? NONE} onValueChange={(v) => setEdit({ ...edit, client_id: v === NONE ? null : v, quotation_id: null, invoice_id: null, project_id: null })}>
                <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                <SelectContent><SelectItem value={NONE}>—</SelectItem>{(clients as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Severity">
              <Select value={edit.severity ?? "medium"} onValueChange={(v) => setEdit({ ...edit, severity: v, sla_hours: edit.id ? edit.sla_hours : SLA_BY_SEV[v] })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{Object.keys(SLA_BY_SEV).map((s) => <SelectItem key={s} value={s} className="capitalize">{s} · {SLA_BY_SEV[s]}h SLA</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>

          {hasCols && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Site / location"><Input value={edit.site_name ?? ""} onChange={(e) => setEdit({ ...edit, site_name: e.target.value })} placeholder="e.g. Ahmedabad plant, Block B" /></Field>
                <Field label="Project (optional)">
                  <Select value={edit.project_id ?? NONE} onValueChange={(v) => { const p = (projects as any[]).find((x) => x.id === v); setEdit({ ...edit, project_id: v === NONE ? null : v, site_name: edit.site_name || p?.location || "" }); }}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent><SelectItem value={NONE}>—</SelectItem>{clientProjects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Quotation reference">
                  <Select value={edit.quotation_id ?? NONE} onValueChange={(v) => setEdit({ ...edit, quotation_id: v === NONE ? null : v })}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent><SelectItem value={NONE}>—</SelectItem>{clientQuotes.map((x) => <SelectItem key={x.id} value={x.id}>{x.quote_no}{x.title ? ` · ${x.title}` : ""} · ₹{Number(x.total || 0).toLocaleString("en-IN")}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
                <Field label="Sales bill reference">
                  <Select value={edit.invoice_id ?? NONE} onValueChange={(v) => setEdit({ ...edit, invoice_id: v === NONE ? null : v })}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent><SelectItem value={NONE}>—</SelectItem>{clientInvoices.map((x) => <SelectItem key={x.id} value={x.id}>{x.invoice_no} · {x.invoice_date ?? ""} · ₹{Number(x.total || 0).toLocaleString("en-IN")}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="SLA (hours)"><Input type="number" min={1} value={edit.sla_hours ?? 48} onChange={(e) => setEdit({ ...edit, sla_hours: Number(e.target.value) })} /></Field>
                <Field label="DLP end date"><Input type="date" value={edit.dlp_end_date ?? ""} onChange={(e) => setEdit({ ...edit, dlp_end_date: e.target.value })} /></Field>
                <Field label="Status">
                  <Select value={edit.status ?? "open"} onValueChange={(v) => setEdit({ ...edit, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace("_", " ")}</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              </div>
              {edit.id && (() => { const s = slaState(edit); const d = dlpState(edit); return (s || d) ? (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {s && <span className={cn("rounded px-2 py-1 font-medium", s.cls)}>SLA: {s.label} · due {edit.sla_due_at ? format(new Date(edit.sla_due_at), "dd MMM HH:mm") : "—"}</span>}
                  {d && <span className={cn("rounded px-2 py-1 font-medium", d.cls)}>{d.label}</span>}
                </div>
              ) : null; })()}
              {Array.isArray(edit.attachments) && edit.attachments.length > 0 && (
                <div className="space-y-1">
                  <Label>Client attachments</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {edit.attachments.map((a: any, i: number) => (
                      <button key={i} type="button" onClick={() => openAtt(a.path)} className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:border-primary/50 hover:text-primary"><Paperclip className="h-3 w-3" />{a.kind === "invoice" ? "Invoice" : a.kind === "po" ? "SO / PO" : "File"}: {a.name}</button>
                    ))}
                  </div>
                </div>
              )}
              <Field label="Resolution notes"><Textarea rows={2} value={edit.resolution ?? ""} onChange={(e) => setEdit({ ...edit, resolution: e.target.value })} placeholder="What was done to resolve; parts replaced; visit date…" /></Field>
            </>
          )}
          {!hasCols && (
            <Field label="Status">
              <Select value={edit.status ?? "open"} onValueChange={(v) => setEdit({ ...edit, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace("_", " ")}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          )}
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => save.mutate(edit)} disabled={save.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}

function Kpi({ label, value, icon: Icon, tone }: { label: string; value: number; icon: any; tone?: "ok" | "warn" | "danger" }) {
  const ring = tone === "warn" ? "border-amber-500/30 bg-amber-500/5" : tone === "danger" ? "border-red-500/30 bg-red-500/5" : tone === "ok" ? "border-emerald-500/30 bg-emerald-500/5" : "";
  return (
    <Card className={ring}><CardContent className="p-3 flex items-center justify-between">
      <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardContent></Card>
  );
}
function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
