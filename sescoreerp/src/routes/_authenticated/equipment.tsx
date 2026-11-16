import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter } from "@/components/detail-drawer";
import { Label } from "@/components/ui/label";
import { Plus, Wrench, Fuel, AlertTriangle, BarChart3, ArrowRight, Printer, QrCode } from "lucide-react";
import { AssetLabelDialog, printAssetLabels } from "@/components/equipment/asset-label";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/equipment")({ component: EquipmentLayout });

const TABS = [
  { to: "/equipment", label: "Registry", exact: true },
  { to: "/equipment/fuel", label: "Fuel", icon: Fuel },
  { to: "/equipment/maintenance", label: "Maintenance", icon: Wrench },
  { to: "/equipment/breakdowns", label: "Breakdowns", icon: AlertTriangle },
  { to: "/equipment/utilization", label: "Utilization", icon: BarChart3 },
];

function EquipmentLayout() {
  const loc = useLocation();
  const onIndex = loc.pathname === "/equipment";
  return (
    <div className="space-y-4">
      <PageHeader title="Plant & Equipment" subtitle="Registry, fuel, maintenance, breakdowns & utilization" />
      <div className="flex gap-1 border-b overflow-x-auto">
        {TABS.map((t) => {
          const active = t.exact ? loc.pathname === t.to : loc.pathname.startsWith(t.to);
          return (
            <Link key={t.to} to={t.to}
              className={cn("px-3 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap",
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
            >{t.label}</Link>
          );
        })}
      </div>
      {onIndex ? <EquipmentRegistry /> : <Outlet />}
    </div>
  );
}

interface Equipment {
  id: string; code: string; name: string; category: string; reg_no: string | null;
  current_status: string; ownership: string; hour_meter_reading: number; make: string | null; model: string | null;
}

const STATUS_TONE: Record<string, string> = {
  idle: "bg-muted text-muted-foreground",
  deployed: "bg-emerald-500/15 text-emerald-700",
  maintenance: "bg-amber-500/15 text-amber-700",
  breakdown: "bg-red-500/15 text-red-700",
  retired: "bg-slate-500/15 text-slate-700",
};

function EquipmentRegistry() {
  const { user } = useAuth();
  const [items, setItems] = useState<Equipment[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [labelFor, setLabelFor] = useState<Equipment | null>(null);

  async function load() {
    const { data } = await supabase.from("equipment").select("*").order("code", { ascending: true }).limit(500);
    setItems((data as any) || []);
  }
  useEffect(() => { load(); }, []);

  const filtered = items.filter((e) =>
    (statusFilter === "all" || e.current_status === statusFilter) &&
    (categoryFilter === "all" || e.category === categoryFilter) &&
    (search === "" || `${e.code} ${e.name} ${e.reg_no || ""}`.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-2">
        <Input placeholder="Search code / name / reg" value={search} onChange={(e) => setSearch(e.target.value)} className="md:max-w-xs" />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="md:w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            {["idle","deployed","maintenance","breakdown","retired"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="md:w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {["excavator","crane","dg","vehicle","tool","other"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex-1" />
        <Button variant="outline" onClick={() => printAssetLabels(filtered)} disabled={filtered.length === 0} title="Print QR / barcode labels for all listed equipment">
          <Printer className="w-4 h-4 mr-1" /> Print labels ({filtered.length})
        </Button>
        <Button onClick={() => setOpen(true)}><Plus className="w-4 h-4 mr-1" /> Add equipment</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((e) => (
          <Link key={e.id} to="/equipment/$equipmentId" params={{ equipmentId: e.id }}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-mono text-muted-foreground">{e.code}</div>
                    <div className="font-semibold truncate">{e.name}</div>
                    <div className="text-xs text-muted-foreground capitalize">{e.category} · {e.ownership}</div>
                    {e.reg_no && <div className="text-xs mt-1">Reg: {e.reg_no}</div>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge className={STATUS_TONE[e.current_status]}>{e.current_status}</Badge>
                    <div className="text-xs text-muted-foreground">{e.hour_meter_reading} hrs</div>
                  </div>
                </div>
                <div className="flex justify-between items-center mt-3">
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={(ev) => { ev.preventDefault(); ev.stopPropagation(); setLabelFor(e); }}>
                    <QrCode className="w-3.5 h-3.5 mr-1" /> QR / Label
                  </Button>
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
        {filtered.length === 0 && <Card><CardContent className="p-8 text-center text-muted-foreground col-span-full">No equipment found.</CardContent></Card>}
      </div>

      <AddEquipmentDrawer open={open} onClose={() => setOpen(false)} onSaved={load} />
      <AssetLabelDialog asset={labelFor} open={!!labelFor} onClose={() => setLabelFor(null)} />
    </div>
  );
}

function AddEquipmentDrawer({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    code: "", name: "", category: "other", ownership: "owned", reg_no: "", make: "", model: "",
    purchase_cost: "", hour_meter_reading: "0",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.code || !form.name) { toast.error("Code & name required"); return; }
    setSaving(true);
    const { error } = await supabase.from("equipment").insert({
      code: form.code, name: form.name,
      category: form.category as any, ownership: form.ownership as any,
      reg_no: form.reg_no || null, make: form.make || null, model: form.model || null,
      purchase_cost: form.purchase_cost ? Number(form.purchase_cost) : null,
      hour_meter_reading: Number(form.hour_meter_reading || 0),
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Equipment added");
    setForm({ code: "", name: "", category: "other", ownership: "owned", reg_no: "", make: "", model: "", purchase_cost: "", hour_meter_reading: "0" });
    onSaved(); onClose();
  }

  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader><div className="font-semibold">Add equipment</div></DrawerHeader>
        <DrawerBody className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Code *</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="EQ-001" /></div>
            <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="JCB 3DX" /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["excavator","crane","dg","vehicle","tool","other"].map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Ownership</Label>
              <Select value={form.ownership} onValueChange={(v) => setForm({ ...form, ownership: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["owned","rented","leased"].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Make</Label><Input value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} /></div>
            <div><Label>Model</Label><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Reg no.</Label><Input value={form.reg_no} onChange={(e) => setForm({ ...form, reg_no: e.target.value })} /></div>
            <div><Label>Hour meter</Label><Input type="number" value={form.hour_meter_reading} onChange={(e) => setForm({ ...form, hour_meter_reading: e.target.value })} /></div>
          </div>
          <div><Label>Purchase cost (₹)</Label><Input type="number" value={form.purchase_cost} onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })} /></div>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
