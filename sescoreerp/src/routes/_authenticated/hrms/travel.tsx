import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Plane, Wallet, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hrms/travel")({ component: TravelPage });

type Form = { employee_id: string; from_location: string; to_location: string; from_date: string; to_date: string; purpose: string; mode: string; estimated_cost: string; advance_amount: string };
const empty: Form = { employee_id: "", from_location: "", to_location: "", from_date: "", to_date: "", purpose: "", mode: "flight", estimated_cost: "", advance_amount: "" };

function TravelPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [settleId, setSettleId] = useState<string | null>(null);
  const [settledAmt, setSettledAmt] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["travel"],
    queryFn: async () => (await supabase.from("travel_requests").select("*,employees(name:full_name)").order("from_date", { ascending: false, nullsFirst: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.employee_id) throw new Error("Employee required");
      const request_no = `TRV-${Date.now().toString().slice(-8)}`;
      const { error } = await supabase.from("travel_requests").insert({
        request_no, employee_id: f.employee_id, from_location: f.from_location, to_location: f.to_location,
        from_date: f.from_date || null, to_date: f.to_date || null, purpose: f.purpose, mode: f.mode,
        estimated_cost: Number(f.estimated_cost) || 0, advance_amount: Number(f.advance_amount) || 0,
        status: "submitted",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Travel request submitted"); setOpen(false); setForm(empty); qc.invalidateQueries({ queryKey: ["travel"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status, settled }: { id: string; status: string; settled?: number }) => {
      const patch: any = { status };
      if (settled !== undefined) patch.settled_amount = settled;
      const { error } = await supabase.from("travel_requests").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Updated"); setSettleId(null); setSettledAmt(""); qc.invalidateQueries({ queryKey: ["travel"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const k = (s: string) => (data as any[]).filter((r) => r.status === s).length;
  const advanceOut = (data as any[]).reduce((s, r) => s + (Number(r.advance_amount || 0) - Number(r.settled_amount || 0)), 0);

  return (
    <div>
      <PageHeader title="Travel Requests" subtitle="Plan trips, issue advances, and settle on return."
        action={<Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New request</Button>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total" value={data.length} icon={Plane} />
        <Kpi label="Submitted" value={k("submitted")} icon={Plane} />
        <Kpi label="Approved" value={k("approved")} icon={CheckCircle2} />
        <Kpi label="Advance Out ₹" value={Math.max(0, advanceOut).toLocaleString("en-IN")} icon={Wallet} accent />
      </div>

      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No requests."}
        columns={[
          { key: "no", header: "Req #", cell: (r) => <span className="font-mono text-xs">{r.request_no}</span> },
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "trip", header: "Trip", cell: (r) => <div className="text-sm">{r.from_location} → {r.to_location}<div className="text-xs text-muted-foreground">{r.from_date} → {r.to_date}</div></div> },
          { key: "est", header: "Est.", cell: (r) => `₹${Number(r.estimated_cost).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "adv", header: "Advance", cell: (r) => `₹${Number(r.advance_amount).toLocaleString("en-IN")}` },
          { key: "set", header: "Settled", cell: (r) => `₹${Number(r.settled_amount).toLocaleString("en-IN")}`, hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
          { key: "act", header: "", cell: (r) => (
            <div className="flex gap-1">
              {r.status === "submitted" && <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ id: r.id, status: "approved" })}>Approve</Button>}
              {r.status === "approved" && <Button size="sm" onClick={() => { setSettleId(r.id); setSettledAmt(String(r.estimated_cost || "")); }}>Settle</Button>}
            </div>
          )},
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Travel Request</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>From</Label><Input value={form.from_location} onChange={(e) => setForm({ ...form, from_location: e.target.value })} /></div>
              <div><Label>To</Label><Input value={form.to_location} onChange={(e) => setForm({ ...form, to_location: e.target.value })} /></div>
              <div><Label>From Date</Label><Input type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} /></div>
              <div><Label>To Date</Label><Input type="date" value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} /></div>
              <div><Label>Mode</Label>
                <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="flight">Flight</SelectItem><SelectItem value="train">Train</SelectItem>
                    <SelectItem value="bus">Bus</SelectItem><SelectItem value="car">Car</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Purpose</Label><Input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} /></div>
              <div><Label>Estimated Cost</Label><Input type="number" value={form.estimated_cost} onChange={(e) => setForm({ ...form, estimated_cost: e.target.value })} /></div>
              <div><Label>Advance Amount</Label><Input type="number" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} /></div>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Submit</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Drawer open={!!settleId} onOpenChange={(o) => !o && setSettleId(null)}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Settle Travel</DrawerTitle></DrawerHeader>
          <DrawerBody><div><Label>Actual spent (₹)</Label><Input type="number" value={settledAmt} onChange={(e) => setSettledAmt(e.target.value)} /></div></DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setSettleId(null)}>Cancel</Button>
            <Button onClick={() => settleId && setStatus.mutate({ id: settleId, status: "settled", settled: Number(settledAmt) })}>Settle</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Kpi({ label, value, icon: Icon, accent }: { label: string; value: React.ReactNode; icon: React.ComponentType<{ className?: string }>; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-xl font-bold mt-0.5">{value}</div></div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}
