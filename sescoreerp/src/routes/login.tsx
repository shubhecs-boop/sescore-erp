import { createFileRoute, Navigate, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { checkLoginThrottle, recordLoginAttempt } from "@/lib/auth-throttle.functions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import { useBranding } from "@/hooks/use-branding";
import { authDebug, maskEmail } from "@/lib/auth-debug";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { resolveEmployeeLogin } from "@/lib/auth-employee.functions";
import { cn } from "@/lib/utils";
import { BadgeCheck, Smartphone, KeyRound } from "lucide-react";

export const Route = createFileRoute("/login")({ component: LoginPage });

/* ---------- Employee ID sign-in: EMP ID → mobile OTP (or password) ---------- */
function EmployeeLogin({ onSignedIn }: { onSignedIn: () => void }) {
  const resolve = useServerFn(resolveEmployeeLogin);
  const { signIn } = useAuth();
  const [code, setCode] = useState("");
  const [emp, setEmp] = useState<{ email: string; phone: string | null; phone_masked: string | null; name: string } | null>(null);
  const [method, setMethod] = useState<"otp" | "password">("otp");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  async function lookup(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await resolve({ data: { employee_code: code.trim().toUpperCase() } });
      setEmp(r); setMethod(r.phone ? "otp" : "password"); setOtpSent(false); setOtp("");
    } catch (err: any) { toast.error(err?.message ?? "Could not find that Employee ID"); } finally { setBusy(false); }
  }
  async function sendOtp() {
    if (!emp?.phone) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: emp.phone, options: { shouldCreateUser: false } });
    setBusy(false);
    if (error) { toast.error(error.message.includes("provider") || error.message.includes("SMS") ? "Mobile OTP is not enabled yet — use your password, or ask admin to enable SMS login." : error.message); return; }
    setOtpSent(true); toast.success(`OTP sent to ${emp.phone_masked}`);
  }
  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault(); if (!emp?.phone) return; setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ phone: emp.phone, token: otp.trim(), type: "sms" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    recordLoginAttempt({ data: { email: emp.email, success: true } }).catch(() => {});
    toast.success(`Welcome, ${emp.name.split(" ")[0]}`); onSignedIn();
  }
  async function withPassword(e: React.FormEvent) {
    e.preventDefault(); if (!emp) return; setBusy(true);
    const { error } = await signIn(emp.email, pw);
    recordLoginAttempt({ data: { email: emp.email, success: !error, reason: error ?? undefined } }).catch(() => {});
    setBusy(false);
    if (error) { toast.error(error); return; }
    toast.success(`Welcome, ${emp.name.split(" ")[0]}`); onSignedIn();
  }

  if (!emp) return (
    <form onSubmit={lookup} className="space-y-4">
      <div className="space-y-1.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Employee ID</Label>
        <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. SES-0042" className="h-11 font-mono uppercase" autoComplete="username" />
        <p className="text-[11px] text-muted-foreground">Your ID is on your ID card / offer letter. We'll send an OTP to your registered mobile.</p>
      </div>
      <Button type="submit" className="w-full h-11 font-semibold shadow-sm" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continue →"}</Button>
    </form>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-sm">
        <div className="min-w-0"><div className="font-medium truncate inline-flex items-center gap-1"><BadgeCheck className="h-4 w-4 text-emerald-600" /> {emp.name}</div><div className="text-[11px] text-muted-foreground font-mono">{code.toUpperCase()}</div></div>
        <button type="button" className="text-xs text-primary hover:underline" onClick={() => { setEmp(null); setOtpSent(false); }}>Change</button>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-md border p-0.5 text-xs">
        <button type="button" disabled={!emp.phone} onClick={() => setMethod("otp")} className={cn("rounded px-2 py-1.5 inline-flex items-center justify-center gap-1 disabled:opacity-40", method === "otp" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}><Smartphone className="h-3.5 w-3.5" /> Mobile OTP</button>
        <button type="button" onClick={() => setMethod("password")} className={cn("rounded px-2 py-1.5 inline-flex items-center justify-center gap-1", method === "password" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}><KeyRound className="h-3.5 w-3.5" /> Password</button>
      </div>
      {method === "otp" ? (
        !otpSent ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">We'll send a 6-digit OTP to <b className="text-foreground font-mono">{emp.phone_masked}</b>.</p>
            <Button type="button" className="w-full h-11 font-semibold" disabled={busy} onClick={sendOtp}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send OTP"}</Button>
          </div>
        ) : (
          <form onSubmit={verifyOtp} className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Enter OTP</Label>
              <Input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="••••••" className="h-11 text-center text-lg tracking-[0.5em] font-mono" autoFocus />
            </div>
            <Button type="submit" className="w-full h-11 font-semibold" disabled={busy || otp.length !== 6}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & sign in →"}</Button>
            <button type="button" className="w-full text-xs text-muted-foreground hover:text-primary" disabled={busy} onClick={sendOtp}>Resend OTP</button>
          </form>
        )
      ) : (
        <form onSubmit={withPassword} className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between"><Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Password</Label><Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">Forgot?</Link></div>
            <PasswordInput required value={pw} onChange={(e) => setPw(e.target.value)} className="h-11" />
          </div>
          <Button type="submit" className="w-full h-11 font-semibold" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in →"}</Button>
        </form>
      )}
    </div>
  );
}

function LoginPage() {
  const { session, loading, signIn } = useAuth();
  const brand = useBranding();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [lastError, setLastError] = useState<string | null>(null);
  const [mode, setMode] = useState<"email" | "employee">("email");

  if (loading) return <div className="flex items-center justify-center py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin mr-2" /><span className="text-sm">Loading…</span></div>;
  if (session) return <Navigate to="/dashboard" />;

  const onLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    authDebug("login form submitted", "info", { email: maskEmail(email), method: "password" });
    try {
      const { throttled } = await checkLoginThrottle({ data: { email } });
      authDebug("throttle check completed", throttled ? "warn" : "info", { throttled });
      if (throttled) {
        setBusy(false);
        toast.error("Too many failed attempts. Please wait 15 minutes before trying again.");
        return;
      }
    } catch (err) {
      authDebug("throttle check unavailable (continuing)", "warn", { message: (err as Error)?.message });
    }
    setLastError(null);
    const { error } = await signIn(email, password);
    // Fire-and-forget audit of the attempt.
    recordLoginAttempt({ data: { email, success: !error, reason: error ?? undefined } }).catch(() => {});
    setBusy(false);
    if (error) {
      toast.error(error);
      setLastError(error);
    } else {
      authDebug("redirecting to /dashboard", "success");
      toast.success("Welcome back"); nav({ to: "/dashboard" });
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-background">
      {/* Left brand panel — SES red / charcoal */}
      <div className="hidden lg:flex relative flex-col justify-between p-12 text-white overflow-hidden"
        style={{ background: "radial-gradient(120% 80% at 0% 0%, #E1252B 0%, #7a1418 45%, #2B2B2D 100%)" }}>
        {/* Subtle grid overlay */}
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(white 1px,transparent 1px),linear-gradient(90deg,white 1px,transparent 1px)", backgroundSize: "48px 48px" }} />
        <div className="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-white/5 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-xl bg-white/95 p-1.5 shadow-2xl ring-1 ring-white/30">
            <img src={brand.logo_url} alt={brand.app_name} className="h-full w-full object-contain" />
          </div>
          <div>
            <p className="font-bold text-lg leading-tight">{brand.app_name}</p>
            <p className="text-xs opacity-75">{brand.tagline}</p>
          </div>
        </div>

        <div className="relative space-y-6 max-w-md">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Enterprise ERP · v2026
          </div>
          <h1 className="text-4xl xl:text-5xl font-black leading-[1.05] tracking-tight">
            Win more tenders.<br/>Deliver every contract.
          </h1>
          <p className="text-sm opacity-80 leading-relaxed">
            A general-purpose ERP for any organization that bids on tenders or awards contracts — bids, procurement, vendors, subcontractors, HR and finance in one role-based workspace.
          </p>
          <div className="grid grid-cols-3 gap-3 pt-2">
            {[["Any","Industry"],["Role","Based"],["Cloud","Native"]].map(([n,l])=>(
              <div key={l} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 backdrop-blur">
                <p className="text-lg font-bold">{n}</p>
                <p className="text-[10px] uppercase tracking-wider opacity-70">{l}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs opacity-50">{brand.footer_text}</p>
      </div>

      {/* Right sign-in panel */}
      <div className="flex items-center justify-center p-6 sm:p-10 bg-muted/20">
        <Card className="w-full max-w-md border-none shadow-none lg:shadow-xl lg:border bg-card">
          <CardHeader className="space-y-1 pb-4">
            <div className="lg:hidden flex items-center gap-2 mb-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-white p-1 border shadow-sm">
                <img src={brand.logo_url} alt={brand.app_name} className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="font-bold text-sm leading-tight">{brand.app_name}</p>
                <p className="text-[10px] text-muted-foreground">{brand.tagline}</p>
              </div>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">Welcome back</CardTitle>
            <CardDescription>Sign in to your workspace to continue.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-1 rounded-lg border p-1 mb-4 text-sm">
              <button type="button" onClick={() => setMode("email")} className={cn("rounded-md py-2 font-medium transition-colors", mode === "email" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>Email & password</button>
              <button type="button" onClick={() => setMode("employee")} className={cn("rounded-md py-2 font-medium transition-colors", mode === "employee" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>Employee ID + OTP</button>
            </div>
            {mode === "employee" && <EmployeeLogin onSignedIn={() => nav({ to: "/dashboard" })} />}
            <form onSubmit={onLogin} className={cn("space-y-4", mode === "employee" && "hidden")}>
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Email</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="h-11" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Password</Label>
                  <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">Forgot?</Link>
                </div>
                <PasswordInput id="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
              </div>
              {lastError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30 p-3 text-sm space-y-1">
                  <p className="font-semibold text-rose-700 dark:text-rose-300">Sign-in didn't work</p>
                  <p className="text-xs text-rose-700/80 dark:text-rose-300/80">{lastError}</p>
                  <Link to="/login-help" search={{ reason: "sign_in_failed", message: lastError } as any}
                    className="inline-block text-xs font-medium underline text-rose-700 dark:text-rose-300">
                    See what went wrong →
                  </Link>
                </div>
              )}
              <Button type="submit" className="w-full h-11 font-semibold shadow-sm" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in →"}
              </Button>

              <div className="relative py-1"><div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div><div className="relative flex justify-center text-[10px] uppercase tracking-wider"><span className="bg-card px-3 text-muted-foreground font-medium">or continue with</span></div></div>

              <Button type="button" variant="outline" className="w-full gap-2 h-11" disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  // Supabase's own Google OAuth. The old Lovable connector redirected to
                  // /~oauth/initiate, which only exists on Lovable hosting (404 on Vercel).
                  // Google returns to /dashboard, which sends client and vendor users to their portals.
                  const redirectTo = `${window.location.origin}/dashboard`;
                  authDebug("google sign-in requested", "info", { redirectTo });
                  const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
                  if (error) {
                    authDebug("google sign-in failed", "error", { message: error.message });
                    toast.error(error.message ?? "Google sign-in failed");
                    setBusy(false);
                    nav({ to: "/login-help", search: { reason: "connector_failed", connector: "google", message: error.message } as any });
                  }
                  // On success the browser is already on its way to Google.
                }}>
                <svg className="h-4 w-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.99.66-2.25 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.05l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
                Continue with Google
              </Button>

              <p className="text-[11px] text-muted-foreground text-center pt-2">
                New accounts are created by your Super Admin.
              </p>
            </form>

            {/* Demo credentials */}
            <div className="mt-6 rounded-xl border border-primary/15 bg-gradient-to-br from-primary/[0.03] to-transparent p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Try a demo role
                </div>
                <Link to="/login-demo" className="text-[11px] font-medium text-primary hover:underline">One-click →</Link>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {DEMO_ACCOUNTS.map((a) => (
                  <button
                    key={a.email}
                    type="button"
                    onClick={() => { setEmail(a.email); setPassword(a.password); }}
                    className="text-left rounded-md border bg-background hover:bg-primary/5 hover:border-primary/30 px-2.5 py-1.5 text-xs transition-all"
                  >
                    <div className="font-medium">{a.label}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{a.email}</div>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

