import { differenceInDays } from "date-fns";

export type OverdueTier = "due_soon" | "overdue" | "critical";

export interface OverdueAlert {
  tier: OverdueTier;
  invoice_id: string;
  invoice_no: string;
  invoice_date: string;
  due_date: string | null;
  vendor_id: string;
  vendor_name: string;
  days_past_due: number; // negative when not yet due
  outstanding: number;
}

interface InvoiceLike {
  id: string;
  invoice_no: string;
  invoice_date: string;
  due_date: string | null;
  status: string | null;
  total_amount: number | string | null;
  vendor_id: string;
  po_id: string | null;
}
interface PaymentLike { po_id: string | null; amount: number | string | null }
interface VendorLike { id: string; name: string }

export function computeOverdueAlerts(
  invoices: InvoiceLike[],
  payments: PaymentLike[],
  vendors: VendorLike[],
  now: Date = new Date(),
): OverdueAlert[] {
  const vendorMap = new Map(vendors.map((v) => [v.id, v]));
  const paidByPo = new Map<string, number>();
  for (const p of payments) {
    if (p.po_id) paidByPo.set(p.po_id, (paidByPo.get(p.po_id) ?? 0) + Number(p.amount || 0));
  }
  const out: OverdueAlert[] = [];
  for (const inv of invoices) {
    if (inv.status === "paid") continue;
    const total = Number(inv.total_amount || 0);
    const paid = inv.po_id ? Math.min(paidByPo.get(inv.po_id) ?? 0, total) : 0;
    const outstanding = Math.max(total - paid, 0);
    if (outstanding <= 0) continue;
    const dueRef = inv.due_date ? new Date(inv.due_date) : new Date(inv.invoice_date);
    const days = differenceInDays(now, dueRef);
    let tier: OverdueTier | null = null;
    if (days >= 30) tier = "critical";
    else if (days >= 1) tier = "overdue";
    else if (days >= -7) tier = "due_soon";
    if (!tier) continue;
    out.push({
      tier,
      invoice_id: inv.id,
      invoice_no: inv.invoice_no,
      invoice_date: inv.invoice_date,
      due_date: inv.due_date,
      vendor_id: inv.vendor_id,
      vendor_name: vendorMap.get(inv.vendor_id)?.name ?? "—",
      days_past_due: days,
      outstanding,
    });
  }
  // Critical first, then overdue, then due_soon — within tier, oldest first
  const order: Record<OverdueTier, number> = { critical: 0, overdue: 1, due_soon: 2 };
  out.sort((a, b) => order[a.tier] - order[b.tier] || b.days_past_due - a.days_past_due);
  return out;
}

export const TIER_META: Record<OverdueTier, { label: string; color: string; badge: string }> = {
  due_soon: { label: "Due soon", color: "text-amber-600", badge: "bg-amber-500 hover:bg-amber-500" },
  overdue:  { label: "Overdue",  color: "text-orange-600", badge: "bg-orange-500 hover:bg-orange-500" },
  critical: { label: "Critical", color: "text-rose-600",   badge: "bg-rose-600 hover:bg-rose-600" },
};

export const inr = (n: number) =>
  `₹${(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
