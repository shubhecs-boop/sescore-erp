import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { toast } from "sonner";
import { Plus, Loader2, Laptop, Undo2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/assets")({
  component: withRoleGate("/hrms/assets", AssetsPage),
});

interface Asset { id: string; asset_code: string; kind: string; name: string; serial_no: string | null; status: string; }
interface Emp { id: string; full_name: string; employee_code: string; }
interface Assignment { id: string; asset_id: string; employee_id: string; issued_at: string; returned_at: string | null;
  assets?: { name: string; asset_code: string }; employees?: { full_name: string }; }

function AssetsPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [emps, setEmps] = useState<Emp[]>([]);
  const [assigns, setAssigns] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [a, e, x] = await Promise.all([
      supabase.from("assets").select("*").order("created_at", { ascending: false }),
      supabase.from("employees").select("id, full_name, employee_code").eq("employment_status", "active").order("full_name"),
      supabase.from("asset_assignments").select("*, assets(name, asset_code), employees(full_name)").order("issued_at", { ascending: false }),
    ]);
    setAssets((a.data ?? []) as Asset[]);
    setEmps((e.data ?? []) as Emp[]);
    setAssigns((x.data ?? []) as Assignment[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const returnAsset = async (id: string) => {
    const { error } = await supabase.from("asset_assignments").update({ returned_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Asset returned"); load(); }
  };

  return (
    <ListPageShell title="Asset Issuance" subtitle={`${assets.length} assets · ${assigns.filter((a) => !a.returned_at).length} currently issued`} action={null}>
      <Tabs defaultValue="registry">
        <TabsList>
          <TabsTrigger value="registry"><Laptop className="h-4 w-4 mr-1" /> Registry</TabsTrigger>
          <TabsTrigger value="assignments">Assignments</TabsTrigger>
        </TabsList>

        <TabsContent value="registry" className="mt-4">
          <div className="flex justify-end mb-3"><AssetDrawer onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {assets.map((a) => (
                <Card key={a.id}><CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{a.name}</p>
                    <Badge variant={a.status === "available" ? "default" : a.status === "issued" ? "secondary" : "outline"}>{a.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{a.asset_code} · {a.kind}</p>
                  {a.serial_no && <p className="text-xs mt-1">SN: {a.serial_no}</p>}
                </CardContent></Card>
              ))}
              {assets.length === 0 && <EmptyCard text="No assets registered yet." />}
            </div>
          )}
        </TabsContent>

        <TabsContent value="assignments" className="mt-4">
          <div className="flex justify-end mb-3"><AssignDrawer assets={assets.filter((a) => a.status === "available")} emps={emps} onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <Card><CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="text-left p-2">Asset</th>
                    <th className="text-left p-2">Employee</th>
                    <th className="text-left p-2">Issued</th>
                    <th className="text-left p-2">Returned</th>
                    <th className="text-right p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {assigns.map((a) => (
                    <tr key={a.id} className="border-t">
                      <td className="p-2">{a.assets?.asset_code} · {a.assets?.name}</td>
                      <td className="p-2">{a.employees?.full_name}</td>
                      <td className="p-2">{new Date(a.issued_at).toLocaleDateString()}</td>
                      <td className="p-2">{a.returned_at ? new Date(a.returned_at).toLocaleDateString() : <Badge variant="secondary">Open</Badge>}</td>
                      <td className="p-2 text-right">
                        {!a.returned_at && (
                          <Button size="sm" variant="outline" onClick={() => returnAsset(a.id)}><Undo2 className="h-3 w-3 mr-1" /> Return</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {assigns.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No assignments yet.</td></tr>}
                </tbody>
              </table>
            </CardContent></Card>
          )}
        </TabsContent>
      </Tabs>
    </ListPageShell>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }
function EmptyCard({ text }: { text: string }) { return <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">{text}</CardContent></Card>; }

function AssetDrawer({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ asset_code: "", kind: "laptop", name: "", serial_no: "" });
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Add asset</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>New asset</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const { error } = await supabase.from("assets").insert({ asset_code: f.asset_code, kind: f.kind, name: f.name, serial_no: f.serial_no || null });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Asset added"); setOpen(false); setF({ asset_code: "", kind: "laptop", name: "", serial_no: "" }); onSaved(); }
        }}>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Code *</Label><Input required value={f.asset_code} onChange={(e) => setF({ ...f, asset_code: e.target.value })} /></div>
            <div>
              <Label>Kind</Label>
              <Select value={f.kind} onValueChange={(v) => setF({ ...f, kind: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["laptop","desktop","phone","tablet","tool","vehicle","ppe","other"].map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div><Label>Name *</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><Label>Serial number</Label><Input value={f.serial_no} onChange={(e) => setF({ ...f, serial_no: e.target.value })} /></div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

function AssignDrawer({ assets, emps, onSaved }: { assets: Asset[]; emps: Emp[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asset, setAsset] = useState(""); const [emp, setEmp] = useState(""); const [cond, setCond] = useState("");
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button disabled={!assets.length}><Plus className="h-4 w-4 mr-1" /> Issue asset</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Issue asset</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); if (!asset || !emp) return; setBusy(true);
          const { error } = await supabase.from("asset_assignments").insert({ asset_id: asset, employee_id: emp, condition_out: cond || null });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Asset issued"); setOpen(false); setAsset(""); setEmp(""); setCond(""); onSaved(); }
        }}>
          <div>
            <Label>Asset *</Label>
            <Select value={asset} onValueChange={setAsset}><SelectTrigger><SelectValue placeholder="Choose available asset" /></SelectTrigger>
              <SelectContent>{assets.map((a) => <SelectItem key={a.id} value={a.id}>{a.asset_code} · {a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Employee *</Label>
            <Select value={emp} onValueChange={setEmp}><SelectTrigger><SelectValue placeholder="Choose employee" /></SelectTrigger>
              <SelectContent>{emps.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Condition out</Label><Input placeholder="Good / Fair / New" value={cond} onChange={(e) => setCond(e.target.value)} /></div>
          <DrawerFooter><Button type="submit" disabled={busy || !asset || !emp}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Issue"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
