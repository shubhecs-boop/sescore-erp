import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ExcelJS from "exceljs";
import { Upload, AlertTriangle, CheckCircle2, FileSpreadsheet, Trash2, Save, Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/boq")({
  component: BoqPage,
});

type ParsedRow = {
  sl_no: number | null;
  description: string;
  uom: string | null;
  quantity: number | null;
  unit_rate: number | null;
  amount: number | null;
  make: string | null;
  // analysis
  dupGroup?: string;
  dupInFile?: boolean;
  dupInMaster?: { id: string; code: string; default_rate: number } | null;
  priceFlag?: "low" | "high" | "ok" | "unknown";
  expectedRate?: number | null;
  pctDiff?: number | null;
};

const HEADER_MAP: Record<string, keyof ParsedRow> = {
  "sl": "sl_no", "sl no": "sl_no", "sl.no": "sl_no", "s.no": "sl_no", "sno": "sl_no", "#": "sl_no",
  "description": "description", "item": "description", "particulars": "description", "item description": "description",
  "uom": "uom", "unit": "uom",
  "qty": "quantity", "quantity": "quantity",
  "rate": "unit_rate", "unit rate": "unit_rate", "price": "unit_rate", "unit price": "unit_rate",
  "amount": "amount", "total": "amount", "value": "amount",
  "make": "make", "brand": "make", "manufacturer": "make",
};

function normKey(s: string) {
  return String(s || "").trim().toLowerCase().replace(/[_\-\.]+/g, " ").replace(/\s+/g, " ");
}
function normDesc(s: string) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}
function num(v: any): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "object" && "result" in v) v = (v as any).result;
  const n = Number(String(v).replace(/[, ₹$]/g, ""));
  return Number.isFinite(n) ? n : null;
}

async function parseFile(file: File): Promise<ParsedRow[]> {
  const buf = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  if (file.name.toLowerCase().endsWith(".csv")) {
    const text = new TextDecoder().decode(buf);
    const ws = wb.addWorksheet("csv");
    text.split(/\r?\n/).forEach((line) => ws.addRow(line.split(",")));
  } else {
    await wb.xlsx.load(buf);
  }
  const ws = wb.worksheets[0];
  if (!ws) return [];

  // Find header row by scanning first 15 rows for "description" header
  let headerRowIdx = 1;
  let headerCols: Record<number, keyof ParsedRow> = {};
  for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
    const row = ws.getRow(r);
    const map: Record<number, keyof ParsedRow> = {};
    let hasDesc = false;
    row.eachCell((cell, col) => {
      const k = normKey(String(cell.value ?? ""));
      const mapped = HEADER_MAP[k];
      if (mapped) {
        map[col] = mapped;
        if (mapped === "description") hasDesc = true;
      }
    });
    if (hasDesc) {
      headerRowIdx = r;
      headerCols = map;
      break;
    }
  }
  if (!Object.keys(headerCols).length) {
    throw new Error("Couldn't detect header row. Expected columns include Description, Qty, Rate, etc.");
  }

  const rows: ParsedRow[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const out: ParsedRow = {
      sl_no: null, description: "", uom: null, quantity: null,
      unit_rate: null, amount: null, make: null,
    };
    Object.entries(headerCols).forEach(([colStr, key]) => {
      const v = row.getCell(Number(colStr)).value;
      if (key === "description" || key === "uom" || key === "make") {
        (out as any)[key] = v == null ? null : String(typeof v === "object" && "richText" in (v as any) ? (v as any).richText.map((t: any) => t.text).join("") : v).trim();
      } else if (key === "sl_no") {
        const n = num(v); out.sl_no = n == null ? null : Math.round(n);
      } else {
        (out as any)[key] = num(v);
      }
    });
    if (!out.description) continue;
    if (out.amount == null && out.quantity != null && out.unit_rate != null) {
      out.amount = +(out.quantity * out.unit_rate).toFixed(2);
    }
    rows.push(out);
  }
  return rows;
}

function analyze(rows: ParsedRow[], master: { id: string; name: string; code: string; default_rate: number; uom: string | null }[]): ParsedRow[] {
  // Build master index by normalised name and code
  const byName = new Map<string, typeof master[number]>();
  master.forEach((m) => byName.set(normDesc(m.name), m));

  // Group within file by normalised desc+uom
  const groups = new Map<string, ParsedRow[]>();
  rows.forEach((r) => {
    const key = normDesc(r.description) + "|" + (r.uom || "").toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  });

  // Compute median rate per group (>=2 entries) for in-file abnormal detection fallback
  return rows.map((r) => {
    const key = normDesc(r.description) + "|" + (r.uom || "").toLowerCase();
    const g = groups.get(key)!;
    const dupInFile = g.length > 1;
    const masterMatch = byName.get(normDesc(r.description)) || null;

    // Expected rate priority: master default_rate > median of in-file group
    let expected: number | null = null;
    if (masterMatch && masterMatch.default_rate) expected = Number(masterMatch.default_rate);
    if (expected == null && g.length >= 2) {
      const vals = g.map((x) => x.unit_rate).filter((x): x is number => x != null).sort((a, b) => a - b);
      if (vals.length) expected = vals[Math.floor(vals.length / 2)];
    }

    let priceFlag: ParsedRow["priceFlag"] = "unknown";
    let pctDiff: number | null = null;
    if (expected != null && r.unit_rate != null && expected > 0) {
      pctDiff = ((r.unit_rate - expected) / expected) * 100;
      if (Math.abs(pctDiff) <= 15) priceFlag = "ok";
      else if (pctDiff > 15) priceFlag = "high";
      else priceFlag = "low";
    }

    return {
      ...r,
      dupGroup: key,
      dupInFile,
      dupInMaster: masterMatch ? { id: masterMatch.id, code: masterMatch.code, default_rate: Number(masterMatch.default_rate) } : null,
      expectedRate: expected,
      pctDiff,
      priceFlag,
    };
  });
}

function BoqPage() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [tenderId, setTenderId] = useState<string>("");
  const [marginPct, setMarginPct] = useState<number>(15);
  const [filter, setFilter] = useState<"all" | "dup" | "abnormal">("all");

  const { data: master = [] } = useQuery({
    queryKey: ["item-master-min"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("item_master")
        .select("id, name, code, default_rate, uom")
        .eq("is_active", true);
      if (error) throw error;
      return data as any[];
    },
  });

  const { data: tenders = [] } = useQuery({
    queryKey: ["tenders-min-boq"],
    queryFn: async () => {
      const { data } = await supabase.from("tenders").select("id, title").order("created_at", { ascending: false }).limit(200);
      return (data || []) as { id: string; title: string }[];
    },
  });

  const { data: existingBoqs = [] } = useQuery({
    queryKey: ["boqs-list"],
    queryFn: async () => {
      const { data } = await supabase.from("boqs").select("id, title, version, total_cost, total_quoted, created_at").order("created_at", { ascending: false }).limit(50);
      return (data || []) as any[];
    },
  });

  // Re-analyze whenever raw rows or master changes
  const analyzed = useMemo(() => analyze(rows, master as any), [rows, master]);

  useEffect(() => {
    setRows((cur) => cur); // noop to keep effect anchored
  }, [master]);

  const stats = useMemo(() => {
    const dupCount = analyzed.filter((r) => r.dupInFile || r.dupInMaster).length;
    const abnormal = analyzed.filter((r) => r.priceFlag === "high" || r.priceFlag === "low").length;
    const total = analyzed.reduce((s, r) => s + (r.amount || 0), 0);
    return { dupCount, abnormal, total, count: analyzed.length };
  }, [analyzed]);

  const visible = useMemo(() => {
    if (filter === "dup") return analyzed.filter((r) => r.dupInFile || r.dupInMaster);
    if (filter === "abnormal") return analyzed.filter((r) => r.priceFlag === "high" || r.priceFlag === "low");
    return analyzed;
  }, [analyzed, filter]);

  async function handleFile(f: File) {
    setFile(f);
    setParsing(true);
    try {
      const parsed = await parseFile(f);
      setRows(parsed);
      if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
      toast.success(`Parsed ${parsed.length} line items`);
    } catch (e: any) {
      toast.error(e.message || "Failed to parse file");
      setRows([]);
    } finally {
      setParsing(false);
    }
  }

  async function save() {
    if (!analyzed.length) return toast.error("Nothing to save");
    if (!title.trim()) return toast.error("Enter a BOQ title");
    setSaving(true);
    try {
      const total_cost = analyzed.reduce((s, r) => s + (r.amount || 0), 0);
      const total_quoted = +(total_cost * (1 + marginPct / 100)).toFixed(2);
      const { data: boq, error } = await supabase
        .from("boqs")
        .insert({
          tender_id: tenderId || null,
          title,
          version: 1,
          total_cost,
          margin_pct: marginPct,
          total_quoted,
          notes: `Imported from ${file?.name || "upload"}. Duplicates: ${stats.dupCount}, abnormal pricing: ${stats.abnormal}.`,
        })
        .select()
        .single();
      if (error) throw error;
      const items = analyzed.map((r) => ({
        boq_id: boq!.id,
        sl_no: r.sl_no,
        description: r.description,
        uom: r.uom,
        quantity: r.quantity,
        unit_rate: r.unit_rate,
        amount: r.amount,
        make: r.make,
      }));
      if (items.length) {
        const { error: e2 } = await supabase.from("boq_items").insert(items);
        if (e2) throw e2;
      }
      await supabase.from("boq_versions").insert({
        boq_id: boq!.id,
        version: 1,
        snapshot: { rows: analyzed, stats },
        notes: "Initial import",
      });
      toast.success("BOQ saved");
      setRows([]); setFile(null); setTitle(""); setTenderId("");
      qc.invalidateQueries({ queryKey: ["boqs-list"] });
    } catch (e: any) {
      toast.error(e.message || "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">BOQ & Estimation</h1>
        <p className="text-muted-foreground text-sm">Upload an Excel/CSV BOQ — duplicates and abnormal pricing are flagged automatically.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">1. Upload BOQ file</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <Label>File (.xlsx / .csv)</Label>
              <div className="flex gap-2 mt-1">
                <Input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
                {file && <Button variant="outline" size="icon" onClick={() => { setFile(null); setRows([]); if (fileRef.current) fileRef.current.value = ""; }}><Trash2 className="h-4 w-4" /></Button>}
              </div>
            </div>
            <div>
              <Label>BOQ Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. ELV Phase 1" />
            </div>
            <div>
              <Label>Margin %</Label>
              <Input type="number" value={marginPct} onChange={(e) => setMarginPct(Number(e.target.value) || 0)} />
            </div>
            <div className="md:col-span-2">
              <Label>Link to Tender (optional)</Label>
              <select className="mt-1 w-full h-9 rounded-md border bg-background px-3 text-sm" value={tenderId} onChange={(e) => setTenderId(e.target.value)}>
                <option value="">— none —</option>
                {tenders.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </div>
          </div>
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Expected headers: Description, UOM, Qty, Rate, Amount (Make optional). Header row is auto-detected.
          </div>
        </CardContent>
      </Card>

      {parsing && <div className="text-sm">Parsing…</div>}

      {analyzed.length > 0 && (
        <>
          <div className="grid md:grid-cols-4 gap-3">
            <StatCard label="Line items" value={stats.count} />
            <StatCard label="Estimated cost" value={`₹ ${stats.total.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`} />
            <StatCard
              label="Duplicate items"
              value={stats.dupCount}
              accent={stats.dupCount ? "warn" : "ok"}
              onClick={() => setFilter("dup")}
              icon={<Copy className="h-4 w-4" />}
            />
            <StatCard
              label="Abnormal pricing"
              value={stats.abnormal}
              accent={stats.abnormal ? "danger" : "ok"}
              onClick={() => setFilter("abnormal")}
              icon={<AlertTriangle className="h-4 w-4" />}
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">2. Review & save</CardTitle>
              <div className="flex items-center gap-2">
                <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
                  <TabsList>
                    <TabsTrigger value="all">All</TabsTrigger>
                    <TabsTrigger value="dup">Duplicates ({stats.dupCount})</TabsTrigger>
                    <TabsTrigger value="abnormal">Abnormal ({stats.abnormal})</TabsTrigger>
                  </TabsList>
                </Tabs>
                <Button onClick={save} disabled={saving}><Save className="h-4 w-4 mr-2" />{saving ? "Saving…" : "Save BOQ"}</Button>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[520px] rounded-md border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/60 z-10">
                    <tr className="text-left">
                      <th className="p-2 w-10">#</th>
                      <th className="p-2">Description</th>
                      <th className="p-2 w-16">UOM</th>
                      <th className="p-2 w-20 text-right">Qty</th>
                      <th className="p-2 w-24 text-right">Rate</th>
                      <th className="p-2 w-28 text-right">Amount</th>
                      <th className="p-2 w-44">Flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r, i) => (
                      <tr key={i} className="border-t hover:bg-muted/40">
                        <td className="p-2 text-muted-foreground">{r.sl_no ?? i + 1}</td>
                        <td className="p-2">
                          <div className="font-medium">{r.description}</div>
                          {r.make && <div className="text-xs text-muted-foreground">Make: {r.make}</div>}
                        </td>
                        <td className="p-2">{r.uom || "—"}</td>
                        <td className="p-2 text-right">{r.quantity ?? "—"}</td>
                        <td className="p-2 text-right">{r.unit_rate?.toLocaleString("en-IN") ?? "—"}</td>
                        <td className="p-2 text-right">{r.amount?.toLocaleString("en-IN") ?? "—"}</td>
                        <td className="p-2 space-y-1">
                          {r.dupInFile && <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-500/30 mr-1">Dup in file</Badge>}
                          {r.dupInMaster && <Badge variant="outline" className="bg-sky-500/10 text-sky-700 border-sky-500/30 mr-1">Master: {r.dupInMaster.code}</Badge>}
                          {r.priceFlag === "high" && <Badge className="bg-rose-500/15 text-rose-700 border border-rose-500/30">▲ {r.pctDiff!.toFixed(0)}%</Badge>}
                          {r.priceFlag === "low" && <Badge className="bg-orange-500/15 text-orange-700 border border-orange-500/30">▼ {r.pctDiff!.toFixed(0)}%</Badge>}
                          {r.priceFlag === "ok" && <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-500/30"><CheckCircle2 className="h-3 w-3 mr-1" />OK</Badge>}
                          {r.priceFlag === "unknown" && !r.dupInFile && !r.dupInMaster && <span className="text-xs text-muted-foreground">—</span>}
                        </td>
                      </tr>
                    ))}
                    {visible.length === 0 && (
                      <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">Nothing to show for this filter.</td></tr>
                    )}
                  </tbody>
                </table>
              </ScrollArea>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Recent BOQs</CardTitle></CardHeader>
        <CardContent>
          {existingBoqs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No BOQs saved yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th className="p-2">Title</th><th className="p-2">Version</th><th className="p-2 text-right">Cost</th><th className="p-2 text-right">Quoted</th><th className="p-2">Created</th><th className="p-2"></th></tr></thead>
              <tbody>
                {existingBoqs.map((b) => (
                  <tr key={b.id} className="border-t">
                    <td className="p-2 font-medium">{b.title}</td>
                    <td className="p-2">v{b.version}</td>
                    <td className="p-2 text-right">₹ {Number(b.total_cost || 0).toLocaleString("en-IN")}</td>
                    <td className="p-2 text-right">₹ {Number(b.total_quoted || 0).toLocaleString("en-IN")}</td>
                    <td className="p-2 text-muted-foreground">{new Date(b.created_at).toLocaleDateString()}</td>
                    <td className="p-2 text-right">
                      <Link to="/boq/$boqId" params={{ boqId: b.id }} className="text-primary hover:underline text-xs">Open →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, accent, onClick, icon }: { label: string; value: any; accent?: "ok" | "warn" | "danger"; onClick?: () => void; icon?: React.ReactNode }) {
  const tone =
    accent === "warn" ? "border-amber-500/40 bg-amber-500/5" :
    accent === "danger" ? "border-rose-500/40 bg-rose-500/5" :
    accent === "ok" ? "border-emerald-500/30 bg-emerald-500/5" : "";
  return (
    <button onClick={onClick} className={`text-left rounded-lg border p-4 hover:bg-muted/40 transition ${tone}`}>
      <div className="text-xs text-muted-foreground flex items-center gap-1.5">{icon}{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </button>
  );
}
