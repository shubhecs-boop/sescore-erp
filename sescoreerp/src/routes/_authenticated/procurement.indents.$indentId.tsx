import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle } from "@/components/detail-drawer";
import { floatRFQFromIndent } from "@/lib/procurement.functions";
import { ArrowLeft, FileQuestion } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/procurement/indents/$indentId")({ component: IndentDetail });

function IndentDetail() {
  const { indentId } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const float = useServerFn(floatRFQFromIndent);
  const [open, setOpen] = useState(false);
  const [dueAt, setDueAt] = useState<string>("");

  const { data: indent } = useQuery({
    queryKey: ["indent", indentId],
    queryFn: async () => {
      const { data } = await supabase.from("purchase_indents")
        .select("*,projects(name)").eq("id", indentId).single();
      return data as any;
    },
  });

  const { data: lines = [] } = useQuery({
    queryKey: ["indent-lines", indentId],
    queryFn: async () => {
      const { data } = await supabase.from("purchase_indent_lines").select("*,item_master(name,code)").eq("indent_id", indentId);
      return (data ?? []) as any[];
    },
  });

  const submit = useMutation({
    mutationFn: () => float({ data: { indent_id: indentId, due_at: dueAt || null } }),
    onSuccess: (rfq: any) => {
      toast.success("RFQ floated");
      qc.invalidateQueries({ queryKey: ["indent", indentId] });
      nav({ to: "/procurement/rfqs/$rfqId", params: { rfqId: rfq.id } });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <Link to="/procurement/indents" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to indents
      </Link>
      <PageHeader
        title={indent?.indent_no ?? "Indent"}
        subtitle={indent?.projects?.name ? `Project: ${indent.projects.name}` : "—"}
        action={
          indent?.status !== "rfq_floated" && (
            <Button onClick={() => setOpen(true)}><FileQuestion className="h-4 w-4 mr-2" />Float RFQ</Button>
          )
        }
      />

      <Card className="mb-4">
        <CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          <Field label="Status"><Badge variant="outline" className="capitalize">{indent?.status ?? "draft"}</Badge></Field>
          <Field label="Created">{indent?.created_at ? new Date(indent.created_at).toLocaleDateString("en-IN") : "—"}</Field>
          <Field label="Project">{indent?.projects?.name ?? "—"}</Field>
          <Field label="Notes">{indent?.notes ?? "—"}</Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr><th className="text-left p-2.5">Item</th><th className="text-right p-2.5">Qty</th><th className="text-left p-2.5">UOM</th><th className="text-right p-2.5">Target ₹</th></tr>
            </thead>
            <tbody>
              {lines.length === 0 && <tr><td colSpan={4} className="text-center py-6 text-muted-foreground">No lines.</td></tr>}
              {lines.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="p-2.5">{l.item_master?.name ?? l.description ?? "—"}{l.item_master?.code && <span className="text-xs text-muted-foreground ml-2">{l.item_master.code}</span>}</td>
                  <td className="p-2.5 text-right">{Number(l.qty)}</td>
                  <td className="p-2.5">{l.uom ?? "—"}</td>
                  <td className="p-2.5 text-right">{l.target_rate ? `₹${Number(l.target_rate).toLocaleString("en-IN")}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle>Float RFQ from this indent</DrawerTitle></DrawerHeader>
          <DrawerBody>
            <Label>Quote due by</Label>
            <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => submit.mutate()} disabled={submit.isPending}>{submit.isPending ? "Floating…" : "Float RFQ"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Field({ label, children }: any) {
  return <div><div className="text-xs text-muted-foreground">{label}</div><div className="mt-0.5">{children}</div></div>;
}
