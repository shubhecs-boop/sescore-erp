import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DrawerFooter } from "@/components/detail-drawer";
import { toast } from "sonner";
import { Plus, Loader2, Star } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/skills")({
  component: withRoleGate("/hrms/skills", SkillsPage),
});

interface Skill { id: string; name: string; category: string | null; }
interface Emp { id: string; full_name: string; employee_code: string; department: string | null; }
interface EmpSkill { id: string; employee_id: string; skill_id: string; level: number; certified: boolean; last_assessed_at: string | null; }

function SkillsPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [emps, setEmps] = useState<Emp[]>([]);
  const [matrix, setMatrix] = useState<EmpSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDept, setFilterDept] = useState("all");

  const load = async () => {
    setLoading(true);
    const [s, e, m] = await Promise.all([
      supabase.from("skills").select("*").order("name"),
      supabase.from("employees").select("id, full_name, employee_code, department").eq("employment_status", "active").order("full_name"),
      supabase.from("employee_skills").select("*"),
    ]);
    setSkills((s.data ?? []) as Skill[]);
    setEmps((e.data ?? []) as Emp[]);
    setMatrix((m.data ?? []) as EmpSkill[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const depts = useMemo(() => Array.from(new Set(emps.map((e) => e.department).filter(Boolean))) as string[], [emps]);
  const visibleEmps = filterDept === "all" ? emps : emps.filter((e) => e.department === filterDept);

  const cell = (empId: string, skillId: string) => matrix.find((m) => m.employee_id === empId && m.skill_id === skillId);

  const setLevel = async (empId: string, skillId: string, level: number) => {
    const existing = cell(empId, skillId);
    if (level === 0) {
      if (!existing) return;
      const { error } = await supabase.from("employee_skills").delete().eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else if (existing) {
      const { error } = await supabase.from("employee_skills").update({ level, last_assessed_at: new Date().toISOString().slice(0, 10) }).eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("employee_skills").insert({ employee_id: empId, skill_id: skillId, level, last_assessed_at: new Date().toISOString().slice(0, 10) });
      if (error) return toast.error(error.message);
    }
    load();
  };

  return (
    <ListPageShell title="Skill Matrix" subtitle={`${emps.length} active employees × ${skills.length} skills`} action={<SkillDrawer onSaved={load} />}>
      <div className="flex items-center gap-3 mb-4">
        <Label className="text-xs">Department</Label>
        <Select value={filterDept} onValueChange={setFilterDept}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {depts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {loading ? <div className="grid place-items-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : skills.length === 0 ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground text-center">No skills defined yet. Add a skill to start mapping.</CardContent></Card>
      ) : (
        <Card><CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 sticky top-0">
              <tr>
                <th className="text-left p-2 sticky left-0 bg-muted/40 z-10">Employee</th>
                {skills.map((s) => <th key={s.id} className="p-2 text-center min-w-[80px]" title={s.category ?? ""}>{s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {visibleEmps.map((e) => (
                <tr key={e.id} className="border-t hover:bg-muted/20">
                  <td className="p-2 sticky left-0 bg-background font-medium">
                    {e.full_name}
                    <span className="block text-[10px] text-muted-foreground">{e.employee_code}</span>
                  </td>
                  {skills.map((s) => {
                    const c = cell(e.id, s.id);
                    return (
                      <td key={s.id} className="p-1 text-center">
                        <Select value={String(c?.level ?? 0)} onValueChange={(v) => setLevel(e.id, s.id, Number(v))}>
                          <SelectTrigger className="h-7 w-14 mx-auto text-[11px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">—</SelectItem>
                            {[1,2,3,4,5].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent></Card>
      )}

      <p className="text-xs text-muted-foreground mt-3"><Star className="h-3 w-3 inline" /> Levels: 1=novice · 5=expert. — = not rated.</p>
    </ListPageShell>
  );
}

function SkillDrawer({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(""); const [category, setCategory] = useState("");
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild><Button><Plus className="h-4 w-4 mr-1" /> Add skill</Button></DrawerTrigger>
      <DrawerContent>
        <DrawerHeader><DrawerTitle>New skill</DrawerTitle></DrawerHeader>
        <form className="grid gap-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const { error } = await supabase.from("skills").insert({ name, category: category || null });
          setBusy(false);
          if (error) toast.error(error.message);
          else { toast.success("Skill added"); setOpen(false); setName(""); setCategory(""); onSaved(); }
        }}>
          <div><Label>Name *</Label><Input required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Category</Label><Input placeholder="Electrical, Software, Safety…" value={category} onChange={(e) => setCategory(e.target.value)} /></div>
          <DrawerFooter><Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button></DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
