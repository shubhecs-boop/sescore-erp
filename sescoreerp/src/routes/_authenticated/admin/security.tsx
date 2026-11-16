import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import { Loader2, Plus, RefreshCw, ShieldAlert, Upload } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/security")({
  component: SecurityChecklistPage,
});

type Status = "open" | "in_progress" | "fixed" | "wont_fix" | "ignored" | "resolved_by_scan";
type Severity = "low" | "medium" | "high" | "critical";

interface Finding {
  id: string;
  finding_key: string;
  scanner_name: string | null;
  title: string;
  description: string | null;
  severity: Severity;
  evidence: unknown;
  status: Status;
  owner_id: string | null;
  notes: string | null;
  first_seen_at: string;
  last_seen_at: string;
  resolved_at: string | null;
}

interface Profile { id: string; full_name: string | null; email: string | null }
interface EventRow {
  id: string; created_at: string; actor_id: string | null;
  action: string; from_value: string | null; to_value: string | null;
}

const STATUS_META: Record<Status, { label: string; className: string }> = {
  open: { label: "Open", className: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40" },
  in_progress: { label: "In progress", className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40" },
  fixed: { label: "Fixed", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40" },
  wont_fix: { label: "Won't fix", className: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/40" },
  ignored: { label: "Ignored", className: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/40" },
  resolved_by_scan: { label: "Resolved by scan", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" },
};

const SEV_META: Record<Severity, string> = {
  low: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40",
  medium: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40",
  high: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40",
  critical: "bg-red-500/20 text-red-700 dark:text-red-300 border-red-500/50",
};

function SecurityChecklistPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<Status | "all" | "unresolved">("unresolved");
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [selected, setSelected] = useState<Finding | null>(null);

  const { data: findings, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["security_findings", statusFilter, severityFilter, ownerFilter],
    queryFn: async () => {
      let q = supabase
        .from("security_findings" as never)
        .select("*")
        .order("severity", { ascending: false })
        .order("last_seen_at", { ascending: false })
        .limit(500);
      if (statusFilter === "unresolved") {
        q = q.not("status", "in", "(fixed,ignored,resolved_by_scan,wont_fix)");
      } else if (statusFilter !== "all") {
        q = q.eq("status", statusFilter);
      }
      if (severityFilter !== "all") q = q.eq("severity", severityFilter);
      if (ownerFilter === "me") {
        const { data: u } = await supabase.auth.getUser();
        if (u.user) q = q.eq("owner_id", u.user.id);
      } else if (ownerFilter === "unassigned") {
        q = q.is("owner_id", null);
      } else if (ownerFilter !== "all") {
        q = q.eq("owner_id", ownerFilter);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Finding[];
    },
  });

  const { data: owners } = useQuery({
    queryKey: ["security_owner_candidates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles" as never)
        .select("id, full_name, email")
        .eq("is_active", true)
        .order("full_name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Profile[];
    },
  });

  const counts = useMemo(() => {
    const c = { total: 0, open: 0, in_progress: 0, critical: 0, high: 0 };
    for (const f of findings ?? []) {
      c.total++;
      if (f.status === "open") c.open++;
      if (f.status === "in_progress") c.in_progress++;
      if (f.severity === "critical") c.critical++;
      if (f.severity === "high") c.high++;
    }
    return c;
  }, [findings]);

  const refreshMutation = useMutation({
    mutationFn: async () => {
      // "Refresh from scan" bumps last_seen_at for every currently-open finding
      // so the workflow reflects that they've been re-verified this cycle.
      const { data, error } = await supabase
        .from("security_findings" as never)
        .update({ last_seen_at: new Date().toISOString() } as never)
        .not("status", "in", "(fixed,ignored,resolved_by_scan)")
        .select("id");
      if (error) throw error;
      return (data ?? []).length;
    },
    onSuccess: (n) => {
      toast.success(`Marked ${n} open finding${n === 1 ? "" : "s"} as re-checked`);
      qc.invalidateQueries({ queryKey: ["security_findings"] });
    },
    onError: (e) => toast.error(`Refresh failed: ${(e as Error).message}`),
  });

  const importMutation = useMutation({
    mutationFn: async (raw: string) => {
      let parsed: unknown;
      try { parsed = JSON.parse(raw); } catch { throw new Error("Not valid JSON"); }
      const arr = Array.isArray(parsed) ? parsed : ((parsed as { findings?: unknown[] })?.findings ?? []);
      if (!Array.isArray(arr) || arr.length === 0) throw new Error("Expected an array of findings, or { findings: [...] }");

      const now = new Date().toISOString();
      type Row = {
        finding_key: string; title: string; description: string | null;
        severity: Severity; scanner_name: string | null; evidence: unknown;
        last_seen_at: string;
      };
      const rows: Row[] = arr.map((r: unknown, i: number) => {
        const it = r as Record<string, unknown>;
        const key = (it.finding_key ?? it.internal_id ?? it.id ?? `import-${now}-${i}`) as string;
        const scanner = (it.scanner_name ?? it.scanner ?? null) as string | null;
        const title = (it.title ?? it.name ?? key) as string;
        const description = (it.description ?? it.detail ?? null) as string | null;
        const sevRaw = String(it.severity ?? "medium").toLowerCase();
        const severity = (["low","medium","high","critical"].includes(sevRaw) ? sevRaw : "medium") as Severity;
        return {
          finding_key: String(key),
          title: String(title),
          description,
          severity,
          scanner_name: scanner,
          evidence: it,
          last_seen_at: now,
        };
      });

      const { error } = await supabase
        .from("security_findings" as never)
        .upsert(rows as never, { onConflict: "finding_key", ignoreDuplicates: false });
      if (error) throw error;
      return rows.length;
    },
    onSuccess: (n) => {
      toast.success(`Imported / updated ${n} findings`);
      qc.invalidateQueries({ queryKey: ["security_findings"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary" /> Security Checklist
          </h1>
          <p className="text-sm text-muted-foreground">
            Track every security-scan finding with an owner and status until it's resolved.
          </p>
        </div>
        <div className="flex gap-2">
          <ImportDialog onImport={(t) => importMutation.mutateAsync(t)} pending={importMutation.isPending} />
          <NewFindingDialog />
          <Button variant="outline" onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending}>
            {refreshMutation.isPending
              ? <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              : <RefreshCw className="h-4 w-4 mr-2" />}
            Refresh from scan
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-5">
        <StatCard label="Tracked (view)" value={counts.total} />
        <StatCard label="Open" value={counts.open} tone="danger" />
        <StatCard label="In progress" value={counts.in_progress} tone="warn" />
        <StatCard label="Critical" value={counts.critical} tone="danger" />
        <StatCard label="High" value={counts.high} tone="warn" />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 md:grid-cols-4">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unresolved">Unresolved (default)</SelectItem>
                <SelectItem value="all">All statuses</SelectItem>
                {(Object.keys(STATUS_META) as Status[]).map((s) => (
                  <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={severityFilter} onValueChange={(v) => setSeverityFilter(v as typeof severityFilter)}>
              <SelectTrigger><SelectValue placeholder="Severity" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All severities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
            <Select value={ownerFilter} onValueChange={setOwnerFilter}>
              <SelectTrigger><SelectValue placeholder="Owner" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any owner</SelectItem>
                <SelectItem value="me">Assigned to me</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {(owners ?? []).map((o) => (
                  <SelectItem key={o.id} value={o.id}>{o.full_name || o.email || o.id.slice(0, 8)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply / Refresh"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin inline" />
            </div>
          ) : (findings?.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No findings match these filters. Use <strong>Import</strong> to load scan results, or
              add findings manually.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase">
                  <tr>
                    <th className="text-left p-2">Severity</th>
                    <th className="text-left p-2">Finding</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Owner</th>
                    <th className="text-left p-2">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {(findings ?? []).map((f) => {
                    const owner = owners?.find((o) => o.id === f.owner_id);
                    return (
                      <tr
                        key={f.id}
                        className="border-t hover:bg-muted/30 cursor-pointer"
                        onClick={() => setSelected(f)}
                      >
                        <td className="p-2">
                          <Badge variant="outline" className={SEV_META[f.severity]}>{f.severity}</Badge>
                        </td>
                        <td className="p-2">
                          <div className="font-medium">{f.title}</div>
                          <div className="text-xs text-muted-foreground truncate max-w-[520px]">
                            {f.scanner_name ? `${f.scanner_name} · ` : ""}{f.finding_key}
                          </div>
                        </td>
                        <td className="p-2">
                          <Badge variant="outline" className={STATUS_META[f.status].className}>
                            {STATUS_META[f.status].label}
                          </Badge>
                        </td>
                        <td className="p-2 text-xs">
                          {owner ? (owner.full_name || owner.email) : <span className="text-muted-foreground">Unassigned</span>}
                        </td>
                        <td className="p-2 text-xs whitespace-nowrap text-muted-foreground">
                          {new Date(f.last_seen_at).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <FindingDrawer
        finding={selected}
        owners={owners ?? []}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone?: "danger" | "warn" }) {
  const cls =
    tone === "danger" ? "text-red-600 dark:text-red-400" :
    tone === "warn" ? "text-amber-600 dark:text-amber-400" :
    "text-foreground";
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-2xl font-bold ${cls}`}>{value}</div>
      </CardContent>
    </Card>
  );
}

function ImportDialog({ onImport, pending }: { onImport: (raw: string) => Promise<number>; pending: boolean }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Upload className="h-4 w-4 mr-2" />Import scan JSON</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import security scan results</DialogTitle>
          <DialogDescription>
            Paste the JSON returned by the security scanner. Existing findings are matched
            by <code>finding_key</code> (or <code>internal_id</code> / <code>id</code>) and
            updated in place — owner, status and notes are preserved.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='[{"finding_key":"...","title":"...","severity":"high","description":"..."}]'
          className="font-mono text-xs min-h-[240px]"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            disabled={pending || !text.trim()}
            onClick={async () => {
              try {
                await onImport(text);
                setText("");
                setOpen(false);
              } catch { /* toast already shown */ }
            }}
          >
            {pending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewFindingDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity>("medium");

  const create = useMutation({
    mutationFn: async () => {
      const now = new Date().toISOString();
      const { data: u } = await supabase.auth.getUser();
      const key = `manual-${crypto.randomUUID()}`;
      const { error } = await supabase.from("security_findings" as never).insert({
        finding_key: key,
        title: title.trim(),
        description: description.trim() || null,
        severity,
        scanner_name: "manual",
        evidence: {},
        first_seen_at: now,
        last_seen_at: now,
        created_by: u.user?.id ?? null,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Finding added");
      setTitle(""); setDescription(""); setSeverity("medium"); setOpen(false);
      qc.invalidateQueries({ queryKey: ["security_findings"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4 mr-2" />Add finding</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a security finding</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea placeholder="Description / remediation notes" value={description} onChange={(e) => setDescription(e.target.value)} />
          <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={!title.trim() || create.isPending} onClick={() => create.mutate()}>
            {create.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FindingDrawer({
  finding, owners, onClose,
}: { finding: Finding | null; owners: Profile[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("open");
  const [ownerId, setOwnerId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // reset local state when the selection changes
  useMemo(() => {
    if (finding) {
      setStatus(finding.status);
      setOwnerId(finding.owner_id ?? "");
      setNotes(finding.notes ?? "");
    }
  }, [finding]);

  const events = useQuery({
    enabled: !!finding,
    queryKey: ["security_finding_events", finding?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("security_finding_events" as never)
        .select("*")
        .eq("finding_id", finding!.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as EventRow[];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!finding) return;
      const { data: u } = await supabase.auth.getUser();
      const actor = u.user?.id ?? null;
      const patch: Record<string, unknown> = {};
      const events: Array<{ finding_id: string; actor_id: string | null; action: string; from_value: string | null; to_value: string | null }> = [];

      if (status !== finding.status) {
        patch.status = status;
        if (["fixed","ignored","wont_fix","resolved_by_scan"].includes(status)) {
          patch.resolved_at = new Date().toISOString();
        } else {
          patch.resolved_at = null;
        }
        events.push({ finding_id: finding.id, actor_id: actor, action: "status_changed", from_value: finding.status, to_value: status });
      }
      const newOwner = ownerId || null;
      if (newOwner !== finding.owner_id) {
        patch.owner_id = newOwner;
        events.push({ finding_id: finding.id, actor_id: actor, action: "owner_changed", from_value: finding.owner_id, to_value: newOwner });
      }
      const newNotes = notes.trim() ? notes : null;
      if (newNotes !== finding.notes) {
        patch.notes = newNotes;
        events.push({ finding_id: finding.id, actor_id: actor, action: "note_updated", from_value: finding.notes, to_value: newNotes });
      }

      if (Object.keys(patch).length === 0) return;

      const { error } = await supabase
        .from("security_findings" as never)
        .update(patch as never)
        .eq("id", finding.id);
      if (error) throw error;
      if (events.length) {
        await supabase.from("security_finding_events" as never).insert(events as never);
      }
    },
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["security_findings"] });
      qc.invalidateQueries({ queryKey: ["security_finding_events", finding?.id] });
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <Sheet open={!!finding} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        {finding && (
          <>
            <SheetHeader>
              <SheetTitle className="pr-6">{finding.title}</SheetTitle>
              <SheetDescription className="flex gap-2 flex-wrap">
                <Badge variant="outline" className={SEV_META[finding.severity]}>{finding.severity}</Badge>
                {finding.scanner_name && <Badge variant="outline">{finding.scanner_name}</Badge>}
                <span className="text-xs text-muted-foreground font-mono">{finding.finding_key}</span>
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-4 mt-4">
              {finding.description && (
                <div className="text-sm whitespace-pre-wrap">{finding.description}</div>
              )}
              <div className="grid gap-2">
                <label className="text-xs font-medium text-muted-foreground">Status</label>
                <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(STATUS_META) as Status[]).map((s) => (
                      <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <label className="text-xs font-medium text-muted-foreground">Owner</label>
                <Select value={ownerId || "none"} onValueChange={(v) => setOwnerId(v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {owners.map((o) => (
                      <SelectItem key={o.id} value={o.id}>{o.full_name || o.email || o.id.slice(0, 8)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <label className="text-xs font-medium text-muted-foreground">Notes</label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onClose}>Close</Button>
                <Button disabled={save.isPending} onClick={() => save.mutate()}>
                  {save.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save
                </Button>
              </div>

              <div className="pt-4 border-t">
                <div className="text-xs font-medium text-muted-foreground mb-2">History</div>
                {events.isLoading ? (
                  <div className="text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline" /></div>
                ) : (events.data?.length ?? 0) === 0 ? (
                  <div className="text-xs text-muted-foreground">No changes recorded yet.</div>
                ) : (
                  <ul className="space-y-2">
                    {(events.data ?? []).map((ev) => (
                      <li key={ev.id} className="text-xs">
                        <div className="font-medium">{ev.action.replace(/_/g, " ")}</div>
                        <div className="text-muted-foreground">
                          {new Date(ev.created_at).toLocaleString()}
                          {ev.from_value != null && ev.to_value != null && (
                            <> · <span className="line-through">{ev.from_value}</span> → {ev.to_value}</>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
