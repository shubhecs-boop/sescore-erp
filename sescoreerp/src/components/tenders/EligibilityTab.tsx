import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { aiSuggestEligibility } from "@/lib/tenders.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Sparkles, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

const CATEGORIES = ["experience","financial","technical","legal","document","other"] as const;
const STATUSES = ["pending","met","partial","not_met"] as const;
type Item = { id: string; criterion: string; category: string | null; required: boolean | null; status: string | null; evidence_url: string | null; notes: string | null };

export function EligibilityTab({ tenderId }: { tenderId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ criterion: "", category: "other", required: true });
  const suggest = useServerFn(aiSuggestEligibility);

  async function load() {
    const { data } = await supabase.from("tender_eligibility_items").select("*").eq("tender_id", tenderId).order("created_at");
    setItems((data ?? []) as Item[]);
  }
  useEffect(() => { load(); }, [tenderId]);

  async function aiSeed() {
    setBusy(true);
    try {
      const r = await suggest({ data: { tender_id: tenderId } });
      toast.success(`AI suggested ${r.inserted} criteria`);
      load();
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); }
  }

  async function addRow() {
    if (!f.criterion.trim()) return toast.error("Criterion required");
    const { error } = await supabase.from("tender_eligibility_items").insert({ tender_id: tenderId, criterion: f.criterion, category: f.category, required: f.required, status: "pending" });
    if (error) return toast.error(error.message);
    setF({ criterion: "", category: "other", required: true }); setAdd(false); load();
  }
  async function patch(id: string, p: Partial<Item>) {
    const { error } = await supabase.from("tender_eligibility_items").update(p).eq("id", id);
    if (error) toast.error(error.message); else load();
  }
  async function del(id: string) {
    await supabase.from("tender_eligibility_items").delete().eq("id", id); load();
  }

  const total = items.length;
  const met = items.filter((i) => i.status === "met").length;
  const reqGaps = items.filter((i) => i.required && i.status !== "met").length;
  const pct = total ? Math.round((met / total) * 100) : 0;

  return (
    <Card className="p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-3 text-sm">
          <span><b>{pct}%</b> met</span>
          <span className="text-muted-foreground">{met}/{total}</span>
          {reqGaps > 0 && <Badge variant="destructive">{reqGaps} required gap{reqGaps > 1 ? "s" : ""}</Badge>}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={aiSeed} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}AI auto-seed
          </Button>
          <Button size="sm" onClick={() => setAdd(!add)}><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
      </div>

      {add && (
        <div className="grid sm:grid-cols-12 gap-2 p-3 border rounded-md bg-muted/30">
          <Input className="sm:col-span-6" placeholder="Criterion (e.g. Average annual turnover ≥ 25 Cr)" value={f.criterion} onChange={(e) => setF({ ...f, criterion: e.target.value })} />
          <select className="sm:col-span-3 h-9 rounded-md border bg-background px-2 text-sm" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="sm:col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.required} onChange={(e) => setF({ ...f, required: e.target.checked })} /> Required
          </label>
          <Button size="sm" className="sm:col-span-1" onClick={addRow}>Save</Button>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">No eligibility items yet. Click <b>AI auto-seed</b> to generate from the tender.</p>
      ) : (
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.id} className="grid sm:grid-cols-12 gap-2 items-start p-2 border rounded-md hover:bg-muted/30 text-sm">
              <div className="sm:col-span-5">
                <div className="flex items-start gap-2">
                  {it.required && <Badge variant="outline" className="text-[10px] shrink-0">REQ</Badge>}
                  <span>{it.criterion}</span>
                </div>
                <Badge variant="secondary" className="mt-1 text-[10px]">{it.category}</Badge>
              </div>
              <select className="sm:col-span-2 h-8 rounded-md border bg-background px-2 text-xs" value={it.status ?? "pending"} onChange={(e) => patch(it.id, { status: e.target.value })}>
                {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_"," ")}</option>)}
              </select>
              <Input className="sm:col-span-2 h-8 text-xs" placeholder="Evidence URL" defaultValue={it.evidence_url ?? ""} onBlur={(e) => e.target.value !== (it.evidence_url ?? "") && patch(it.id, { evidence_url: e.target.value || null })} />
              <Input className="sm:col-span-2 h-8 text-xs" placeholder="Notes" defaultValue={it.notes ?? ""} onBlur={(e) => e.target.value !== (it.notes ?? "") && patch(it.id, { notes: e.target.value || null })} />
              <Button size="sm" variant="ghost" className="sm:col-span-1 h-8" onClick={() => del(it.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
