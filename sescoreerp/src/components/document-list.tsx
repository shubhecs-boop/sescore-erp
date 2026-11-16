// Generic file uploader for the private "documents" bucket.
// Stores storage paths in a string[] column on the parent row.
import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Upload, Trash2, Loader2, FileText, ExternalLink } from "lucide-react";
import { toast } from "sonner";

type Props = {
  paths: string[];
  folder: string;
  onChange: (next: string[]) => void | Promise<void>;
  readOnly?: boolean;
  bucket?: string;
};

export function DocumentList({ paths, folder, onChange, readOnly, bucket = "documents" }: Props) {
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const missing = paths.filter((p) => !signed[p]);
      if (!missing.length) return;
      const { data } = await supabase.storage.from(bucket).createSignedUrls(missing, 3600);
      if (cancelled || !data) return;
      const next: Record<string, string> = { ...signed };
      data.forEach((s, i) => { if (s.signedUrl) next[missing[i]] = s.signedUrl; });
      setSigned(next);
    })();
    return () => { cancelled = true; };
  }, [paths, bucket, signed]);

  const upload = useCallback(async (files: FileList | null) => {
    if (!files || !files.length) return;
    setBusy(true);
    try {
      const added: string[] = [];
      for (const f of Array.from(files)) {
        const safe = f.name.replace(/[^a-zA-Z0-9.\-]+/g, "_");
        const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
        const { error } = await supabase.storage.from(bucket).upload(path, f, { upsert: false });
        if (error) { toast.error(error.message); continue; }
        added.push(path);
      }
      if (added.length) await onChange([...paths, ...added]);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [folder, bucket, paths, onChange]);

  async function remove(path: string) {
    setBusy(true);
    try {
      await supabase.storage.from(bucket).remove([path]);
      await onChange(paths.filter((p) => p !== path));
    } finally { setBusy(false); }
  }

  const fileName = (p: string) => p.split("/").pop()?.replace(/^\d+-[a-z0-9]+-/, "") || p;

  return (
    <div className="space-y-2">
      {paths.length === 0 && (
        <div className="text-sm text-muted-foreground">No documents.</div>
      )}
      <ul className="divide-y border rounded-md">
        {paths.map((p) => (
          <li key={p} className="flex items-center justify-between px-3 py-2 text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
              <span className="truncate">{fileName(p)}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {signed[p] && (
                <a href={signed[p]} target="_blank" rel="noreferrer">
                  <Button variant="ghost" size="sm"><ExternalLink className="w-3 h-3" /></Button>
                </a>
              )}
              {!readOnly && (
                <Button variant="ghost" size="sm" onClick={() => remove(p)} disabled={busy}>
                  <Trash2 className="w-3 h-3" />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!readOnly && (
        <>
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Upload className="w-3 h-3 mr-1" />}
            Upload document
          </Button>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
        </>
      )}
    </div>
  );
}
