import { Loader2, AlertTriangle } from "lucide-react";
import { useRouter } from "@tanstack/react-router";

export function RoutePending() {
  return (
    <div className="flex items-center justify-center py-16 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin mr-2" />
      <span className="text-sm">Loading…</span>
    </div>
  );
}

export function RouteError({ error, reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 m-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-destructive">This page failed to load</h3>
          <p className="text-sm text-muted-foreground mt-1 break-words">{error instanceof Error ? error.message : String(error)}</p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => { router.invalidate(); reset(); }}
              className="inline-flex items-center justify-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              Retry
            </button>
            <button
              onClick={() => router.history.back()}
              className="inline-flex items-center justify-center rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              Go back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
