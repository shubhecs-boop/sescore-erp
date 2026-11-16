import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";

export function CompetitorsTab({ tenderId, tender }: { tenderId: string; tender: any }) {
  const [items, setItems] = useState<any[]>([]);
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ competitor_name: "", bid_price: "", rank: "", source: "", notes: "", is_winner: false });

  async function load() {
    const { data } = await supabase
      .from("tender_competitors")
      .select("*")
      .eq("tender_id", tenderId)
      .order("rank", { ascending: true, nullsFirst: false });
    setItems(data ?? []);
  }
  useEffect(() => { load(); }, [tenderId]);

  async function add() {
    if (!f.competitor_name.trim()) return toast.error("Competitor name required");
    const payload: any = {
      tender_id: tenderId,
      competitor_name: f.competitor_name.trim(),
      bid_price: f.bid_price ? Number(f.bid_price) : null,
      rank: f.rank ? Number(f.rank) : null,
      source: f.source || null,
      notes: f.notes || null,
      is_winner: !!f.is_winner,
    };
    const { error } = await supabase.from("tender_competitors").insert(payload);
    if (error) return toast.error(error.message);
    setShow(false);
    setF({ competitor_name: "", bid_price: "", rank: "", source: "", notes: "", is_winner: false });
    load();
    toast.success("Competitor added");
  }

  async function remove(id: string) {
    const { error } = await supabase.from("tender_competitors").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  }

  async function toggleWinner(id: string, val: boolean) {
    await supabase.from("tender_competitors").update({ is_winner: val }).eq("id", id);
    load();
  }

  const ourPrice = Number(tender?.our_quoted_value ?? tender?.estimated_value ?? 0);

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          {items.length} competitor{items.length === 1 ? "" : "s"} logged
          {ourPrice > 0 && <span className="ml-2">• Our price: ₹{ourPrice.toLocaleString("en-IN")}</span>}
        </div>
        <Button size="sm" onClick={() => setShow(!show)}><Plus className="h-4 w-4 mr-1" />Competitor</Button>
      </div>

      {show && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 border rounded-md">
          <Input placeholder="Competitor name *" value={f.competitor_name} onChange={(e) => setF({ ...f, competitor_name: e.target.value })} />
          <Input type="number" placeholder="Bid price" value={f.bid_price} onChange={(e) => setF({ ...f, bid_price: e.target.value })} />
          <Input type="number" placeholder="Rank (1=L1)" value={f.rank} onChange={(e) => setF({ ...f, rank: e.target.value })} />
          <Input placeholder="Source (portal, BOQ leak…)" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} />
          <Input placeholder="Notes" className="sm:col-span-2" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.is_winner} onChange={(e) => setF({ ...f, is_winner: e.target.checked })} />
            Marked as winner (L1)
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShow(false)}>Cancel</Button>
            <Button size="sm" onClick={add}>Save</Button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No competitors logged yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b">
              <tr>
                <th className="text-left py-2 px-2">Competitor</th>
                <th className="text-right px-2">Bid Price</th>
                <th className="text-right px-2">Rank</th>
                <th className="text-right px-2">Δ vs Us</th>
                <th className="text-left px-2">Source</th>
                <th className="text-center px-2">Winner</th>
                <th className="px-2"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => {
                const delta = ourPrice && c.bid_price ? ((Number(c.bid_price) - ourPrice) / ourPrice) * 100 : null;
                return (
                  <tr key={c.id} className="border-b last:border-b-0">
                    <td className="py-2 px-2 font-medium">{c.competitor_name}{c.notes && <div className="text-xs text-muted-foreground">{c.notes}</div>}</td>
                    <td className="text-right px-2">{c.bid_price ? `₹${Number(c.bid_price).toLocaleString("en-IN")}` : "—"}</td>
                    <td className="text-right px-2">{c.rank ?? "—"}</td>
                    <td className={`text-right px-2 ${delta == null ? "" : delta > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {delta == null ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}%`}
                    </td>
                    <td className="px-2 text-muted-foreground">{c.source || "—"}</td>
                    <td className="text-center px-2">
                      <button onClick={() => toggleWinner(c.id, !c.is_winner)} title="Toggle winner">
                        <Trophy className={`h-4 w-4 ${c.is_winner ? "text-amber-500 fill-amber-500" : "text-muted-foreground"}`} />
                      </button>
                    </td>
                    <td className="px-2"><Button size="icon" variant="ghost" onClick={() => remove(c.id)}><Trash2 className="h-4 w-4" /></Button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tender?.l1_bidder && (
        <div className="text-xs text-muted-foreground border-t pt-2">
          Outcome L1 from Submission tab: <Badge variant="outline">{tender.l1_bidder}</Badge>
          {tender.l1_price && <span className="ml-2">@ ₹{Number(tender.l1_price).toLocaleString("en-IN")}</span>}
        </div>
      )}
    </Card>
  );
}
