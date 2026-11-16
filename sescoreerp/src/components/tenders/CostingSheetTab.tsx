import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_COSTING, computeCosting, type CostingRowTemplate } from "@/lib/tender-templates";

interface Props {
  tenderId: string;
  category: string | null;
  templateId: string | null;
  estimatedValue: number | null;
  initialData: unknown;
}

type Line = CostingRowTemplate & { value: number };

const money = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);

const GROUP_LABEL: Record<CostingRowTemplate["group"], string> = {
  direct: "Direct cost",
  indirect: "Indirect / overheads",
  statutory: "Statutory & contingency",
  margin: "Margin",
};

export function CostingSheetTab({ tenderId, category, templateId, estimatedValue, initialData }: Props) {
  const [lines, setLines] = useState<Line[]>([]);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const saved = Array.isArray(initialData) ? (initialData as Line[]) : [];
      let tpl: any = null;
      if (templateId) {
        const { data } = await supabase.from("tender_workflow_templates")
          .select("name,costing_template").eq("id", templateId).maybeSingle();
        tpl = data;
      }
      if (!tpl && category) {
        const { data } = await supabase.from("tender_workflow_templates")
          .select("name,costing_template").eq("category", category).eq("is_active", true)
          .order("is_default", { ascending: false }).limit(1).maybeSingle();
        tpl = data;
      }
      setTemplateName(tpl?.name ?? null);
      const schema: CostingRowTemplate[] = Array.isArray(tpl?.costing_template) && tpl.costing_template.length
        ? tpl.costing_template : DEFAULT_COSTING;
      setLines(
        saved.length
          ? saved
          : schema.map((r) => ({ ...r, value: r.default_value ?? 0 })),
      );
      setLoading(false);
    })();
  }, [templateId, category, initialData]);

  const totals = useMemo(() => computeCosting(lines), [lines]);
  const grouped = useMemo(() => {
    const g: Record<string, Line[]> = {};
    for (const l of lines) (g[l.group] ??= []).push(l);
    return g;
  }, [lines]);

  async function save() {
    setSaving(true);
    const { error } = await supabase.from("tenders").update({ costing_data: lines as any }).eq("id", tenderId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Costing sheet saved");
  }

  if (loading) return <Card className="p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></Card>;

  const variance = estimatedValue ? totals.bidPrice - estimatedValue : null;

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-medium">Costing sheet</h3>
            <p className="text-sm text-muted-foreground">
              {templateName ? <>Rows from template <Badge variant="outline">{templateName}</Badge></> : "Standard rows"}
              {" "}· percentage rows are calculated on the direct-cost sub-total.
            </p>
          </div>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}Save
          </Button>
        </div>

        {(["direct", "indirect", "statutory", "margin"] as const).map((g) =>
          grouped[g]?.length ? (
            <div key={g} className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{GROUP_LABEL[g]}</div>
              <div className="space-y-1">
                {grouped[g].map((l) => {
                  const idx = lines.indexOf(l);
                  return (
                    <div key={l.key} className="grid grid-cols-[minmax(0,1fr)_7rem_9rem] items-center gap-2">
                      <div className="text-sm truncate">
                        {l.label}
                        {l.is_percent && <span className="text-muted-foreground"> (%)</span>}
                      </div>
                      <Input type="number" value={l.value ?? 0}
                        onChange={(e) => setLines(lines.map((x, i) => i === idx ? { ...x, value: Number(e.target.value) || 0 } : x))} />
                      <div className="text-right text-sm tabular-nums text-muted-foreground">
                        {money(totals.amountFor(l))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null,
        )}
      </Card>

      <Card className="p-4 grid gap-3 sm:grid-cols-3">
        <Kpi label="Direct cost" value={money(totals.direct)} />
        <Kpi label="Overheads & statutory" value={money(totals.indirect + totals.statutory)} />
        <Kpi label="Total cost" value={money(totals.cost)} />
        <Kpi label="Margin" value={money(totals.margin)} />
        <Kpi label="Bid price" value={money(totals.bidPrice)} strong />
        <Kpi
          label="vs client estimate"
          value={variance === null ? "—" : `${variance > 0 ? "+" : ""}${money(variance)}`}
        />
      </Card>
    </div>
  );
}

function Kpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`tabular-nums ${strong ? "text-lg font-semibold" : "text-base"}`}>{value}</div>
    </div>
  );
}
