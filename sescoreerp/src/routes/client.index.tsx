import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle, DrawerDescription } from "@/components/detail-drawer";
import { Plus, Headphones, Upload, FileCheck2, X, Loader2, Clock, CheckCircle2, AlertTriangle, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { format, differenceInHours, differenceInCalendarDays } from "date-fns";
import { cn } from "@/lib/utils";
import { useClientCtx } from "./client";

export const Route = createFileRoute("/client/")({ component: ClientTickets });

const BUCKET = "client-tickets";
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
const SLA_BY_SEV: Record<string, number> = { critical: 4, high: 24, medium: 48, low: 72 };
type Att = { kind: "invoice" | "po" | "other"; path: string; name: string; size: number };
type Picked = { kind: Att["kind"]; file: File };

function ClientTickets() {
  const ctx = useClientCtx();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: "", description: "", site_name: "", severity: "medium" });
  const [files, setFiles] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const invRef = useRef<HTMLInputElement>(null);
  const poRef = useRef<HTMLInputElement>(null);
  const otherRef = useRef<HTMLInputElement>(null);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["client-tickets", ctx?.client_id],
    enabled: !!ctx,
    queryFn: async () => (await supabase.from("complaints").select("*").eq("client_id", ctx!.client_id).order("raised_at", { ascending: false })).data ?? [],
  });

  function pick(kind: Att["kind"], f: File | null) {
    if (!f) return;
    if (!ACCEPT.split(",").includes(f.type)) { toast.error("PDF or image only"); return; }
    if (f.size > 10 * 1024 * 1024) { toast.error("Max 10 MB per file"); return; }
    setFiles((xs) => [...xs.filter((x) => !(x.kind === kind && kind !== "other")), { kind, file: f }]);
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!ctx) throw new Error("Not linked to a client account");
      if (!form.subject.trim()) throw new Error("Please describe the issue in the subject");
      if (!files.some((f) => f.kind === "invoice") && !files.some((f) => f.kind === "po")) throw new Error("Attach the invoice or the SO / PO copy so we can verify SLA & DLP");
      setBusy(true);
      const attachments: Att[] = [];
      for (const p of files) {
        const path = `${ctx.client_id}/${Date.now()}-${p.kind}-${p.file.name.replace(/[^\w.-]+/g, "_")}`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, p.file, { contentType: p.file.type });
        if (error) throw new Error(`Upload failed (${p.file.name}): ${error.message}`);
        attachments.push({ kind: p.kind, path, name: p.file.name, size: p.file.size });
      }
      const { error } = await (supabase as any).from("complaints").insert({
        subject: form.subject.trim(), description: form.description.trim() || null, severity: form.severity, status: "open",
        client_id: ctx.client_id, site_name: form.site_name.trim() || null, sla_hours: SLA_BY_SEV[form.severity] ?? 48,
        raised_at: new Date().toISOString(), raised_by: ctx.user_id, channel: "client_portal", attachments,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Ticket raised — our service team has been notified"); setOpen(false); setForm({ subject: "", description: "", site_name: "", severity: "medium" }); setFiles([]); qc.invalidateQueries({ queryKey: ["client-tickets"] }); },
    onError: (e: any) => toast.error(e?.message ?? "Could not raise ticket"),
    onSettled: () => setBusy(false),
  });

  const openAtt = async (path: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
    if (error || !data?.signedUrl) { toast.error("Could not open file"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const openCount = (tickets as any[]).filter((t) => t.status !== "resolved" && t.status !== "closed").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Service tickets</h1>
          <p className="text-sm text-muted-foreground">Raise a complaint or service request for any of your sites. Attach the invoice or SO/PO copy — SLA and DLP are applied automatically.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" /> New ticket</Button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Open" value={openCount} icon={Headphones} />
        <Stat label="Resolved" value={(tickets as any[]).filter((t) => t.status === "resolved" || t.status === "closed").length} icon={CheckCircle2} />
        <Stat label="Total" value={tickets.length} icon={Clock} />
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : tickets.length === 0 ? (
        <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">No tickets yet. Click <b>New ticket</b> to raise your first service request.</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {(tickets as any[]).map((t) => {
            const s = slaInfo(t);
            const d = t.dlp_end_date ? differenceInCalendarDays(new Date(t.dlp_end_date), new Date()) : null;
            return (
              <Card key={t.id}><CardContent className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{t.subject}</div>
                    <div className="text-xs text-muted-foreground">{t.ticket_no ? <span className="font-mono">{t.ticket_no} · </span> : null}{t.site_name ? `${t.site_name} · ` : ""}raised {t.raised_at ? format(new Date(t.raised_at), "dd MMM yyyy HH:mm") : "—"}</div>
                    {t.description && <p className="text-sm mt-1.5 text-muted-foreground line-clamp-2">{t.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <Badge variant="outline" className="capitalize">{t.severity}</Badge>
                    <Badge variant="outline" className="capitalize">{String(t.status).replace("_", " ")}</Badge>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  {s && <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium", s.cls)}>{s.icon}{s.label}</span>}
                  {d != null && <span className={cn("rounded px-1.5 py-0.5 font-medium", d < 0 ? "bg-slate-500/10 text-slate-600" : "bg-emerald-500/10 text-emerald-700")}>{d < 0 ? "DLP expired" : `Under DLP · ${d}d left`}</span>}
                  {(t.attachments ?? []).map((a: Att, i: number) => (
                    <button key={i} type="button" onClick={() => openAtt(a.path)} className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:border-primary/50 hover:text-primary"><Paperclip className="h-3 w-3" />{a.kind === "invoice" ? "Invoice" : a.kind === "po" ? "SO / PO" : "File"}: {a.name}</button>
                  ))}
                </div>
                {t.resolution && <div className="mt-2 rounded-md bg-emerald-500/5 border border-emerald-500/20 p-2 text-xs"><b>Resolution:</b> {t.resolution}</div>}
              </CardContent></Card>
            );
          })}
        </div>
      )}

      <Drawer open={open} onOpenChange={(o) => { setOpen(o); if (!o) setFiles([]); }}>
        <DrawerContent size="lg">
          <DrawerHeader><DrawerTitle>New service ticket</DrawerTitle><DrawerDescription>Tell us the site and the problem. Attach your invoice or SO/PO copy — we use it to apply the right SLA and check the defect-liability period.</DrawerDescription></DrawerHeader>
          <DrawerBody className="space-y-4">
            <Field label="What is the problem? *"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="e.g. CCTV camera 4 at main gate not recording" /></Field>
            <Field label="Details"><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="When did it start, what have you noticed, who to contact on site…" /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Site / location *"><Input value={form.site_name} onChange={(e) => setForm({ ...form, site_name: e.target.value })} placeholder="e.g. Ahmedabad plant, Block B" /></Field>
              <Field label="Urgency">
                <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="critical">Critical — site stopped / safety (4h)</SelectItem>
                    <SelectItem value="high">High — major function down (24h)</SelectItem>
                    <SelectItem value="medium">Medium — partial issue (48h)</SelectItem>
                    <SelectItem value="low">Low — cosmetic / query (72h)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="rounded-lg border p-3 space-y-2">
              <div className="text-sm font-medium">Attachments <span className="text-xs text-muted-foreground font-normal">(invoice or SO/PO copy required)</span></div>
              <input ref={invRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick("invoice", e.target.files?.[0] ?? null)} />
              <input ref={poRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick("po", e.target.files?.[0] ?? null)} />
              <input ref={otherRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick("other", e.target.files?.[0] ?? null)} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => invRef.current?.click()}><Upload className="h-3.5 w-3.5 mr-1" /> Invoice copy</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => poRef.current?.click()}><Upload className="h-3.5 w-3.5 mr-1" /> SO / PO copy</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => otherRef.current?.click()}><Upload className="h-3.5 w-3.5 mr-1" /> Photo / other</Button>
              </div>
              {files.length > 0 && (
                <div className="space-y-1">
                  {files.map((p, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs rounded-md border px-2 py-1.5">
                      <FileCheck2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span className="font-medium shrink-0">{p.kind === "invoice" ? "Invoice" : p.kind === "po" ? "SO / PO" : "File"}:</span>
                      <span className="truncate flex-1">{p.file.name}</span>
                      <button type="button" onClick={() => setFiles((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate()} disabled={busy || create.isPending}>{busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}{busy ? "Uploading…" : "Raise ticket"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function slaInfo(t: any) {
  if (!t.raised_at) return null;
  const due = t.sla_due_at ? new Date(t.sla_due_at) : new Date(new Date(t.raised_at).getTime() + Number(t.sla_hours || 48) * 3600_000);
  const closed = t.status === "resolved" || t.status === "closed";
  if (closed) return { label: "Resolved", cls: "bg-emerald-500/10 text-emerald-700", icon: <CheckCircle2 className="h-3 w-3" /> };
  const left = differenceInHours(due, new Date());
  if (left < 0) return { label: `Response overdue by ${Math.abs(left)}h`, cls: "bg-red-500/10 text-red-700", icon: <AlertTriangle className="h-3 w-3" /> };
  return { label: `Response due in ${left}h (by ${format(due, "dd MMM HH:mm")})`, cls: "bg-sky-500/10 text-sky-700", icon: <Clock className="h-3 w-3" /> };
}
function Stat({ label, value, icon: Icon }: any) {
  return <Card><CardContent className="p-3 flex items-center justify-between"><div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold">{value}</div></div><Icon className="h-5 w-5 text-muted-foreground" /></CardContent></Card>;
}
function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
