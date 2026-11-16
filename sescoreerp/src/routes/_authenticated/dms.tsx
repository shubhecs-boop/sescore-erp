import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveTable } from "@/components/responsive-table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer, DrawerContent, DrawerHeader, DrawerBody, DrawerTitle } from "@/components/detail-drawer";
import { FileText, Folder, ExternalLink, History as HistoryIcon, PenTool, ScanText, Clock, Sparkles, Users } from "lucide-react";
import { format } from "date-fns";
import { SignaturePadDialog } from "@/components/dms/signature-pad-dialog";
import { RetentionDialog } from "@/components/dms/retention-dialog";
import { BulkSignDialog } from "@/components/dms/bulk-sign-dialog";
import { runOcr, getOcr } from "@/lib/dms.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dms")({ component: DmsPage });

function DmsPage() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<any | null>(null);
  const [sigOpen, setSigOpen] = useState(false);
  const [retOpen, setRetOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const qc = useQueryClient();
  const runOcrFn = useServerFn(runOcr);
  const getOcrFn = useServerFn(getOcr);

  const { data = [], isLoading } = useQuery({
    queryKey: ["documents"],
    queryFn: async () => (await supabase.from("documents").select("*").order("created_at", { ascending: false }).limit(500)).data ?? [],
  });

  const { data: versions = [] } = useQuery({
    queryKey: ["doc-versions", open?.id],
    queryFn: async () => open ? (await supabase.from("doc_versions").select("*").eq("document_id", open.id).order("version", { ascending: false })).data ?? [] : [],
    enabled: !!open,
  });

  const { data: signatures = [] } = useQuery({
    queryKey: ["doc-signatures", open?.id],
    queryFn: async () => open ? (await supabase.from("document_signatures").select("*").eq("document_id", open.id).order("signed_at", { ascending: false })).data ?? [] : [],
    enabled: !!open,
  });

  const { data: ocr } = useQuery({
    queryKey: ["doc-ocr", open?.id, open?.version ?? 1],
    queryFn: () => getOcrFn({ data: { document_id: open.id, version: open.version ?? 1 } }),
    enabled: !!open,
  });

  const { data: retention } = useQuery({
    queryKey: ["doc-retention", open?.id],
    queryFn: async () => open ? (await supabase.from("document_retention").select("*").eq("document_id", open.id).maybeSingle()).data : null,
    enabled: !!open,
  });

  const ocrMut = useMutation({
    mutationFn: () => runOcrFn({ data: { document_id: open.id, version: open.version ?? 1, file_path: open.file_url, bucket: "documents" } }),
    onSuccess: () => {
      toast.success("OCR complete");
      qc.invalidateQueries({ queryKey: ["doc-ocr", open.id] });
    },
    onError: (e: any) => toast.error(e?.message ?? "OCR failed"),
  });

  const filtered = (data as any[]).filter((d) => !q || d.title?.toLowerCase().includes(q.toLowerCase()) || d.category?.toLowerCase().includes(q.toLowerCase()) || d.module?.toLowerCase().includes(q.toLowerCase()));

  const moduleCounts = (data as any[]).reduce<Record<string, number>>((acc, d) => {
    const k = d.module ?? "general";
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <PageHeader title="Document Management" subtitle="Versioned documents with e-signatures, AI OCR, and retention." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <Kpi label="Total documents" value={data.length} icon={FileText} />
        <Kpi label="Modules" value={Object.keys(moduleCounts).length} icon={Folder} />
        <Kpi label="With versions" value={(data as any[]).filter((d) => Number(d.version ?? 1) > 1).length} icon={HistoryIcon} />
        <Kpi label="Latest" value={data[0]?.created_at ? format(new Date((data[0] as any).created_at), "dd MMM") : "—"} icon={FileText} />
      </div>
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <Input placeholder="Search title, category, module…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-md" />
        <Button
          size="sm"
          disabled={selected.size === 0}
          onClick={() => setBulkOpen(true)}
        >
          <Users className="h-4 w-4 mr-2" />Bulk sign{selected.size > 0 ? ` (${selected.size})` : ""}
        </Button>
        {selected.size > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
        )}
      </div>
      <ResponsiveTable
        rows={filtered}
        rowKey={(r) => r.id}
        onRowClick={(r) => setOpen(r)}
        empty={isLoading ? "Loading…" : "No documents."}
        columns={[
          { key: "sel", header: (
            <Checkbox
              checked={filtered.length > 0 && filtered.every((r: any) => selected.has(r.id))}
              onCheckedChange={(v) => {
                const next = new Set(selected);
                if (v) filtered.forEach((r: any) => next.add(r.id));
                else filtered.forEach((r: any) => next.delete(r.id));
                setSelected(next);
              }}
            />
          ), cell: (r) => (
            <span onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={selected.has(r.id)}
                onCheckedChange={(v) => {
                  const next = new Set(selected);
                  if (v) next.add(r.id); else next.delete(r.id);
                  setSelected(next);
                }}
              />
            </span>
          )},
          { key: "title", header: "Title", cell: (r) => (
            <div><div className="font-medium">{r.title}</div><div className="text-xs text-muted-foreground">{r.reference_id ?? ""}</div></div>
          )},
          { key: "module", header: "Module", cell: (r) => <Badge variant="outline" className="capitalize">{r.module ?? "general"}</Badge> },
          { key: "cat", header: "Category", cell: (r) => r.category ?? "—", hideOnMobile: true },
          { key: "v", header: "Version", cell: (r) => <span className="font-mono text-xs">v{r.version ?? 1}</span> },
          { key: "when", header: "Uploaded", cell: (r) => <span className="text-xs">{format(new Date(r.created_at), "dd MMM yyyy")}</span>, hideOnMobile: true },
        ]}
      />

      <BulkSignDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        documentIds={Array.from(selected)}
        onDone={() => setSelected(new Set())}
      />

      <Drawer open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DrawerContent size="lg">
          <DrawerHeader><DrawerTitle>{open?.title}</DrawerTitle></DrawerHeader>
          <DrawerBody className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Field label="Module" value={open?.module ?? "—"} />
              <Field label="Category" value={open?.category ?? "—"} />
              <Field label="Reference" value={open?.reference_id ?? "—"} />
              <Field label="Current version" value={`v${open?.version ?? 1}`} />
              {retention?.expiry_date && <Field label="Expires" value={retention.expiry_date} />}
              {retention?.disposal_status && <Field label="Status" value={<Badge variant="outline" className="capitalize">{retention.disposal_status}</Badge>} />}
            </div>

            <div className="flex flex-wrap gap-2">
              {open?.file_url && (
                <a href={open.file_url} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="sm"><ExternalLink className="h-4 w-4 mr-2" />Open file</Button>
                </a>
              )}
              <Button size="sm" onClick={() => setSigOpen(true)}><PenTool className="h-4 w-4 mr-2" />Sign</Button>
              <Button size="sm" variant="outline" disabled={ocrMut.isPending} onClick={() => ocrMut.mutate()}>
                <ScanText className="h-4 w-4 mr-2" />{ocrMut.isPending ? "Running OCR…" : "Run OCR"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRetOpen(true)}><Clock className="h-4 w-4 mr-2" />Retention</Button>
            </div>

            {ocr?.row && (
              <div className="border rounded-md p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold flex items-center gap-2"><Sparkles className="h-4 w-4" />AI extract</h3>
                  <Badge variant="outline" className="capitalize">{ocr.row.status}</Badge>
                </div>
                {ocr.row.ai_summary && <p className="text-sm">{ocr.row.ai_summary}</p>}
                {Array.isArray(ocr.row.ai_tags) && ocr.row.ai_tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">{ocr.row.ai_tags.map((t: string) => <Badge key={t} variant="secondary">{t}</Badge>)}</div>
                )}
                {ocr.row.ocr_text && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted-foreground">Full extracted text</summary>
                    <pre className="whitespace-pre-wrap mt-1 max-h-60 overflow-auto">{ocr.row.ocr_text}</pre>
                  </details>
                )}
                {ocr.row.error_message && <p className="text-xs text-destructive">{ocr.row.error_message}</p>}
              </div>
            )}

            <div>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><PenTool className="h-4 w-4" />Signatures ({signatures.length})</h3>
              {signatures.length === 0 ? (
                <p className="text-xs text-muted-foreground">No signatures yet.</p>
              ) : (
                <div className="space-y-2">
                  {(signatures as any[]).map((s) => (
                    <div key={s.id} className="border rounded-md p-2 flex items-center gap-3">
                      <img src={s.signature_data} alt={s.signer_name} className="h-10 w-24 object-contain bg-white border rounded" />
                      <div className="flex-1 text-sm">
                        <div className="font-medium">{s.signer_name}{s.signer_role && <span className="text-muted-foreground"> — {s.signer_role}</span>}</div>
                        <div className="text-xs text-muted-foreground">{format(new Date(s.signed_at), "dd MMM yyyy HH:mm")} · {s.signature_type}</div>
                      </div>
                      <Badge variant="outline" className="capitalize">{s.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><HistoryIcon className="h-4 w-4" />Version history</h3>
              {versions.length === 0 ? (
                <p className="text-xs text-muted-foreground">Only the current version exists.</p>
              ) : (
                <div className="space-y-2">
                  {(versions as any[]).map((v) => (
                    <div key={v.id} className="border rounded-md p-2 text-sm flex justify-between items-start">
                      <div>
                        <div className="font-medium">v{v.version}</div>
                        <div className="text-xs text-muted-foreground">{v.notes ?? "No notes"}</div>
                      </div>
                      <div className="text-xs text-muted-foreground">{format(new Date(v.created_at), "dd MMM yyyy")}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DrawerBody>
        </DrawerContent>
      </Drawer>

      {open && (
        <>
          <SignaturePadDialog open={sigOpen} onOpenChange={setSigOpen} documentId={open.id} version={open.version ?? 1} />
          <RetentionDialog open={retOpen} onOpenChange={setRetOpen} documentId={open.id} />
        </>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: any }) {
  return <div><div className="text-xs text-muted-foreground">{label}</div><div className="font-medium">{value}</div></div>;
}
function Kpi({ label, value, icon: Icon }: any) {
  return (
    <Card><CardContent className="p-3 flex items-center justify-between">
      <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-bold mt-0.5">{value}</div></div>
      <Icon className="h-5 w-5 text-muted-foreground" />
    </CardContent></Card>
  );
}
