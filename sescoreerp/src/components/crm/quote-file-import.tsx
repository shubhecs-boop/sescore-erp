import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { FileUp, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { extractQuotation, type ExtractedQuote } from "@/lib/quotation-import.functions";

const BUCKET = "documents";
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

/** "Upload quote PDF" button: stores the file, has the AI read every line with its
 *  specification, and hands the result to the page to open as a pre-filled draft. */
export function QuoteFileImport({ onExtracted }: { onExtracted: (q: ExtractedQuote, fileName: string) => void }) {
  const extract = useServerFn(extractQuotation);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "extract" | null>(null);

  async function handle(file: File | null) {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) { toast.error("Upload the quotation as PDF or image (JPG / PNG)"); return; }
    if (file.size > 12 * 1024 * 1024) { toast.error("File must be under 12 MB"); return; }
    try {
      setBusy("upload");
      const path = `quotations/imports/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(`Upload failed: ${error.message}`);
      setBusy("extract");
      const { quote } = await extract({ data: { file_path: path, bucket: BUCKET, mime: file.type } });
      if (!quote.lines.length) throw new Error("No line items found in this file");
      onExtracted(quote, file.name);
      toast.success(`Read ${quote.lines.length} line item${quote.lines.length === 1 ? "" : "s"}. Review and save.`);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not read the quotation");
    } finally {
      setBusy(null);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <>
      <input ref={ref} type="file" accept={ACCEPT} className="hidden" onChange={(e) => handle(e.target.files?.[0] ?? null)} />
      <Button variant="outline" disabled={!!busy} onClick={() => ref.current?.click()} title="Read an existing quotation PDF with AI">
        {busy === "upload" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : busy === "extract" ? <Sparkles className="h-4 w-4 mr-1 animate-pulse" /> : <FileUp className="h-4 w-4 mr-1" />}
        {busy === "upload" ? "Uploading…" : busy === "extract" ? "Reading quote…" : "Upload quote PDF"}
      </Button>
    </>
  );
}
