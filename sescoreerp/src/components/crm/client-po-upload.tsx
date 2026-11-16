import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Upload, Loader2, Sparkles, FileCheck2, X } from "lucide-react";
import { toast } from "sonner";
import { extractClientPo, type ExtractedPo } from "@/lib/client-po.functions";

const BUCKET = "documents";
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

/**
 * "Upload client PO" block: stores the PDF in the documents bucket, runs AI extraction,
 * and hands the fields back so the parent form can pre-fill. The user reviews before saving.
 */
export function ClientPoUpload({ onExtracted, disabled, compact }: {
  onExtracted: (fields: ExtractedPo, storagePath: string, file: File) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const extract = useServerFn(extractClientPo);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "extract" | null>(null);
  const [done, setDone] = useState<{ name: string; confidence: number | null } | null>(null);

  async function handle(file: File | null) {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) { toast.error("Upload the PO as PDF or image (JPG / PNG)"); return; }
    if (file.size > 12 * 1024 * 1024) { toast.error("PO file must be under 12 MB"); return; }
    try {
      setBusy("upload");
      const path = `client-po/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(`Upload failed: ${error.message}`);
      setBusy("extract");
      const { fields } = await extract({ data: { file_path: path, bucket: BUCKET, mime: file.type } });
      setDone({ name: file.name, confidence: fields.confidence });
      onExtracted(fields, path, file);
      toast.success("PO read — fields pre-filled. Please review before saving.");
    } catch (e: any) {
      toast.error(e?.message ?? "Could not read the PO");
    } finally {
      setBusy(null);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className={compact ? "" : "rounded-lg border border-dashed border-primary/40 bg-primary/5 p-3"}>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={(e) => handle(e.target.files?.[0] ?? null)} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant={done ? "outline" : "default"} disabled={disabled || !!busy} onClick={() => ref.current?.click()}>
          {busy === "upload" ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : busy === "extract" ? <Sparkles className="h-3.5 w-3.5 mr-1 animate-pulse" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
          {busy === "upload" ? "Uploading…" : busy === "extract" ? "Reading PO…" : done ? "Upload another PO" : "Upload client PO (PDF)"}
        </Button>
        {done ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700"><FileCheck2 className="h-3.5 w-3.5" />{done.name}{done.confidence != null ? ` · ${Math.round(done.confidence * 100)}% confidence` : ""}
            <button type="button" className="ml-1 text-muted-foreground hover:text-foreground" onClick={() => setDone(null)} aria-label="Clear"><X className="h-3 w-3" /></button>
          </span>
        ) : (
          !compact && <span className="text-xs text-muted-foreground">The PO is saved with the record and its fields (PO no., value, dates, terms, scope) are filled in automatically.</span>
        )}
      </div>
    </div>
  );
}

/** Best-effort client match by name for pre-filling a client select. */
export function matchClientId(clients: { id: string; name: string }[], name: string | null | undefined): string | null {
  if (!name) return null;
  const n = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const exact = clients.find((c) => c.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === n);
  if (exact) return exact.id;
  const tokens = n.split(" ").filter((t) => t.length > 3 && !["limited", "private", "pvt", "ltd", "company", "corporation"].includes(t));
  const partial = clients.find((c) => { const cn = c.name.toLowerCase(); return tokens.length > 0 && tokens.every((t) => cn.includes(t)); });
  return partial?.id ?? null;
}
