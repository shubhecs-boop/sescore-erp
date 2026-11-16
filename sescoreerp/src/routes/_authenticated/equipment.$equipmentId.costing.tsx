import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { format } from "date-fns";

export const Route = createFileRoute("/_authenticated/equipment/$equipmentId/costing")({
  component: CostingPage,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n || 0);

function CostingPage() {
  const { equipmentId } = Route.useParams();
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);

  const eq = useQuery({
    queryKey: ["eq", equipmentId],
    queryFn: async () => (await supabase.from("equipment").select("*").eq("id", equipmentId).maybeSingle()).data,
  });

  const rates = useQuery({
    queryKey: ["eq-rates", equipmentId],
    queryFn: async () =>
      (
        await supabase
          .from("equipment_cost_rates" as never)
          .select("*")
          .eq("equipment_id", equipmentId)
          .order("effective_from", { ascending: false })
      ).data ?? [],
  });

  const actuals = useQuery({
    queryKey: ["eq-actuals", equipmentId, from, to],
    queryFn: async () => {
      const [{ data: fuel }, { data: maint }, { data: shifts }] = await Promise.all([
        supabase
          .from("equipment_fuel_logs")
          .select("amount, litres, log_date")
          .eq("equipment_id", equipmentId)
          .gte("log_date", from)
          .lte("log_date", to),
        supabase
          .from("equipment_maintenance")
          .select("cost, performed_date")
          .eq("equipment_id", equipmentId)
          .gte("performed_date", from)
          .lte("performed_date", to),
        supabase
          .from("equipment_shift_logs")
          .select("hours_worked, hours_idle, log_date")
          .eq("equipment_id", equipmentId)
          .gte("log_date", from)
          .lte("log_date", to),
      ]);
      const fuelCost = (fuel ?? []).reduce((s, f: any) => s + Number(f.amount || 0), 0);
      const maintCost = (maint ?? []).reduce((s, m: any) => s + Number(m.cost || 0), 0);
      const hoursWorked = (shifts ?? []).reduce((s, x: any) => s + Number(x.hours_worked || 0), 0);
      const hoursIdle = (shifts ?? []).reduce((s, x: any) => s + Number(x.hours_idle || 0), 0);
      return { fuelCost, maintCost, hoursWorked, hoursIdle };
    },
  });

  const [newRate, setNewRate] = useState({
    effective_from: today,
    fuel_per_hour: "",
    maintenance_per_hour: "",
    operator_per_hour: "",
    depreciation_per_hour: "",
    overhead_per_hour: "",
  });

  const save = useMutation({
    mutationFn: async () => {
      const payload: any = {
        equipment_id: equipmentId,
        effective_from: newRate.effective_from,
        fuel_per_hour: Number(newRate.fuel_per_hour || 0),
        maintenance_per_hour: Number(newRate.maintenance_per_hour || 0),
        operator_per_hour: Number(newRate.operator_per_hour || 0),
        depreciation_per_hour: Number(newRate.depreciation_per_hour || 0),
        overhead_per_hour: Number(newRate.overhead_per_hour || 0),
      };
      const { error } = await supabase.from("equipment_cost_rates" as never).insert(payload as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cost rate saved");
      qc.invalidateQueries({ queryKey: ["eq-rates", equipmentId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const current: any = (rates.data ?? [])[0];
  const stdHourly = current
    ? Number(current.fuel_per_hour) +
      Number(current.maintenance_per_hour) +
      Number(current.operator_per_hour) +
      Number(current.depreciation_per_hour) +
      Number(current.overhead_per_hour)
    : 0;

  const a = actuals.data;
  const actualHourly = a && a.hoursWorked > 0 ? (a.fuelCost + a.maintCost) / a.hoursWorked : 0;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/equipment/$equipmentId" params={{ equipmentId }}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Hourly costing — {eq.data?.name}</h1>
          <p className="text-sm text-muted-foreground">{eq.data?.code}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Standard rate (current)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {current ? (
              <>
                <Row k="Fuel/hr" v={inr(current.fuel_per_hour)} />
                <Row k="Maintenance/hr" v={inr(current.maintenance_per_hour)} />
                <Row k="Operator/hr" v={inr(current.operator_per_hour)} />
                <Row k="Depreciation/hr" v={inr(current.depreciation_per_hour)} />
                <Row k="Overhead/hr" v={inr(current.overhead_per_hour)} />
                <div className="border-t pt-2 flex justify-between font-semibold">
                  <span>Total standard/hr</span>
                  <span>{inr(stdHourly)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Effective from {format(new Date(current.effective_from), "dd MMM yyyy")}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">No standard rate set yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Actuals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>From</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <Label>To</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
            {a && (
              <div className="text-sm space-y-1 pt-2">
                <Row k="Hours worked" v={a.hoursWorked.toFixed(1)} />
                <Row k="Hours idle" v={a.hoursIdle.toFixed(1)} />
                <Row k="Fuel spend" v={inr(a.fuelCost)} />
                <Row k="Maintenance spend" v={inr(a.maintCost)} />
                <div className="border-t pt-2 flex justify-between font-semibold">
                  <span>Actual/hr (fuel+maint ÷ hrs worked)</span>
                  <span>{inr(actualHourly)}</span>
                </div>
                {stdHourly > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Variance vs standard:{" "}
                    <span className={actualHourly > stdHourly ? "text-red-600" : "text-green-600"}>
                      {inr(actualHourly - stdHourly)}/hr
                    </span>
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add / update standard rate</CardTitle>
        </CardHeader>
        <CardContent className="grid md:grid-cols-3 gap-3">
          <div>
            <Label>Effective from</Label>
            <Input type="date" value={newRate.effective_from} onChange={(e) => setNewRate({ ...newRate, effective_from: e.target.value })} />
          </div>
          {(["fuel_per_hour", "maintenance_per_hour", "operator_per_hour", "depreciation_per_hour", "overhead_per_hour"] as const).map((k) => (
            <div key={k}>
              <Label className="capitalize">{k.replaceAll("_", " ")}</Label>
              <Input
                type="number"
                step="0.01"
                value={(newRate as any)[k]}
                onChange={(e) => setNewRate({ ...newRate, [k]: e.target.value })}
              />
            </div>
          ))}
          <div className="md:col-span-3">
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              <Plus className="h-4 w-4 mr-1" /> Save rate
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rate history</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground border-b">
                <tr>
                  <th className="py-2">Effective</th>
                  <th>Fuel</th>
                  <th>Maint</th>
                  <th>Operator</th>
                  <th>Deprec</th>
                  <th>Overhead</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {(rates.data ?? []).map((r: any) => {
                  const t =
                    Number(r.fuel_per_hour) +
                    Number(r.maintenance_per_hour) +
                    Number(r.operator_per_hour) +
                    Number(r.depreciation_per_hour) +
                    Number(r.overhead_per_hour);
                  return (
                    <tr key={r.id} className="border-b">
                      <td className="py-2">{format(new Date(r.effective_from), "dd MMM yyyy")}</td>
                      <td>{inr(r.fuel_per_hour)}</td>
                      <td>{inr(r.maintenance_per_hour)}</td>
                      <td>{inr(r.operator_per_hour)}</td>
                      <td>{inr(r.depreciation_per_hour)}</td>
                      <td>{inr(r.overhead_per_hour)}</td>
                      <td className="font-semibold">{inr(t)}</td>
                    </tr>
                  );
                })}
                {(rates.data ?? []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-muted-foreground">
                      No rates yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{k}</span>
      <span>{v}</span>
    </div>
  );
}
