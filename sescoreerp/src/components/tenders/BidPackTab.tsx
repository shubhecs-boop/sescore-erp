import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { aiGenerateCoverLetter, aiGenerateCompliance } from "@/lib/tenders.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Sparkles, Loader2, FileDown, Trash2, Plus, FileArchive } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import JSZip from "jszip";

type ComplianceItem = { clause: string; requirement: string; compliance: string; remarks: string };
type EligItem = { id: string; criterion: string; category: string | null; required: boolean | null; status: string | null };
type DocItem = { id: string; title: string; doc_type: string | null; file_url: string | null; file_path?: string | null };

export function BidPackTab({ tenderId, tender }: { tenderId: string; tender: any }) {
  const [coverLetter, setCoverLetter] = useState("");
  const [compliance, setCompliance] = useState<ComplianceItem[]>([]);
  const [elig, setElig] = useState<EligItem[]>([]);
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());
  const [busyCl, setBusyCl] = useState(false);
  const [busyCo, setBusyCo] = useState(false);
  const [busyBuild, setBusyBuild] = useState(false);
  const [packs, setPacks] = useState<any[]>([]);
  const [busyZip, setBusyZip] = useState(false);

  const genCL = useServerFn(aiGenerateCoverLetter);
  const genCO = useServerFn(aiGenerateCompliance);

  async function load() {
    const [{ data: e }, { data: d }, { data: p }] = await Promise.all([
      supabase.from("tender_eligibility_items").select("id,criterion,category,required,status").eq("tender_id", tenderId).order("created_at"),
      supabase.from("tender_documents").select("id,title,doc_type,file_url,file_path").eq("tender_id", tenderId).order("created_at"),
      supabase.from("tender_documents").select("id,title,file_url,created_at").eq("tender_id", tenderId).eq("doc_type", "bid_pack").order("created_at", { ascending: false }),
    ]);
    setElig((e ?? []) as EligItem[]);
    setDocs(((d ?? []) as DocItem[]).filter((x) => x.doc_type !== "bid_pack"));
    setSelectedDocIds(new Set(((d ?? []) as DocItem[]).filter((x) => x.doc_type !== "bid_pack").map((x) => x.id)));
    setPacks(p ?? []);
  }
  useEffect(() => { load(); }, [tenderId]);

  async function generateCoverLetter() {
    setBusyCl(true);
    try {
      const r = await genCL({ data: { tender_id: tenderId } });
      setCoverLetter(r.text || "");
      toast.success("Cover letter drafted");
    } catch (e: any) { toast.error(e.message); }
    finally { setBusyCl(false); }
  }

  async function generateCompliance() {
    setBusyCo(true);
    try {
      const r = await genCO({ data: { tender_id: tenderId } });
      setCompliance(r.items || []);
      toast.success(`Compliance drafted (${r.items?.length ?? 0} items)`);
    } catch (e: any) { toast.error(e.message); }
    finally { setBusyCo(false); }
  }

  function addRow() {
    setCompliance((c) => [...c, { clause: "", requirement: "", compliance: "Complied", remarks: "" }]);
  }
  function updateRow(i: number, k: keyof ComplianceItem, v: string) {
    setCompliance((c) => c.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
  }
  function removeRow(i: number) {
    setCompliance((c) => c.filter((_, idx) => idx !== i));
  }
  function toggleDoc(id: string) {
    setSelectedDocIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }


  function buildPdf(): jsPDF {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 48;
    const maxW = pageW - margin * 2;
    let y = margin;

    const ensure = (need: number) => { if (y + need > pageH - margin) { doc.addPage(); y = margin; } };
    const text = (t: string, size = 10, style: "normal" | "bold" = "normal", lh = 14) => {
      doc.setFont("helvetica", style); doc.setFontSize(size);
      const lines = doc.splitTextToSize(t || "", maxW);
      for (const line of lines) { ensure(lh); doc.text(line, margin, y); y += lh; }
    };
    const h1 = (t: string) => { ensure(28); doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.text(t, margin, y); y += 22; };
    const h2 = (t: string) => { ensure(22); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(t, margin, y); y += 18; };
    const hr = () => { ensure(10); doc.setDrawColor(180); doc.line(margin, y, pageW - margin, y); y += 10; };

    // ---- Title page ----
    h1("Bid Submission Pack");
    text(`SES Projects Pvt Ltd`, 11, "bold");
    text(`Tender: ${tender?.title ?? "-"}`);
    if (tender?.tender_no_external) text(`Tender No: ${tender.tender_no_external}`);
    if (tender?.portal) text(`Portal: ${tender.portal}`);
    if (tender?.submission_deadline) text(`Submission deadline: ${new Date(tender.submission_deadline).toLocaleString()}`);
    text(`Generated: ${new Date().toLocaleString()}`);
    hr();

    // ---- Cover letter ----
    if (coverLetter.trim()) {
      doc.addPage(); y = margin;
      h1("1. Cover Letter");
      text(coverLetter);
    }

    // ---- Eligibility checklist ----
    if (elig.length) {
      doc.addPage(); y = margin;
      h1("2. Eligibility Checklist");
      elig.forEach((e, i) => {
        h2(`${i + 1}. ${e.criterion}`);
        text(`Category: ${e.category ?? "-"}    Required: ${e.required ? "Yes" : "No"}    Status: ${e.status ?? "pending"}`, 9);
      });
    }

    // ---- Compliance statement ----
    if (compliance.length) {
      doc.addPage(); y = margin;
      h1("3. Statement of Compliance");
      compliance.forEach((c, i) => {
        h2(`${i + 1}. ${c.clause || "(clause)"}`);
        text(`Requirement: ${c.requirement}`, 10);
        text(`Compliance: ${c.compliance}`, 10, "bold");
        if (c.remarks) text(`Remarks: ${c.remarks}`, 10);
        y += 4;
      });
    }

    // ---- Document index ----
    const selected = docs.filter((d) => selectedDocIds.has(d.id));
    if (selected.length) {
      doc.addPage(); y = margin;
      h1("4. Supporting Documents Index");
      selected.forEach((d, i) => {
        h2(`${i + 1}. ${d.title}`);
        if (d.doc_type) text(`Type: ${d.doc_type}`, 9);
        if (d.file_url) text(`Link: ${d.file_url}`, 9);
        y += 4;
      });
    }

    // Footer page numbers
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(120);
      doc.text(`Page ${p} of ${total}  •  SES Projects Pvt Ltd  •  Bid Pack`, margin, pageH - 20);
      doc.setTextColor(0);
    }
    return doc;
  }

  async function buildAndUpload() {
    if (!coverLetter.trim() && !compliance.length) {
      toast.error("Add cover letter or compliance items first");
      return;
    }
    setBusyBuild(true);
    try {
      const pdf = buildPdf();
      const blob = pdf.output("blob");
      const ts = new Date().toISOString().replace(/[:.]/g, "-");
      const safe = (tender?.tender_no_external || tender?.title || "tender").toString().replace(/[^a-z0-9]+/gi, "_").slice(0, 60);
      const path = `tenders/${tenderId}/bid-pack-${safe}-${ts}.pdf`;
      const up = await supabase.storage.from("documents").upload(path, blob, { contentType: "application/pdf", upsert: false });
      if (up.error) throw up.error;
      const { data: signed } = await supabase.storage.from("documents").createSignedUrl(path, 60 * 60 * 24 * 30);
      const url = signed?.signedUrl ?? null;
      const ins = await supabase.from("tender_documents").insert({
        tender_id: tenderId,
        title: `Bid Pack — ${new Date().toLocaleString()}`,
        doc_type: "bid_pack",
        file_url: url,
        file_path: path,
        size_bytes: blob.size,
      });
      if (ins.error) throw ins.error;
      toast.success("Bid pack generated & uploaded");
      // also trigger local download
      pdf.save(`bid-pack-${safe}.pdf`);
      load();
    } catch (e: any) {
      toast.error(e.message ?? "Build failed");
    } finally { setBusyBuild(false); }
  }

  function previewDownload() {
    const pdf = buildPdf();
    const safe = (tender?.tender_no_external || tender?.title || "tender").toString().replace(/[^a-z0-9]+/gi, "_").slice(0, 60);
    pdf.save(`bid-pack-${safe}-preview.pdf`);
  }

  async function buildZip() {
    if (!coverLetter.trim() && !compliance.length && selectedDocIds.size === 0) {
      toast.error("Add cover letter, compliance, or select documents first");
      return;
    }
    setBusyZip(true);
    try {
      const zip = new JSZip();
      const safe = (tender?.tender_no_external || tender?.title || "tender").toString().replace(/[^a-z0-9]+/gi, "_").slice(0, 60);

      // 1) Generated bid pack PDF
      const pdfBlob = buildPdf().output("blob");
      zip.file(`00_Bid_Pack_${safe}.pdf`, pdfBlob);

      // 2) Cover letter & compliance as plain text fallbacks
      if (coverLetter.trim()) zip.file("cover-letter.txt", coverLetter);
      if (compliance.length) {
        const csv = ["Clause,Requirement,Compliance,Remarks", ...compliance.map((c) =>
          [c.clause, c.requirement, c.compliance, c.remarks].map((v) => `"${(v ?? "").replace(/"/g, '""')}"`).join(",")
        )].join("\n");
        zip.file("compliance.csv", csv);
      }

      // 3) Selected supporting documents — download from storage
      const selected = docs.filter((d) => selectedDocIds.has(d.id));
      const folder = zip.folder("supporting-documents")!;
      const manifest: any[] = [];
      let okCount = 0, skipCount = 0;
      for (let i = 0; i < selected.length; i++) {
        const d = selected[i];
        try {
          let url = d.file_url || "";
          if (d.file_path) {
            const { data: signed } = await supabase.storage.from("documents").createSignedUrl(d.file_path, 60 * 10);
            if (signed?.signedUrl) url = signed.signedUrl;
          }
          if (!url) { skipCount++; manifest.push({ title: d.title, status: "skipped: no url" }); continue; }
          const res = await fetch(url);
          if (!res.ok) { skipCount++; manifest.push({ title: d.title, status: `skipped: HTTP ${res.status}` }); continue; }
          const blob = await res.blob();
          const ext = (d.file_path?.split(".").pop() || url.split("?")[0].split(".").pop() || "bin").slice(0, 8);
          const name = `${String(i + 1).padStart(2, "0")}_${d.title.replace(/[^a-z0-9]+/gi, "_").slice(0, 60)}.${ext}`;
          folder.file(name, blob);
          manifest.push({ title: d.title, file: name, type: d.doc_type, bytes: blob.size });
          okCount++;
        } catch (err: any) {
          skipCount++;
          manifest.push({ title: d.title, status: `error: ${err.message ?? "fetch failed"}` });
        }
      }
      zip.file("manifest.json", JSON.stringify({
        tender: { id: tenderId, title: tender?.title, tender_no: tender?.tender_no_external, portal: tender?.portal },
        generated_at: new Date().toISOString(),
        documents: manifest,
      }, null, 2));

      const blob = await zip.generateAsync({ type: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `bid-pack-${safe}.zip`;
      a.click();
      URL.revokeObjectURL(a.href);

      toast.success(`ZIP ready • ${okCount} doc${okCount === 1 ? "" : "s"} bundled${skipCount ? `, ${skipCount} skipped` : ""}`);
    } catch (e: any) {
      toast.error(e.message ?? "ZIP build failed");
    } finally { setBusyZip(false); }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-medium flex items-center gap-2"><FileDown className="h-4 w-4 text-primary" />Bid Document Pack</h3>
            <p className="text-xs text-muted-foreground mt-1">AI-assisted assembly of cover letter, compliance statement, eligibility checklist & document index into one PDF.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={previewDownload} disabled={busyBuild || busyZip}><FileDown className="h-4 w-4 mr-1" />Preview PDF</Button>
            <Button variant="outline" size="sm" onClick={buildZip} disabled={busyZip || busyBuild}>
              {busyZip ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <FileArchive className="h-4 w-4 mr-1" />}Export ZIP
            </Button>
            <Button size="sm" onClick={buildAndUpload} disabled={busyBuild || busyZip}>
              {busyBuild ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <FileDown className="h-4 w-4 mr-1" />}Build &amp; Save
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-medium">1. Cover Letter</h4>
          <Button size="sm" variant="outline" onClick={generateCoverLetter} disabled={busyCl}>
            {busyCl ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}AI draft
          </Button>
        </div>
        <Textarea rows={12} value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} placeholder="Click AI draft, or paste your cover letter here…" />
      </Card>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-medium">2. Statement of Compliance ({compliance.length})</h4>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={addRow}><Plus className="h-4 w-4 mr-1" />Row</Button>
            <Button size="sm" variant="outline" onClick={generateCompliance} disabled={busyCo}>
              {busyCo ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Sparkles className="h-4 w-4 mr-1" />}AI draft
            </Button>
          </div>
        </div>
        {compliance.length === 0 ? (
          <p className="text-sm text-muted-foreground">No compliance items yet.</p>
        ) : (
          <div className="space-y-2">
            {compliance.map((c, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-start border rounded-md p-2">
                <Input className="col-span-3" placeholder="Clause" value={c.clause} onChange={(e) => updateRow(i, "clause", e.target.value)} />
                <Input className="col-span-4" placeholder="Requirement" value={c.requirement} onChange={(e) => updateRow(i, "requirement", e.target.value)} />
                <select className="col-span-2 h-9 rounded-md border bg-background px-2 text-sm" value={c.compliance} onChange={(e) => updateRow(i, "compliance", e.target.value)}>
                  <option>Complied</option>
                  <option>Complied with deviation</option>
                  <option>Noted</option>
                </select>
                <Input className="col-span-2" placeholder="Remarks" value={c.remarks} onChange={(e) => updateRow(i, "remarks", e.target.value)} />
                <Button size="icon" variant="ghost" className="col-span-1" onClick={() => removeRow(i)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h4 className="font-medium">3. Eligibility Checklist</h4>
        <p className="text-xs text-muted-foreground">Pulled live from the Eligibility tab — manage items there.</p>
        {elig.length === 0 ? (
          <p className="text-sm text-muted-foreground">No eligibility items.</p>
        ) : (
          <ul className="text-sm divide-y">
            {elig.map((e) => (
              <li key={e.id} className="py-1.5 flex items-center justify-between gap-2">
                <span>{e.criterion}</span>
                <Badge variant={e.status === "met" ? "default" : "outline"}>{e.status ?? "pending"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h4 className="font-medium">4. Supporting Documents ({selectedDocIds.size}/{docs.length})</h4>
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tender documents uploaded yet.</p>
        ) : (
          <ul className="text-sm divide-y">
            {docs.map((d) => (
              <li key={d.id} className="py-1.5 flex items-center gap-3">
                <Checkbox checked={selectedDocIds.has(d.id)} onCheckedChange={() => toggleDoc(d.id)} />
                <span className="flex-1">{d.title}</span>
                {d.doc_type && <Badge variant="outline">{d.doc_type}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {packs.length > 0 && (
        <Card className="p-4 space-y-2">
          <h4 className="font-medium">Generated packs</h4>
          <ul className="text-sm divide-y">
            {packs.map((p) => (
              <li key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                <div>
                  <div>{p.title}</div>
                  <div className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleString()}</div>
                </div>
                {p.file_url && <a className="text-primary text-sm hover:underline" href={p.file_url} target="_blank" rel="noreferrer">Download</a>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
