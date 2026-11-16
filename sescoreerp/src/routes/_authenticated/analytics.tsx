import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { PageHeader } from "@/components/app-shell";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/analytics")({ component: AnalyticsLayout });

const TABS = [
  { to: "/analytics", label: "Exec Dashboard" },
  { to: "/analytics/cashflow", label: "Cashflow Forecast" },
  { to: "/analytics/exceptions", label: "Exceptions Feed" },
  { to: "/analytics/digest", label: "Weekly Digest" },
  { to: "/analytics/anomalies", label: "Anomalies" },
];

function AnalyticsLayout() {
  const loc = useLocation();
  return (
    <div className="space-y-4">
      <PageHeader title="Work Analytics" subtitle="Cross-module KPIs, cashflow & exceptions" />
      <div className="flex gap-1 border-b">
        {TABS.map((t) => {
          const active = loc.pathname === t.to;
          return (
            <Link
              key={t.to}
              to={t.to}
              className={cn(
                "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
      <Outlet />
    </div>
  );
}
