import { createFileRoute, Link } from "@tanstack/react-router";
import { withRoleGate } from "@/components/role-gate";
import { useMemo, useState } from "react";
import { MODULE_REGISTRY, deriveStatus, completionPct, type Status, type Depth } from "@/lib/module-registry";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { CheckCircle2, AlertCircle, Circle, ExternalLink } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/module-status")({
  component: withRoleGate("/admin/module-status", ModuleStatusPage),
});

const STATUS_STYLES: Record<Status, string> = {
  complete: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  partial: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  pending: "bg-rose-500/15 text-rose-600 border-rose-500/30",
};

const STATUS_LABEL: Record<Status, string> = {
  complete: "Complete",
  partial: "Partial",
  pending: "Pending",
};

function StatusPill({ status }: { status: Status }) {
  return (
    <Badge variant="outline" className={STATUS_STYLES[status]}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}

const DEPTHS: { key: Depth; label: string }[] = [
  { key: "list", label: "L" },
  { key: "create", label: "C" },
  { key: "detail", label: "D" },
  { key: "workflow", label: "W" },
];

function DepthDots({ depth }: { depth: Depth[] }) {
  return (
    <div className="flex gap-1">
      {DEPTHS.map((d) => {
        const on = depth.includes(d.key);
        return (
          <span
            key={d.key}
            title={d.key}
            className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-semibold border ${
              on ? "bg-primary/15 text-primary border-primary/30" : "bg-muted text-muted-foreground border-border"
            }`}
          >
            {d.label}
          </span>
        );
      })}
    </div>
  );
}

function ModuleStatusPage() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");

  const modules = useMemo(() => {
    return MODULE_REGISTRY.map((m) => ({
      ...m,
      status: deriveStatus(m.subPages),
      pct: completionPct(m.subPages),
    }));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules
      .map((m) => ({
        ...m,
        subPages: m.subPages.filter((s) => {
          const matchQ = !q || s.name.toLowerCase().includes(q) || s.route.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
          const matchS = filter === "all" || s.status === filter;
          return matchQ && matchS;
        }),
      }))
      .filter((m) => m.subPages.length > 0);
  }, [modules, search, filter]);

  const totals = useMemo(() => {
    const allSubs = modules.flatMap((m) => m.subPages);
    return {
      modules: modules.length,
      complete: modules.filter((m) => m.status === "complete").length,
      partial: modules.filter((m) => m.status === "partial").length,
      pending: modules.filter((m) => m.status === "pending").length,
      pct: completionPct(allSubs),
      subTotal: allSubs.length,
      subDone: allSubs.filter((s) => s.status === "complete").length,
    };
  }, [modules]);

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Module Readiness</h1>
        <p className="text-muted-foreground">Live build status for every ERP, HRMS, Tender and Attendance module.</p>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Modules" value={totals.modules} />
        <Kpi label="Complete" value={totals.complete} tone="emerald" />
        <Kpi label="Partial" value={totals.partial} tone="amber" />
        <Kpi label="Pending" value={totals.pending} tone="rose" />
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Overall</div>
            <div className="text-2xl font-bold">{totals.pct}%</div>
            <Progress value={totals.pct} className="mt-2 h-1.5" />
            <div className="text-[11px] text-muted-foreground mt-1">{totals.subDone}/{totals.subTotal} sub-pages</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Search module, sub-page, or route…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-sm"
        />
        <Select value={filter} onValueChange={(v) => setFilter(v as Status | "all")}>
          <SelectTrigger className="sm:w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="complete">Complete</SelectItem>
            <SelectItem value="partial">Partial</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Module cards */}
      <div className="grid gap-4">
        {filtered.length === 0 && (
          <Card><CardContent className="p-8 text-center text-muted-foreground">No matches.</CardContent></Card>
        )}
        <Accordion type="multiple" className="space-y-3">
          {filtered.map((m) => {
            const Icon = m.icon;
            const done = m.subPages.filter((s) => s.status === "complete").length;
            return (
              <AccordionItem key={m.key} value={m.key} className="border rounded-lg bg-card">
                <AccordionTrigger className="px-4 py-3 hover:no-underline">
                  <div className="flex flex-1 items-center gap-3 text-left">
                    <Icon className="h-5 w-5 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold truncate">{m.name}</span>
                        <StatusPill status={m.status} />
                      </div>
                      <div className="text-xs text-muted-foreground">{done}/{m.subPages.length} sub-pages · {m.pct}%</div>
                    </div>
                    <div className="hidden sm:block w-32">
                      <Progress value={m.pct} className="h-1.5" />
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sub-page</TableHead>
                        <TableHead>Route</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Depth</TableHead>
                        <TableHead>Notes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {m.subPages.map((s) => (
                        <TableRow key={s.route}>
                          <TableCell className="font-medium">
                            <span className="inline-flex items-center gap-2">
                              {s.status === "complete" ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> :
                               s.status === "partial" ? <AlertCircle className="h-4 w-4 text-amber-500" /> :
                               <Circle className="h-4 w-4 text-rose-500" />}
                              {s.name}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Link to={s.route} className="text-primary hover:underline inline-flex items-center gap-1 text-sm">
                              {s.route} <ExternalLink className="h-3 w-3" />
                            </Link>
                          </TableCell>
                          <TableCell><StatusPill status={s.status} /></TableCell>
                          <TableCell><DepthDots depth={s.depth} /></TableCell>
                          <TableCell className="text-xs text-muted-foreground">{s.notes ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </div>

      <div className="text-xs text-muted-foreground border-t pt-3">
        Depth legend: <strong>L</strong> List · <strong>C</strong> Create · <strong>D</strong> Detail · <strong>W</strong> Workflow
      </div>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: "emerald" | "amber" | "rose" }) {
  const color = tone === "emerald" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : tone === "rose" ? "text-rose-600" : "";
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-2xl font-bold ${color}`}>{value}</div>
      </CardContent>
    </Card>
  );
}
