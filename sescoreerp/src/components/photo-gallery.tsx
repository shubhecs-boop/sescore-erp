// Reusable uploader + gallery for the private "documents" bucket.
// Stores plain storage paths in a string[] column on the parent table.
// Renders signed URLs (1-hour TTL) for display, since the bucket is private.

import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Camera, Trash2, Loader2, ImageOff } from "lucide-react";
import { toast } from "sonner";

type Props = {
  /** Storage paths persisted in the parent row's `photos` column. */
  paths: string[];
  /** Subfolder under the bucket, e.g. "equipment/<id>" or "breakdowns/<id>". */
  folder: string;
  /** Called after upload or delete with the new array (parent persists it). */
  onChange: (next: string[]) => void | Promise<void>;
  /** Disable the editor (view-only gallery). */
  readOnly?: boolean;
  /** Bucket name. Defaults to "documents". */
  bucket?: string;
};

export function PhotoGallery({ paths, folder, onChange, readOnly, bucket = "documents" }: Props) {
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Resolve signed URLs for visible thumbnails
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

  return (
    <div>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {paths.map((p) => (
          <div key={p} className="relative aspect-square rounded-md overflow-hidden bg-muted group">
            {signed[p] ? (
              <a href={signed[p]} target="_blank" rel="noreferrer">
                <img src={signed[p]} alt="" className="w-full h-full object-cover" loading="lazy" />
              </a>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                <ImageOff className="w-5 h-5" />
              </div>
            )}
            {!readOnly && (
              <button
                onClick={() => remove(p)}
                className="absolute top-1 right-1 bg-background/90 rounded-full p-1 opacity-0 group-hover:opacity-100 transition"
                aria-label="Remove photo"
              ><Trash2 className="w-3 h-3" /></button>
            )}
          </div>
        ))}
        {!readOnly && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="aspect-square rounded-md border-2 border-dashed border-muted-foreground/30 flex flex-col items-center justify-center text-muted-foreground hover:bg-muted/50 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
            <span className="text-[10px] mt-1">Add</span>
          </button>
        )}
      </div>
      {paths.length === 0 && readOnly && (
        <div className="text-xs text-muted-foreground">No photos.</div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        className="hidden"
        onChange={(e) => upload(e.target.files)}
      />
      {!readOnly && paths.length > 0 && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Camera className="w-3 h-3 mr-1" /> Add more
        </Button>
      )}
    </div>
  );
}
