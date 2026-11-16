import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRetention, upsertRetention } from "@/lib/dms.functions";
import { toast } from "sonner";

type Props = { open: boolean; onOpenChange: (o: boolean) => void; documentId: string };

export function RetentionDialog({ open, onOpenChange, documentId }: Props) {
  const qc = useQueryClient();
  const get = useServerFn(getRetention);
  const upsert = useServerFn(upsertRetention);

  const { data } = useQuery({
    queryKey: ["doc-retention", documentId],
    queryFn: () => get({ data: { document_id: documentId } }),
    enabled: open,
  });

  const [months, setMonths] = useState(84);
  const [alertDays, setAlertDays] = useState(30);
  const [watermark, setWatermark] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (data?.row) {
      setMonths(data.row.retention_months ?? 84);
      setAlertDays(data.row.alert_days_before ?? 30);
      setWatermark(data.row.watermark_text ?? "");
      setNotes(data.row.notes ?? "");
    }
  }, [data]);

  const m = useMutation({
    mutationFn: () => upsert({
      data: {
        document_id: documentId,
        retention_months: months,
        alert_days_before: alertDays,
        watermark_text: watermark || null,
        notes: notes || null,
      },
    }),
    onSuccess: () => {
      toast.success("Retention saved");
      qc.invalidateQueries({ queryKey: ["doc-retention", documentId] });
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Retention & watermark</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Retention (months)</Label><Input type="number" min={1} value={months} onChange={(e) => setMonths(Number(e.target.value) || 1)} /></div>
            <div><Label>Alert before (days)</Label><Input type="number" min={0} value={alertDays} onChange={(e) => setAlertDays(Number(e.target.value) || 0)} /></div>
          </div>
          <div><Label>Watermark text</Label><Input value={watermark} onChange={(e) => setWatermark(e.target.value)} placeholder="CONFIDENTIAL" /></div>
          <div><Label>Notes</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          {data?.row?.expiry_date && (
            <p className="text-xs text-muted-foreground">Current expiry: {data.row.expiry_date}</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => m.mutate()} disabled={m.isPending}>{m.isPending ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
