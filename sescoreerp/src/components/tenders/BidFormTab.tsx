import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_BID_FORM, type BidFormField } from "@/lib/tender-templates";

interface Props {
  tenderId: string;
  category: string | null;
  templateId: string | null;
  initialData: Record<string, unknown>;
}

export function BidFormTab({ tenderId, category, templateId, initialData }: Props) {
  const [fields, setFields] = useState<BidFormField[]>([]);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>(initialData ?? {});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      let tpl: any = null;
      if (templateId) {
        const { data } = await supabase.from("tender_workflow_templates")
          .select("name,bid_form_schema").eq("id", templateId).maybeSingle();
        tpl = data;
      }
      if (!tpl && category) {
        const { data } = await supabase.from("tender_workflow_templates")
          .select("name,bid_form_schema").eq("category", category).eq("is_active", true)
          .order("is_default", { ascending: false }).limit(1).maybeSingle();
        tpl = data;
      }
      if (!tpl) {
        const { data } = await supabase.from("tender_workflow_templates")
          .select("name,bid_form_schema").eq("is_default", true).limit(1).maybeSingle();
        tpl = data;
      }
      const schema = Array.isArray(tpl?.bid_form_schema) && tpl.bid_form_schema.length
        ? (tpl.bid_form_schema as BidFormField[]) : DEFAULT_BID_FORM;
      setFields(schema);
      setTemplateName(tpl?.name ?? null);
      setLoading(false);
    })();
  }, [templateId, category]);

  const missing = useMemo(
    () => fields.filter((f) => f.required && (values[f.key] === undefined || values[f.key] === "" )).map((f) => f.label),
    [fields, values],
  );

  async function save() {
    setSaving(true);
    const { error } = await supabase.from("tenders").update({ bid_form_data: values as any }).eq("id", tenderId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Bid form saved");
  }

  if (loading) return <Card className="p-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></Card>;

  return (
    <Card className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-medium">Bid form</h3>
          <p className="text-sm text-muted-foreground">
            {templateName ? <>Fields from template <Badge variant="outline">{templateName}</Badge></> : "Standard fields"}
            {category && <> · category {category}</>}
          </p>
        </div>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}Save
        </Button>
      </div>

      {missing.length > 0 && (
        <p className="text-sm text-amber-600">Still to fill: {missing.join(", ")}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => {
          const v = values[f.key];
          const set = (val: unknown) => setValues({ ...values, [f.key]: val });
          return (
            <label key={f.key} className={f.type === "textarea" ? "sm:col-span-2 block" : "block"}>
              <div className="text-xs font-medium mb-1">
                {f.label}{f.required && <span className="text-destructive"> *</span>}
              </div>
              {f.type === "textarea" ? (
                <Textarea rows={3} value={(v as string) ?? ""} onChange={(e) => set(e.target.value)} />
              ) : f.type === "select" ? (
                <select className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value={(v as string) ?? ""} onChange={(e) => set(e.target.value)}>
                  <option value="">— Select —</option>
                  {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : f.type === "checkbox" ? (
                <div className="flex h-9 items-center">
                  <Checkbox checked={!!v} onCheckedChange={(c) => set(!!c)} />
                </div>
              ) : (
                <Input
                  type={f.type === "number" || f.type === "currency" ? "number" : f.type === "date" ? "date" : "text"}
                  value={(v as string | number) ?? ""}
                  onChange={(e) => set(f.type === "number" || f.type === "currency"
                    ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
                />
              )}
              {f.help && <p className="mt-1 text-xs text-muted-foreground">{f.help}</p>}
            </label>
          );
        })}
      </div>
    </Card>
  );
}
