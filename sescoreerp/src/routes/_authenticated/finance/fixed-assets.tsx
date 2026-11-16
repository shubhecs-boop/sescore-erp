import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, Boxes, TrendingDown, IndianRupee, CheckCircle2 } from "lucide-react";
import { depreciationSchedule } from "@/lib/depreciation";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/finance/fixed-assets")({
  component: FixedAssetsPage,
});

type Form = {
  asset_code: string;
  name: string;
  category: string;
  location: string;
  purchase_date: string;
  purchase_cost: string;
  salvage_value: string;
  useful_life_years: string;
  method: "slm" | "wdv";
  notes: string;
};

const emptyForm: Form = {
  asset_code: "",
  name: "",
  category: "Plant & Machinery",
  location: "",
  purchase_date: new Date().toISOString().slice(0, 10),
  purchase_cost: "",
  salvage_value: "0",
  useful_life_years: "5",
  method: "slm",
  notes: "",
};

const CATEGORIES = ["Plant & Machinery", "Vehicle", "IT Equipment", "Furniture", "Building", "Tools", "Other"];

function FixedAssetsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);
  const [selected, setSelected] = useState<any | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ["fixed-assets"],
    queryFn: async () =>
      (await supabase.from("fixed_assets").select("*,projects(name)").order("purchase_date", { ascending: false })).data ?? [],
  });

  const create = useMutation({
    mutationFn: async (f: Form) => {
      if (!f.name.trim()) throw new Error("Name is required");
      const cost = Number(f.purchase_cost || 0);
      if (cost <= 0) throw new Error("Purchase cost required");
      const salvage = Number(f.salvage_value || 0);
      const life = Number(f.useful_life_years || 5);
      const code = f.asset_code.trim() || `FA-${Date.now().toString().slice(-8)}`;
      const { error } = await supabase.from("fixed_assets").insert({
        asset_code: code,
        name: f.name.trim(),
        category: f.category,
        location: f.location || null,
        purchase_date: f.purchase_date,
        purchase_cost: cost,
        salvage_value: salvage,
        useful_life_years: life,
        method: f.method,
        accumulated_depreciation: 0,
        current_wdv: cost,
        status: "active",
        notes: f.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Asset added");
      setOpen(false);
      setForm(emptyForm);
      qc.invalidateQueries({ queryKey: ["fixed-assets"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const totals = useMemo(() => {
    const rows = data as any[];
    return {
      count: rows.length,
      active: rows.filter((r) => r.status === "active").length,
      gross: rows.reduce((s, r) => s + Number(r.purchase_cost ?? 0), 0),
      accumDep: rows.reduce((s, r) => s + Number(r.accumulated_depreciation ?? 0), 0),
      netBook: rows.reduce((s, r) => s + Number(r.current_wdv ?? 0), 0),
    };
  }, [data]);

  const schedule = useMemo(() => {
    if (!selected) return [];
    return depreciationSchedule({
      cost: Number(selected.purchase_cost),
      salvage: Number(selected.salvage_value ?? 0),
      years: Number(selected.useful_life_years ?? 5),
      method: selected.method === "wdv" ? "wdv" : "straight_line",
      startDate: selected.purchase_date,
    });
  }, [selected]);

  return (
    <div>
      <PageHeader
        title="Fixed Asset Register"
        subtitle="Track plant, vehicles, IT and other capital assets with SLM/WDV depreciation."
        action={<Button onClick={() => { setForm(emptyForm); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Add asset</Button>}
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <Kpi label="Total assets" value={totals.count} icon={Boxes} />
        <Kpi label="Active" value={totals.active} icon={CheckCircle2} />
        <Kpi label="Gross block" value={inr(totals.gross)} icon={IndianRupee} />
        <Kpi label="Accum. depreciation" value={inr(totals.accumDep)} icon={TrendingDown} />
        <Kpi label="Net book value" value={inr(totals.netBook)} icon={IndianRupee} accent />
      </div>

      <ResponsiveTable
        rows={data as any[]}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelected(r)}
        empty={isLoading ? "Loading…" : "No assets yet."}
        columns={[
          { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.asset_code}</span> },
          { key: "name", header: "Asset", cell: (r) => (
            <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.category}{r.location ? ` · ${r.location}` : ""}</div></div>
          )},
          { key: "pdate", header: "Purchased", cell: (r) => r.purchase_date, hideOnMobile: true },
          { key: "cost", header: "Cost", cell: (r) => <span className="font-mono">{inr(Number(r.purchase_cost))}</span> },
          { key: "wdv", header: "Net (WDV)", cell: (r) => <span className="font-mono text-primary">{inr(Number(r.current_wdv))}</span> },
          { key: "method", header: "Method", cell: (r) => <Badge variant="outline" className="uppercase text-[10px]">{r.method}</Badge>, hideOnMobile: true },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status}</Badge> },
        ]}
      />

      {/* Create drawer */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Add fixed asset</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Asset code</Label>
                <Input value={form.asset_code} onChange={(e) => setForm({ ...form, asset_code: e.target.value })} placeholder="Auto" />
              </div>
              <div>
                <Label>Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Asset name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. JCB 3DX, Dell Laptop" />
            </div>
            <div>
              <Label>Location</Label>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Site / Office" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Purchase date *</Label>
                <Input type="date" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} />
              </div>
              <div>
                <Label>Purchase cost *</Label>
                <Input type="number" step="0.01" value={form.purchase_cost} onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Salvage value</Label>
                <Input type="number" step="0.01" value={form.salvage_value} onChange={(e) => setForm({ ...form, salvage_value: e.target.value })} />
              </div>
              <div>
                <Label>Life (years)</Label>
                <Input type="number" step="0.5" value={form.useful_life_years} onChange={(e) => setForm({ ...form, useful_life_years: e.target.value })} />
              </div>
              <div>
                <Label>Method</Label>
                <Select value={form.method} onValueChange={(v) => setForm({ ...form, method: v as "slm" | "wdv" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="slm">SLM</SelectItem>
                    <SelectItem value="wdv">WDV</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Add asset</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Detail drawer with depreciation schedule */}
      <Drawer open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DrawerContent size="lg">
          <DrawerHeader>
            <DrawerTitle>{selected?.name} <span className="font-mono text-xs text-muted-foreground ml-2">{selected?.asset_code}</span></DrawerTitle>
          </DrawerHeader>
          <DrawerBody className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Field label="Cost" value={inr(Number(selected?.purchase_cost ?? 0))} />
              <Field label="Salvage" value={inr(Number(selected?.salvage_value ?? 0))} />
              <Field label="Life" value={`${selected?.useful_life_years ?? "—"} yrs`} />
              <Field label="Method" value={(selected?.method ?? "").toUpperCase()} />
              <Field label="Purchased" value={selected?.purchase_date ?? "—"} />
              <Field label="Category" value={selected?.category ?? "—"} />
              <Field label="Location" value={selected?.location ?? "—"} />
              <Field label="Status" value={selected?.status ?? "—"} />
            </div>
            <div>
              <h3 className="font-semibold mb-2 text-sm">Depreciation schedule</h3>
              {schedule.length === 0 ? (
                <p className="text-xs text-muted-foreground">No schedule available.</p>
              ) : (
                <div className="border rounded-md overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-xs">
                      <tr>
                        <th className="px-3 py-2 text-left">FY</th>
                        <th className="px-3 py-2 text-right">Opening</th>
                        <th className="px-3 py-2 text-right">Depreciation</th>
                        <th className="px-3 py-2 text-right">Closing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {schedule.map((r) => (
                        <tr key={r.yearNo} className="border-t">
                          <td className="px-3 py-1.5">{r.fyLabel}</td>
                          <td className="px-3 py-1.5 text-right font-mono text-xs">{inr(r.opening)}</td>
                          <td className="px-3 py-1.5 text-right font-mono text-xs text-amber-700">{inr(r.depreciation)}</td>
                          <td className="px-3 py-1.5 text-right font-mono text-xs text-primary">{inr(r.closing)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {selected?.notes && (
              <div>
                <h4 className="text-xs uppercase text-muted-foreground mb-1">Notes</h4>
                <p className="text-sm">{selected.notes}</p>
              </div>
            )}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><div className="text-xs text-muted-foreground">{label}</div><div className="font-medium text-sm">{value}</div></div>;
}

function Kpi({ label, value, icon: Icon, accent }: { label: string; value: React.ReactNode; icon: React.ComponentType<{ className?: string }>; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-bold mt-0.5">{value}</div></div>
        <Icon className="h-5 w-5 text-muted-foreground" />
      </CardContent>
    </Card>
  );
}

function inr(n: number) {
  if (!n && n !== 0) return "—";
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
