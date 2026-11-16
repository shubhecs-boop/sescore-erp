import { createFileRoute, Navigate, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { toast } from "sonner";
import {
  Loader2, Sparkles, ShieldCheck, Users, Wallet, HardHat, Truck, ArrowRight, ArrowLeft, Copy,
} from "lucide-react";
import type { AppRole } from "@/hooks/use-auth";

export const Route = createFileRoute("/login-demo")({ component: LoginDemoPage });

const ICONS: Record<AppRole, any> = {
  super_admin: ShieldCheck, admin: ShieldCheck, hr: Users, accounts: Wallet,
  project_manager: HardHat, vendor: Truck,
  director: ShieldCheck, tender_manager: ShieldCheck, purchase_manager: Truck,
  store_keeper: Truck, site_engineer: HardHat, employee: Users, client: Users,
};

function LoginDemoPage() {
  const { session, loading, signIn } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);

  if (loading) return <div className="min-h-screen grid place-items-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (session) return <Navigate to="/dashboard" />;

  async function loginAs(email: string, password: string) {
    setBusy(email);
    const { error } = await signIn(email, password);
    setBusy(null);
    if (error) {
      if (/invalid|credentials/i.test(error)) {
        toast.error("Demo accounts not seeded yet — ask your Super Admin to run Admin → Permissions → Seed demo accounts.");
      } else {
        toast.error(error);
      }
      return;
    }
    toast.success("Signed in — redirecting…");
    nav({ to: "/dashboard" });
  }

  async function copy(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted/20 to-background">
      <div className="max-w-6xl mx-auto p-6 lg:p-12 space-y-8">
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/login"><ArrowLeft className="h-4 w-4 mr-1" /> Back to sign in</Link>
          </Button>
          <Badge variant="secondary" className="gap-1"><Sparkles className="h-3 w-3 text-amber-500" /> Demo mode</Badge>
        </div>

        <header className="space-y-2 text-center max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight flex items-center justify-center gap-2">
            <Sparkles className="h-7 w-7 text-amber-500" /> Try SESCORE ERP
          </h1>
          <p className="text-muted-foreground">
            Pick a role to sign in instantly. Each demo account is pre-scoped to the menus, modules and permissions
            that role would see in production.
          </p>
        </header>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DEMO_ACCOUNTS.map((a) => {
            const Icon = ICONS[a.role] ?? ShieldCheck;
            const isBusy = busy === a.email;
            return (
              <Card key={a.email} className="flex flex-col hover:shadow-md transition-shadow">
                <CardHeader className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-base">{a.label}</CardTitle>
                      <Badge variant="outline" className="text-[10px] mt-0.5">{a.role.replace("_", " ")}</Badge>
                    </div>
                  </div>
                  <CardDescription className="text-xs leading-relaxed">{a.description}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3">
                  <div className="rounded-md border bg-muted/30 px-2.5 py-2 text-[11px] font-mono space-y-1">
                    <button
                      type="button"
                      onClick={() => copy(a.email, "Email")}
                      className="flex items-center gap-1.5 w-full hover:text-foreground text-muted-foreground truncate"
                      title="Copy email"
                    >
                      <Copy className="h-3 w-3 shrink-0" /> <span className="truncate">{a.email}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copy(a.password, "Password")}
                      className="flex items-center gap-1.5 w-full hover:text-foreground text-muted-foreground"
                      title="Copy password"
                    >
                      <Copy className="h-3 w-3 shrink-0" /> {a.password}
                    </button>
                  </div>
                  <Button onClick={() => loginAs(a.email, a.password)} disabled={!!busy} className="w-full">
                    {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                      <>Sign in as {a.label} <ArrowRight className="h-4 w-4 ml-1" /></>
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="bg-amber-50 border-amber-200 p-4 text-sm text-amber-900">
          <p className="font-medium">First time here?</p>
          <p className="text-xs mt-1">
            If a one-click sign-in fails, the demo accounts haven't been provisioned yet. A Super Admin needs to open
            <span className="font-mono"> Admin → Permissions → Seed demo accounts</span> once. After that, every role
            on this page works instantly.
          </p>
        </Card>
      </div>
    </div>
  );
}
