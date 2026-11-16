import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyRole } from "@/lib/rbac-server";

const STOREKEEPER_ROLES = ["super_admin", "admin", "store_keeper", "purchase_manager"] as const;

export const recordStockMovement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: {
    item_id: string;
    from_warehouse?: string | null;
    to_warehouse?: string | null;
    qty: number;
    movement_type: "transfer" | "issue" | "receipt" | "return" | "adjust";
    reference?: string | null;
  }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, [...STOREKEEPER_ROLES]);
    if (!data.item_id) throw new Error("Item required");
    if (!data.qty || data.qty <= 0) throw new Error("Qty must be > 0");
    if (data.movement_type === "transfer" && (!data.from_warehouse || !data.to_warehouse))
      throw new Error("Transfer needs both warehouses");
    if (data.movement_type === "transfer" && data.from_warehouse === data.to_warehouse)
      throw new Error("From and to warehouses must differ");
    if (data.movement_type === "issue" && !data.from_warehouse) throw new Error("Issue needs source warehouse");
    if (data.movement_type === "receipt" && !data.to_warehouse) throw new Error("Receipt needs destination");
    const { error } = await supabase.from("stock_movements").insert({
      item_id: data.item_id,
      from_warehouse: data.from_warehouse ?? null,
      to_warehouse: data.to_warehouse ?? null,
      qty: data.qty,
      movement_type: data.movement_type,
      reference: data.reference ?? null,
      moved_by: userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setGRNWarehouse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { grn_id: string; warehouse_id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, [...STOREKEEPER_ROLES]);
    const { error } = await supabase
      .from("grns")
      .update({ warehouse_id: data.warehouse_id })
      .eq("id", data.grn_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const postGRNToStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { grn_id: string; warehouse_id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await assertAnyRole(supabase, userId, [...STOREKEEPER_ROLES]);

    const { data: grn, error: ge } = await supabase
      .from("grns")
      .select("id,grn_no,posted_to_stock,warehouse_id")
      .eq("id", data.grn_id)
      .single();
    if (ge) throw new Error(ge.message);
    if (grn.posted_to_stock) throw new Error("Already posted to stock");

    // Ensure warehouse is set
    if (grn.warehouse_id !== data.warehouse_id) {
      const { error: ue } = await supabase
        .from("grns")
        .update({ warehouse_id: data.warehouse_id })
        .eq("id", data.grn_id);
      if (ue) throw new Error(ue.message);
    }

    const { data: lines, error: le } = await supabase
      .from("grn_lines")
      .select("item_id,qty_received,qty_accepted")
      .eq("grn_id", data.grn_id);
    if (le) throw new Error(le.message);

    let posted = 0;
    for (const l of lines ?? []) {
      const qty = Number(l.qty_accepted ?? l.qty_received ?? 0);
      if (!l.item_id || qty <= 0) continue;
      const { error: me } = await supabase.from("stock_movements").insert({
        item_id: l.item_id,
        to_warehouse: data.warehouse_id,
        qty,
        movement_type: "receipt",
        reference: `GRN ${grn.grn_no}`,
        moved_by: userId,
      });
      if (me) throw new Error(me.message);
      posted++;
    }

    await supabase.from("grns").update({ posted_to_stock: true }).eq("id", data.grn_id);
    return { posted };
  });
