import { createFileRoute } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Loader2, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/org-chart")({
  component: withRoleGate("/hrms/org-chart", OrgChartPage),
});

interface Emp { id: string; full_name: string; designation: string | null; department: string | null; reporting_manager_id: string | null; employee_code: string; }

function OrgChartPage() {
  const [emps, setEmps] = useState<Emp[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { (async () => {
    const { data } = await supabase.from("employees")
      .select("id, full_name, designation, department, reporting_manager_id, employee_code")
      .eq("employment_status", "active").order("full_name");
    setEmps((data ?? []) as Emp[]); setLoading(false);
  })(); }, []);

  const tree = useMemo(() => {
    const byParent = new Map<string | null, Emp[]>();
    emps.forEach((e) => {
      const k = e.reporting_manager_id;
      if (!byParent.has(k)) byParent.set(k, []);
      byParent.get(k)!.push(e);
    });
    return byParent;
  }, [emps]);

  const roots = tree.get(null) ?? [];

  return (
    <ListPageShell title="Org Chart" subtitle={`${emps.length} active employees`} action={null}>
      {loading ? <div className="grid place-items-center h-40"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
        <Card><CardContent className="p-4 overflow-x-auto">
          {roots.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No reporting hierarchy mapped yet. Set <em>reporting manager</em> on employees to build the tree.</p>
          ) : (
            <ul className="space-y-1">{roots.map((r) => <Node key={r.id} emp={r} tree={tree} depth={0} />)}</ul>
          )}
        </CardContent></Card>
      )}
    </ListPageShell>
  );
}

function Node({ emp, tree, depth }: { emp: Emp; tree: Map<string | null, Emp[]>; depth: number }) {
  const children = tree.get(emp.id) ?? [];
  const [open, setOpen] = useState(depth < 2);
  return (
    <li>
      <div className="flex items-center gap-2 py-1.5" style={{ paddingLeft: depth * 24 }}>
        {children.length > 0 ? (
          <button onClick={() => setOpen(!open)} className="text-muted-foreground hover:text-foreground">
            <ChevronRight className={`h-4 w-4 transition-transform ${open ? "rotate-90" : ""}`} />
          </button>
        ) : <span className="w-4" />}
        <Avatar className="h-7 w-7"><AvatarFallback className="text-[10px]">{emp.full_name.split(" ").map((s) => s[0]).slice(0, 2).join("")}</AvatarFallback></Avatar>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{emp.full_name}</p>
          <p className="text-xs text-muted-foreground truncate">{emp.designation || "—"} · {emp.department || "—"}</p>
        </div>
        {children.length > 0 && <Badge variant="outline" className="text-[10px]">{children.length}</Badge>}
      </div>
      {open && children.length > 0 && (
        <ul>{children.map((c) => <Node key={c.id} emp={c} tree={tree} depth={depth + 1} />)}</ul>
      )}
    </li>
  );
}
