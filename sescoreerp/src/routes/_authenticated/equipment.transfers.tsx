import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Plus, ArrowRightLeft, CheckCircle2, XCircle, Truck, History } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/equipment/transfers")({ component: TransfersPage });

type Transfer = any;

function statusColor(s: string) {
  return ({
    pending: "bg-amber-500/15 text-amber-700",
    approved: "bg-blue-500/15 text-blue-700",
    in_transit: "bg-purple-500/15 text-purple-700",
    completed: "bg-emerald-500/15 text-emerald-700",
    rejected: "bg-red-500/15 text-red-700",
    cancelled: "bg-muted text-muted-foreground",
  } as any)[s] || "bg-muted";
}

function TransfersPage() {
  const { hasRole } = useAuth();
  const canApprove = hasRole(["super_admin", "admin", "project_manager"]);
  const canCreate = hasRole(["super_admin", "admin", "project_manager", "store_keeper"]);

  const [items, setItems] = useState<Transfer[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Transfer | null>(null);
  const [audit, setAudit] = useState<any[]>([]);

  const [form, setForm] = useState<any>({
    equipment_id: "",
    to_project_id: "",
    to_warehouse_id: "",
    expected_date: "",
    reason: "",
    notes: "",
  });

  async function load() {
    const [{ data: t }, { data: eq }, { data: pr }, { data: wh }] = await Promise.all([
      supabase.from("equipment_transfers")
        .select("*,equipment(code,name,current_status,home_warehouse_id),from_project:projects!equipment_transfers_from_project_id_fkey(code:project_code,name),to_project:projects!equipment_transfers_to_project_id_fkey(code:project_code,name),from_warehouse:warehouses!equipment_transfers_from_warehouse_id_fkey(code,name),to_warehouse:warehouses!equipment_transfers_to_warehouse_id_fkey(code,name)")
        .order("created_at", { ascending: false }).limit(200),
      supabase.from("equipment").select("id,code,name,home_warehouse_id,current_status").order("code"),
      supabase.from("projects").select("id,code:project_code,name").order("project_code"),
      supabase.from("warehouses").select("id,code,name").eq("is_active", true).order("code"),
    ]);
    setItems(t || []);
    setEquipment(eq || []);
    setProjects(pr || []);
    setWarehouses(wh || []);
  }
  useEffect(() => { load(); }, []);

  async function loadAudit(id: string) {
    const { data } = await supabase.from("equipment_transfer_audit")
      .select("*").eq("transfer_id", id).order("created_at", { ascending: true });
    setAudit(data || []);
  }

  async function openDetail(t: Transfer) {
    setDetail(t);
    await loadAudit(t.id);
  }

  async function submit() {
    if (!form.equipment_id) return toast.error("Select equipment");
    if (!form.to_project_id && !form.to_warehouse_id) return toast.error("Select destination project or warehouse");

    // derive source from current assignment / home warehouse
    const eq = equipment.find((e) => e.id === form.equipment_id);
    const { data: activeAssign } = await supabase.from("equipment_assignments")
      .select("project_id").eq("equipment_id", form.equipment_id).is("assigned_to", null).maybeSingle();

    const payload = {
      equipment_id: form.equipment_id,
      from_project_id: activeAssign?.project_id || null,
      from_warehouse_id: eq?.home_warehouse_id || null,
      to_project_id: form.to_project_id || null,
      to_warehouse_id: form.to_warehouse_id || null,
      expected_date: form.expected_date || null,
      reason: form.reason || null,
      notes: form.notes || null,
      requested_by: (await supabase.auth.getUser()).data.user?.id,
    };
    const { error } = await supabase.from("equipment_transfers").insert(payload as any);
    if (error) return toast.error(error.message);
    toast.success("Transfer requested");
    setOpen(false);
    setForm({ equipment_id: "", to_project_id: "", to_warehouse_id: "", expected_date: "", reason: "", notes: "" });
    load();
  }

  async function changeStatus(t: Transfer, status: string, extras: any = {}) {
    const { error } = await supabase.from("equipment_transfers").update({ status, ...extras }).eq("id", t.id);
    if (error) return toast.error(error.message);
    toast.success(`Transfer ${status}`);
    // Re-fetch only the touched row + its audit, not the whole list
    const { data: fresh } = await supabase.from("equipment_transfers")
      .select("*,equipment(code,name,current_status,home_warehouse_id),from_project:projects!equipment_transfers_from_project_id_fkey(code:project_code,name),to_project:projects!equipment_transfers_to_project_id_fkey(code:project_code,name),from_warehouse:warehouses!equipment_transfers_from_warehouse_id_fkey(code,name),to_warehouse:warehouses!equipment_transfers_to_warehouse_id_fkey(code,name)")
      .eq("id", t.id).single();
    if (fresh) {
      setItems((prev) => prev.map((x) => (x.id === t.id ? fresh : x)));
      if (detail?.id === t.id) {
        setDetail(fresh);
        loadAudit(t.id);
      }
    }
  }

  const groups = {
    pending: items.filter((i) => i.status === "pending"),
    approved: items.filter((i) => i.status === "approved"),
    in_transit: items.filter((i) => i.status === "in_transit"),
    history: items.filter((i) => ["completed", "rejected", "cancelled"].includes(i.status)),
  };

  function destLabel(t: Transfer) {
    if (t.to_project) return `Project ${t.to_project.code} — ${t.to_project.name}`;
    if (t.to_warehouse) return `WH ${t.to_warehouse.code} — ${t.to_warehouse.name}`;
    return "—";
  }
  function srcLabel(t: Transfer) {
    if (t.from_project) return `Project ${t.from_project.code}`;
    if (t.from_warehouse) return `WH ${t.from_warehouse.code}`;
    return "Unassigned";
  }

  function Row({ t }: { t: Transfer }) {
    return (
      <div className="border rounded-lg p-3 hover:bg-accent/40 cursor-pointer" onClick={() => openDetail(t)}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium text-sm flex items-center gap-2">
              <span>{t.transfer_no}</span>
              <Badge className={statusColor(t.status)} variant="secondary">{t.status}</Badge>
            </div>
            <div className="text-sm mt-1">{t.equipment?.code} — {t.equipment?.name}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
              {srcLabel(t)} <ArrowRightLeft className="w-3 h-3" /> {destLabel(t)}
            </div>
            {t.reason && <div className="text-xs text-muted-foreground mt-1 truncate">Reason: {t.reason}</div>}
          </div>
          <div className="text-xs text-muted-foreground text-right shrink-0">
            {t.expected_date && <div>Expected {t.expected_date}</div>}
            <div>{new Date(t.requested_at).toLocaleDateString()}</div>
          </div>
        </div>

        {(canApprove || canCreate) && (
          <div className="flex flex-wrap gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
            {t.status === "pending" && canApprove && (
              <>
                <Button size="sm" onClick={() => changeStatus(t, "approved")}><CheckCircle2 className="w-3 h-3 mr-1" /> Approve</Button>
                <Button size="sm" variant="outline" onClick={() => {
                  const r = prompt("Rejection reason");
                  if (r) changeStatus(t, "rejected", { rejection_reason: r });
                }}><XCircle className="w-3 h-3 mr-1" /> Reject</Button>
              </>
            )}
            {t.status === "approved" && canCreate && (
              <Button size="sm" onClick={() => changeStatus(t, "in_transit")}><Truck className="w-3 h-3 mr-1" /> Dispatch</Button>
            )}
            {t.status === "in_transit" && canCreate && (
              <Button size="sm" onClick={() => {
                const h = prompt("Hour meter reading at receipt (optional)");
                changeStatus(t, "completed", h ? { hour_meter_at_transfer: Number(h) } : {});
              }}><CheckCircle2 className="w-3 h-3 mr-1" /> Mark received</Button>
            )}
            {["pending", "approved"].includes(t.status) && canCreate && (
              <Button size="sm" variant="ghost" onClick={() => changeStatus(t, "cancelled")}>Cancel</Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Equipment Transfers</h1>
          <p className="text-sm text-muted-foreground">Move equipment between projects & warehouses with approval</p>
        </div>
        {canCreate && (
          <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> New transfer</Button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(["pending", "approved", "in_transit", "history"] as const).map((k) => (
          <Card key={k}><CardContent className="p-4">
            <div className="text-xs text-muted-foreground uppercase">{k.replace("_", " ")}</div>
            <div className="text-2xl font-bold">{groups[k].length}</div>
          </CardContent></Card>
        ))}
      </div>

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="in_transit">In transit</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        {(["pending", "approved", "in_transit", "history"] as const).map((k) => (
          <TabsContent key={k} value={k} className="space-y-2 mt-3">
            {groups[k].length === 0 && <div className="text-sm text-muted-foreground text-center py-8">No transfers</div>}
            {groups[k].map((t) => <Row key={t.id} t={t} />)}
          </TabsContent>
        ))}
      </Tabs>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><div className="font-semibold">New equipment transfer</div></DrawerHeader>
          <DrawerBody>
            <div className="space-y-3">
              <div>
                <Label>Equipment</Label>
                <Select value={form.equipment_id} onValueChange={(v) => setForm((f: any) => ({ ...f, equipment_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select equipment" /></SelectTrigger>
                  <SelectContent>
                    {equipment.map((e) => <SelectItem key={e.id} value={e.id}>{e.code} — {e.name} ({e.current_status})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>To project (optional)</Label>
                  <Select value={form.to_project_id} onValueChange={(v) => setForm((f: any) => ({ ...f, to_project_id: v }))}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} — {p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>To warehouse (optional)</Label>
                  <Select value={form.to_warehouse_id} onValueChange={(v) => setForm((f: any) => ({ ...f, to_warehouse_id: v }))}>
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      {warehouses.map((w) => <SelectItem key={w.id} value={w.id}>{w.code} — {w.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Expected date</Label>
                <Input type="date" value={form.expected_date} onChange={(e) => setForm((f: any) => ({ ...f, expected_date: e.target.value }))} />
              </div>
              <div>
                <Label>Reason</Label>
                <Input value={form.reason} onChange={(e) => setForm((f: any) => ({ ...f, reason: e.target.value }))} placeholder="Why this transfer is needed" />
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea value={form.notes} onChange={(e) => setForm((f: any) => ({ ...f, notes: e.target.value }))} />
              </div>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit}>Submit request</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <Drawer open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DrawerContent>
          <DrawerHeader>
            <div className="font-semibold">{detail?.transfer_no || "Transfer"}</div>
            <div className="text-xs text-muted-foreground">{detail?.equipment?.code} — {detail?.equipment?.name}</div>
          </DrawerHeader>
          <DrawerBody>
            {detail && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Badge className={statusColor(detail.status)} variant="secondary">{detail.status}</Badge>
                  {detail.expected_date && <span className="text-xs text-muted-foreground">Expected {detail.expected_date}</span>}
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div><div className="text-xs text-muted-foreground">From</div>{srcLabel(detail)}</div>
                  <div><div className="text-xs text-muted-foreground">To</div>{destLabel(detail)}</div>
                  <div><div className="text-xs text-muted-foreground">Requested</div>{new Date(detail.requested_at).toLocaleString()}</div>
                  {detail.approved_at && <div><div className="text-xs text-muted-foreground">Approved</div>{new Date(detail.approved_at).toLocaleString()}</div>}
                  {detail.dispatched_at && <div><div className="text-xs text-muted-foreground">Dispatched</div>{new Date(detail.dispatched_at).toLocaleString()}</div>}
                  {detail.received_at && <div><div className="text-xs text-muted-foreground">Received</div>{new Date(detail.received_at).toLocaleString()}</div>}
                  {detail.hour_meter_at_transfer != null && <div><div className="text-xs text-muted-foreground">Hour meter</div>{detail.hour_meter_at_transfer}</div>}
                </div>
                {detail.reason && <div className="text-sm"><div className="text-xs text-muted-foreground">Reason</div>{detail.reason}</div>}
                {detail.notes && <div className="text-sm"><div className="text-xs text-muted-foreground">Notes</div>{detail.notes}</div>}
                {detail.rejection_reason && <div className="text-sm text-red-600"><div className="text-xs">Rejected because</div>{detail.rejection_reason}</div>}

                <div>
                  <div className="text-sm font-medium flex items-center gap-1 mb-2"><History className="w-4 h-4" /> Audit trail</div>
                  <div className="space-y-2">
                    {audit.map((a) => (
                      <div key={a.id} className="border-l-2 border-muted pl-3 py-1 text-xs">
                        <div className="font-medium capitalize">{a.action.replace("_", " ")}</div>
                        <div className="text-muted-foreground">
                          {a.actor_name || "System"} {a.actor_role ? `(${a.actor_role})` : ""} • {new Date(a.created_at).toLocaleString()}
                        </div>
                        {a.from_status && <div className="text-muted-foreground">{a.from_status} → {a.to_status}</div>}
                      </div>
                    ))}
                    {audit.length === 0 && <div className="text-xs text-muted-foreground">No history yet</div>}
                  </div>
                </div>
              </div>
            )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
