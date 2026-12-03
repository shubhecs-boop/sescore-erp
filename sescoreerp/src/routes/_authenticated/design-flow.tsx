import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { initDesignFlow } from "@/lib/design-flow.functions";
import { stageDefByCode } from "@/lib/design-flow-spec";
import { DesignFlowWorkbench } from "@/components/design-flow/DesignFlowWorkbench";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/detail-drawer";
import { Flame, Plus, ShieldCheck, AlertTriangle, CheckCircle2, ExternalLink } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/design-flow")({
  component: DesignFlowHubPage,
});

function DesignFlowHubPage() {
  const qc = useQueryClient();
  const initFn = useServerFn(initDesignFlow);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [newOpen, setNewOpen] = useState(false);
  const [targetType, setTargetType] = useState<"project" | "tender">("project");
  const [targetId, setTargetId] = useState("");
  const [selectedFlow, setSelectedFlow] = useState<any | null>(null);

  const { data: flows = [], isLoading } = useQuery({
    queryKey: ["design-flows-hub"],
    queryFn: async () => {
      const db = supabase as any;
      const { data, error } = await db
        .from("design_flows")
        .select("*, projects(id,name,project_code), tenders(id,title,tender_no)")
        .order("updated_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: openObs = [] } = useQuery({
    queryKey: ["design-flows-open-obs"],
    queryFn: async () => {
      const db = supabase as any;
      const { data } = await db
        .from("statutory_observations")
        .select("id, design_flow_id, stage_code, status")
        .in("status", ["open", "in_progress"]);
      return data ?? [];
    },
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects-min"],
    enabled: newOpen,
    queryFn: async () => (await supabase.from("projects").select("id,name,project_code").order("name")).data ?? [],
  });

  const { data: tenders = [] } = useQuery({
    queryKey: ["tenders-min"],
    enabled: newOpen,
    queryFn: async () => (await supabase.from("tenders").select("id,title,tender_no").order("created_at", { ascending: false }).limit(200)).data ?? [],
  });

  const startFlow = useMutation({
    mutationFn: async () => {
      if (!targetId) throw new Error("Select a project or tender");
      return initFn({
        data: targetType === "project" ? { projectId: targetId } : { tenderId: targetId },
      });
    },
    onSuccess: (res) => {
      toast.success("Design Flow ready");
      setNewOpen(false);
      setTargetId("");
      qc.invalidateQueries({ queryKey: ["design-flows-hub"] });
      setSelectedFlow(res.flow);
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const obsCountByFlow = (openObs as any[]).reduce<Record<string, number>>((acc, o) => {
    acc[o.design_flow_id] = (acc[o.design_flow_id] ?? 0) + 1;
    return acc;
  }, {});

  const filtered = (flows as any[]).filter((f) => {
    if (statusFilter !== "all" && f.overall_status !== statusFilter) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [f.flow_name, f.occupancy_class, f.projects?.name, f.tenders?.title, f.current_stage]
      .some((v) => String(v ?? "").toLowerCase().includes(s));
  });

  const kpis = {
    total: flows.length,
    awaitingFspa: (flows as any[]).filter((f) => f.overall_status === "awaiting_fspa").length,
    awaitingFsca: (flows as any[]).filter((f) => f.overall_status === "awaiting_fsca").length,
    openObs: openObs.length,
    completed: (flows as any[]).filter((f) => f.overall_status === "fsca_approved" || f.overall_status === "completed").length,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fire Design & Statutory Approvals (A–R)"
        subtitle="Track Tender Design Inputs, Hydraulic Calcs, Gujarat FSPA & FSCA Loops, Shop Coordination, and As-Built Handover."
        action={
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4 mr-1" /> Start Design Flow
          </Button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Total Flows" value={kpis.total} icon={Flame} />
        <Kpi label="Awaiting FSPA" value={kpis.awaitingFspa} icon={ShieldCheck} />
        <Kpi label="Awaiting FSCA" value={kpis.awaitingFsca} icon={ShieldCheck} />
        <Kpi label="Open Observations" value={kpis.openObs} icon={AlertTriangle} warn={kpis.openObs > 0} />
        <Kpi label="NOC / Completed" value={kpis.completed} icon={CheckCircle2} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search project, tender, occupancy, stage…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-sm"
        />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="in_progress">In Progress</SelectItem>
            <SelectItem value="awaiting_fspa">Awaiting FSPA</SelectItem>
            <SelectItem value="fspa_approved">FSPA Approved</SelectItem>
            <SelectItem value="awaiting_fsca">Awaiting FSCA</SelectItem>
            <SelectItem value="fsca_approved">FSCA Approved</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelectedFlow(r)}
        empty={isLoading ? "Loading…" : "No Design Flows yet. Click 'Start Design Flow' to initialize one."}
        columns={[
          {
            key: "name",
            header: "Project / Tender",
            cell: (r) => (
              <div>
                <div className="font-medium">{r.flow_name}</div>
                <div className="text-xs text-muted-foreground">
                  {r.projects ? `Project: ${r.projects.project_code ?? r.projects.name}` : r.tenders ? `Tender: ${r.tenders.title}` : "—"}
                  {r.occupancy_class ? ` · ${r.occupancy_class}` : ""}
                </div>
              </div>
            ),
          },
          {
            key: "stage",
            header: "Active Stage",
            cell: (r) => {
              const def = stageDefByCode(r.current_stage);
              return (
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="font-mono">{r.current_stage}</Badge>
                  <span className="text-xs text-muted-foreground hidden sm:inline">{def?.title}</span>
                </div>
              );
            },
          },
          {
            key: "obs",
            header: "Open Obs",
            cell: (r) => {
              const cnt = obsCountByFlow[r.id] ?? 0;
              return cnt > 0 ? <Badge variant="destructive">{cnt}</Badge> : <span className="text-xs text-muted-foreground">0</span>;
            },
          },
          {
            key: "status",
            header: "Overall Status",
            cell: (r) => (
              <Badge variant="outline" className="capitalize">
                {String(r.overall_status).replace(/_/g, " ")}
              </Badge>
            ),
          },
          {
            key: "link",
            header: "",
            cell: (r) =>
              r.project_id ? (
                <Link
                  to="/projects/$projectId/design-flow"
                  params={{ projectId: r.project_id }}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center text-xs text-primary hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3 ml-1" />
                </Link>
              ) : r.tender_id ? (
                <Link
                  to="/tenders/$tenderId"
                  params={{ tenderId: r.tender_id }}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center text-xs text-primary hover:underline"
                >
                  Tender <ExternalLink className="h-3 w-3 ml-1" />
                </Link>
              ) : null,
          },
        ]}
      />

      {/* Initialize Drawer */}
      <Drawer open={newOpen} onOpenChange={setNewOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Initialize Design Flow (Stages A–R)</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-3">
            <div>
              <Label>Link to</Label>
              <Select value={targetType} onValueChange={(v) => { setTargetType(v as any); setTargetId(""); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="project">Project (Full A–R Flow)</SelectItem>
                  <SelectItem value="tender">Tender (Pre-Bid Design Inputs A–D)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{targetType === "project" ? "Project *" : "Tender *"}</Label>
              <Select value={targetId} onValueChange={setTargetId}>
                <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                <SelectContent>
                  {targetType === "project"
                    ? (projects as any[]).map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.project_code ? `${p.project_code} — ` : ""}{p.name}</SelectItem>
                      ))
                    : (tenders as any[]).map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.tender_no ? `${t.tender_no} — ` : ""}{t.title}</SelectItem>
                      ))}
                </SelectContent>
              </Select>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button onClick={() => startFlow.mutate()} disabled={startFlow.isPending}>Initialize</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Workbench Drawer */}
      <Drawer open={!!selectedFlow} onOpenChange={(o) => !o && setSelectedFlow(null)}>
        <DrawerContent size="xl">
          <DrawerHeader>
            <DrawerTitle>{selectedFlow?.flow_name ?? "Design Flow Workbench"}</DrawerTitle>
          </DrawerHeader>
          <DrawerBody>
            {selectedFlow && <DesignFlowWorkbench flowId={selectedFlow.id} />}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Kpi({ label, value, icon: Icon, warn }: { label: string; value: number; icon: any; warn?: boolean }) {
  return (
    <Card className={warn ? "border-destructive/40 bg-destructive/5" : ""}>
      <CardContent className="p-3 flex items-center justify-between">
        <div>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className={`text-xl font-bold mt-0.5 ${warn ? "text-destructive" : ""}`}>{value}</div>
        </div>
        <Icon className={`h-5 w-5 ${warn ? "text-destructive" : "text-muted-foreground"}`} />
      </CardContent>
    </Card>
  );
}
