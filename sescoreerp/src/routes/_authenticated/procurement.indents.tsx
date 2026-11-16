import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ResponsiveTable } from "@/components/responsive-table";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerFooter, DrawerTitle, DrawerDescription } from "@/components/detail-drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createIndent } from "@/lib/procurement.functions";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/procurement/indents")({ component: IndentsPage });

type Line = { item_id?: string | null; description?: string; qty: number; uom?: string; target_rate?: number | null };

function IndentsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([{ description: "", qty: 1, uom: "Nos" }]);
  const create = useServerFn(createIndent);

  const { data: indents = [], isLoading } = useQuery({
    queryKey: ["indents"],
    queryFn: async () => {
      const { data, error } = await supabase.from("purchase_indents")
        .select("id,indent_no,status,notes,project_id,created_at,projects(name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects-mini"],
    queryFn: async () => (await supabase.from("projects").select("id,name").order("name")).data ?? [],
  });

  const submit = useMutation({
    mutationFn: async () => {
      const cleaned = lines.filter((l) => Number(l.qty) > 0);
      if (!cleaned.length) throw new Error("Add at least one line");
      return create({ data: { project_id: project || null, notes, lines: cleaned.map(l => ({ ...l, qty: Number(l.qty), target_rate: l.target_rate ? Number(l.target_rate) : null })) } });
    },
    onSuccess: () => {
      toast.success("Indent created");
      setOpen(false); setNotes(""); setProject(""); setLines([{ description: "", qty: 1, uom: "Nos" }]);
      qc.invalidateQueries({ queryKey: ["indents"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader
        title="Purchase Indents"
        subtitle="Site requirements ready to be quoted."
        action={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />New indent</Button>}
      />

      <ResponsiveTable
        rows={indents}
        rowKey={(r) => r.id}
        empty={isLoading ? "Loading…" : "No indents yet."}
        columns={[
          { key: "indent_no", header: "Indent #", cell: (r) => (
            <Link to="/procurement/indents/$indentId" params={{ indentId: r.id }} className="font-mono font-medium text-primary hover:underline">{r.indent_no}</Link>
          )},
          { key: "project", header: "Project", cell: (r) => r.projects?.name ?? <span className="text-muted-foreground">—</span> },
          { key: "status", header: "Status", cell: (r) => <Badge variant="outline" className="capitalize">{r.status ?? "draft"}</Badge> },
          { key: "created", header: "Created", cell: (r) => new Date(r.created_at).toLocaleDateString("en-IN"), hideOnMobile: true },
          { key: "notes", header: "Notes", cell: (r) => <span className="text-xs text-muted-foreground line-clamp-1">{r.notes}</span>, hideOnMobile: true },
        ]}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent size="xl">
          <DrawerHeader>
            <DrawerTitle>New Indent</DrawerTitle>
            <DrawerDescription>List items needed. You can float an RFQ from the indent detail page.</DrawerDescription>
          </DrawerHeader>
          <DrawerBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Project</Label>
                <Select value={project} onValueChange={setProject}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>{projects.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Urgency, site, etc." />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Line items</Label>
                <Button size="sm" variant="outline" onClick={() => setLines([...lines, { description: "", qty: 1, uom: "Nos" }])}><Plus className="h-3.5 w-3.5 mr-1" />Add</Button>
              </div>
              <div className="space-y-2">
                {lines.map((l, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-start">
                    <Input className="col-span-5" placeholder="Item description" value={l.description ?? ""} onChange={(e) => setLines(lines.map((x, ix) => ix === i ? { ...x, description: e.target.value } : x))} />
                    <Input className="col-span-2" type="number" placeholder="Qty" value={l.qty} onChange={(e) => setLines(lines.map((x, ix) => ix === i ? { ...x, qty: Number(e.target.value) } : x))} />
                    <Input className="col-span-2" placeholder="UOM" value={l.uom ?? ""} onChange={(e) => setLines(lines.map((x, ix) => ix === i ? { ...x, uom: e.target.value } : x))} />
                    <Input className="col-span-2" type="number" placeholder="Target ₹" value={l.target_rate ?? ""} onChange={(e) => setLines(lines.map((x, ix) => ix === i ? { ...x, target_rate: Number(e.target.value) } : x))} />
                    <Button size="icon" variant="ghost" className="col-span-1" onClick={() => setLines(lines.filter((_, ix) => ix !== i))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                ))}
              </div>
            </div>
          </DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => submit.mutate()} disabled={submit.isPending}>{submit.isPending ? "Saving…" : "Create indent"}</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
