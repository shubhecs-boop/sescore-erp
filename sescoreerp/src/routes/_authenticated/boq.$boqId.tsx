import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Save, Plus, Trash2, Copy, Download, Undo2, Redo2, Calculator } from "lucide-react";
import { toast } from "sonner";
import { fmtINR, fmtCompactINR } from "@/lib/format";
import ExcelJS from "exceljs";

export const Route = createFileRoute("/_authenticated/boq/$boqId")({
  component: BoqEditor,
});

type Row = {
  id?: string;
  _key: string;
  sl_no: number | null;
  description: string;
  uom: string | null;
  quantity: number | null;
  make: string | null;
  hsn_sac: string | null;
  material_cost: number | null;
  labour_cost: number | null;
  equipment_cost: number | null;
  subcontract_cost: number | null;
  overhead_pct: number | null;
  margin_pct: number | null;
  unit_rate: number | null;   // computed
  amount: number | null;      // computed
  _dirty?: boolean;
  _new?: boolean;
};

const COLS = [
  { key: "sl_no", label: "#", w: "w-12", type: "int", align: "left" },
  { key: "description", label: "Description", w: "min-w-[280px]", type: "text", align: "left" },
  { key: "uom", label: "UOM", w: "w-16", type: "text", align: "left" },
  { key: "quantity", label: "Qty", w: "w-20", type: "num", align: "right" },
  { key: "material_cost", label: "Material", w: "w-24", type: "num", align: "right" },
  { key: "labour_cost", label: "Labour", w: "w-24", type: "num", align: "right" },
  { key: "equipment_cost", label: "Equip.", w: "w-24", type: "num", align: "right" },
  { key: "subcontract_cost", label: "Subcon.", w: "w-24", type: "num", align: "right" },
  { key: "overhead_pct", label: "OH %", w: "w-16", type: "num", align: "right" },
  { key: "margin_pct", label: "Marg %", w: "w-16", type: "num", align: "right" },
  { key: "unit_rate", label: "Rate", w: "w-24", type: "computed", align: "right" },
  { key: "amount", label: "Amount", w: "w-28", type: "computed", align: "right" },
  { key: "make", label: "Make", w: "w-28", type: "text", align: "left" },
  { key: "hsn_sac", label: "HSN/SAC", w: "w-24", type: "text", align: "left" },
] as const;

const EDITABLE_KEYS = COLS.filter((c) => c.type !== "computed").map((c) => c.key) as (keyof Row)[];

function computeRow(r: Row): Row {
  const direct = (r.material_cost || 0) + (r.labour_cost || 0) + (r.equipment_cost || 0) + (r.subcontract_cost || 0);
  const oh = direct * ((r.overhead_pct || 0) / 100);
  const cost = direct + oh;
  const rate = cost * (1 + (r.margin_pct || 0) / 100);
  const amount = (r.quantity || 0) * rate;
  return { ...r, unit_rate: +rate.toFixed(2), amount: +amount.toFixed(2) };
}

function newRow(sl: number): Row {
  return {
    _key: crypto.randomUUID(),
    _new: true,
    _dirty: true,
    sl_no: sl,
    description: "",
    uom: null,
    quantity: null,
    make: null,
    hsn_sac: null,
    material_cost: null,
    labour_cost: null,
    equipment_cost: null,
    subcontract_cost: null,
    overhead_pct: null,
    margin_pct: null,
    unit_rate: null,
    amount: null,
  };
}

function BoqEditor() {
  const { boqId } = Route.useParams();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [marginPct, setMarginPct] = useState<number>(15);
  const [title, setTitle] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [deleted, setDeleted] = useState<string[]>([]);
  const hydrated = useRef(false);
  const undoStack = useRef<Row[][]>([]);
  const redoStack = useRef<Row[][]>([]);

  const { data: boq, isLoading } = useQuery({
    queryKey: ["boq", boqId],
    queryFn: async () => {
      const { data, error } = await supabase.from("boqs").select("*").eq("id", boqId).single();
      if (error) throw error;
      return data as any;
    },
  });

  const { data: items = [] } = useQuery({
    queryKey: ["boq-items", boqId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("boq_items")
        .select("*")
        .eq("boq_id", boqId)
        .order("sl_no", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data as any[];
    },
  });

  useEffect(() => {
    if (boq) { setTitle(boq.title || ""); setMarginPct(Number(boq.margin_pct || 15)); }
  }, [boq]);

  useEffect(() => {
    if (items.length && !hydrated.current) {
      hydrated.current = true;
      setRows(items.map((it, i) => computeRow({
        _key: it.id || crypto.randomUUID(),
        id: it.id,
        sl_no: it.sl_no ?? i + 1,
        description: it.description || "",
        uom: it.uom, quantity: it.quantity == null ? null : Number(it.quantity),
        make: it.make, hsn_sac: it.hsn_sac,
        material_cost: it.material_cost == null ? null : Number(it.material_cost),
        labour_cost: it.labour_cost == null ? null : Number(it.labour_cost),
        equipment_cost: it.equipment_cost == null ? null : Number(it.equipment_cost),
        subcontract_cost: it.subcontract_cost == null ? null : Number(it.subcontract_cost),
        overhead_pct: it.overhead_pct == null ? null : Number(it.overhead_pct),
        margin_pct: it.margin_pct == null ? null : Number(it.margin_pct),
        unit_rate: it.unit_rate == null ? null : Number(it.unit_rate),
        amount: it.amount == null ? null : Number(it.amount),
      })));
    }
  }, [items]);

  const pushUndo = useCallback((snap: Row[]) => {
    undoStack.current.push(snap.map((r) => ({ ...r })));
    if (undoStack.current.length > 50) undoStack.current.shift();
    redoStack.current = [];
  }, []);

  const setCell = (key: string, colKey: keyof Row, value: any) => {
    pushUndo(rows);
    setRows((cur) => cur.map((r) => {
      if (r._key !== key) return r;
      const next: Row = { ...r, [colKey]: value, _dirty: true } as Row;
      return computeRow(next);
    }));
  };

  const addRow = () => {
    pushUndo(rows);
    setRows((cur) => {
      const maxSl = cur.reduce((m, r) => Math.max(m, r.sl_no ?? 0), 0);
      return [...cur, newRow(maxSl + 1)];
    });
  };

  const duplicateRow = (key: string) => {
    pushUndo(rows);
    setRows((cur) => {
      const idx = cur.findIndex((r) => r._key === key);
      if (idx < 0) return cur;
      const src = cur[idx];
      const maxSl = cur.reduce((m, r) => Math.max(m, r.sl_no ?? 0), 0);
      const clone: Row = { ...src, _key: crypto.randomUUID(), id: undefined, _new: true, _dirty: true, sl_no: maxSl + 1 };
      return [...cur.slice(0, idx + 1), clone, ...cur.slice(idx + 1)];
    });
  };

  const removeRow = (key: string) => {
    pushUndo(rows);
    setRows((cur) => {
      const row = cur.find((r) => r._key === key);
      if (row?.id) setDeleted((d) => [...d, row.id!]);
      return cur.filter((r) => r._key !== key);
    });
  };

  const undo = () => {
    const snap = undoStack.current.pop();
    if (!snap) return;
    redoStack.current.push(rows.map((r) => ({ ...r })));
    setRows(snap);
  };
  const redo = () => {
    const snap = redoStack.current.pop();
    if (!snap) return;
    undoStack.current.push(rows.map((r) => ({ ...r })));
    setRows(snap);
  };

  const applyMarginToAll = () => {
    pushUndo(rows);
    setRows((cur) => cur.map((r) => computeRow({ ...r, margin_pct: marginPct, _dirty: true })));
    toast.success(`Applied ${marginPct}% margin to all rows`);
  };

  const totals = useMemo(() => {
    let mat = 0, lab = 0, eq = 0, sub = 0, oh = 0, cost = 0, quoted = 0;
    rows.forEach((r) => {
      const q = r.quantity || 0;
      mat += (r.material_cost || 0) * q;
      lab += (r.labour_cost || 0) * q;
      eq += (r.equipment_cost || 0) * q;
      sub += (r.subcontract_cost || 0) * q;
      const direct = (r.material_cost || 0) + (r.labour_cost || 0) + (r.equipment_cost || 0) + (r.subcontract_cost || 0);
      oh += direct * ((r.overhead_pct || 0) / 100) * q;
      const rowCost = (direct + direct * ((r.overhead_pct || 0) / 100)) * q;
      cost += rowCost;
      quoted += r.amount || 0;
    });
    const marg = quoted - cost;
    const margPct = cost > 0 ? (marg / cost) * 100 : 0;
    return { mat, lab, eq, sub, oh, cost, quoted, marg, margPct, count: rows.length };
  }, [rows]);

  const dirtyCount = rows.filter((r) => r._dirty).length + deleted.length;

  async function save() {
    setSaving(true);
    try {
      const upserts = rows.filter((r) => r._dirty).map((r) => ({
        _key: r._key,
        id: r.id, boq_id: boqId,
        sl_no: r.sl_no, description: r.description, uom: r.uom,
        quantity: r.quantity, unit_rate: r.unit_rate, amount: r.amount,
        make: r.make, hsn_sac: r.hsn_sac,
        material_cost: r.material_cost, labour_cost: r.labour_cost,
        equipment_cost: r.equipment_cost, subcontract_cost: r.subcontract_cost,
        overhead_pct: r.overhead_pct, margin_pct: r.margin_pct,
      }));
      if (deleted.length) {
        const { error } = await supabase.from("boq_items").delete().in("id", deleted);
        if (error) throw error;
      }
      if (upserts.length) {
        const withId = upserts.filter((u) => u.id).map(({ _key: _k, ...rest }) => rest);
        const newOnes = upserts.filter((u) => !u.id);
        if (withId.length) {
          const { error } = await supabase.from("boq_items").upsert(withId);
          if (error) throw error;
        }
        if (newOnes.length) {
          // Insert one-by-one so each new database id can be mapped back to its row,
          // otherwise a later edit of the same row would insert a duplicate.
          for (const u of newOnes) {
            const { _key, id: _id, ...payload } = u;
            const { data, error } = await supabase.from("boq_items").insert(payload).select("id").single();
            if (error) throw error;
            const newId = (data as { id: string }).id;
            setRows((cur) => cur.map((r) => (r._key === _key ? { ...r, id: newId } : r)));
          }
        }
      }
      const { error: e2 } = await supabase.from("boqs").update({
        title, margin_pct: marginPct, total_cost: totals.cost, total_quoted: totals.quoted,
      }).eq("id", boqId);
      if (e2) throw e2;
      toast.success(`Saved (${upserts.length} rows${deleted.length ? `, ${deleted.length} deleted` : ""})`);
      setDeleted([]);
      setRows((cur) => cur.map((r) => ({ ...r, _dirty: false, _new: false })));
    } catch (e: any) {
      toast.error(e.message || "Save failed");
    } finally { setSaving(false); }
  }

  async function exportXlsx() {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("BOQ");
    ws.addRow(["SL", "Description", "UOM", "Qty", "Material", "Labour", "Equip", "Subcon", "OH %", "Marg %", "Rate", "Amount", "Make", "HSN/SAC"]);
    rows.forEach((r) => ws.addRow([
      r.sl_no, r.description, r.uom, r.quantity, r.material_cost, r.labour_cost,
      r.equipment_cost, r.subcontract_cost, r.overhead_pct, r.margin_pct,
      r.unit_rate, r.amount, r.make, r.hsn_sac,
    ]));
    ws.getRow(1).font = { bold: true };
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a"); a.href = url; a.download = `${title || "boq"}.xlsx`; a.click();
    URL.revokeObjectURL(url);
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number, colIdx: number) => {
    const rowKeys = rows.map((r) => r._key);
    const move = (dr: number, dc: number) => {
      const nr = rowIdx + dr, nc = colIdx + dc;
      if (nr < 0 || nr >= rowKeys.length) return;
      const nextCol = EDITABLE_KEYS[nc]; if (!nextCol) return;
      const el = document.querySelector<HTMLInputElement>(`input[data-cell="${rowKeys[nr]}:${String(nextCol)}"]`);
      el?.focus(); el?.select();
    };
    if (e.key === "Enter" || (e.key === "ArrowDown" && !e.shiftKey)) { e.preventDefault(); move(1, 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1, 0); }
    else if (e.key === "Tab") { e.preventDefault(); move(0, e.shiftKey ? -1 : 1); }
  };

  if (isLoading) return <div className="p-6">Loading…</div>;
  if (!boq) return <div className="p-6">BOQ not found. <Link to="/boq" className="underline">Back</Link></div>;

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.navigate({ to: "/boq" })}><ArrowLeft className="h-4 w-4" /></Button>
          <div>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} className="text-lg font-semibold h-9 w-[320px]" />
            <div className="text-xs text-muted-foreground mt-0.5">v{boq.version} · {rows.length} items {dirtyCount > 0 && <span className="ml-2 text-amber-600">● {dirtyCount} unsaved</span>}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={undo} disabled={!undoStack.current.length}><Undo2 className="h-4 w-4" /></Button>
          <Button size="sm" variant="outline" onClick={redo} disabled={!redoStack.current.length}><Redo2 className="h-4 w-4" /></Button>
          <Button size="sm" variant="outline" onClick={exportXlsx}><Download className="h-4 w-4 mr-1.5" />Export</Button>
          <Button size="sm" onClick={save} disabled={saving || dirtyCount === 0}><Save className="h-4 w-4 mr-1.5" />{saving ? "Saving…" : "Save"}</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        <Kpi label="Material" value={fmtCompactINR(totals.mat)} />
        <Kpi label="Labour" value={fmtCompactINR(totals.lab)} />
        <Kpi label="Equipment" value={fmtCompactINR(totals.eq)} />
        <Kpi label="Subcontract" value={fmtCompactINR(totals.sub)} />
        <Kpi label="Cost (incl OH)" value={fmtCompactINR(totals.cost)} tone="warn" />
        <Kpi label={`Quoted · ${totals.margPct.toFixed(1)}% marg`} value={fmtCompactINR(totals.quoted)} tone="ok" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between py-3">
          <CardTitle className="text-sm flex items-center gap-2"><Calculator className="h-4 w-4" />Line items</CardTitle>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Default margin</span>
              <Input type="number" value={marginPct} onChange={(e) => setMarginPct(Number(e.target.value) || 0)} className="h-8 w-16" />
              <Button size="sm" variant="outline" onClick={applyMarginToAll}>Apply to all</Button>
            </div>
            <Button size="sm" variant="outline" onClick={addRow}><Plus className="h-4 w-4 mr-1" />Row</Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="h-[calc(100vh-380px)] min-h-[400px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-muted/80 backdrop-blur z-10 border-b">
                <tr>
                  {COLS.map((c) => (
                    <th key={c.key} className={`p-1.5 font-medium text-${c.align} ${c.w}`}>{c.label}</th>
                  ))}
                  <th className="w-16 p-1.5"></th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {rows.map((r, ri) => (
                  <tr key={r._key} className={`border-b hover:bg-muted/30 ${r._dirty ? "bg-amber-50/40 dark:bg-amber-950/10" : ""}`}>
                    {COLS.map((c) => {
                      const val = (r as any)[c.key];
                      if (c.type === "computed") {
                        return (
                          <td key={c.key} className={`px-1.5 py-1 text-${c.align} tabular-nums text-muted-foreground`}>
                            {val == null ? "—" : Number(val).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                        );
                      }
                      const editableIdx = EDITABLE_KEYS.indexOf(c.key as keyof Row);
                      return (
                        <td key={c.key} className="p-0.5">
                          <input
                            data-cell={`${r._key}:${c.key}`}
                            type={c.type === "num" || c.type === "int" ? "number" : "text"}
                            step={c.type === "num" ? "any" : undefined}
                            value={val ?? ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (c.type === "num") setCell(r._key, c.key as keyof Row, v === "" ? null : Number(v));
                              else if (c.type === "int") setCell(r._key, c.key as keyof Row, v === "" ? null : parseInt(v));
                              else setCell(r._key, c.key as keyof Row, v);
                            }}
                            onKeyDown={(e) => onKeyDown(e, ri, editableIdx)}
                            className={`w-full h-7 px-1.5 bg-transparent focus:bg-background focus:ring-1 focus:ring-primary rounded text-${c.align} tabular-nums outline-none`}
                          />
                        </td>
                      );
                    })}
                    <td className="px-1">
                      <div className="flex gap-0.5">
                        <button title="Duplicate" onClick={() => duplicateRow(r._key)} className="p-1 hover:bg-muted rounded"><Copy className="h-3 w-3" /></button>
                        <button title="Delete" onClick={() => removeRow(r._key)} className="p-1 hover:bg-rose-100 dark:hover:bg-rose-950 rounded text-rose-600"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={COLS.length + 1} className="p-8 text-center text-muted-foreground">
                    No items yet. <button onClick={addRow} className="underline">Add the first row</button>.
                  </td></tr>
                )}
              </tbody>
              <tfoot className="sticky bottom-0 bg-muted/80 backdrop-blur border-t-2 font-semibold">
                <tr>
                  <td className="p-2" colSpan={4}>Totals · {totals.count} items</td>
                  <td className="p-2 text-right tabular-nums">{fmtINR(totals.mat)}</td>
                  <td className="p-2 text-right tabular-nums">{fmtINR(totals.lab)}</td>
                  <td className="p-2 text-right tabular-nums">{fmtINR(totals.eq)}</td>
                  <td className="p-2 text-right tabular-nums">{fmtINR(totals.sub)}</td>
                  <td colSpan={2}></td>
                  <td className="p-2 text-right tabular-nums">Cost {fmtINR(totals.cost)}</td>
                  <td className="p-2 text-right tabular-nums text-emerald-700">{fmtINR(totals.quoted)}</td>
                  <td colSpan={3}></td>
                </tr>
              </tfoot>
            </table>
          </ScrollArea>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Tip: use <Badge variant="outline" className="text-xs">Enter</Badge>/<Badge variant="outline" className="text-xs">Tab</Badge> to move between cells,{" "}
        <Badge variant="outline" className="text-xs">↑↓</Badge> to change rows. Rate & Amount recalculate from cost breakdown + overhead + margin.
      </p>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" }) {
  const t = tone === "ok" ? "border-emerald-500/30 bg-emerald-500/5" : tone === "warn" ? "border-amber-500/30 bg-amber-500/5" : "";
  return (
    <div className={`rounded-lg border p-2.5 ${t}`}>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-base font-semibold tabular-nums mt-0.5">{value}</div>
    </div>
  );
}
