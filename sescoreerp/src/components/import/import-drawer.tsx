import { useMemo, useRef, useState, type ReactNode } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Upload, Download, FileSpreadsheet, Loader2, CheckCircle2, AlertTriangle, X } from "lucide-react";
import { toast } from "sonner";
import { readSheet, autoMap, applyMap, downloadTemplate, type ImportField, type ImportResult, type MappedRow } from "@/lib/bulk-import";

type Parsed = Awaited<ReturnType<typeof readSheet>> & { fileName: string };

/**
 * Generic "Upload Excel / CSV" flow: pick a file → match columns → preview → import → summary.
 * The page supplies the field list and an onImport that validates, de-duplicates and inserts.
 */
export function ImportDrawer({
  open, onOpenChange, title, description, fields, templateName, templateRows, onImport, help,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: ReactNode;
  fields: ImportField[];
  templateName: string;
  templateRows?: Record<string, unknown>[];
  onImport: (rows: MappedRow[], progress: (done: number, total: number) => void) => Promise<ImportResult>;
  help?: ReactNode;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [map, setMap] = useState<Record<string, string>>({});
  const [reading, setReading] = useState(false);
  const [running, setRunning] = useState(false);
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const reset = () => { setParsed(null); setMap({}); setResult(null); setProg(null); if (fileRef.current) fileRef.current.value = ""; };
  const close = (o: boolean) => { if (running) return; if (!o) reset(); onOpenChange(o); };

  async function pick(file: File | null) {
    if (!file) return;
    if (!/\.(xlsx|xls|csv|txt)$/i.test(file.name)) { toast.error("Upload an Excel (.xlsx / .xls) or CSV file"); return; }
    if (file.size > 15 * 1024 * 1024) { toast.error("File must be under 15 MB"); return; }
    setReading(true); setResult(null);
    try {
      const p = await readSheet(file);
      if (!p.rows.length) throw new Error("No data rows found under the header row");
      setParsed({ ...p, fileName: file.name });
      setMap(autoMap(fields, p.headers));
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't read this file");
    } finally { setReading(false); }
  }

  const mapped = useMemo(() => (parsed ? applyMap(parsed.rows, map) : []), [parsed, map]);
  const required = fields.filter((f) => f.required);
  const unmappedRequired = required.filter((f) => !map[f.key]);
  const rowsMissing = useMemo(
    () => mapped.filter((r) => required.some((f) => map[f.key] && String(r[f.key] ?? "").trim() === "")).length,
    [mapped, map, required],
  );
  const previewFields = fields.filter((f) => map[f.key]);

  async function run() {
    setRunning(true); setProg({ done: 0, total: mapped.length });
    try {
      const r = await onImport(mapped, (done, total) => setProg({ done, total }));
      setResult(r);
      if (r.inserted) toast.success(`Imported ${r.inserted} row${r.inserted === 1 ? "" : "s"}`);
      else toast.warning("Nothing was imported. See the summary.");
    } catch (e: any) {
      toast.error(e?.message ?? "Import failed");
    } finally { setRunning(false); }
  }

  return (
    <Drawer open={open} onOpenChange={close}>
      <DrawerContent size="xl">
        <DrawerHeader><DrawerTitle>{title}</DrawerTitle></DrawerHeader>
        <DrawerBody className="space-y-4">
          {description && <div className="text-sm text-muted-foreground">{description}</div>}

          {!parsed && (
            <div className="rounded-lg border border-dashed p-6 text-center space-y-3">
              <FileSpreadsheet className="h-8 w-8 mx-auto text-muted-foreground" />
              <div className="text-sm">Upload an Excel (.xlsx) or CSV file. The first sheet is read; the first row with column names is the header.</div>
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => fileRef.current?.click()} disabled={reading}>
                  {reading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}Choose file
                </Button>
                <Button variant="outline" onClick={() => downloadTemplate(fields, templateName, templateRows)}>
                  <Download className="h-4 w-4 mr-2" />Download template
                </Button>
              </div>
              {help && <div className="text-xs text-muted-foreground text-left pt-2 border-t">{help}</div>}
            </div>
          )}

          {parsed && !result && (
            <>
              <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <span className="truncate"><FileSpreadsheet className="inline h-4 w-4 mr-1.5 -mt-0.5" />{parsed.fileName} · {parsed.rows.length} row{parsed.rows.length === 1 ? "" : "s"}</span>
                <Button size="sm" variant="ghost" onClick={reset} disabled={running}><X className="h-4 w-4 mr-1" />Change file</Button>
              </div>

              <div>
                <Label className="mb-2 block">Match your columns</Label>
                <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
                  {fields.map((f) => (
                    <div key={f.key} className="flex items-center gap-2">
                      <span className="w-40 shrink-0 text-sm">{f.label.replace(/\s*\*$/, "")}{f.required && <span className="text-destructive"> *</span>}</span>
                      <select className="h-8 flex-1 min-w-0 rounded-md border bg-background px-2 text-sm"
                        value={map[f.key] ?? ""} onChange={(e) => setMap({ ...map, [f.key]: e.target.value })} disabled={running}>
                        <option value="">— not in file —</option>
                        {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {unmappedRequired.length > 0 && (
                <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  Pick a column for: {unmappedRequired.map((f) => f.label.replace(/\s*\*$/, "")).join(", ")}.
                </div>
              )}

              {previewFields.length > 0 && (
                <div>
                  <Label className="mb-2 block">Preview (first 5 rows)</Label>
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50"><tr>
                        <th className="px-2 py-1.5 text-left font-medium">Row</th>
                        {previewFields.map((f) => <th key={f.key} className="px-2 py-1.5 text-left font-medium whitespace-nowrap">{f.label.replace(/\s*\*$/, "")}</th>)}
                      </tr></thead>
                      <tbody>
                        {mapped.slice(0, 5).map((r) => (
                          <tr key={r.__row} className="border-t">
                            <td className="px-2 py-1.5 text-muted-foreground">{r.__row}</td>
                            {previewFields.map((f) => <td key={f.key} className="px-2 py-1.5 max-w-[220px] truncate">{r[f.key] instanceof Date ? (r[f.key] as Date).toLocaleDateString("en-IN") : String(r[f.key] ?? "")}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {rowsMissing > 0 && <p className="text-xs text-amber-700 mt-1.5">{rowsMissing} row{rowsMissing === 1 ? " is" : "s are"} missing a required value and will be skipped.</p>}
                </div>
              )}

              {prog && running && (
                <div className="space-y-1">
                  <Progress value={prog.total ? (prog.done / prog.total) * 100 : 0} />
                  <p className="text-xs text-muted-foreground">Importing {prog.done} / {prog.total}…</p>
                </div>
              )}
            </>
          )}

          {result && (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <div className="text-sm">
                  <div className="font-medium">{result.inserted} imported · {result.skipped} skipped{result.errors.length ? ` · ${result.errors.length} failed` : ""}</div>
                  {result.notes?.map((n, i) => <div key={i} className="text-muted-foreground">{n}</div>)}
                </div>
              </div>
              {result.errors.length > 0 && (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs space-y-0.5 max-h-60 overflow-y-auto">
                  {result.errors.slice(0, 50).map((e, i) => <div key={i}>{e}</div>)}
                  {result.errors.length > 50 && <div>…and {result.errors.length - 50} more</div>}
                </div>
              )}
            </div>
          )}
        </DrawerBody>
        <DrawerFooter>
          {result ? (
            <><Button variant="outline" onClick={reset}>Import another file</Button><Button onClick={() => close(false)}>Done</Button></>
          ) : (
            <>
              <Button variant="outline" onClick={() => close(false)} disabled={running}>Cancel</Button>
              <Button onClick={run} disabled={!parsed || running || unmappedRequired.length > 0}>
                {running ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                Import {parsed ? `${parsed.rows.length - rowsMissing} rows` : ""}
              </Button>
            </>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
