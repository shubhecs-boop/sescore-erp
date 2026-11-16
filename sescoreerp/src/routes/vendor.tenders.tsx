import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowRight } from "lucide-react";
import { format } from "date-fns";

export const Route = createFileRoute("/vendor/tenders")({
  head: () => ({
    meta: [
      { title: "Bid Invitations — Vendor Portal" },
      { name: "description", content: "Tenders you have been invited to bid on, with response deadlines and your proposal status." },
      { property: "og:title", content: "Bid Invitations — Vendor Portal" },
      { property: "og:description", content: "Tenders you have been invited to bid on, with deadlines and proposal status." },
    ],
  }),
  component: VendorTenders,
});

type Row = {
  id: string;
  tender_id: string;
  status: string;
  due_at: string | null;
  scope_note: string | null;
  tenders?: { tender_no: string | null; title: string | null; submission_deadline: string | null; category: string | null } | null;
};

function VendorTenders() {
  const [rows, setRows] = useState<Row[]>([]);
  const [proposals, setProposals] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("tender_bid_invites")
        .select("id,tender_id,status,due_at,scope_note, tenders(tender_no,title,submission_deadline,category)")
        .order("created_at", { ascending: false });
      setRows((data ?? []) as Row[]);
      const { data: props } = await supabase.from("tender_bid_proposals").select("tender_id,status");
      const map: Record<string, string> = {};
      for (const p of props ?? []) map[(p as any).tender_id] = (p as any).status;
      setProposals(map);
      setLoading(false);
    })();
  }, []);

  if (loading) return <div className="p-8 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Bid invitations</h1>
        <p className="text-sm text-muted-foreground">Open an invitation to submit your price, upload documents and track the decision.</p>
      </div>

      {rows.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">You have no bid invitations yet.</Card>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <Card key={r.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium truncate">{r.tenders?.title ?? "Tender"}</span>
                  {r.tenders?.tender_no && <Badge variant="outline">{r.tenders.tender_no}</Badge>}
                  {r.tenders?.category && <Badge variant="outline">{r.tenders.category}</Badge>}
                  <Badge>{proposals[r.tender_id] ?? "no proposal"}</Badge>
                </div>
                {r.scope_note && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{r.scope_note}</p>}
                <p className="text-xs text-muted-foreground mt-1">
                  {r.due_at ? `Respond by ${format(new Date(r.due_at), "dd MMM yyyy HH:mm")}` : "No response deadline set"}
                  {r.tenders?.submission_deadline && ` · Tender closes ${format(new Date(r.tenders.submission_deadline), "dd MMM yyyy")}`}
                </p>
              </div>
              <Button asChild size="sm">
                <Link to="/vendor/tenders/$tenderId" params={{ tenderId: r.tender_id }}>
                  Open <ArrowRight className="h-4 w-4 ml-1" />
                </Link>
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
