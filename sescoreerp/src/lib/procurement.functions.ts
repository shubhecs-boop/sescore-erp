import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyRole } from "@/lib/rbac-server";

const LineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().optional(),
  qty: z.number().positive(),
  uom: z.string().optional().nullable(),
  target_rate: z.number().nullable().optional(),
});

export const createIndent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { project_id?: string | null; notes?: string; lines: z.infer<typeof LineSchema>[] }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","purchase_manager","store_keeper","site_engineer","project_manager"]);
    const indent_no = `IND-${Date.now().toString().slice(-8)}`;
    const { data: ind, error } = await supabase
      .from("purchase_indents")
      .insert({ indent_no, project_id: data.project_id ?? null, notes: data.notes ?? null, raised_by: userId, status: "draft" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (data.lines?.length) {
      const rows = data.lines.map((l) => ({ ...l, indent_id: ind.id }));
      const { error: e2 } = await supabase.from("purchase_indent_lines").insert(rows);
      if (e2) throw new Error(e2.message);
    }
    return ind;
  });

export const floatRFQFromIndent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { indent_id: string; due_at?: string | null; notes?: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","purchase_manager"]);
    const { data: ind, error: e0 } = await supabase.from("purchase_indents").select("*").eq("id", data.indent_id).single();
    if (e0) throw new Error(e0.message);
    const { data: lines, error: e1 } = await supabase.from("purchase_indent_lines").select("*").eq("indent_id", data.indent_id);
    if (e1) throw new Error(e1.message);
    const rfq_no = `RFQ-${Date.now().toString().slice(-8)}`;
    const { data: rfq, error: e2 } = await supabase
      .from("rfqs")
      .insert({ rfq_no, project_id: ind.project_id, indent_id: ind.id, due_at: data.due_at ?? null, notes: data.notes ?? null, created_by: userId, status: "open" })
      .select()
      .single();
    if (e2) throw new Error(e2.message);
    if (lines?.length) {
      const rfqLines = lines.map((l) => ({ rfq_id: rfq.id, item_id: l.item_id, description: l.description, qty: l.qty, uom: l.uom }));
      await supabase.from("rfq_lines").insert(rfqLines);
    }
    await supabase.from("purchase_indents").update({ status: "rfq_floated" }).eq("id", ind.id);
    return rfq;
  });

export const recordRFQResponse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    rfq_id: string;
    vendor_id: string;
    rate: number;
    delivery_days?: number | null;
    payment_terms?: string | null;
    notes?: string | null;
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("rfq_responses").upsert(
      { rfq_id: data.rfq_id, vendor_id: data.vendor_id, rate: data.rate, delivery_days: data.delivery_days, payment_terms: data.payment_terms, notes: data.notes },
      { onConflict: "rfq_id,vendor_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const convertRFQToPO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { rfq_id: string; vendor_id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","purchase_manager","accounts"]);
    const [{ data: rfq, error: er }, { data: rlines, error: el }, { data: resp, error: ep }] = await Promise.all([
      supabase.from("rfqs").select("*").eq("id", data.rfq_id).single(),
      supabase.from("rfq_lines").select("*").eq("rfq_id", data.rfq_id),
      supabase.from("rfq_responses").select("*").eq("rfq_id", data.rfq_id).eq("vendor_id", data.vendor_id).single(),
    ]);
    if (er) throw new Error(er.message);
    if (el) throw new Error(el.message);
    if (ep) throw new Error(ep.message);
    const po_no = `PO-${Date.now().toString().slice(-8)}`;
    const { data: po, error: e2 } = await supabase
      .from("purchase_orders")
      .insert({
        po_no, vendor_id: data.vendor_id, project_id: rfq.project_id,
        rfq_id: rfq.id, indent_id: rfq.indent_id, status: "draft",
        po_date: new Date().toISOString().slice(0, 10),
      })
      .select()
      .single();
    if (e2) throw new Error(e2.message);
    // Look up per-item GST rate from item_master so each PO line uses the correct slab (0/5/12/18/28).
    const itemIds = Array.from(new Set((rlines ?? []).map((l) => l.item_id).filter(Boolean) as string[]));
    const gstByItem = new Map<string, number>();
    if (itemIds.length) {
      const { data: imRows } = await supabase.from("item_master").select("id,gst_rate").in("id", itemIds);
      for (const r of imRows ?? []) gstByItem.set(r.id as string, Number(r.gst_rate ?? 18));
    }
    const polines = (rlines ?? []).map((l) => {
      const gst_rate = l.item_id ? (gstByItem.get(l.item_id) ?? 18) : 18;
      return {
        po_id: po.id, item_id: l.item_id, description: l.description, qty: l.qty, uom: l.uom,
        rate: resp.rate ?? 0, gst_rate, rfq_response_id: resp.id,
      };
    });
    if (polines.length) await supabase.from("purchase_order_lines").insert(polines);
    const total = polines.reduce((s, l) => s + Number(l.qty) * Number(l.rate ?? 0), 0);
    const gst = polines.reduce((s, l) => s + Number(l.qty) * Number(l.rate ?? 0) * Number(l.gst_rate ?? 0) / 100, 0);
    await supabase.from("purchase_orders").update({ total_amount: total, gst_amount: gst, grand_total: total + gst }).eq("id", po.id);
    await supabase.from("rfqs").update({ status: "awarded" }).eq("id", rfq.id);
    return po;
  });

async function logApproval(supabase: any, userId: string, params: {
  entity_type: "po" | "grn"; entity_id: string; step_no: number; step_name: string;
  action: "signed" | "approved" | "rejected" | "pending";
  signature_status?: "pending" | "signed" | "rejected";
  comment?: string | null;
}) {
  const { data: prof } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId).limit(1).maybeSingle();
  await supabase.from("procurement_approvals").insert({
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    step_no: params.step_no,
    step_name: params.step_name,
    action: params.action,
    signature_status: params.signature_status ?? (params.action === "rejected" ? "rejected" : params.action === "pending" ? "pending" : "signed"),
    actor_id: userId,
    actor_name: prof?.full_name ?? null,
    actor_role: roles?.role ?? null,
    comment: params.comment ?? null,
    signed_at: params.action === "pending" ? null : new Date().toISOString(),
  });
}

export const approvePO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { po_id: string; comment?: string | null }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","accounts"]);
    const { error } = await supabase.from("purchase_orders").update({ status: "approved" }).eq("id", data.po_id);
    if (error) throw new Error(error.message);
    await logApproval(supabase, userId, { entity_type: "po", entity_id: data.po_id, step_no: 2, step_name: "Approved", action: "approved", comment: data.comment ?? null });
    return { ok: true };
  });

export const signPOStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { po_id: string; step_no: number; step_name: string; action: "signed" | "rejected"; comment?: string | null }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","accounts","purchase_manager"]);
    await logApproval(supabase, userId, { entity_type: "po", entity_id: data.po_id, step_no: data.step_no, step_name: data.step_name, action: data.action, comment: data.comment ?? null });
    if (data.action === "rejected") {
      await supabase.from("purchase_orders").update({ status: "draft" }).eq("id", data.po_id);
    }
    return { ok: true };
  });

export const signGRNStep = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { grn_id: string; step_no: number; step_name: string; action: "signed" | "rejected"; comment?: string | null }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","store_keeper","purchase_manager"]);
    await logApproval(supabase, userId, { entity_type: "grn", entity_id: data.grn_id, step_no: data.step_no, step_name: data.step_name, action: data.action, comment: data.comment ?? null });
    if (data.step_name === "Accepted" && data.action === "signed") {
      await supabase.from("grns").update({ status: "accepted" }).eq("id", data.grn_id);
    } else if (data.action === "rejected") {
      await supabase.from("grns").update({ status: "rejected" }).eq("id", data.grn_id);
    }
    return { ok: true };
  });

export const createGRN = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    po_id: string;
    notes?: string | null;
    lines: { po_line_id: string; item_id?: string | null; qty_received: number; qty_accepted: number; rate?: number | null; remarks?: string | null }[];
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, ["super_admin","admin","store_keeper","purchase_manager"]);
    const grn_no = `GRN-${Date.now().toString().slice(-8)}`;
    const { data: grn, error } = await supabase
      .from("grns")
      .insert({ grn_no, po_id: data.po_id, notes: data.notes ?? null, received_by: userId, received_at: new Date().toISOString(), status: "received" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (data.lines.length) {
      const rows = data.lines.map((l) => ({ ...l, grn_id: grn.id }));
      const { error: e2 } = await supabase.from("grn_lines").insert(rows);
      if (e2) throw new Error(e2.message);
    }
    // mark PO partial/received based on coverage
    const { data: pol } = await supabase.from("purchase_order_lines").select("qty,received_qty").eq("po_id", data.po_id);
    if (pol && pol.length) {
      const allDone = pol.every((p) => Number(p.received_qty) >= Number(p.qty));
      const anyDone = pol.some((p) => Number(p.received_qty) > 0);
      const status = allDone ? "received" : anyDone ? "partial" : "approved";
      await supabase.from("purchase_orders").update({ status }).eq("id", data.po_id);
    }
    await logApproval(supabase, userId, { entity_type: "grn", entity_id: grn.id, step_no: 1, step_name: "Received", action: "signed", comment: data.notes ?? null });
    return grn;
  });

export const getThreeWayMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { po_id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const [{ data: po }, { data: pol }, { data: grns }, { data: invs }] = await Promise.all([
      supabase.from("purchase_orders").select("grand_total,total_amount").eq("id", data.po_id).single(),
      supabase.from("purchase_order_lines").select("qty,received_qty,rate").eq("po_id", data.po_id),
      supabase.from("grns").select("id").eq("po_id", data.po_id),
      supabase.from("vendor_invoices").select("total_amount,basic_amount").eq("po_id", data.po_id),
    ]);
    const poTotal = Number(po?.grand_total ?? po?.total_amount ?? 0);
    const grnQty = (pol ?? []).reduce((s, l) => s + Number(l.received_qty), 0);
    const orderedQty = (pol ?? []).reduce((s, l) => s + Number(l.qty), 0);
    const invTotal = (invs ?? []).reduce((s, i) => s + Number(i.total_amount), 0);
    const qtyPct = orderedQty ? Math.round((grnQty / orderedQty) * 100) : 0;
    const valPct = poTotal ? Math.round((invTotal / poTotal) * 100) : 0;
    const matched = qtyPct >= 100 && Math.abs(valPct - 100) < 5;
    return { poTotal, grnCount: grns?.length ?? 0, invTotal, qtyPct, valPct, matched };
  });
