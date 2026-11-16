import { useEffect, useState } from "react";
import QRCode from "qrcode";
import JsBarcode from "jsbarcode";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer, QrCode, Download } from "lucide-react";

export type LabelAsset = { id: string; code: string; name: string; make?: string | null; model?: string | null; reg_no?: string | null; category?: string | null };

/** What the QR encodes: the asset page URL (scans open the asset in the ERP) — code is also printed in clear text. */
export function assetUrl(id: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://sescoreerp.vercel.app";
  return `${origin}/equipment/${id}`;
}

async function qrDataUrl(text: string) {
  return QRCode.toDataURL(text, { errorCorrectionLevel: "M", margin: 1, width: 240, color: { dark: "#2B2B2D", light: "#FFFFFF" } });
}
function barcodeSvg(code: string) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, code, { format: "CODE128", displayValue: false, height: 42, width: 1.6, margin: 0 });
  } catch { return ""; }
  return svg.outerHTML;
}

/** Builds a printable HTML page with one label per asset (70 × 40 mm, 3 per row on A4). */
export async function printAssetLabels(assets: LabelAsset[]) {
  if (!assets.length) return;
  const labels = await Promise.all(assets.map(async (a) => {
    const qr = await qrDataUrl(assetUrl(a.id));
    const bc = barcodeSvg(a.code);
    return `
      <div class="label">
        <div class="left">
          <img class="qr" src="${qr}" alt="QR ${a.code}" />
        </div>
        <div class="right">
          <div class="brand">SES PROJECTS · ASSET</div>
          <div class="code">${esc(a.code)}</div>
          <div class="name">${esc(a.name)}</div>
          <div class="meta">${esc([a.category, a.make, a.model].filter(Boolean).join(" · "))}</div>
          ${a.reg_no ? `<div class="meta">Reg: ${esc(a.reg_no)}</div>` : ""}
          <div class="bc">${bc}</div>
        </div>
      </div>`;
  }));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Asset labels</title>
  <style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #2B2B2D; }
    .sheet { display: grid; grid-template-columns: repeat(auto-fill, 70mm); gap: 4mm; }
    .label { width: 70mm; height: 40mm; border: 0.3mm solid #999; border-radius: 1.5mm; padding: 2.5mm; display: flex; gap: 2.5mm; page-break-inside: avoid; break-inside: avoid; background: #fff; }
    .left { width: 32mm; display: flex; align-items: center; justify-content: center; }
    .qr { width: 32mm; height: 32mm; }
    .right { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .brand { font-size: 6.5pt; letter-spacing: 0.6pt; color: #E1252B; font-weight: 700; }
    .code { font-size: 13pt; font-weight: 800; font-family: Consolas, Menlo, monospace; margin-top: 0.5mm; }
    .name { font-size: 8.5pt; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta { font-size: 6.5pt; color: #555; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-transform: capitalize; }
    .bc { margin-top: auto; }
    .bc svg { width: 100%; height: 9mm; }
    @media screen { body { padding: 10mm; background: #eee; } }
  </style></head><body><div class="sheet">${labels.join("")}</div>
  <script>window.addEventListener('load',function(){setTimeout(function(){window.print();},250);});</script>
  </body></html>`;
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) { alert("Pop-up blocked — allow pop-ups to print labels."); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

function esc(s: string) { return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)); }

/** Preview dialog for one asset: QR + barcode with Print and Download. */
export function AssetLabelDialog({ asset, open, onClose }: { asset: LabelAsset | null; open: boolean; onClose: () => void }) {
  const [qr, setQr] = useState<string>("");
  const [bc, setBc] = useState<string>("");
  useEffect(() => {
    if (!open || !asset) return;
    qrDataUrl(assetUrl(asset.id)).then(setQr);
    setBc(barcodeSvg(asset.code));
  }, [open, asset]);
  if (!asset) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><QrCode className="h-4 w-4 text-primary" /> Asset label — {asset.code}</DialogTitle></DialogHeader>
        <div className="rounded-lg border p-4 bg-white text-[#2B2B2D]">
          <div className="flex gap-4">
            {qr ? <img src={qr} alt="QR" className="h-32 w-32 shrink-0" /> : <div className="h-32 w-32 bg-muted rounded" />}
            <div className="min-w-0 flex-1 flex flex-col">
              <div className="text-[10px] tracking-wider font-bold text-primary">SES PROJECTS · ASSET</div>
              <div className="text-xl font-extrabold font-mono">{asset.code}</div>
              <div className="text-sm font-semibold truncate">{asset.name}</div>
              <div className="text-xs text-muted-foreground capitalize truncate">{[asset.category, asset.make, asset.model].filter(Boolean).join(" · ")}</div>
              {asset.reg_no && <div className="text-xs text-muted-foreground">Reg: {asset.reg_no}</div>}
              <div className="mt-auto [&>svg]:w-full [&>svg]:h-9" dangerouslySetInnerHTML={{ __html: bc }} />
            </div>
          </div>
          <div className="mt-2 text-[10px] text-muted-foreground break-all">QR → {assetUrl(asset.id)}</div>
        </div>
        <DialogFooter className="gap-2">
          {qr && <a href={qr} download={`${asset.code}-qr.png`}><Button variant="outline" size="sm"><Download className="h-3.5 w-3.5 mr-1" /> QR PNG</Button></a>}
          <Button size="sm" onClick={() => printAssetLabels([asset])}><Printer className="h-3.5 w-3.5 mr-1" /> Print label</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
