import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

async function fetchSigned(path: string): Promise<string | null> {
  if (cache.has(path)) return cache.get(path)!;
  if (inflight.has(path)) return inflight.get(path)!;
  const p = supabase.storage.from("chat-media").createSignedUrl(path, 60 * 60).then(({ data }) => {
    const url = data?.signedUrl ?? null;
    if (url) cache.set(path, url);
    inflight.delete(path);
    return url;
  });
  inflight.set(path, p);
  return p;
}

export function useSignedUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(path ? cache.get(path) ?? null : null);
  useEffect(() => {
    let mounted = true;
    if (!path) { setUrl(null); return; }
    fetchSigned(path).then((u) => { if (mounted) setUrl(u); });
    return () => { mounted = false; };
  }, [path]);
  return url;
}
