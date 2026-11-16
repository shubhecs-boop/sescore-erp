// Global "auto-sync on reconnect + on app open" hook for queued DSRs.
// Mounted once in the authenticated layout. Triggers syncAll for every project
// that has pending reports, and emits a window CustomEvent("dsr-sync") so any
// open DSR page can refresh its UI.

import { useEffect, useRef, useCallback } from "react";
import { listPending } from "@/lib/offline-dsr";
import { syncOne, type SyncOutcome } from "@/lib/dsr-sync";
import { syncAllFieldOps } from "@/lib/field-ops-sync";
import { toast } from "sonner";

export function useBackgroundSync() {
  const inFlight = useRef(false);

  const runSync = useCallback(async () => {
    if (inFlight.current) return;
    if (typeof navigator === "undefined" || !navigator.onLine) return;
    inFlight.current = true;
    try {
      const items = await listPending();
      const results: SyncOutcome[] = [];
      for (const it of items) results.push(await syncOne(it));
      const synced = results.filter((r) => r.status === "synced").length;
      const conflicts = results.filter((r) => r.status === "conflict").length;
      const errors = results.filter((r) => r.status === "error").length;
      if (synced) toast.success(`Synced ${synced} site report${synced === 1 ? "" : "s"}`);
      if (conflicts) toast.warning(`${conflicts} report(s) need conflict resolution`);
      if (errors) toast.error(`${errors} report(s) failed to sync`);
      window.dispatchEvent(new CustomEvent("dsr-sync", { detail: { results } }));

      // Also drain field-ops queue (snags/indents/measurements/approvals)
      const fo = await syncAllFieldOps();
      const foSynced = fo.filter((r) => r.status === "synced").length;
      const foErrors = fo.filter((r) => r.status === "error").length;
      if (foSynced) toast.success(`Synced ${foSynced} field action${foSynced === 1 ? "" : "s"}`);
      if (foErrors) toast.error(`${foErrors} field action(s) failed to sync`);
      window.dispatchEvent(new CustomEvent("field-ops-sync", { detail: { results: fo } }));
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    // 1. On app open / hook mount
    runSync();

    // 2. On reconnect
    const onOnline = () => runSync();
    window.addEventListener("online", onOnline);

    // 3. When tab becomes visible again
    const onVisible = () => { if (document.visibilityState === "visible") runSync(); };
    document.addEventListener("visibilitychange", onVisible);

    // 4. Periodic safety net (every 2 min while open & online)
    const id = window.setInterval(runSync, 2 * 60 * 1000);

    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(id);
    };
  }, [runSync]);

  return { runSync };
}
