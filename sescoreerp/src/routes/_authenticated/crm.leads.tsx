import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Trophy, X, ArrowRight, FileText, Building2, Compass, Zap, ShieldCheck, ClipboardList, HardHat, Landmark, Boxes, Tag, AlertTriangle, Search } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Upload, Radio } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { ImportDrawer } from "@/components/import/import-drawer";
import { LeadSourcesDrawer } from "@/components/crm/lead-sources-drawer";
import { LEAD_FIELDS, importLeads } from "@/lib/crm-import";

export const Route = createFileRoute("/_authenticated/crm/leads")({ component: LeadsPage });

const STAGES = ["new", "qualified", "quoted", "won", "lost"] as const;
type Stage = typeof STAGES[number];

/** Lead categories — replaces the old Consultants page. Keep in sync with the DB check constraint. */
export const LEAD_TYPES = [
  { key: "client", label: "Clients / End customers", short: "Client", icon: Building2, cls: "bg-sky-500/10 text-sky-700 border-sky-500/30" },
  { key: "architect", label: "Architects", short: "Architect", icon: Compass, cls: "bg-violet-500/10 text-violet-700 border-violet-500/30" },
  { key: "mep", label: "MEP consultants", short: "MEP", icon: Zap, cls: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  { key: "security_elv", label: "Security / ELV consultants", short: "Security / ELV", icon: ShieldCheck, cls: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" },
  { key: "pmc", label: "PMC / Project consultants", short: "PMC", icon: ClipboardList, cls: "bg-teal-500/10 text-teal-700 border-teal-500/30" },
  { key: "contractor", label: "Contractors / EPC", short: "Contractor", icon: HardHat, cls: "bg-orange-500/10 text-orange-700 border-orange-500/30" },
  { key: "govt", label: "Government / PSU", short: "Govt / PSU", icon: Landmark, cls: "bg-slate-500/10 text-slate-700 border-slate-500/30" },
  { key: "oem", label: "OEMs / Vendor partners", short: "OEM", icon: Boxes, cls: "bg-pink-500/10 text-pink-700 border-pink-500/30" },
  { key: "other", label: "Other", short: "Other", icon: Tag, cls: "bg-zinc-500/10 text-zinc-700 border-zinc-500/30" },
] as const;
type LeadType = (typeof LEAD_TYPES)[number]["key"];

/** Where the lead came from (category) — the person / channel name goes in `source`. */
export const SOURCE_TYPES = [
  { key: "field_employee", label: "Field employee" },
  { key: "contract_employee", label: "Contractual employee" },
  { key: "director", label: "Director / management" },
  { key: "third_party_agent", label: "Third-party agent" },
  { key: "social_media", label: "Social media" },
  { key: "referral", label: "Client referral" },
  { key: "tender_portal", label: "Tender portal (GeM / eProc)" },
  { key: "website", label: "Website / IndiaMART / JustDial" },
  { key: "walk_in", label: "Walk-in / cold call" },
  { key: "other", label: "Other" },
] as const;
const sourceLabel = (k: string | null | undefined) => SOURCE_TYPES.find((s) => s.key === k)?.label ?? null;
const typeOf = (k: string | null | undefined) => LEAD_TYPES.find((t) => t.key === k) ?? LEAD_TYPES[LEAD_TYPES.length - 1];

function LeadsPage() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<any>({ company: "", stage: "new", lead_type: "client" });
  const [type, setType] = useState<"all" | LeadType>("all");
  const [q, setQ] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const { hasRole } = useAuth();
  // Same roles the leads table lets write (leads_w policy).
  const canWrite = hasRole(["super_admin", "admin", "tender_manager"]);

  const { data: leads = [] } = useQuery({ queryKey: ["leads"], queryFn: async () => (await supabase.from("leads").select("*").order("updated_at", { ascending: false })).data ?? [] });

  // The `lead_type` column arrives with migration 20261025090000. Until it is applied the page still
  // works — categories are simply hidden and a banner tells the admin what to run.
  const hasTypeColumn = (leads as any[]).length === 0 || "lead_type" in (leads as any[])[0];
  const hasSourceType = (leads as any[]).length === 0 || "source_type" in (leads as any[])[0];

  const counts = useMemo(() => {
    const c: Record<string, { n: number; value: number }> = { all: { n: 0, value: 0 } };
    for (const t of LEAD_TYPES) c[t.key] = { n: 0, value: 0 };
    for (const l of leads as any[]) {
      const openLead = l.stage !== "won" && l.stage !== "lost";
      const k = typeOf(l.lead_type).key;
      c.all.n++; c[k].n++;
      if (openLead) { c.all.value += Number(l.est_value ?? 0); c[k].value += Number(l.est_value ?? 0); }
    }
    return c;
  }, [leads]);

  const visible = useMemo(() => (leads as any[]).filter((l) => {
    if (type !== "all" && typeOf(l.lead_type).key !== type) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [l.company, l.contact_name, l.email, l.phone, l.source].some((v) => v?.toLowerCase().includes(s));
  }), [leads, type, q]);

  const grouped = useMemo(() => {
    const g: Record<Stage, any[]> = { new: [], qualified: [], quoted: [], won: [], lost: [] };
    visible.forEach((l) => { (g[l.stage as Stage] ?? g.new).push(l); });
    return g;
  }, [visible]);

  const save = useMutation({
    mutationFn: async (l: any) => {
      if (!l.company?.trim()) throw new Error("Company required");
      const { id, ...p } = l;
      if (!hasTypeColumn) delete p.lead_type;
      if (!hasSourceType) delete p.source_type;
      if (!id && !p.source_type) throw new Error("Select where this lead came from (source type)");
      if (!id && !p.source?.trim()) throw new Error("Enter the source name — who or which channel brought this lead");
      const { error } = id ? await supabase.from("leads").update(p).eq("id", id) : await supabase.from("leads").insert(p);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); setOpen(false); qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["crm-kpis"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const moveStage = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: Stage }) => {
      const { error } = await supabase.from("leads").update({ stage }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leads"] }),
  });

  const convert = useMutation({
    mutationFn: async (lead: any) => {
      const t = typeOf(lead.lead_type);
      const { data: client, error } = await supabase.from("clients").insert({
        name: lead.company, contact_person: lead.contact_name, phone: lead.phone, email: lead.email,
        notes: `Converted from lead (${t.label}). Source: ${lead.source ?? "—"}`, client_type: t.key === "govt" ? "Government" : "Private",
      }).select().single();
      if (error) throw error;
      await supabase.from("interactions").insert({ entity_type: "client", entity_id: client.id, channel: "system", summary: `Converted from ${t.short} lead (est. ₹${lead.est_value ?? 0})` });
      await supabase.from("leads").update({ stage: "won" }).eq("id", lead.id);
    },
    onSuccess: () => { toast.success("Converted to client"); qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["clients"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const openNew = () => { setEdit({ company: "", stage: "new", lead_type: type === "all" ? "client" : type }); setOpen(true); };
  const current = type === "all" ? null : typeOf(type);

  return (
    <div>
      <PageHeader
        title="Lead Pipeline"
        subtitle={current ? `${current.label} — click a card to advance the stage. Win = convert to client.` : "All lead categories — click a card to advance the stage. Win = convert to client."}
        action={<div className="flex flex-wrap gap-2">
          {canWrite && <Button variant="outline" onClick={() => setSourcesOpen(true)}><Radio className="h-4 w-4 mr-2" />Lead sources</Button>}
          {canWrite && <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4 mr-2" />Bulk upload</Button>}
          <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />New {current ? current.short.toLowerCase() : ""} lead</Button>
        </div>}
      />

      <ImportDrawer open={importOpen} onOpenChange={(o) => { setImportOpen(o); if (!o) { qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["crm-kpis"] }); } }}
        title="Bulk upload leads" templateName="leads-import-template.xlsx" fields={LEAD_FIELDS}
        description={<>Upload leads from Excel or CSV: exports from IndiaMART, JustDial, Facebook / Instagram / LinkedIn lead forms, exhibitions or your old CRM. Leads whose phone or email already exists are skipped.{current ? <> Rows without a lead type go to <b>{current.label}</b>.</> : null}</>}
        help="Lead type and source type accept plain words (e.g. Architect, MEP, Facebook, IndiaMART, Referral). Values like 4.5L or 1.2 Cr are understood."
        onImport={(rows, progress) => importLeads(rows, progress, { leadTypes: LEAD_TYPES, sourceTypes: SOURCE_TYPES, defaultLeadType: type === "all" ? "client" : type })} />

      <LeadSourcesDrawer open={sourcesOpen} onOpenChange={(o) => { setSourcesOpen(o); if (!o) qc.invalidateQueries({ queryKey: ["leads"] }); }} leadTypes={LEAD_TYPES} />

      {!hasTypeColumn && (
        <Card className="mb-4 border-amber-500/40 bg-amber-500/5">
          <CardContent className="p-3 text-sm flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium">Lead categories are not enabled yet.</div>
              <div className="text-xs text-muted-foreground">Run migration <span className="font-mono">supabase/migrations/20261025090000_leads_lead_type.sql</span> in the Supabase SQL editor to add the <span className="font-mono">lead_type</span> column. The pipeline keeps working meanwhile.</div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Category tabs — one per lead type, with open count and pipeline value */}
      {hasTypeColumn && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3 -mx-1 px-1">
          <TypeTab active={type === "all"} onClick={() => setType("all")} icon={Tag} label="All leads" n={counts.all.n} value={counts.all.value} />
          {LEAD_TYPES.map((t) => (
            <TypeTab key={t.key} active={type === t.key} onClick={() => setType(t.key)} icon={t.icon} label={t.label} n={counts[t.key].n} value={counts[t.key].value} />
          ))}
        </div>
      )}

      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, contact, phone, source…" className="pl-8" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {STAGES.map((s) => (
          <div key={s} className="space-y-2">
            <div className="text-xs uppercase font-semibold text-muted-foreground tracking-wider px-1 flex items-center justify-between">
              <span>{s}</span><span>{grouped[s].length}</span>
            </div>
            <div className="space-y-2 min-h-[100px]">
              {grouped[s].length === 0 && s === "new" && visible.length === 0 && (
                <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground text-center">
                  No {current ? current.label.toLowerCase() : "leads"} yet.
                  <button type="button" className="block mx-auto mt-1 text-primary hover:underline" onClick={openNew}>Add one →</button>
                </div>
              )}
              {grouped[s].map((l) => {
                const t = typeOf(l.lead_type);
                return (
                  <Card key={l.id} className="cursor-pointer hover:border-primary/40" onClick={() => { setEdit(l); setOpen(true); }}>
                    <CardContent className="p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-medium text-sm leading-tight">{l.company}</div>
                        {hasTypeColumn && type === "all" && <Badge variant="outline" className={cn("text-[9px] px-1 py-0 shrink-0", t.cls)}>{t.short}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">{l.contact_name ?? "—"}{l.phone ? ` · ${l.phone}` : ""}</div>
                      {(l.source || l.source_type) && <div className="text-[10px] text-muted-foreground mt-0.5 truncate">via {sourceLabel(l.source_type) ?? "—"}{l.source ? ` · ${l.source}` : ""}</div>}
                      {l.est_value != null && <div className="text-xs font-semibold mt-1">₹{(Number(l.est_value) / 100000).toFixed(1)}L</div>}
                      {l.next_followup && <div className="text-[10px] text-muted-foreground mt-0.5">Follow-up {l.next_followup}</div>}
                      <div className="flex gap-1 mt-2">
                        {s !== "won" && s !== "lost" && (
                          <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" title="Advance stage" onClick={(e) => {
                            e.stopPropagation();
                            const idx = STAGES.indexOf(s);
                            moveStage.mutate({ id: l.id, stage: STAGES[idx + 1] });
                          }}><ArrowRight className="h-3 w-3" /></Button>
                        )}
                        {(s === "qualified" || s === "quoted") && (
                          <Button size="sm" variant="secondary" className="h-6 px-2 text-[10px]" onClick={(e) => { e.stopPropagation(); nav({ to: "/crm/quotations" }); }}>
                            <FileText className="h-3 w-3 mr-1" />Quote
                          </Button>
                        )}
                        {s === "quoted" && (
                          <Button size="sm" className="h-6 px-2 text-[10px]" onClick={(e) => { e.stopPropagation(); convert.mutate(l); }}>
                            <Trophy className="h-3 w-3 mr-1" />Convert
                          </Button>
                        )}
                        {s !== "lost" && s !== "won" && (
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" title="Mark lost" onClick={(e) => { e.stopPropagation(); moveStage.mutate({ id: l.id, stage: "lost" }); }}>
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <Drawer open={open} onOpenChange={setOpen}><DrawerContent>
        <DrawerHeader><DrawerTitle>{edit.id ? "Edit" : "New"} lead</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-3">
          {hasTypeColumn && (
            <Field label="Lead category *">
              <Select value={edit.lead_type ?? "client"} onValueChange={(v) => setEdit({ ...edit, lead_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEAD_TYPES.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field label="Company / Firm *"><Input value={edit.company ?? ""} onChange={(e) => setEdit({ ...edit, company: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Contact name"><Input value={edit.contact_name ?? ""} onChange={(e) => setEdit({ ...edit, contact_name: e.target.value })} /></Field>
            <Field label="Phone"><Input value={edit.phone ?? ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Email"><Input value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            {hasSourceType && (
              <Field label="Source type *">
                <Select value={edit.source_type ?? ""} onValueChange={(v) => setEdit({ ...edit, source_type: v })}>
                  <SelectTrigger><SelectValue placeholder="Where did it come from?" /></SelectTrigger>
                  <SelectContent>{SOURCE_TYPES.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            )}
            <Field label="Source name *"><Input value={edit.source ?? ""} onChange={(e) => setEdit({ ...edit, source: e.target.value })} placeholder="Person / agent / page / portal name" /></Field>
            <Field label="Est. value (₹)"><Input type="number" value={edit.est_value ?? ""} onChange={(e) => setEdit({ ...edit, est_value: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
            <Field label="Next follow-up"><Input type="date" value={edit.next_followup ?? ""} onChange={(e) => setEdit({ ...edit, next_followup: e.target.value || null })} /></Field>
            <Field label="Owner"><Input value={edit.owner ?? ""} onChange={(e) => setEdit({ ...edit, owner: e.target.value })} placeholder="Who is handling this" /></Field>
            <Field label="Stage">
              <Select value={edit.stage ?? "new"} onValueChange={(v) => setEdit({ ...edit, stage: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STAGES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Notes"><Textarea rows={3} value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="Specialty, projects handled, requirements…" /></Field>
        </DrawerBody>
        <DrawerFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => save.mutate(edit)} disabled={save.isPending}>Save</Button></DrawerFooter>
      </DrawerContent></Drawer>
    </div>
  );
}

function TypeTab({ active, onClick, icon: Icon, label, n, value }: { active: boolean; onClick: () => void; icon: any; label: string; n: number; value: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-lg border px-3 py-2 text-left transition-colors min-w-[150px]",
        active ? "border-primary bg-primary/5" : "bg-card hover:border-primary/40",
      )}
    >
      <div className="flex items-center gap-1.5 text-xs font-medium"><Icon className={cn("h-3.5 w-3.5", active ? "text-primary" : "text-muted-foreground")} />{label}</div>
      <div className="mt-0.5 text-[11px] text-muted-foreground"><span className="font-semibold text-foreground">{n}</span> lead{n === 1 ? "" : "s"}{value > 0 ? ` · ₹${(value / 100000).toFixed(1)}L open` : ""}</div>
    </button>
  );
}

function Field({ label, children }: any) { return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>; }
