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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Plus, ShieldCheck, HardHat, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/hse/induction")({ component: InductionPage });

function InductionPage() {
  return (
    <div>
      <PageHeader title="Safety Induction & PPE" subtitle="Track inductions and personal protective equipment issuance." />
      <Tabs defaultValue="induction">
        <TabsList><TabsTrigger value="induction">Inductions</TabsTrigger><TabsTrigger value="ppe">PPE Issuance</TabsTrigger></TabsList>
        <TabsContent value="induction" className="mt-4"><InductionTab /></TabsContent>
        <TabsContent value="ppe" className="mt-4"><PpeTab /></TabsContent>
      </Tabs>
    </div>
  );
}

type IndForm = { employee_id: string; project_id: string; induction_date: string; conducted_by: string; topics_covered: string; test_score: string; valid_until: string };
const indEmpty: IndForm = { employee_id: "", project_id: "", induction_date: new Date().toISOString().slice(0,10), conducted_by: "", topics_covered: "", test_score: "", valid_until: "" };

function InductionTab() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<IndForm>(indEmpty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["inductions"],
    queryFn: async () => (await supabase.from("safety_inductions").select("*,employees(name:full_name),projects(name)").order("induction_date", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });
  const { data: projects = [] } = useQuery({ queryKey: ["proj-min"], queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [] });

  const create = useMutation({
    mutationFn: async (f: IndForm) => {
      if (!f.employee_id) throw new Error("Employee required");
      const { error } = await supabase.from("safety_inductions").insert({
        employee_id: f.employee_id, project_id: f.project_id || null,
        induction_date: f.induction_date, conducted_by: f.conducted_by || null,
        topics_covered: f.topics_covered || null, test_score: Number(f.test_score) || null,
        valid_until: f.valid_until || null, status: "valid",
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Induction recorded"); setOpen(false); setForm(indEmpty); qc.invalidateQueries({ queryKey: ["inductions"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const today = new Date().toISOString().slice(0,10);
  const expired = (data as any[]).filter((r) => r.valid_until && r.valid_until < today).length;

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
        <Kpi label="Total inductions" value={data.length} icon={ShieldCheck} />
        <Kpi label="Valid" value={(data as any[]).filter((r) => !r.valid_until || r.valid_until >= today).length} icon={ShieldCheck} />
        <Kpi label="Expired" value={expired} icon={AlertCircle} accent />
      </div>
      <div className="mb-3 flex justify-end"><Button onClick={() => { setForm(indEmpty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />New induction</Button></div>
      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No inductions."}
        columns={[
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "proj", header: "Project", cell: (r) => r.projects?.name ?? "—", hideOnMobile: true },
          { key: "date", header: "Date", cell: (r) => r.induction_date },
          { key: "by", header: "By", cell: (r) => r.conducted_by ?? "—", hideOnMobile: true },
          { key: "score", header: "Score", cell: (r) => r.test_score ?? "—", hideOnMobile: true },
          { key: "valid", header: "Valid until", cell: (r) => r.valid_until ?? "—" },
          { key: "status", header: "Status", cell: (r) => {
            const exp = r.valid_until && r.valid_until < today;
            return <Badge variant={exp ? "destructive" : "outline"}>{exp ? "Expired" : "Valid"}</Badge>;
          }},
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>New Safety Induction</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>Project</Label>
              <Select value={form.project_id} onValueChange={(v) => setForm({ ...form, project_id: v })}>
                <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>{(projects as any[]).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Induction date</Label><Input type="date" value={form.induction_date} onChange={(e) => setForm({ ...form, induction_date: e.target.value })} /></div>
              <div><Label>Valid until</Label><Input type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} /></div>
              <div><Label>Conducted by</Label><Input value={form.conducted_by} onChange={(e) => setForm({ ...form, conducted_by: e.target.value })} /></div>
              <div><Label>Test score</Label><Input type="number" value={form.test_score} onChange={(e) => setForm({ ...form, test_score: e.target.value })} /></div>
            </div>
            <div><Label>Topics covered</Label><Input value={form.topics_covered} onChange={(e) => setForm({ ...form, topics_covered: e.target.value })} /></div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Save</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

type PpeForm = { employee_id: string; ppe_item: string; quantity: string; issued_date: string; size: string; next_due_date: string };
const ppeEmpty: PpeForm = { employee_id: "", ppe_item: "Helmet", quantity: "1", issued_date: new Date().toISOString().slice(0,10), size: "", next_due_date: "" };

function PpeTab() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PpeForm>(ppeEmpty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["ppe"],
    queryFn: async () => (await supabase.from("ppe_issuance").select("*,employees(name:full_name)").order("issued_date", { ascending: false }).limit(500)).data ?? [],
  });
  const { data: employees = [] } = useQuery({ queryKey: ["emp-min"], queryFn: async () => (await supabase.from("employees").select("id,name:full_name").order("full_name")).data ?? [] });

  const create = useMutation({
    mutationFn: async (f: PpeForm) => {
      if (!f.employee_id) throw new Error("Employee required");
      const { error } = await supabase.from("ppe_issuance").insert({
        employee_id: f.employee_id, ppe_item: f.ppe_item, quantity: Number(f.quantity) || 1,
        issued_date: f.issued_date, size: f.size || null, next_due_date: f.next_due_date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("PPE issued"); setOpen(false); setForm(ppeEmpty); qc.invalidateQueries({ queryKey: ["ppe"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
        <Kpi label="Total issued" value={(data as any[]).reduce((s, r) => s + (r.quantity || 0), 0)} icon={HardHat} />
        <Kpi label="Records" value={data.length} icon={HardHat} />
        <Kpi label="Returned" value={(data as any[]).filter((r) => r.returned_date).length} icon={ShieldCheck} />
      </div>
      <div className="mb-3 flex justify-end"><Button onClick={() => { setForm(ppeEmpty); setOpen(true); }}><Plus className="h-4 w-4 mr-2" />Issue PPE</Button></div>
      <ResponsiveTable rows={data as any[]} rowKey={(r) => r.id} empty={isLoading ? "Loading…" : "No issuances."}
        columns={[
          { key: "emp", header: "Employee", cell: (r) => r.employees?.name ?? "—" },
          { key: "item", header: "Item", cell: (r) => r.ppe_item },
          { key: "qty", header: "Qty", cell: (r) => r.quantity },
          { key: "size", header: "Size", cell: (r) => r.size ?? "—", hideOnMobile: true },
          { key: "date", header: "Issued", cell: (r) => r.issued_date },
          { key: "next", header: "Next due", cell: (r) => r.next_due_date ?? "—", hideOnMobile: true },
          { key: "ret", header: "Returned", cell: (r) => r.returned_date ?? "—", hideOnMobile: true },
        ]} />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Issue PPE</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div><Label>Employee *</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{(employees as any[]).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>PPE item</Label>
                <Select value={form.ppe_item} onValueChange={(v) => setForm({ ...form, ppe_item: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Helmet","Safety Shoes","Safety Vest","Gloves","Goggles","Ear Plugs","Harness","Mask"].map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Quantity</Label><Input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
              <div><Label>Size</Label><Input value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} /></div>
              <div><Label>Issued date</Label><Input type="date" value={form.issued_date} onChange={(e) => setForm({ ...form, issued_date: e.target.value })} /></div>
              <div><Label>Next due</Label><Input type="date" value={form.next_due_date} onChange={(e) => setForm({ ...form, next_due_date: e.target.value })} /></div>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => create.mutate(form)} disabled={create.isPending}>Issue</Button>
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
