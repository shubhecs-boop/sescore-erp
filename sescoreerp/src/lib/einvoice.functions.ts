import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Generate an e-invoice IRN (Invoice Reference Number).
 *
 * NOTE: This is a stub implementation that mints a deterministic 64-char hex IRN
 * locally and stores it on the invoice row. To wire a real GST IRP integration,
 * replace the body of `mintIrn` with a call to the IRP gateway (e.g. Cleartax /
 * Masters India / NIC sandbox) using credentials kept as runtime secrets.
 *
 * Inputs to the real call typically include the invoice JSON in the IRP-mandated
 * schema; the gateway returns { Irn, AckNo, AckDt, SignedQRCode }.
 */
async function mintIrn(invoiceNo: string, totalCents: number) {
  // Deterministic 64-char hex (sha-256 of invoice_no + total + day)
  const enc = new TextEncoder();
  const seed = `${invoiceNo}|${totalCents}|${new Date().toISOString().slice(0, 10)}`;
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(seed));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const ackNo = "ACK" + Date.now().toString().slice(-12);
  return {
    irn: hex,
    ack_no: ackNo,
    ack_date: new Date().toISOString(),
    signed_qr: `IRN:${hex.slice(0, 16)}|${ackNo}`,
  };
}

export const generateInvoiceIrn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { invoice_id: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: inv, error } = await supabase
      .from("gst_invoices")
      .select("id, invoice_no, total, e_invoice_irn, status")
      .eq("id", data.invoice_id)
      .maybeSingle();
    if (error || !inv) throw new Error(error?.message || "Invoice not found");
    if (inv.e_invoice_irn) throw new Error("IRN already generated for this invoice");
    if (inv.status === "draft") throw new Error("Send/post the invoice before generating IRN");

    const minted = await mintIrn(inv.invoice_no, Math.round(Number(inv.total) * 100));
    const { error: uErr } = await supabase
      .from("gst_invoices")
      .update({
        e_invoice_irn: minted.irn,
        irn_ack_no: minted.ack_no,
        irn_ack_date: minted.ack_date,
        irn_signed_qr: minted.signed_qr,
      })
      .eq("id", inv.id);
    if (uErr) throw new Error(uErr.message);
    return { ok: true, ...minted };
  });
