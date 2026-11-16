import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { HardHat, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/subcontractors/")({ component: SubconList });

function SubconList() {
  const [q, setQ] = useState("");
  const { data: subs = [], isLoading } = useQuery({
    queryKey: ["subcontractors"],
    queryFn: async () =>
      (await supabase.from("vendors").select("*").eq("is_subcontractor", true).order("name")).data ?? [],
  });

  const filtered = (subs as any[]).filter(
    (s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.gstin?.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div>
      <PageHeader title="Subcontractors" subtitle="Onboarded labour & specialist contractors" />
      <div className="flex items-center gap-2 mb-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search by name or GSTIN…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Link to="/vendors" className="text-xs underline text-muted-foreground">Manage in Vendors →</Link>
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground py-10 text-center">Loading…</div>
      ) : !filtered.length ? (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <HardHat className="h-8 w-8 mb-2 opacity-50" />
          <div className="text-sm">No subcontractors yet</div>
          <div className="text-xs mt-1">Mark a vendor as a subcontractor to start onboarding</div>
        </div>
      ) : (
        <div className="grid gap-2">
          {filtered.map((s) => (
            <Link key={s.id} to="/subcontractors/$id" params={{ id: s.id }}>
              <Card className="hover:bg-accent/30 transition-colors">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{s.name}</span>
                      <Badge variant={s.onboarding_status === "approved" ? "default" : s.onboarding_status === "rejected" ? "destructive" : "outline"} className="capitalize">
                        {s.onboarding_status?.replace("_", " ") || "pending"}
                      </Badge>
                      {s.approved && <Badge variant="secondary">Approved vendor</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {s.contact_person ?? "—"} · {s.phone ?? "—"} · GSTIN {s.gstin ?? "—"}
                    </div>
                  </div>
                  <div className="text-right text-xs text-muted-foreground shrink-0">
                    Retention {s.default_retention_pct ?? 5}%
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
