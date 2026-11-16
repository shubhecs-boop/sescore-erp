import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { fmtINR } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/subcontractors/$id")({ component: SubconProfile });

const STATUSES = ["pending", "in_review", "approved", "rejected", "blacklisted"] as const;

function SubconProfile() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [form, setForm] = useState<any>(null);

  const { data: vendor } = useQuery({
    queryKey: ["sub", id],
    queryFn: async () => (await supabase.from("vendors").select("*").eq("id", id).maybeSingle()).data,
  });
  useEffect(() => { if (vendor) setForm(vendor); }, [vendor]);

  const { data: kyc = [] } = useQuery({
    queryKey: ["sub-kyc", id],
    queryFn: async () => (await supabase.from("vendor_kyc_docs").select("*").eq("vendor_id", id)).data ?? [],
  });

  const { data: wos = [] } = useQuery({
    queryKey: ["sub-wos", id],
    queryFn: async () => (await supabase.from("work_orders").select("*").eq("subcontractor_id", id).order("created_at", { ascending: false })).data ?? [],
  });

  const { data: bills = [] } = useQuery({
    queryKey: ["sub-bills", id],
    queryFn: async () => (await supabase.from("sc_ra_bills").select("*").eq("subcontractor_id", id).order("bill_date", { ascending: false })).data ?? [],
  });

  const { data: charges = [] } = useQuery({
    queryKey: ["sub-bc", id],
    queryFn: async () => (await supabase.from("sc_back_charges").select("*").eq("subcontractor_id", id)).data ?? [],
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload: any = {
        name: form.name,
        contact_person: form.contact_person,
        email: form.email,
        phone: form.phone,
        address: form.address,
        gstin: form.gstin,
        pan: form.pan,
        msme_no: form.msme_no,
        bank_account: form.bank_account,
        bank_ifsc: form.bank_ifsc,
        default_retention_pct: form.default_retention_pct,
        onboarding_status: form.onboarding_status,
        is_subcontractor: true,
        onboarded_at: form.onboarding_status === "approved" ? new Date().toISOString() : form.onboarded_at,
      };
      const { error } = await supabase.from("vendors").update(payload).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["sub", id] }); qc.invalidateQueries({ queryKey: ["subcontractors"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const totalBilled = (bills as any[]).reduce((s, b) => s + Number(b.this_certified || 0), 0);
  const totalRetention = (bills as any[]).reduce((s, b) => s + Number(b.retention_amount || 0), 0);
  const totalCharges = (charges as any[]).reduce((s, b) => s + Number(b.amount || 0), 0);

  if (!form) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <Link to="/subcontractors"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" />Back</Button></Link>
        <Link to="/subcontractors/$id/dashboard" params={{ id }}><Button variant="outline" size="sm">Performance dashboard</Button></Link>
      </div>
      <PageHeader title={form.name} subtitle={`Subcontractor onboarding & lifecycle`} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Stat label="Status"><Badge variant={form.onboarding_status === "approved" ? "default" : "outline"} className="capitalize">{form.onboarding_status}</Badge></Stat>
        <Stat label="Active WOs">{(wos as any[]).filter((w) => !["completed", "closed"].includes(w.status)).length}</Stat>
        <Stat label="Billed (this RA)">{fmtINR(totalBilled)}</Stat>
        <Stat label="Retention held">{fmtINR(totalRetention)}</Stat>
      </div>

      <Card className="mb-4">
        <CardContent className="p-4 space-y-3">
          <div className="text-sm font-semibold">Onboarding details</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Field label="Legal name"><Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Contact person"><Input value={form.contact_person ?? ""} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} /></Field>
            <Field label="Phone"><Input value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Email"><Input value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="GSTIN"><Input value={form.gstin ?? ""} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></Field>
            <Field label="PAN"><Input value={form.pan ?? ""} onChange={(e) => setForm({ ...form, pan: e.target.value })} /></Field>
            <Field label="MSME #"><Input value={form.msme_no ?? ""} onChange={(e) => setForm({ ...form, msme_no: e.target.value })} /></Field>
            <Field label="Bank A/C"><Input value={form.bank_account ?? ""} onChange={(e) => setForm({ ...form, bank_account: e.target.value })} /></Field>
            <Field label="IFSC"><Input value={form.bank_ifsc ?? ""} onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value })} /></Field>
            <Field label="Default retention %"><Input type="number" step="0.01" value={form.default_retention_pct ?? 5} onChange={(e) => setForm({ ...form, default_retention_pct: Number(e.target.value) })} /></Field>
            <Field label="Onboarding status">
              <select className="w-full h-9 rounded-md border bg-background px-2 text-sm capitalize" value={form.onboarding_status} onChange={(e) => setForm({ ...form, onboarding_status: e.target.value })}>
                {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </select>
            </Field>
            <Field label="Address"><Input value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}><Save className="h-4 w-4 mr-1" />Save</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-semibold">KYC documents ({kyc.length})</div>
            <Link to="/vendors" className="text-xs text-muted-foreground underline">Upload via Vendors →</Link>
          </div>
          {!kyc.length ? (
            <div className="text-xs text-muted-foreground py-3 flex items-center gap-2"><Upload className="h-4 w-4" /> No KYC docs uploaded yet</div>
          ) : (
            <div className="grid gap-1">
              {(kyc as any[]).map((d) => (
                <div key={d.id} className="text-xs flex items-center justify-between border-b py-1">
                  <span>{d.doc_type} · {d.doc_number ?? "—"}</span>
                  <span className="text-muted-foreground">expires {d.expiry_date ?? "—"}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="text-sm font-semibold mb-2">Work orders ({wos.length})</div>
          {!wos.length ? <div className="text-xs text-muted-foreground py-2">No work orders.</div> : (
            <div className="grid gap-1 text-xs">
              {(wos as any[]).map((w) => (
                <Link key={w.id} to="/projects/$projectId/work-orders" params={{ projectId: w.project_id }} className="flex items-center justify-between border-b py-1.5 hover:bg-accent/30 rounded px-1">
                  <span className="font-mono">{w.wo_no}</span>
                  <span className="capitalize"><Badge variant="outline">{w.status}</Badge></span>
                  <span className="font-mono">{fmtINR(w.value)}</span>
                </Link>
              ))}
            </div>
          )}
          <div className="mt-3 pt-3 border-t text-xs grid grid-cols-3 gap-3">
            <div><div className="text-muted-foreground">Open back-charges</div><div className="font-mono font-semibold">{fmtINR(totalCharges)}</div></div>
            <div><div className="text-muted-foreground">Bills submitted</div><div className="font-mono font-semibold">{bills.length}</div></div>
            <div><div className="text-muted-foreground">Retention held (lifetime)</div><div className="font-mono font-semibold">{fmtINR(totalRetention)}</div></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return <Card><CardContent className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold">{children}</div></CardContent></Card>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><Label className="text-xs">{label}</Label>{children}</div>;
}
