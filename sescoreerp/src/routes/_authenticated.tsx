import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { AppShell } from "@/components/app-shell";
import { Loader2 } from "lucide-react";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { useBackgroundSync } from "@/hooks/use-background-sync";
import { requireAuthAndRoles } from "@/lib/route-guard";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  // Supabase session lives in localStorage — SSR cannot read it, so gate on the client only.
  // Without ssr:false, every hard refresh of a protected route bounces to /login.
  ssr: false,
  // RBAC happens here so unauthorized users never see a flash of protected UI.
  beforeLoad: async ({ location }) => {
    // Vendor-only users must stay in the vendor portal — redirect before role gating.
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const { data: rs } = await supabase
        .from("user_roles").select("role").eq("user_id", session.user.id);
      const roles = (rs ?? []).map((r: any) => r.role as string);
      const isVendorOnly = roles.length > 0 && roles.every((r) => r === "vendor");
      if (isVendorOnly) throw redirect({ to: "/vendor" });
      // Client-portal users (customers raising service tickets) live under /client.
      const isClientOnly = roles.length > 0 && roles.every((r) => r === "client");
      if (isClientOnly) throw redirect({ to: "/client" as any });
    }
    await requireAuthAndRoles(location.pathname, location.href);
  },
  component: AuthLayout,
});

function AuthLayout() {
  const { session, loading } = useAuth();
  usePushNotifications();
  useBackgroundSync();
  if (loading) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!session) {
    // Guard already redirects, but guard against direct render races.
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) throw redirect({ to: "/login" });
    });
    return null;
  }
  return <AppShell><Outlet /></AppShell>;
}
