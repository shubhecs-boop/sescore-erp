import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Save } from "lucide-react";
import { PhotoGallery } from "@/components/photo-gallery";
import { DocumentList } from "@/components/document-list";
import { depreciationSchedule, inr } from "@/lib/depreciation";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/equipment/$equipmentId")({ component: EquipmentDetail });

function EquipmentDetail() {
  const { equipmentId } = Route.useParams();
  const [eq, setEq] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [fuel, setFuel] = useState<any[]>([]);
  const [maint, setMaint] = useState<any[]>([]);
  const [brk, setBrk] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const [{ data: e }, { data: a }, { data: f }, { data: m }, { data: b }, { data: t }] = await Promise.all([
        supabase.from("equipment").select("*").eq("id", equipmentId).maybeSingle(),
        supabase.from("equipment_assignments").select("*,projects(name),employees(full_name)").eq("equipment_id", equipmentId).order("assigned_from", { ascending: false }),
        supabase.from("equipment_fuel_logs").select("*,projects(name)").eq("equipment_id", equipmentId).order("log_date", { ascending: false }).limit(20),
        supabase.from("equipment_maintenance").select("*").eq("equipment_id", equipmentId).order("scheduled_date", { ascending: false }).limit(20),
        supabase.from("equipment_breakdowns").select("*").eq("equipment_id", equipmentId).order("reported_at", { ascending: false }).limit(20),
        supabase.from("equipment_transfers").select("transfer_no,status,from_project_id,to_project_id,created_at,received_at").eq("equipment_id", equipmentId).order("created_at", { ascending: false }).limit(50),
      ]);
      setEq(e); setAssignments(a || []); setFuel(f || []); setMaint(m || []); setBrk(b || []); setTransfers(t || []);
    })();
  }, [equipmentId]);

  if (!eq) return <div className="text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link to="/equipment"><Button variant="ghost" size="sm"><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button></Link>
        <Link to="/equipment/$equipmentId/costing" params={{ equipmentId }}>
          <Button size="sm" variant="outline">Hourly costing</Button>
        </Link>
      </div>

      <Card>
        <CardContent className="p-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-muted-foreground">{eq.code}</div>
            <div className="text-2xl font-bold">{eq.name}</div>
            <div className="text-sm text-muted-foreground capitalize">{eq.category} · {eq.ownership} {eq.make && `· ${eq.make} ${eq.model || ""}`}</div>
            {eq.reg_no && <div className="text-sm">Reg: {eq.reg_no}</div>}
          </div>
          <div className="text-right">
            <Badge>{eq.current_status}</Badge>
            <div className="text-sm mt-2">{eq.hour_meter_reading} hrs</div>
            {eq.purchase_cost && <div className="text-xs text-muted-foreground">Cost ₹{Number(eq.purchase_cost).toLocaleString("en-IN")}</div>}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="photos">Photos</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="assignments">Assignment history</TabsTrigger>
          <TabsTrigger value="depreciation">Depreciation</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Recent fuel</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {fuel.length === 0 && <div className="text-sm text-muted-foreground">No fuel logs.</div>}
                {fuel.map((f) => (
                  <div key={f.id} className="text-sm flex justify-between border-b py-1 last:border-0">
                    <span>{f.log_date} · {Number(f.litres).toFixed(1)}L</span>
                    <span className="text-muted-foreground">{f.amount ? `₹${Number(f.amount).toLocaleString("en-IN")}` : "—"}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Maintenance history</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {maint.length === 0 && <div className="text-sm text-muted-foreground">None.</div>}
                {maint.map((m) => (
                  <div key={m.id} className="text-sm flex justify-between border-b py-1 last:border-0">
                    <span>{m.scheduled_date || m.performed_date} · {m.type}</span>
                    <Badge variant="outline">{m.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base">Breakdowns</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {brk.length === 0 && <div className="text-sm text-muted-foreground">None.</div>}
                {brk.map((b) => (
                  <div key={b.id} className="text-sm border-b py-2 last:border-0 space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium capitalize">{b.severity}</span>
                      <span className="text-xs text-muted-foreground">{b.resolved_at ? "resolved" : "active"}</span>
                    </div>
                    <div className="text-xs text-muted-foreground line-clamp-1">{b.description}</div>
                    {(b.photos?.length ?? 0) > 0 && (
                      <PhotoGallery paths={b.photos} folder={`breakdowns/${b.id}`} onChange={() => {}} readOnly />
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="photos">
          <Card>
            <CardHeader><CardTitle className="text-base">Photos</CardTitle></CardHeader>
            <CardContent>
              <PhotoGallery
                paths={eq.photos ?? []}
                folder={`equipment/${eq.id}`}
                onChange={async (next) => {
                  const { error } = await supabase.from("equipment").update({ photos: next }).eq("id", eq.id);
                  if (error) { toast.error(error.message); return; }
                  setEq({ ...eq, photos: next });
                }}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardHeader><CardTitle className="text-base">Documents</CardTitle></CardHeader>
            <CardContent>
              <DocumentList
                paths={eq.documents ?? []}
                folder={`equipment/${eq.id}/docs`}
                onChange={async (next) => {
                  const { error } = await supabase.from("equipment").update({ documents: next }).eq("id", eq.id);
                  if (error) { toast.error(error.message); return; }
                  setEq({ ...eq, documents: next });
                }}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="assignments">
          <AssignmentsTab assignments={assignments} transfers={transfers} />
        </TabsContent>

        <TabsContent value="depreciation">
          <DepreciationTab eq={eq} onSaved={(patch) => setEq({ ...eq, ...patch })} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AssignmentsTab({ assignments, transfers }: { assignments: any[]; transfers: any[] }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Assignment history</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {assignments.length === 0 && <div className="text-sm text-muted-foreground">No assignments.</div>}
          {assignments.map((a) => {
            const days = (() => {
              const from = new Date(a.assigned_from);
              const to = a.assigned_to ? new Date(a.assigned_to) : new Date();
              return Math.max(1, Math.ceil((to.getTime() - from.getTime()) / 86400000));
            })();
            const hours = a.closing_hours != null && a.opening_hours != null
              ? Number(a.closing_hours) - Number(a.opening_hours) : null;
            return (
              <div key={a.id} className="text-sm border rounded p-2 space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium">{a.projects?.name || "—"}</span>
                  {!a.assigned_to && <Badge variant="default">Active</Badge>}
                </div>
                <div className="text-xs text-muted-foreground">
                  {a.assigned_from} → {a.assigned_to || "active"} · {days} day(s)
                </div>
                <div className="text-xs text-muted-foreground">
                  Operator: {a.employees?.full_name || "—"}
                  {hours != null && ` · ${hours.toFixed(1)} hrs run`}
                </div>
                {a.notes && <div className="text-xs">{a.notes}</div>}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Transfers</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {transfers.length === 0 && <div className="text-sm text-muted-foreground">No transfers.</div>}
          {transfers.map((t) => (
            <div key={t.transfer_no} className="text-sm flex justify-between border-b py-1 last:border-0">
              <span className="font-mono text-xs">{t.transfer_no}</span>
              <Badge variant="outline" className="capitalize">{t.status}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function DepreciationTab({ eq, onSaved }: { eq: any; onSaved: (patch: any) => void }) {
  const [form, setForm] = useState({
    purchase_cost: eq.purchase_cost ?? "",
    useful_life_years: eq.useful_life_years ?? "",
    salvage_value: eq.salvage_value ?? 0,
    depreciation_method: eq.depreciation_method ?? "straight_line",
    depreciation_start_date: eq.depreciation_start_date ?? eq.purchase_date ?? "",
  });
  const [saving, setSaving] = useState(false);

  const schedule = useMemo(() => depreciationSchedule({
    cost: Number(form.purchase_cost) || 0,
    salvage: Number(form.salvage_value) || 0,
    years: Number(form.useful_life_years) || 0,
    method: form.depreciation_method as any,
    startDate: form.depreciation_start_date || new Date(),
  }), [form]);

  async function save() {
    setSaving(true);
    const patch = {
      purchase_cost: form.purchase_cost === "" ? null : Number(form.purchase_cost),
      useful_life_years: form.useful_life_years === "" ? null : Number(form.useful_life_years),
      salvage_value: Number(form.salvage_value) || 0,
      depreciation_method: form.depreciation_method,
      depreciation_start_date: form.depreciation_start_date || null,
    };
    const { error } = await supabase.from("equipment").update(patch).eq("id", eq.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Depreciation settings saved");
    onSaved(patch);
  }

  const totalDep = schedule.reduce((s, r) => s + r.depreciation, 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Settings</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label>Purchase cost (₹)</Label>
            <Input type="number" value={form.purchase_cost ?? ""} onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Useful life (years)</Label>
            <Input type="number" value={form.useful_life_years ?? ""} onChange={(e) => setForm({ ...form, useful_life_years: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Salvage value (₹)</Label>
            <Input type="number" value={form.salvage_value ?? 0} onChange={(e) => setForm({ ...form, salvage_value: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Method</Label>
            <Select value={form.depreciation_method} onValueChange={(v) => setForm({ ...form, depreciation_method: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="straight_line">Straight-line</SelectItem>
                <SelectItem value="wdv">Written-down value</SelectItem>
                <SelectItem value="none">None</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Start date</Label>
            <Input type="date" value={form.depreciation_start_date ?? ""} onChange={(e) => setForm({ ...form, depreciation_start_date: e.target.value })} />
          </div>
          <div className="flex items-end">
            <Button onClick={save} disabled={saving}><Save className="w-4 h-4 mr-1" /> Save</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex justify-between items-center">
            <span>Schedule</span>
            {schedule.length > 0 && (
              <span className="text-xs font-normal text-muted-foreground">
                Total dep: {inr(totalDep)} · End book: {inr(schedule[schedule.length - 1].closing)}
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {schedule.length === 0 ? (
            <div className="text-sm text-muted-foreground">Set cost, useful life, and method to see the schedule.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b">
                    <th className="py-2 pr-4">Year</th>
                    <th className="py-2 pr-4">FY</th>
                    <th className="py-2 pr-4 text-right">Opening</th>
                    <th className="py-2 pr-4 text-right">Depreciation</th>
                    <th className="py-2 text-right">Closing</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.map((r) => (
                    <tr key={r.yearNo} className="border-b last:border-0">
                      <td className="py-2 pr-4">{r.yearNo}</td>
                      <td className="py-2 pr-4">{r.fyLabel}</td>
                      <td className="py-2 pr-4 text-right">{inr(r.opening)}</td>
                      <td className="py-2 pr-4 text-right">{inr(r.depreciation)}</td>
                      <td className="py-2 text-right">{inr(r.closing)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
