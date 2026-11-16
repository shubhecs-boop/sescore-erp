import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ListPageShell } from "@/components/module-skeleton";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PasswordInput } from "@/components/password-input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Upload, KeyRound, ShieldCheck, LogOut } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profile")({ component: ProfilePage });

function ProfilePage() {
  const { user, profile, roles, refresh, signOut } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({
    full_name: "", phone: "", designation: "", department: "", employee_code: "",
  });
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Password form
  const [pwd, setPwd] = useState({ next: "", confirm: "" });
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name ?? "",
        phone: (profile as any).phone ?? "",
        designation: profile.designation ?? "",
        department: profile.department ?? "",
        employee_code: profile.employee_code ?? "",
      });
      setAvatarUrl(profile.avatar_url ?? null);
    }
  }, [profile]);

  const initials = (profile?.full_name || user?.email || "?")
    .split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    const { error } = await supabase.from("profiles").update({
      full_name: form.full_name,
      phone: form.phone || null,
      designation: form.designation || null,
      department: form.department || null,
      employee_code: form.employee_code || null,
    }).eq("id", user.id);
    setSavingProfile(false);
    if (error) return toast.error(error.message);
    toast.success("Profile updated");
    refresh();
  };

  const onAvatarChosen = async (file: File) => {
    if (!user) return;
    if (file.size > 4 * 1024 * 1024) return toast.error("Image must be under 4 MB");
    setUploadingAvatar(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
    if (error) { setUploadingAvatar(false); return toast.error(error.message); }
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    await supabase.from("profiles").update({ avatar_url: pub.publicUrl }).eq("id", user.id);
    setAvatarUrl(pub.publicUrl);
    setUploadingAvatar(false);
    toast.success("Avatar updated");
    refresh();
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.next.length < 8) return toast.error("Password must be at least 8 characters");
    if (pwd.next !== pwd.confirm) return toast.error("Passwords don't match");
    setSavingPwd(true);
    const { error } = await supabase.auth.updateUser({ password: pwd.next });
    if (!error && user) {
      await supabase.from("profiles").update({ last_password_changed_at: new Date().toISOString() }).eq("id", user.id);
    }
    setSavingPwd(false);
    if (error) return toast.error(error.message);
    setPwd({ next: "", confirm: "" });
    toast.success("Password updated");
  };

  const signOutEverywhere = async () => {
    await supabase.auth.signOut({ scope: "global" });
    nav({ to: "/login" });
  };

  return (
    <ListPageShell title="My Profile" subtitle="Manage your personal info, avatar and password.">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardContent className="p-6 flex flex-col items-center text-center">
            <Avatar className="h-28 w-28 mb-4">
              {avatarUrl && <AvatarImage src={avatarUrl} alt={form.full_name} />}
              <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
            </Avatar>
            <p className="font-semibold text-lg">{form.full_name || "—"}</p>
            <p className="text-xs text-muted-foreground">{user?.email}</p>
            <div className="flex flex-wrap gap-1 justify-center mt-3">
              {roles.map((r) => (
                <Badge key={r} variant="secondary" className="capitalize text-[10px]">
                  {r === "super_admin" && <ShieldCheck className="h-3 w-3 mr-0.5" />}
                  {r.replace("_", " ")}
                </Badge>
              ))}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && onAvatarChosen(e.target.files[0])} />
            <Button variant="secondary" className="mt-4 w-full" onClick={() => fileRef.current?.click()} disabled={uploadingAvatar}>
              {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Upload className="h-4 w-4 mr-1" /> Change avatar</>}
            </Button>
            <Button variant="ghost" className="mt-2 w-full text-muted-foreground" onClick={signOutEverywhere}>
              <LogOut className="h-4 w-4 mr-1" /> Sign out everywhere
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <Tabs defaultValue="info">
            <CardHeader>
              <CardTitle>Account settings</CardTitle>
              <CardDescription>Update your details or change your password.</CardDescription>
              <TabsList className="mt-3">
                <TabsTrigger value="info">Personal info</TabsTrigger>
                <TabsTrigger value="password">Password</TabsTrigger>
              </TabsList>
            </CardHeader>
            <CardContent>
              <TabsContent value="info">
                <form onSubmit={saveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Full name</Label>
                    <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input value={user?.email ?? ""} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Phone</Label>
                    <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Employee code</Label>
                    <Input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Designation</Label>
                    <Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Department</Label>
                    <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" disabled={savingProfile}>{savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}</Button>
                  </div>
                </form>
              </TabsContent>
              <TabsContent value="password">
                <form onSubmit={changePassword} className="space-y-3 max-w-md">
                  <div className="space-y-1.5">
                    <Label>New password</Label>
                    <PasswordInput required minLength={8} value={pwd.next} onChange={(e) => setPwd({ ...pwd, next: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Confirm new password</Label>
                    <PasswordInput required minLength={8} value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" disabled={savingPwd}>
                      {savingPwd ? <Loader2 className="h-4 w-4 animate-spin" /> : <><KeyRound className="h-4 w-4 mr-1" /> Update password</>}
                    </Button>
                  </div>
                </form>
              </TabsContent>
            </CardContent>
          </Tabs>
        </Card>
      </div>
    </ListPageShell>
  );
}
