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
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { toast } from "sonner";
import { Plus, Loader2, ListChecks, UserPlus2, UserMinus2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/lifecycle")({
  component: withRoleGate("/hrms/lifecycle", LifecyclePage),
});

interface Template { id: string; kind: "onboarding" | "offboarding"; name: string; items: { title: string; owner_role?: string; days_offset?: number }[]; active: boolean; }
interface Checklist { id: string; employee_id: string; template_id: string | null; kind: string; started_at: string; completed_at: string | null;
  employees?: { full_name: string; employee_code: string }; lifecycle_templates?: { name: string }; }
interface Task { id: string; checklist_id: string; title: string; owner_role: string | null; due_date: string | null; status: string; }
interface Emp { id: string; full_name: string; employee_code: string; }

function LifecyclePage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [emps, setEmps] = useState<Emp[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [t, c, e, tk] = await Promise.all([
      supabase.from("lifecycle_templates").select("*").order("created_at", { ascending: false }),
      supabase.from("lifecycle_checklists").select("*, employees(full_name, employee_code), lifecycle_templates(name)").order("started_at", { ascending: false }),
      supabase.from("employees").select("id, full_name, employee_code").eq("employment_status", "active").order("full_name"),
      supabase.from("lifecycle_tasks").select("*"),
    ]);
    setTemplates((t.data ?? []) as unknown as Template[]);
    setChecklists((c.data ?? []) as Checklist[]);
    setEmps((e.data ?? []) as Emp[]);
    setTasks((tk.data ?? []) as Task[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const startChecklist = async (employeeId: string, templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    const { data: cl, error } = await supabase
      .from("lifecycle_checklists")
      .insert({ employee_id: employeeId, template_id: templateId, kind: tpl.kind })
      .select("id").single();
    if (error || !cl) return toast.error(error?.message || "Failed");
    const today = new Date();
    const tasksToInsert = (tpl.items ?? []).map((it) => ({
      checklist_id: cl.id, title: it.title, owner_role: it.owner_role || null,
      due_date: it.days_offset != null ? new Date(today.getTime() + it.days_offset * 86400000).toISOString().slice(0, 10) : null,
    }));
    if (tasksToInsert.length) await supabase.from("lifecycle_tasks").insert(tasksToInsert);
    toast.success("Checklist started");
    load();
  };

  const toggleTask = async (id: string, done: boolean) => {
    const { error } = await supabase.from("lifecycle_tasks").update({
      status: done ? "done" : "pending", completed_at: done ? new Date().toISOString() : null,
    }).eq("id", id);
    if (error) toast.error(error.message); else load();
  };

  return (
    <ListPageShell title="Employee Lifecycle" subtitle={`${templates.length} templates · ${checklists.length} active checklists`} action={null}>
      <Tabs defaultValue="checklists">
        <TabsList>
          <TabsTrigger value="checklists"><ListChecks className="h-4 w-4 mr-1" /> Checklists</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="checklists" className="mt-4">
          <div className="flex justify-end mb-3"><StartDrawer emps={emps} templates={templates.filter((t) => t.active)} onStart={startChecklist} /></div>
          {loading ? <Spinner /> : (
            <div className="grid sm:grid-cols-2 gap-3">
              {checklists.map((c) => {
                const cTasks = tasks.filter((t) => t.checklist_id === c.id);
                const done = cTasks.filter((t) => t.status === "done").length;
                const isOpen = openId === c.id;
                return (
                  <Card key={c.id}><CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold flex items-center gap-2">
                          {c.kind === "onboarding" ? <UserPlus2 className="h-4 w-4" /> : <UserMinus2 className="h-4 w-4" />}
                          {c.employees?.full_name}
                        </p>
                        <p className="text-xs text-muted-foreground">{c.lifecycle_templates?.name || "—"} · started {new Date(c.started_at).toLocaleDateString()}</p>
                      </div>
                      <Badge variant={c.completed_at ? "default" : "secondary"}>{done}/{cTasks.length} done</Badge>
                    </div>
                    <Button size="sm" variant="ghost" className="mt-2 h-7" onClick={() => setOpenId(isOpen ? null : c.id)}>
                      {isOpen ? "Hide" : "Show"} tasks
                    </Button>
                    {isOpen && (
                      <ul className="mt-2 space-y-1.5">
                        {cTasks.map((t) => (
                          <li key={t.id} className="flex items-start gap-2 text-xs">
                            <Checkbox checked={t.status === "done"} onCheckedChange={(v) => toggleTask(t.id, !!v)} className="mt-0.5" />
                            <div className="flex-1">
                              <p className={t.status === "done" ? "line-through text-muted-foreground" : ""}>{t.title}</p>
                              <p className="text-[10px] text-muted-foreground">{t.owner_role || "—"} · due {t.due_date || "—"}</p>
                            </div>
                          </li>
                        ))}
                        {cTasks.length === 0 && <li className="text-xs text-muted-foreground">No tasks.</li>}
                      </ul>
                    )}
                  </CardContent></Card>
                );
              })}
              {checklists.length === 0 && <EmptyCard text="No checklists in flight." />}
            </div>
          )}
        </TabsContent>

        <TabsContent value="templates" className="mt-4">
          <div className="flex justify-end mb-3"><TemplateDrawer onSaved={load} /></div>
          {loading ? <Spinner /> : (
            <div className="grid sm:grid-cols-2 gap-3">
              {templates.map((t) => (
                <Card key={t.id}><CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{t.name}</p>
                    <Badge variant="outline" className="capitalize">{t.kind}</Badge>
                  </div>
                  <ul className="text-xs mt-2 space-y-0.5">
                    {(t.items ?? []).map((it, i) => (
                      <li key={i} className="text-muted-foreground">• {it.title} <span className="text-[10px]">({it.owner_role || "—"}, +{it.days_offset ?? 0}d)</span></li>
                    ))}
                  </ul>
                </CardContent></Card>
              ))}
              {templates.length === 0 && <EmptyCard text="No templates yet." />}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </ListPageShell>
  );
}

function Spinner() { return <div className="grid place-items-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>; }
function EmptyCard({ text }: { text: string }) { return <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">{text}</CardContent></Card>; }

function StartDrawer({ emps, templates, onStart }: { emps: Emp[]; templates: Template[]; onStart: (e: string, t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [emp, setEmp] = useState(""); const [tpl, setTpl] = useState("");
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button disabled={!templates.length}><Plus className="h-4 w-4 mr-1" /> Start checklist</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Start lifecycle checklist</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (emp && tpl) { onStart(emp, tpl); setOpen(false); setEmp(""); setTpl(""); } }}>
          <div><Label>Employee *</Label>
            <Select value={emp} onValueChange={setEmp}><SelectTrigger><SelectValue placeholder="Pick employee" /></SelectTrigger>
              <SelectContent>{emps.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Template *</Label>
            <Select value={tpl} onValueChange={setTpl}><SelectTrigger><SelectValue placeholder="Pick template" /></SelectTrigger>
              <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name} ({t.kind})</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DrawerFooter><Button type="submit" disabled={!emp || !tpl}>Start</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}

function TemplateDrawer({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(""); const [kind, setKind] = useState<"onboarding" | "offboarding">("onboarding");
  const [items, setItems] = useState<{ title: string; owner_role: string; days_offset: string }[]>([{ title: "", owner_role: "hr", days_offset: "0" }]);

  const addRow = () => setItems([...items, { title: "", owner_role: "hr", days_offset: "0" }]);
  const updateRow = (i: number, patch: Partial<typeof items[number]>) => setItems(items.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const removeRow = (i: number) => setItems(items.filter((_, idx) => idx !== i));

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> New template</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>Lifecycle template</DrawerTitle></DrawerHeader>
        <form className="grid gap-3 max-h-[70vh] overflow-y-auto" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const cleanItems = items.filter((i) => i.title.trim()).map((i) => ({
            title: i.title, owner_role: i.owner_role || null,
            days_offset: i.days_offset !== "" ? Number(i.days_offset) : 0,
          }));
          const { error } = await supabase.from("lifecycle_templates").insert({ name, kind, items: cleanItems as any });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Template saved"); setOpen(false); setName(""); setItems([{ title: "", owner_role: "hr", days_offset: "0" }]); onSaved(); }
        }}>
          <div><Label>Name *</Label><Input required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Kind</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as any)}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="onboarding">Onboarding</SelectItem><SelectItem value="offboarding">Offboarding</SelectItem></SelectContent>
            </Select>
          </div>
          <div>
            <Label>Tasks</Label>
            <div className="space-y-2">
              {items.map((it, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-6" placeholder="Title" value={it.title} onChange={(e) => updateRow(i, { title: e.target.value })} />
                  <Input className="col-span-3" placeholder="role" value={it.owner_role} onChange={(e) => updateRow(i, { owner_role: e.target.value })} />
                  <Input className="col-span-2" type="number" placeholder="day" value={it.days_offset} onChange={(e) => updateRow(i, { days_offset: e.target.value })} />
                  <Button type="button" variant="ghost" size="sm" className="col-span-1" onClick={() => removeRow(i)}>×</Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="h-3 w-3 mr-1" /> Add task</Button>
            </div>
          </div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
