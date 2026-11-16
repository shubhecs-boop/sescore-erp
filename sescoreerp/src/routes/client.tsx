import { createFileRoute, Outlet, Link, redirect, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Headphones, LogOut, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Client (customer) portal — mirrors the vendor portal: gated by a client_users row, not by internal RBAC. */
export interface ClientCtx { client_id: string; client_name: string; user_id: string }

export const Route = createFileRoute("/client")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) throw redirect({ to: "/login", search: { redirect: location.href } as any });
    const { data } = await (supabase as any)
      .from("client_users").select("client_id, is_active").eq("user_id", session.user.id).eq("is_active", true).maybeSingle();
    if (!data) throw redirect({ to: "/403", search: { from: location.pathname, required: "client" } as any });
  },
  component: ClientLayout,
});

const NAV = [
  { to: "/client", label: "My tickets", icon: Headphones, exact: true },
];

function ClientLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [ctx, setCtx] = useState<ClientCtx | null>(null);
  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const { data } = await (supabase as any).from("client_users").select("client_id, clients(name)").eq("user_id", session.user.id).eq("is_active", true).maybeSingle();
      if (data) setCtx({ client_id: data.client_id, client_name: data.clients?.name ?? "Client", user_id: session.user.id });
    })();
  }, []);
  if (!ctx) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto max-w-5xl px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/ses-logo.png" alt="SES" className="h-8 w-8 rounded" />
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight">SES Projects — Client Portal</div>
              <div className="text-[11px] text-muted-foreground truncate inline-flex items-center gap-1"><Building2 className="h-3 w-3" /> {ctx.client_name}</div>
            </div>
          </div>
          <nav className="flex items-center gap-1">
            {NAV.map((n) => {
              const active = n.exact ? path === n.to : path.startsWith(n.to);
              return <Link key={n.to} to={n.to as any} className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm", active ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground")}><n.icon className="h-4 w-4" />{n.label}</Link>;
            })}
            <Button variant="ghost" size="sm" onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}><LogOut className="h-4 w-4 mr-1" /> Sign out</Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6"><Outlet /></main>
    </div>
  );
}

export function useClientCtx(): ClientCtx | null {
  const [ctx, setCtx] = useState<ClientCtx | null>(null);
  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const { data } = await (supabase as any).from("client_users").select("client_id, clients(name)").eq("user_id", session.user.id).eq("is_active", true).maybeSingle();
      if (data) setCtx({ client_id: data.client_id, client_name: data.clients?.name ?? "Client", user_id: session.user.id });
    })();
  }, []);
  return ctx;
}
