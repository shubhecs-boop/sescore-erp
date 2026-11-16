import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Download, Upload, FileSpreadsheet, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/import-export")({ component: ImportExportPage });

const ENTITIES = [
  { key: "uom_master", label: "UOM Master", cols: ["code", "name", "category", "base_unit", "conversion_factor"] },
  { key: "currencies", label: "Currencies", cols: ["code", "name", "symbol", "exchange_rate", "is_base"] },
  { key: "tax_codes", label: "Tax Codes", cols: ["code", "name", "rate", "type"] },
  { key: "hsn_sac_codes", label: "HSN/SAC", cols: ["code", "description", "gst_rate", "type"] },
  { key: "location_master", label: "Locations", cols: ["name", "type", "gst_state_code"] },
  { key: "companies", label: "Companies", cols: ["name", "code", "gstin", "pan", "address"] },
  { key: "branches", label: "Branches", cols: ["name", "code", "address", "gstin"] },
  { key: "cost_centres", label: "Cost Centres", cols: ["name", "code"] },
];

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = cells[i] ?? ""; });
    return row;
  });
}

function toCSV(rows: any[], cols: string[]): string {
  const head = cols.join(",");
  const body = rows.map((r) => cols.map((c) => {
    const v = r[c] ?? "";
    return typeof v === "string" && v.includes(",") ? `"${v}"` : String(v);
  }).join(",")).join("\n");
  return `${head}\n${body}`;
}

function ImportExportPage() {
  const qc = useQueryClient();
  const [entity, setEntity] = useState(ENTITIES[0].key);
  const [preview, setPreview] = useState<any[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cfg = ENTITIES.find((e) => e.key === entity)!;

  const { data: rows = [] } = useQuery({
    queryKey: ["ie", entity],
    queryFn: async () => (await supabase.from(entity as never).select("*").limit(1000)).data ?? [],
  });

  const onExport = () => {
    const csv = toCSV(rows as any[], cfg.cols);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${entity}-export.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${(rows as any[]).length} rows`);
  };

  const onTemplate = () => {
    const csv = toCSV([], cfg.cols);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${entity}-template.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCSV(text);
    setPreview(parsed);
  };

  const importMut = useMutation({
    mutationFn: async () => {
      if (!preview?.length) throw new Error("Nothing to import");
      const payload = preview.map((r) => {
        const o: any = {};
        cfg.cols.forEach((c) => {
          if (r[c] === "" || r[c] == null) return;
          if (["rate", "gst_rate", "exchange_rate", "conversion_factor"].includes(c)) o[c] = Number(r[c]);
          else if (c === "is_base") o[c] = r[c].toLowerCase() === "true";
          else o[c] = r[c];
        });
        return o;
      });
      const t = supabase.from(entity as never) as any;
      const { error } = await t.insert(payload);
      if (error) throw error;
      return payload.length;
    },
    onSuccess: (n) => { toast.success(`Imported ${n} rows`); setPreview(null); if (fileRef.current) fileRef.current.value = ""; qc.invalidateQueries({ queryKey: ["ie", entity] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="Data Import / Export" subtitle="CSV import & export for master data and opening balances." />
      <Card className="mb-4">
        <CardHeader className="pb-3"><CardTitle className="text-base">Select entity</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Select value={entity} onValueChange={(v) => { setEntity(v); setPreview(null); }}>
            <SelectTrigger className="max-w-sm"><SelectValue /></SelectTrigger>
            <SelectContent>{ENTITIES.map((e) => <SelectItem key={e.key} value={e.key}>{e.label}</SelectItem>)}</SelectContent>
          </Select>
          <div className="text-xs text-muted-foreground">Columns: <span className="font-mono">{cfg.cols.join(", ")}</span></div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onTemplate}><FileSpreadsheet className="h-4 w-4 mr-2" />Download template</Button>
            <Button variant="outline" onClick={onExport}><Download className="h-4 w-4 mr-2" />Export {(rows as any[]).length} rows</Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4 mr-2" />Choose CSV…</Button>
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          </div>
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              {preview.length > 0 ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-amber-600" />}
              Preview <Badge variant="outline">{preview.length} rows</Badge>
            </CardTitle>
            <Button onClick={() => importMut.mutate()} disabled={importMut.isPending || !preview.length}>Import</Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-xs">
                <thead><tr className="border-b">{cfg.cols.map((c) => <th key={c} className="text-left p-2 font-medium">{c}</th>)}</tr></thead>
                <tbody>
                  {preview.slice(0, 100).map((r, i) => (
                    <tr key={i} className="border-b">{cfg.cols.map((c) => <td key={c} className="p-2 font-mono">{r[c] ?? ""}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              {preview.length > 100 && <div className="text-xs text-muted-foreground p-2">…and {preview.length - 100} more rows</div>}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
