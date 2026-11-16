import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { ResponsiveTable } from "@/components/responsive-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/masters")({ component: MastersPage });

function MastersPage() {
  return (
    <div>
      <PageHeader title="Reference Masters" subtitle="UOM, currencies, tax codes, HSN/SAC, and locations." />
      <Tabs defaultValue="uom">
        <TabsList>
          <TabsTrigger value="uom">UOM</TabsTrigger>
          <TabsTrigger value="currency">Currencies</TabsTrigger>
          <TabsTrigger value="tax">Tax Codes</TabsTrigger>
          <TabsTrigger value="hsn">HSN/SAC</TabsTrigger>
          <TabsTrigger value="loc">Locations</TabsTrigger>
        </TabsList>
        <TabsContent value="uom" className="mt-4"><UomTab /></TabsContent>
        <TabsContent value="currency" className="mt-4"><CurrencyTab /></TabsContent>
        <TabsContent value="tax" className="mt-4"><TaxTab /></TabsContent>
        <TabsContent value="hsn" className="mt-4"><HsnTab /></TabsContent>
        <TabsContent value="loc" className="mt-4"><LocTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function useTable(table: string, orderBy = "code") {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: [table],
    queryFn: async () => (await supabase.from(table as never).select("*").order(orderBy)).data ?? [],
  });
  const save = useMutation({
    mutationFn: async ({ id, payload }: { id?: string; payload: any }) => {
      const t = supabase.from(table as never) as any;
      const { error } = id ? await t.update(payload).eq("id", id) : await t.insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: [table] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return { rows: data as any[], isLoading, save };
}

function UomTab() {
  const { rows, isLoading, save } = useTable("uom_master");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ code: "", name: "", category: "", base_unit: "", conversion_factor: 1 });
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => { setF({ code: "", name: "", category: "", base_unit: "", conversion_factor: 1 }); setOpen(true); }}><Plus className="h-4 w-4 mr-1" />New UOM</Button></div>
      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No UOM."} columns={[
        { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
        { key: "name", header: "Name", cell: (r) => r.name },
        { key: "cat", header: "Category", cell: (r) => r.category ?? "—", hideOnMobile: true },
        { key: "conv", header: "Conv.", cell: (r) => r.conversion_factor ?? 1, hideOnMobile: true },
        { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setF({ ...r }); setOpen(true); }}>Edit</Button> },
      ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{f.id ? "Edit UOM" : "New UOM"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="grid grid-cols-2 gap-3">
            <div><Label>Code *</Label><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
            <div><Label>Name *</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Category</Label><Input value={f.category ?? ""} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="e.g. Weight" /></div>
            <div><Label>Base unit</Label><Input value={f.base_unit ?? ""} onChange={(e) => setF({ ...f, base_unit: e.target.value })} /></div>
            <div><Label>Conversion factor</Label><Input type="number" step="any" value={f.conversion_factor ?? 1} onChange={(e) => setF({ ...f, conversion_factor: Number(e.target.value) })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => { const { id, ...payload } = f; save.mutate({ id, payload: { ...payload, code: String(payload.code).toUpperCase() } }, { onSuccess: () => setOpen(false) }); }}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function CurrencyTab() {
  const { rows, isLoading, save } = useTable("currencies");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ code: "INR", name: "", symbol: "", exchange_rate: 1, is_base: false });
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => { setF({ code: "", name: "", symbol: "", exchange_rate: 1, is_base: false }); setOpen(true); }}><Plus className="h-4 w-4 mr-1" />New currency</Button></div>
      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No currencies."} columns={[
        { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
        { key: "name", header: "Name", cell: (r) => r.name },
        { key: "sym", header: "Symbol", cell: (r) => r.symbol ?? "—", hideOnMobile: true },
        { key: "rate", header: "Rate", cell: (r) => Number(r.exchange_rate).toFixed(4) },
        { key: "base", header: "Base", cell: (r) => r.is_base ? "Yes" : "" },
        { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setF({ ...r }); setOpen(true); }}>Edit</Button> },
      ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{f.id ? "Edit currency" : "New currency"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="grid grid-cols-2 gap-3">
            <div><Label>Code *</Label><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
            <div><Label>Name *</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Symbol</Label><Input value={f.symbol ?? ""} onChange={(e) => setF({ ...f, symbol: e.target.value })} /></div>
            <div><Label>Exchange rate</Label><Input type="number" step="any" value={f.exchange_rate} onChange={(e) => setF({ ...f, exchange_rate: Number(e.target.value) })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => { const { id, ...payload } = f; save.mutate({ id, payload: { ...payload, code: String(payload.code).toUpperCase() } }, { onSuccess: () => setOpen(false) }); }}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function TaxTab() {
  const { rows, isLoading, save } = useTable("tax_codes");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ code: "", name: "", rate: 18, type: "GST" });
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => { setF({ code: "", name: "", rate: 18, type: "GST" }); setOpen(true); }}><Plus className="h-4 w-4 mr-1" />New tax</Button></div>
      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No tax codes."} columns={[
        { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
        { key: "name", header: "Name", cell: (r) => r.name },
        { key: "rate", header: "Rate %", cell: (r) => Number(r.rate).toFixed(2) },
        { key: "type", header: "Type", cell: (r) => r.type, hideOnMobile: true },
        { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setF({ ...r }); setOpen(true); }}>Edit</Button> },
      ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{f.id ? "Edit tax" : "New tax"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="grid grid-cols-2 gap-3">
            <div><Label>Code *</Label><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
            <div><Label>Name *</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Rate %</Label><Input type="number" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: Number(e.target.value) })} /></div>
            <div><Label>Type</Label>
              <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["GST", "IGST", "CGST", "SGST", "TDS", "TCS"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => { const { id, ...payload } = f; save.mutate({ id, payload: { ...payload, code: String(payload.code).toUpperCase() } }, { onSuccess: () => setOpen(false) }); }}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function HsnTab() {
  const { rows, isLoading, save } = useTable("hsn_sac_codes");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ code: "", description: "", gst_rate: 18, type: "HSN" });
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => { setF({ code: "", description: "", gst_rate: 18, type: "HSN" }); setOpen(true); }}><Plus className="h-4 w-4 mr-1" />New code</Button></div>
      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No HSN/SAC codes."} columns={[
        { key: "code", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
        { key: "desc", header: "Description", cell: (r) => r.description },
        { key: "rate", header: "GST %", cell: (r) => Number(r.gst_rate).toFixed(2) },
        { key: "type", header: "Type", cell: (r) => r.type, hideOnMobile: true },
        { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setF({ ...r }); setOpen(true); }}>Edit</Button> },
      ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{f.id ? "Edit code" : "New HSN/SAC"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Code *</Label><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
              <div><Label>Type</Label>
                <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="HSN">HSN (Goods)</SelectItem><SelectItem value="SAC">SAC (Services)</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label>GST %</Label><Input type="number" step="any" value={f.gst_rate} onChange={(e) => setF({ ...f, gst_rate: Number(e.target.value) })} /></div>
            </div>
            <div><Label>Description *</Label><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => { const { id, ...payload } = f; save.mutate({ id, payload }, { onSuccess: () => setOpen(false) }); }}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}

function LocTab() {
  const { rows, isLoading, save } = useTable("location_master", "name");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>({ name: "", type: "city", parent_id: "", gst_state_code: "" });
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" onClick={() => { setF({ name: "", type: "city", parent_id: "", gst_state_code: "" }); setOpen(true); }}><Plus className="h-4 w-4 mr-1" />New location</Button></div>
      <ResponsiveTable rows={rows} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No locations."} columns={[
        { key: "name", header: "Name", cell: (r) => <span className="font-medium">{r.name}</span> },
        { key: "type", header: "Type", cell: (r) => <span className="capitalize">{r.type}</span> },
        { key: "gst", header: "GST State", cell: (r) => r.gst_state_code ?? "—", hideOnMobile: true },
        { key: "act", header: "", cell: (r) => <Button size="sm" variant="outline" onClick={() => { setF({ ...r, parent_id: r.parent_id ?? "" }); setOpen(true); }}>Edit</Button> },
      ]} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>{f.id ? "Edit location" : "New location"}</DrawerTitle></DrawerHeader>
          <DrawerBody className="grid grid-cols-2 gap-3">
            <div><Label>Name *</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><Label>Type</Label>
              <Select value={f.type} onValueChange={(v) => setF({ ...f, type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["country", "state", "zone", "city", "site"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>GST state code</Label><Input value={f.gst_state_code ?? ""} onChange={(e) => setF({ ...f, gst_state_code: e.target.value })} placeholder="e.g. 27" /></div>
            <div><Label>Parent</Label>
              <Select value={f.parent_id} onValueChange={(v) => setF({ ...f, parent_id: v })}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>{rows.filter((r) => r.id !== f.id).map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => { const { id, ...payload } = f; save.mutate({ id, payload: { ...payload, parent_id: payload.parent_id || null, gst_state_code: payload.gst_state_code || null } }, { onSuccess: () => setOpen(false) }); }}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
