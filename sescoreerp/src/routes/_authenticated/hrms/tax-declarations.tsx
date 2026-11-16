import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Save, Send, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hrms/tax-declarations")({ component: TaxDeclarationsPage });

interface TD {
  id?: string;
  employee_id: string;
  fy_start: number;
  regime: "old" | "new";
  section_80c: number;
  section_80d: number;
  hra_rent_paid: number;
  home_loan_interest: number;
  other_deductions: number;
  status: "draft" | "submitted" | "verified";
}

const fmt = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN");

function defaultFY() { const n = new Date(); return n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1; }

function TaxDeclarationsPage() {
  const { user } = useAuth();
  const [empId, setEmpId] = useState<string | null>(null);
  const [fyStart, setFyStart] = useState(defaultFY());
  const [td, setTd] = useState<TD | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data: emp } = await supabase.from("employees").select("id").eq("user_id", user.id).maybeSingle();
    if (!emp) { setLoading(false); return; }
    setEmpId(emp.id);
    const { data: existing } = await supabase.from("tax_declarations").select("*").eq("employee_id", emp.id).eq("fy_start", fyStart).maybeSingle();
    setTd(
      existing as TD | null ?? {
        employee_id: emp.id, fy_start: fyStart, regime: "new",
        section_80c: 0, section_80d: 0, hra_rent_paid: 0, home_loan_interest: 0, other_deductions: 0,
        status: "draft",
      }
    );
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user?.id, fyStart]);

  const save = async (status: "draft" | "submitted") => {
    if (!td || !empId) return;
    setBusy(true);
    try {
      const payload = { ...td, status, submitted_at: status === "submitted" ? new Date().toISOString() : null };
      const { error } = td.id
        ? await supabase.from("tax_declarations").update(payload).eq("id", td.id)
        : await supabase.from("tax_declarations").insert(payload);
      if (error) throw error;
      toast.success(status === "submitted" ? "Declaration submitted" : "Saved as draft");
      load();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const totalOldDeductions = useMemo(() => {
    if (!td || td.regime !== "old") return 0;
    const c80c = Math.min(td.section_80c, 150000);
    const c80d = Math.min(td.section_80d, 25000);
    const homeLoan = Math.min(td.home_loan_interest, 200000);
    return c80c + c80d + homeLoan + td.hra_rent_paid + td.other_deductions;
  }, [td]);

  if (loading) return <ListPageShell title="Tax Declarations" subtitle="Loading…"><Card><CardContent className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></CardContent></Card></ListPageShell>;
  if (!empId) return <ListPageShell title="Tax Declarations" subtitle="Not linked"><Card><CardContent className="p-6 text-sm text-muted-foreground">Your account isn't linked to an employee profile yet. Ask HR.</CardContent></Card></ListPageShell>;
  if (!td) return null;

  const locked = td.status !== "draft";

  return (
    <ListPageShell title="Tax Declarations" subtitle="Choose tax regime and declare investments / proofs for the financial year.">
      <Card className="mb-4">
        <CardContent className="p-4 flex items-end gap-3 flex-wrap">
          <div>
            <Label className="text-xs">Financial year</Label>
            <select className="block h-10 w-40 rounded-md border bg-background px-3 text-sm" value={fyStart} onChange={(e) => setFyStart(Number(e.target.value))}>
              {[defaultFY(), defaultFY() - 1, defaultFY() - 2].map((y) => <option key={y} value={y}>FY {y}-{String(y + 1).slice(2)}</option>)}
            </select>
          </div>
          <Badge variant={td.status === "verified" ? "default" : td.status === "submitted" ? "secondary" : "outline"} className="capitalize ml-auto">
            {td.status === "verified" && <CheckCircle2 className="h-3 w-3 mr-1" />}{td.status}
          </Badge>
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardContent className="p-5 space-y-4">
          <div>
            <Label>Tax regime</Label>
            <div className="flex gap-2 mt-1">
              {(["new", "old"] as const).map((r) => (
                <Button key={r} variant={td.regime === r ? "default" : "outline"} size="sm" disabled={locked}
                  onClick={() => setTd({ ...td, regime: r })}>
                  {r === "new" ? "New regime (default, lower rates)" : "Old regime (with deductions)"}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {td.regime === "new"
                ? "Standard deduction ₹50,000 only. Lower slab rates. Best for most without major investments."
                : "Allows 80C, 80D, HRA, home loan interest, etc. Higher slabs but more deductions."}
            </p>
          </div>

          <div className={`grid gap-3 sm:grid-cols-2 ${td.regime === "new" ? "opacity-50 pointer-events-none" : ""}`}>
            <div>
              <Label>Section 80C (max ₹1,50,000)</Label>
              <Input type="number" value={td.section_80c} onChange={(e) => setTd({ ...td, section_80c: Number(e.target.value) })} disabled={locked} />
              <p className="text-xs text-muted-foreground mt-1">PPF, ELSS, life insurance, EPF, home loan principal, etc.</p>
            </div>
            <div>
              <Label>Section 80D — Health insurance (max ₹25,000)</Label>
              <Input type="number" value={td.section_80d} onChange={(e) => setTd({ ...td, section_80d: Number(e.target.value) })} disabled={locked} />
            </div>
            <div>
              <Label>HRA — actual rent paid</Label>
              <Input type="number" value={td.hra_rent_paid} onChange={(e) => setTd({ ...td, hra_rent_paid: Number(e.target.value) })} disabled={locked} />
            </div>
            <div>
              <Label>Home loan interest (max ₹2,00,000)</Label>
              <Input type="number" value={td.home_loan_interest} onChange={(e) => setTd({ ...td, home_loan_interest: Number(e.target.value) })} disabled={locked} />
            </div>
            <div className="sm:col-span-2">
              <Label>Other deductions (80E, 80G etc.)</Label>
              <Input type="number" value={td.other_deductions} onChange={(e) => setTd({ ...td, other_deductions: Number(e.target.value) })} disabled={locked} />
            </div>
          </div>

          {td.regime === "old" && (
            <div className="rounded-md bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">Total claimable deductions (capped)</p>
              <p className="text-lg font-bold">{fmt(totalOldDeductions)}</p>
            </div>
          )}

          <div className="flex gap-2 justify-end">
            {!locked && <>
              <Button variant="outline" onClick={() => save("draft")} disabled={busy}><Save className="h-4 w-4 mr-1" /> Save draft</Button>
              <Button onClick={() => save("submitted")} disabled={busy}><Send className="h-4 w-4 mr-1" /> Submit to HR</Button>
            </>}
            {locked && <p className="text-sm text-muted-foreground self-center">Submitted on {td.id ? "this FY" : ""} — contact HR to amend.</p>}
          </div>
        </CardContent>
      </Card>
    </ListPageShell>
  );
}
