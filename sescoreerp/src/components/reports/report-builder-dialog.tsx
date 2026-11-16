import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const SOURCES = [
  "gst_invoices",
  "vendor_invoices",
  "purchase_orders",
  "payroll_lines",
  "ra_bills",
  "sc_ra_bills",
  "grns",
  "leave_requests",
  "employees",
] as const;

const ROLES = [
  "super_admin","admin","director","accounts","hr","project_manager","purchase_manager","tender_manager","store_keeper","site_engineer",
];

type ColumnDef = { key: string; label: string; format?: "money" | "date" | "text" };

export type ReportDef = {
  id?: string;
  code: string;
  name: string;
  description: string;
  source: string;
  columns: ColumnDef[];
  default_filters: Record<string, unknown>;
  default_format: "xlsx" | "csv";
  allowed_roles: string[];
  active: boolean;
};

const empty: ReportDef = {
  code: "",
  name: "",
  description: "",
  source: "gst_invoices",
  columns: [{ key: "", label: "" }],
  default_filters: {},
  default_format: "xlsx",
  allowed_roles: ["admin"],
  active: true,
};

export function ReportBuilderDialog({
  initial,
  trigger,
  onSaved,
}: {
  initial?: ReportDef;
  trigger?: React.ReactNode;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [def, setDef] = useState<ReportDef>(initial ?? empty);
  const [filtersJson, setFiltersJson] = useState(JSON.stringify(initial?.default_filters ?? {}, null, 2));

  useEffect(() => {
    if (open) {
      setDef(initial ?? empty);
      setFiltersJson(JSON.stringify(initial?.default_filters ?? {}, null, 2));
    }
  }, [open, initial]);

  const updateCol = (idx: number, patch: Partial<ColumnDef>) => {
    setDef((d) => ({ ...d, columns: d.columns.map((c, i) => (i === idx ? { ...c, ...patch } : c)) }));
  };

  const save = async () => {
    if (!def.code.trim() || !def.name.trim()) {
      toast.error("Code and name are required");
      return;
    }
    const cols = def.columns.filter((c) => c.key.trim() && c.label.trim());
    if (cols.length === 0) {
      toast.error("Add at least one column");
      return;
    }
    let filters: Record<string, unknown> = {};
    try {
      filters = filtersJson.trim() ? JSON.parse(filtersJson) : {};
    } catch {
      toast.error("Default filters must be valid JSON");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        code: def.code.trim(),
        name: def.name.trim(),
        description: def.description,
        source: def.source,
        columns: cols as never,
        default_filters: filters as never,
        default_format: def.default_format,
        allowed_roles: def.allowed_roles as never,
        active: def.active,
      };
      const { error } = def.id
        ? await supabase.from("report_definitions" as never).update(payload as never).eq("id", def.id)
        : await supabase.from("report_definitions" as never).insert(payload as never);
      if (error) throw error;
      toast.success(def.id ? "Report updated" : "Report created");
      setOpen(false);
      onSaved();
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm"><Plus className="h-4 w-4 mr-1" /> New report</Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{def.id ? "Edit report definition" : "New report definition"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <Label>Code</Label>
              <Input value={def.code} onChange={(e) => setDef({ ...def, code: e.target.value })} placeholder="gst_sales_register" />
            </div>
            <div>
              <Label>Name</Label>
              <Input value={def.name} onChange={(e) => setDef({ ...def, name: e.target.value })} placeholder="GST Sales Register" />
            </div>
          </div>
          <div>
            <Label>Description</Label>
            <Textarea value={def.description} onChange={(e) => setDef({ ...def, description: e.target.value })} rows={2} />
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            <div>
              <Label>Source table</Label>
              <Select value={def.source} onValueChange={(v) => setDef({ ...def, source: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Default format</Label>
              <Select value={def.default_format} onValueChange={(v) => setDef({ ...def, default_format: v as "xlsx" | "csv" })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="xlsx">Excel (xlsx)</SelectItem>
                  <SelectItem value="csv">CSV</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch checked={def.active} onCheckedChange={(v) => setDef({ ...def, active: v })} />
              <Label>Active</Label>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Columns</Label>
              <Button type="button" size="sm" variant="outline" onClick={() => setDef({ ...def, columns: [...def.columns, { key: "", label: "" }] })}>
                <Plus className="h-3 w-3 mr-1" /> Add column
              </Button>
            </div>
            <div className="space-y-2">
              {def.columns.map((c, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-4">
                    <Input placeholder="key (column name)" value={c.key} onChange={(e) => updateCol(i, { key: e.target.value })} />
                  </div>
                  <div className="col-span-4">
                    <Input placeholder="Header label" value={c.label} onChange={(e) => updateCol(i, { label: e.target.value })} />
                  </div>
                  <div className="col-span-3">
                    <Select value={c.format ?? "text"} onValueChange={(v) => updateCol(i, { format: v as ColumnDef["format"] })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">text</SelectItem>
                        <SelectItem value="money">money</SelectItem>
                        <SelectItem value="date">date</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" size="icon" variant="ghost" onClick={() => setDef({ ...def, columns: def.columns.filter((_, j) => j !== i) })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label>Default filters (JSON)</Label>
            <Textarea
              value={filtersJson}
              onChange={(e) => setFiltersJson(e.target.value)}
              rows={4}
              className="font-mono text-xs"
              placeholder='{ "status": "approved", "created_at_from": "2026-01-01" }'
            />
            <p className="text-xs text-muted-foreground mt-1">
              Use <code>_from</code>/<code>_to</code> suffixes for date ranges (e.g. <code>created_at_from</code>).
            </p>
          </div>

          <div>
            <Label>Allowed roles</Label>
            <div className="flex flex-wrap gap-2 mt-1">
              {ROLES.map((r) => {
                const on = def.allowed_roles.includes(r);
                return (
                  <Button
                    key={r}
                    type="button"
                    size="sm"
                    variant={on ? "default" : "outline"}
                    onClick={() =>
                      setDef({
                        ...def,
                        allowed_roles: on ? def.allowed_roles.filter((x) => x !== r) : [...def.allowed_roles, r],
                      })
                    }
                  >
                    {r}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{def.id ? "Save changes" : "Create report"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditReportButton({ def, onSaved }: { def: ReportDef; onSaved: () => void }) {
  return (
    <ReportBuilderDialog
      initial={def}
      onSaved={onSaved}
      trigger={<Button size="sm" variant="ghost"><Pencil className="h-4 w-4" /></Button>}
    />
  );
}
