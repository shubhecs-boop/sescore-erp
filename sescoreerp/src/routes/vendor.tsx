import { createFileRoute, Outlet, Link, redirect, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, LayoutDashboard, FileText, ClipboardCheck, Receipt, Wallet, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface VendorCtx { vendor_id: string; vendor_name: string; role: string }

export const Route = createFileRoute("/vendor")({
  beforeLoad: async ({ location }) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) throw redirect({ to: "/login", search: { redirect: location.href } as any });
    const { data } = await supabase
      .from("vendor_users")
      .select("vendor_id, role, is_active, vendors(name)")
      .eq("user_id", session.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!data) throw redirect({ to: "/403", search: { from: location.pathname, required: "vendor" } as any });
  },
  component: VendorLayout,
});

const NAV: { to: string; label: string; icon: typeof LayoutDashboard; exact?: boolean }[] = [
  { to: "/vendor", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/vendor/tenders", label: "Bid Invitations", icon: FileText },
  { to: "/vendor/rfqs", label: "RFQs", icon: FileText },
  { to: "/vendor/pos", label: "Purchase Orders", icon: ClipboardCheck },
  { to: "/vendor/invoices", label: "Invoices", icon: Receipt },
  { to: "/vendor/payments", label: "Payments", icon: Wallet },
];

function VendorLayout() {
  const [ctx, setCtx] = useState<VendorCtx | null>(null);
  const path = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const { data } = await supabase
        .from("vendor_users")
        .select("vendor_id, role, vendors(name)")
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (data) {
        setCtx({
          vendor_id: data.vendor_id,
          role: data.role,
          vendor_name: (data as any).vendors?.name ?? "Vendor",
        });
      }
    })();
  }, []);

  if (!ctx) {
    return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Vendor Portal</p>
            <p className="font-semibold text-sm leading-tight">{ctx.vendor_name}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}>
            <LogOut className="h-4 w-4 mr-1" /> Sign out
          </Button>
        </div>
        <nav className="max-w-6xl mx-auto px-2 flex gap-1 overflow-x-auto">
          {NAV.map((n) => {
            const active = n.exact ? path === n.to : path === n.to || path.startsWith(n.to + "/");
            const Icon = n.icon;
            return (
              <Link key={n.to} to={n.to as any} className={cn(
                "px-3 py-2 text-sm font-medium border-b-2 flex items-center gap-1.5 whitespace-nowrap",
                active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}>
                <Icon className="h-4 w-4" /> {n.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="max-w-6xl mx-auto p-4">
        <Outlet />
      </main>
    </div>
  );
}

export const VendorCtxKey = "_vendor_ctx";
